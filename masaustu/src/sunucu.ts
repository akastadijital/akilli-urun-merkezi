import { createServer } from "node:net";
import { join } from "node:path";
import type { UtilityProcess } from "electron";
import type { Anahtarlar } from "./anahtarlar";
import type { Yetki } from "./yetki";

export interface SunucuAyari {
  port: number;
  surum: string;
  ortam: "test" | "canli";
  /** Sitenin kalıcı adresi (QR, onay bağlantısı, belgeler); TEST'te boş */
  siteUrl: string;
  guncelleme: "guncel" | "denetlenemedi";
  yetki: Yetki;
  /** Windows kullanıcı adı: değişiklik kaydında "kim" (giriş adı her açılışta rastgeledir) */
  kullaniciAdi: string;
}

export interface Yapilandirma {
  ortam: "test" | "canli";
  supabaseUrl: string;
  siteUrl: string;
}

/** Pakete derlemede yazılan yapilandirma.json. Eski ya da bozuk dosya TEST sayılır: yanlışlıkla CANLI denmez. */
export function yapilandirmaOku(metin: string): Yapilandirma {
  let j: Partial<Record<keyof Yapilandirma, unknown>> = {};
  try {
    j = JSON.parse(metin) ?? {};
  } catch {
    // bozuk dosya: adres boş, kurulum ekranı söyler
  }
  const y = (v: unknown) => (typeof v === "string" ? v : "");
  return { ortam: j.ortam === "canli" ? "canli" : "test", supabaseUrl: y(j.supabaseUrl), siteUrl: y(j.siteUrl) };
}

/**
 * Sunucu sürecinin ortamı. utilityProcess `env` verilince ortamı DEĞİŞTİRİR (miras almaz);
 * bu yüzden burada yalnızca gereken anahtarlar var, process.env yayılmaz. PATH/SystemRoot/TEMP
 * gibi temel değişkenleri gerekirse main.ts birleştirir.
 */
export function sunucuOrtami(a: Anahtarlar, s: SunucuAyari): Record<string, string> {
  const o: Record<string, string> = {
    PORT: String(s.port),
    HOSTNAME: "127.0.0.1",
    NODE_ENV: "production",
    SUPABASE_SERVICE_ROLE_KEY: a.supabaseServis,
    GITHUB_TOKEN: a.githubBelirteci,
    GITHUB_DEPO: "akastadijital/akilli-urun-merkezi",
    ADMIN_KULLANICI: s.yetki.kullanici,
    ADMIN_PAROLA: s.yetki.parola,
    UYGULAMA_ORTAMI: s.ortam,
    UYGULAMA_SURUMU: s.surum,
    GUNCELLEME_DURUMU: s.guncelleme,
    PANEL_KULLANICI_ADI: s.kullaniciAdi,
  };
  if (s.siteUrl) o.SITE_URL = s.siteUrl;
  if (a.anthropic) o.ANTHROPIC_API_KEY = a.anthropic;
  return o;
}

/**
 * `tercih`: önceki açılışın portu. Tarayıcı deposu (yarım kalan metin denetimi) adrese bağlıdır; port değişirse kaybolur.
 * O port doluysa boş bir port seçilir.
 */
export function bosPortBul(tercih = 0): Promise<number> {
  return new Promise((coz, hata) => {
    const sunucu = createServer();
    sunucu.once("error", (e) => (tercih ? coz(bosPortBul()) : hata(e)));
    sunucu.listen(tercih, "127.0.0.1", () => {
      const adres = sunucu.address();
      if (!adres || typeof adres === "string") {
        sunucu.close();
        return hata(new Error("Port okunamadı"));
      }
      sunucu.close(() => coz(adres.port));
    });
  });
}

/** Hata ekranındaki günlükten gizli değerleri (anahtarlar, parola) çıkarır; her geçiş "***" olur. */
export function gizle(satirlar: string[], sirlar: string[]): string[] {
  const d = [...new Set(sirlar.filter((x) => x.length >= 4))].sort((x, y) => y.length - x.length);
  return satirlar.map((satir) => d.reduce((acc, sir) => acc.split(sir).join("***"), satir));
}

const ARALIK_MS = 250;

/** /admin'e yetkiyle istek atar; tam 200 gelene kadar (ağ hatası ve 200 dışı dahil) dener. Her istek en çok 2 sn. */
export async function sunucuyuBekle(
  url: string,
  yetki: string,
  zamanAsimiMs: number,
  getir: typeof fetch = fetch,
): Promise<void> {
  const bitis = Date.now() + zamanAsimiMs;
  for (;;) {
    try {
      const r = await getir(`${url}/admin`, {
        headers: { Authorization: yetki },
        signal: AbortSignal.timeout(2000),
      });
      if (r.status === 200) return;
    } catch {
      // sunucu henüz dinlemiyor
    }
    if (Date.now() >= bitis) throw new Error(`Sunucu ${zamanAsimiMs / 1000} sn içinde açılmadı`);
    await new Promise((r) => setTimeout(r, ARALIK_MS));
  }
}

/**
 * Electron'a bağımlı tek parça; birim testi yok. `electron` tembel yüklenir ki bu modülü
 * içe aktaran testler (saf fonksiyonlar) Electron çalışma zamanı olmadan çalışsın.
 */
export function sunucuyuBaslat(
  sunucuKlasoru: string,
  ortam: Record<string, string>,
): { surec: UtilityProcess; gunluk: () => string[] } {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { utilityProcess } = require("electron") as typeof import("electron");
  const surec = utilityProcess.fork(join(sunucuKlasoru, "server.js"), [], {
    env: ortam,
    cwd: sunucuKlasoru,
    stdio: "pipe",
  });
  const satirlar: string[] = [];
  const ekle = (parca: Buffer) => {
    for (const s of parca.toString("utf8").split(/\r?\n/)) {
      if (!s) continue;
      satirlar.push(s);
      if (satirlar.length > 200) satirlar.shift();
    }
  };
  surec.stdout?.on("data", ekle);
  surec.stderr?.on("data", ekle);
  return { surec, gunluk: () => [...satirlar] };
}
