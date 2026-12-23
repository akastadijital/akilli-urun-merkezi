// Sahip: A. Panelde kılavuz çevirisi: saf kurallar (veritabanı yok). Bir öğe = kaynak kılavuzun bir bölümü ya da hata kodu.
import { ceviriKusuru } from "@/lib/ai/cok-dilli";
import { cumleleri, kilavuzKusuru, yasakli, type CeviriKusuru, type CevrilenMetin } from "@/lib/ceviri/cevir";
import { adCiftleri, adDefteri } from "@/lib/ceviri/parca-adi";
import type { Locale, SayfaDili } from "@/lib/types";

export type OgeDurumu = "bekliyor" | "auto" | "review" | "human";

export interface Metinler {
  /** Bölüm başlığı (hata kodunda yok) */
  baslik: string | null;
  /** Bölüm metni ya da hata kodunun anlamı */
  metin: string;
  neden: string | null;
  cozum: string | null;
}

export interface Oge {
  /** manual_chunks.id ya da error_codes.id */
  id: string;
  tur: "bolum" | "kod";
  kod: string | null;
  sayfa: number | null;
  sayfaBitis: number | null;
  etiket: string | null;
  risk: boolean;
  kaynak: Metinler;
  ceviri: Metinler | null;
  durum: OgeDurumu;
  kusurlar: CeviriKusuru[];
}

const ALANLAR = ["baslik", "metin", "neden", "cozum"] as const;

/** Bir istekte çevrilecek öğeler: sıradan, en çok 12 öğe / 8000 karakter (en az bir öğe). */
export function siradakiler(ogeler: Oge[], karakter = 8000, adet = 12): Oge[] {
  const secilen: Oge[] = [];
  let boy = 0;
  for (const o of ogeler) {
    if (o.durum !== "bekliyor") continue;
    const n = ALANLAR.reduce((t, a) => t + (o.kaynak[a]?.length ?? 0), 0);
    if (secilen.length > 0 && (boy + n > karakter || secilen.length >= adet)) break;
    secilen.push(o);
    boy += n;
  }
  return secilen;
}

/** Öğelerin çevrilecek metinleri, sırayla (boş alanlar gitmez). */
export const metinListesi = (ogeler: Oge[]): string[] => ogeler.flatMap((o) => ALANLAR.map((a) => o.kaynak[a]).filter((x): x is string => Boolean(x)));

/** metinListesi'nin çevirilerini öğelere geri dağıtır. */
export function dagit(ogeler: Oge[], ceviriler: CevrilenMetin[]): { oge: Oge; ceviri: Metinler; kusurlar: CeviriKusuru[] }[] {
  let i = 0;
  return ogeler.map((oge) => {
    const ceviri: Metinler = { baslik: null, metin: "", neden: null, cozum: null };
    const kusurlar: CeviriKusuru[] = [];
    for (const a of ALANLAR) {
      if (!oge.kaynak[a]) continue;
      const c = ceviriler[i++];
      ceviri[a] = c.metin;
      kusurlar.push(...c.kusurlar);
    }
    return { oge, ceviri, kusurlar };
  });
}

/**
 * İnsanın yazdığı çeviride kodla görülebilen eksik: boş alan, sayı, kod, birim, yasak, uyarı düzeyi. Satır satır, cümle cümle
 * bakılır: bütün metinde aranırsa iki yasaktan birinin silindiği görülmez. Eşlenemeyen satır sayısı kendisi kusurdur.
 */
export function insanKusurlari(kaynak: Metinler, ceviri: Metinler, kaynakDili: Locale, dil: SayfaDili): string[] {
  const satirlar = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
  const bak = (k: string, c: string) => ceviriKusuru(k, c, kaynakDili, dil) ?? kilavuzKusuru(k, c, kaynakDili, dil);
  const nedenler = ALANLAR.flatMap((a) => {
    const k = kaynak[a];
    if (!k) return [];
    const c = (ceviri[a] ?? "").trim();
    const ks = satirlar(k);
    const cs = satirlar(c);
    if (ks.length !== cs.length) return [bak(k, c) ?? [], `line count differs: ${ks.length} / ${cs.length}`].flat();
    return ks.flatMap((s, i) => {
      const kc = cumleleri(s);
      const cc = cumleleri(cs[i]);
      if (kc.length === cc.length) return kc.flatMap((x, n) => bak(x, cc[n]) ?? []);
      return [bak(s, cs[i]) ?? [], kc.some((x) => yasakli(x, kaynakDili)) ? "sentence count differs in a line with a prohibition" : []].flat();
    });
  });
  const defter = adDefteri(kaynakDili, dil);
  return [...new Set([...nedenler, ...adCiftleri(kaynak.metin, ceviri.metin).flatMap((x) => defter.kusur(x) ?? [])])];
}

const sade = (s: string) => s.replace(/\s+/g, " ").trim();
/** Denetimin reddettiği cümlelerden, kaydedilen metinde hâlâ aynen duranlar (düzeltilmemiş). */
export function kalanKusurlar(kusurlar: CeviriKusuru[], ceviri: Metinler): CeviriKusuru[] {
  const metin = sade(ALANLAR.map((a) => ceviri[a] ?? "").join("\n"));
  return kusurlar.filter((k) => metin.includes(sade(k.ceviri || k.kaynak)));
}

const NEDENLER: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^empty$|^not translated$/, () => "Çeviri boş kaldı."],
  [/^missing numbers: (.+)$/, (m) => `Eksik sayı: ${m[1]}`],
  [/^numbers that are not in the source line: (.+)$/, (m) => `Kaynakta olmayan sayı: ${m[1]}`],
  [/^a code or model name was changed$/, () => "Kod ya da model adı değişmiş."],
  [/^the unit of (.+) was changed or dropped$/, (m) => `${m[1]} değerinin birimi değişmiş ya da düşmüş.`],
  [/^length differs too much/, () => "Uzunluk çok farklı: bir şey atlanmış ya da eklenmiş olabilir."],
  [/^the prohibition or negation was lost$/, () => "Yasak ya da olumsuzluk kaybolmuş."],
  [/^the source only says/, () => "Kaynak yalnızca olasılık söylüyor; çeviri yasaklıyor."],
  [/^a prohibition that is not in the source/, () => "Kaynakta olmayan bir yasak eklenmiş."],
  [/^line count differs: (\d+) \/ (\d+)$/, (m) => `Satır sayısı farklı: kaynakta ${m[1]}, çeviride ${m[2]}.`],
  [/^sentence count differs/, () => "Yasak içeren satırda cümle sayısı farklı; her yasağın durduğunu kontrol edin."],
  [/^not written in the target language$/, () => "Hedef dilde yazılmamış."],
  [/^the line must start with the number (.+)$/, (m) => `Satır başındaki ${m[1]} numarası yerinde değil.`],
  [/^the term list was not followed: (.+)$/, (m) => `Terim listesine uymuyor: ${m[1].replaceAll(" must be ", " için ")}`],
  [/^"(.+)" is already the name of a different part: (.+)$/, (m) => `"${m[1]}" adı başka bir parçada da kullanılmış (${m[2]}); iki parçanın adı farklı olmalı.`],
  [/^the signal word must stay at the start as "(.+)"$/, (m) => `Uyarı sözcüğü değişmiş; "${m[1]}" olmalı.`],
  [/^wrong elision before a consonant: (.+)$/, (m) => `Kesme işaretli kısaltma ünsüz önünde olmaz: ${m[1]}`],
  [/^missing elision before a vowel: (.+)$/, (m) => `Ünlü önünde kesme işaretli kısaltma gerekir: ${m[1]}`],
  [/^meaning changed: not confirmed/, () => "İkinci denetim bu cümleyi doğrulamadı."],
  [/^meaning changed: (.+)$/, (m) => `Anlam farklı olabilir (denetçi notu, İngilizce): ${m[1]}`],
];
/** Denetim nedeni (LLM düzeltme turuna giden İngilizce metin) → panel metni. */
export function nedenTr(neden: string): string {
  for (const [k, f] of NEDENLER) {
    const m = neden.match(k);
    if (m) return f(m);
  }
  return neden;
}

/**
 * Çevirinin revizyonu kaynağınkiyle aynıdır (sahada "hangi kılavuzun çevirisi" açık olsun). O revizyon yayınlanmış ya da
 * eskimişse ya da adı başka bir kılavuz (`dolu`: başka kaynağın çevirisi) kullanıyorsa "-T2", "-T3" … alır; taslaksa aynı
 * taslak yenilenir.
 */
export function ceviriRevizyonu(kaynakRevizyon: string, ceviriler: { revizyon: string; durum: string }[], dolu: string[] = []): string {
  for (let n = 1; ; n++) {
    const ek = n === 1 ? "" : `-T${n}`;
    const rev = `${kaynakRevizyon.slice(0, 40 - ek.length)}${ek}`;
    const var_ = ceviriler.find((c) => c.revizyon === rev);
    if (!dolu.includes(rev) && (!var_ || var_.durum === "draft")) return rev;
  }
}

export interface PaketBilgisi {
  firma: { slug: string; ad: string };
  urun: { slug: string; ad: string; model: string; seri: string | null };
  kaynak: { dil: Locale; revizyon: string };
  dil: SayfaDili;
  revizyon: string;
  tarih: string;
  pdfUrl: string;
}

/** kilavuz_aktar'ın çeviri paketi. Bölüm sırası, sayfa, risk, etiket ve hata kodları kaynaktan gelir (veritabanı ayrıca denetler). */
export function ceviriPaketi(b: PaketBilgisi, ogeler: Oge[]) {
  const eksik = ogeler.filter((o) => !o.ceviri || (o.durum !== "auto" && o.durum !== "human")).length;
  if (eksik > 0) throw new Error(`${eksik} öğe hazır değil`);
  return {
    surum: 1,
    firma: b.firma,
    urun: { slug: b.urun.slug, ad: b.urun.ad, model: b.urun.model, ...(b.urun.seri ? { seriAraligi: b.urun.seri } : {}) },
    kilavuz: { dil: b.dil, revizyon: b.revizyon, yayinTarihi: b.tarih, pdfUrl: b.pdfUrl, kaynakDil: b.kaynak.dil, kaynakRevizyon: b.kaynak.revizyon },
    parcalar: ogeler
      .filter((o) => o.tur === "bolum")
      .map((o) => ({
        baslik: o.ceviri!.baslik ?? "",
        sayfaBaslangic: o.sayfa,
        sayfaBitis: o.sayfaBitis,
        metin: o.ceviri!.metin,
        parcaEtiketi: o.etiket,
        risk: o.risk,
      })),
    hataKodlari: ogeler
      .filter((o) => o.tur === "kod")
      .map((o) => ({
        kod: o.kod!,
        anlam: o.ceviri!.metin,
        ...(o.ceviri!.neden ? { olasiNeden: o.ceviri!.neden } : {}),
        ...(o.ceviri!.cozum ? { cozumAdimlari: o.ceviri!.cozum } : {}),
        sayfa: o.sayfa,
      })),
  };
}
