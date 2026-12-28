// Sahip: A. Kılavuz aynı işi bazı modeller için ayrı bölümde anlatıyorsa cevap bunu söyler (saf fonksiyon).
// Cevap denetimi v0.1.107 (JUKI DE): "Transportzeitpunkt nachstellen" sorusuna yalnızca "22. … (DDL-8700L)" bölümü gösterildi; öbür
// modellerin yordamı bir önceki sayfada ve farklı. Kullanıcı model yazmadığı için yanlış makinenin ayarını yapabilirdi.
import { modelKodlari } from "./model-kodu";
import type { ChunkRecord } from "./store";
import { normalize } from "./text";

const PARANTEZ = /\(([^()]*)\)/g;
/** "(E-12)", "(Err 3)" arıza kodudur, model değil; "PK-200", "MG12" modeldir. */
const ARIZA = /^(?:e|f|er|err|al)\d{1,3}$/;
const kodu = (t: string): string[] => modelKodlari(t).filter((k) => !ARIZA.test(k));
/** Başlığın parantezinde yazan modeller ("… (DDL-8700L)" → ["DDL-8700L"]); "(part 2)" model değildir. */
const modeller = (baslik: string): string[] =>
  [...baslik.matchAll(PARANTEZ)].flatMap((m) => m[1].split(/[,;]|\s(?:and|und|ve)\s/)).map((x) => x.trim()).filter((x) => kodu(x).length > 0);
/** Numarasız, parantezsiz başlık: aynı işi anlatan bölümler eşit olur. */
const isAdi = (baslik: string): string =>
  normalize(baslik).replace(PARANTEZ, " ").replace(/^\s*[\d.\-)]+\s*/, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const rakam = (k: string) => k.replace(/\D/g, "");
const harf = (k: string) => /^[a-z]*/.exec(k)![0];
/** Aynı ürün ailesi: "8700H" ~ "DDL-8700L", "DDL-9000" ~ "DDL-8700L". "230V", "2000rpm", "E-12" aileden değildir. */
const ayniAile = (s: string, k: string) => rakam(s) === rakam(k) || (harf(k).length >= 2 && harf(s) === harf(k));

export interface ModelBolumu {
  /** Modele özel bölümler: model adları kılavuzdaki yazımıyla ve bölümün başladığı sayfa. */
  ozel: { modeller: string[]; sayfa: number }[];
  /** Model adı taşımayan genel bölümün sayfası (varsa). */
  genelSayfa?: number;
}

/** Kullanılan bölüm modele göre ayrılmış bir işi anlatıyor ve soru doğru modeli açıkça seçmiyorsa bütün eş bölümlerin yeri; yoksa null. */
export function modelBolumu(kullanilan: ChunkRecord[], tum: ChunkRecord[], soru: string): ModelBolumu | null {
  // "8700L" yazan da "DDL-8700L" demektir; `modelKodlari` onu ölçü sanıp ("64gb" gibi) atar.
  const soruKodu = [...new Set([...kodu(soru), ...(normalize(soru).match(/\b[a-z]*-?\d{3,}-?[a-z]{0,3}\b/g) ?? []).map((x) => x.replace(/-/g, ""))])];
  const kodlar = (b: string) => modeller(b).flatMap(kodu);
  for (const u of kullanilan) {
    const ad = isAdi(u.sectionTitle);
    if (ad.length < 4) continue;
    // Aynı işin bölümleri, her modelin ilk parçası (sayfa bölümün başıdır).
    const esler = new Map<string, ChunkRecord>();
    for (const c of tum) if (isAdi(c.sectionTitle) === ad && !esler.has(kodlar(c.sectionTitle).join())) esler.set(kodlar(c.sectionTitle).join(), c);
    if (esler.size < 2) continue;
    const benim = kodlar(u.sectionTitle);
    const ozelKod = [...esler.values()].flatMap((c) => kodlar(c.sectionTitle));
    const aile = soruKodu.filter((s) => ozelKod.some((k) => ayniAile(s, k)));
    const soruda = (kod: string) => aile.some((s) => s === kod || (s.length >= 4 && /\p{L}$/u.test(s) && kod.endsWith(s)));
    if (benim.some(soruda)) continue;
    // Soru, ayrı bölümü olmayan bir modeli adıyla söylüyor ve genel bölüm gösterildi: doğru yer. Yalnız "DDL-8700" ise L de olabilir.
    if (benim.length === 0 && aile.length > 0 && aile.every((s) => !ozelKod.some((k) => k.includes(s)))) continue;
    const genel = esler.get("");
    return {
      ozel: [...esler.values()].filter((c) => c !== genel).map((c) => ({ modeller: modeller(c.sectionTitle), sayfa: c.pageStart })),
      ...(genel ? { genelSayfa: genel.pageStart } : {}),
    };
  }
  return null;
}
