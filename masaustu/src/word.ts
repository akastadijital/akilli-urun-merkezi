// Word kılavuzu (.docx) → PDF. Çeviriyi bu bilgisayardaki Microsoft Word yapar: sayfa düzeni, tablo ve resimler aynı kalır, asistanın
// gösterdiği sayfa numarası PDF'teki sayfadır. Electron'a bağlı değildir. Belgeyi panel önceden denetler (src/modules/kurulum/word.ts).
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export type WordHatasi = "word-yok" | "degisiklik" | "acilamadi" | "zaman-asimi";
export type WordSonucu = { tamam: true; pdf: Uint8Array; sayfa: number } | { tamam: false; neden: WordHatasi };

export const AZAMI_WORD = 50 * 1024 * 1024;

/**
 * Yollar ortam değişkeninden gelir (komuta gömülmez). Makrolar kapalı (AutomationSecurity 3), belge salt okunur, son kullanılanlara
 * yazılmaz. Parola boş geçilmez (en çok 15 karakter): korumalı belge görünmeyen bir pencerede parola sormak yerine hata verir. Belge özellikleri
 * (yazar adı) PDF'e yazılmaz. PID satırı: süre dolarsa yalnızca bizim açtığımız Word kapatılır.
 */
const BETIK = `
$ErrorActionPreference = 'Stop'
$once = @(Get-Process winword -ErrorAction SilentlyContinue | ForEach-Object Id)
try { $w = New-Object -ComObject Word.Application } catch { 'HATA word-yok'; exit }
try {
  $yeni = @(Get-Process winword -ErrorAction SilentlyContinue | Where-Object { $once -notcontains $_.Id } | ForEach-Object Id)
  if ($yeni.Count -eq 1) { "PID $($yeni[0])" }
  $w.Visible = $false
  $w.DisplayAlerts = 0
  $w.AutomationSecurity = 3
  $d = $w.Documents.Open($env:WORD_GIRDI, $false, $true, $false, 'korumali')
  if ($d.Revisions.Count -gt 0) { 'HATA degisiklik' }
  else {
    $d.ExportAsFixedFormat($env:WORD_CIKTI, 17, $false, 0, 0, 1, 1, 0, $false, $true, 1, $true, $true, $false)
    "TAMAM $($d.ComputeStatistics(2))"
  }
} catch { 'HATA acilamadi' }
finally {
  try { if ($d) { $d.Close([ref]0) } } catch {}
  try { $w.Quit([ref]0) } catch {}
  # Kapanmayan Word görünmeden açık kalır: yalnızca bizim açtığımız kapatılır.
  $d = $null; $w = $null; [GC]::Collect(); [GC]::WaitForPendingFinalizers()
  if ($yeni.Count -eq 1) {
    try { Wait-Process -Id $yeni[0] -Timeout 10 -ErrorAction Stop } catch { Stop-Process -Id $yeni[0] -Force -ErrorAction SilentlyContinue }
  }
}
`;

function calistir(girdi: string, cikti: string, sureMs: number): Promise<string> {
  return new Promise((coz) => {
    const kabuk = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
    const s = spawn(kabuk, ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(BETIK, "utf16le").toString("base64")], {
      env: { ...process.env, WORD_GIRDI: girdi, WORD_CIKTI: cikti },
      windowsHide: true,
      stdio: ["ignore", "pipe", "ignore"],
    });
    let metin = "";
    let bitti = false;
    const bitir = (m: string) => {
      if (bitti) return;
      bitti = true;
      clearTimeout(t);
      coz(m);
    };
    s.stdout.on("data", (b: Buffer) => (metin += b.toString("utf8")));
    s.on("error", () => bitir("HATA acilamadi"));
    s.on("close", () => bitir(metin));
    const t = setTimeout(() => {
      s.kill();
      const pid = Number(/^PID (\d+)/m.exec(metin)?.[1]);
      try {
        if (pid) process.kill(pid);
      } catch {
        // kendisi kapanmış
      }
      bitir("HATA zaman-asimi");
    }, sureMs);
  });
}

export async function wordPdf(docx: Uint8Array, sureMs = 180_000, kos = calistir): Promise<WordSonucu> {
  if (docx.length === 0 || docx.length > AZAMI_WORD) return { tamam: false, neden: "acilamadi" };
  const klasor = await mkdtemp(join(tmpdir(), "urun-merkezi-word-"));
  try {
    const cikti = join(klasor, "kilavuz.pdf");
    await writeFile(join(klasor, "kilavuz.docx"), docx);
    const metin = await kos(join(klasor, "kilavuz.docx"), cikti, sureMs);
    const hata = /^HATA (word-yok|degisiklik|acilamadi|zaman-asimi)/m.exec(metin)?.[1] as WordHatasi | undefined;
    const sayfa = Number(/^TAMAM (\d+)/m.exec(metin)?.[1]);
    if (hata || !sayfa) return { tamam: false, neden: hata ?? "acilamadi" };
    const pdf = await readFile(cikti);
    return pdf.subarray(0, 5).toString("latin1") === "%PDF-" ? { tamam: true, pdf, sayfa } : { tamam: false, neden: "acilamadi" };
  } catch {
    return { tamam: false, neden: "acilamadi" };
  } finally {
    // Word dosyayı bir an daha tutabilir; müşteri belgesi geçici klasörde kalmasın.
    await rm(klasor, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => {});
  }
}
