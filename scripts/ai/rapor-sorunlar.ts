// Sahip: B (2026-12-14). Ölçüm raporlarından yalnızca sorunlu soruların kısa dökümü.
// Ölçüm, anahtarın bulunduğu başka bir oturumda (ör. ölçüm çalıştırıcısı) koşulunca sonuç mesajla taşınır; tam raporlar
// (bütün setlerde ~1 MB, her sorunun cevabı) taşınamaz. Bu araç onları parçalara böler, soru bloğunu bölmez.
// Kullanım: npm run ai-test-sorunlar -- <olcum-cikti/klasör> [--parca 25000]
//   Çıktı: <klasör>/sorunlar-1.md, sorunlar-2.md … (her biri en çok --parca bayt).
//   İçerik: toplu özet; her rapor için sayılar, yanlış sayfa / uydurma / yanlış aktarma / kaçan uyarı sorularının bloğu
//   (cevap kısaltılmış), gereksiz uyarılar tek satır, kararsız sorular, sorulan netleştirici sorular.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const kisalt = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const SORUN = /\*\*(YANLIŞ SAYFA|UYDURMA|AKTARDI|CEVAPLADI|KAÇTI)\*\*/;
const SAYI = [
  "- **Yanlış cevap",
  "- Doğru kaynak sayfa",
  "- Doğru aktarma",
  "- Doğru risk",
  "- Seçenekli soru",
  "- Netleştirici soru",
  "- Kılavuz alıntısına",
  "- Hata (zaman aşımı",
  "- Kararsız soru",
  "- İç olaylar",
];

/** "## " başlıklarına göre bölümler (başlık → gövde). */
function bolumler(md: string): Map<string, string> {
  const m = new Map<string, string>();
  for (const b of md.split(/^## /m).slice(1)) {
    const i = b.indexOf("\n");
    m.set(b.slice(0, i).trim(), b.slice(i + 1));
  }
  return m;
}

/** Bir raporun kısa dökümü: bloklar dizisi (parçalara bölünürken blok bölünmez). */
export function raporDokumu(ad: string, md: string): string[] {
  const satirlar = md.split("\n");
  const bas = [`# ${ad}`, "", ...satirlar.filter((l) => SAYI.some((s) => l.startsWith(s))).map((l) => kisalt(l, 400)), ""];
  const b = bolumler(md);
  const sorunlu: string[] = [];
  const gereksiz: string[] = [];
  for (const blok of (b.get("Cevaplar ve uyarı gerekçesi") ?? "").split(/^### /m).slice(1)) {
    const l = blok.split("\n");
    const baslik = l[0].trim();
    const beklenen = l.find((x) => x.startsWith("- Beklenen:")) ?? "";
    if (SORUN.test(beklenen)) {
      const govde = l
        .slice(1)
        .filter((x) => x.trim() !== "")
        .map((x) =>
          x.startsWith("- Cevap:")
            ? kisalt(x, 700)
            : x.startsWith("- Tur:")
              ? kisalt(x, 400)
              : x.startsWith("- Tanı")
                ? kisalt(x, x.startsWith("- Tanı llm_cevabi") || x.startsWith("- Tanı bolum_secimi") ? 1600 : 900)
              : x.startsWith("- Uyarı:")
                ? kisalt(x, 250)
                : kisalt(x, 300),
        );
      sorunlu.push([`### ${baslik}`, ...govde, ""].join("\n"));
    } else if (/\*\*GEREKSİZ\*\*/.test(beklenen)) gereksiz.push(`- ${kisalt(baslik, 160)} · ${kisalt(beklenen.replace(/^- /, ""), 220)}`);
  }
  const ek = (baslik: string, l: string[]) => (l.length ? [[`## ${baslik}`, "", ...l, ""].join("\n")] : []);
  const liste = (bolum: string, n: number) =>
    (b.get(bolum) ?? "")
      .split("\n")
      .filter((x) => x.startsWith("- ") && x !== "- yok")
      .slice(0, n)
      .map((x) => kisalt(x, 350));
  return [
    bas.join("\n"),
    ...(sorunlu.length ? [`## Sorunlu sorular (${sorunlu.length})\n`, ...sorunlu] : []),
    ...ek(`Gereksiz uyarı (${gereksiz.length})`, gereksiz),
    ...ek("Kararsız sorular", liste("Kararsız sorular (sonuç koşudan koşuya değişti)", 40)),
    ...ek("Sorulan netleştirici sorular", liste("Sorulan netleştirici sorular (seçenek kılavuzdaki yerine uyuyor mu? gözden geçir)", 30)),
    ...ek("Kılavuz alıntısına düşen cevaplar", liste("Kılavuz alıntısına düşen cevaplar (LLM cevabı reddedildi ya da düştü)", 40)),
  ];
}

/** Blokları en çok `sinir` baytlık parçalara toplar (tek blok sınırı aşarsa kendi parçasında kalır). */
export function parcala(bloklar: string[], sinir: number): string[] {
  const parcalar: string[] = [];
  let simdiki = "";
  for (const b of bloklar) {
    const ek = `${b}\n`;
    if (simdiki && Buffer.byteLength(simdiki + ek) > sinir) {
      parcalar.push(simdiki);
      simdiki = "";
    }
    simdiki += ek;
  }
  if (simdiki) parcalar.push(simdiki);
  return parcalar;
}

function main() {
  const klasor = process.argv[2];
  if (!klasor || !existsSync(klasor)) {
    console.error("Kullanım: npm run ai-test-sorunlar -- <olcum-cikti/klasör> [--parca 25000]");
    process.exit(1);
  }
  const i = process.argv.indexOf("--parca");
  const sinir = Math.max(4000, Number(i >= 0 ? process.argv[i + 1] : 25000) || 25000);
  const bloklar: string[] = [];
  const ozet = join(klasor, "ozet.md");
  if (existsSync(ozet)) bloklar.push(readFileSync(ozet, "utf8"));
  for (const f of readdirSync(klasor).filter((x) => x.endsWith(".md") && x !== "ozet.md" && !x.startsWith("sorunlar-")).sort())
    bloklar.push(...raporDokumu(f, readFileSync(join(klasor, f), "utf8")));
  const parcalar = parcala(bloklar, sinir);
  for (const [k, p] of parcalar.entries()) writeFileSync(join(klasor, `sorunlar-${k + 1}.md`), p, "utf8");
  console.log(`${parcalar.length} parça: ${parcalar.map((p, k) => `sorunlar-${k + 1}.md (${Buffer.byteLength(p)} bayt)`).join(", ")}`);
}

if (process.argv[1]?.endsWith("rapor-sorunlar.ts")) main();
