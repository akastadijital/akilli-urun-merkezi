// Sahip: A. Soruda kılavuzda geçmeyen model/ürün kodu var mı (saf fonksiyon).
// Canlı bağımsız sınav v0.1.58 (2026-12-17): "i also got an MK3S, what nozzle temp should i use for petg on that one" sorusuna
// Prusa MINI kılavuzundan "240 °C" cevabı verildi: MK3S başka bir yazıcı, değeri bu kılavuzda yok. İstemdeki model kuralı LLM'e
// güvenir; bu kapı sunucuda kesindir: soruda harf ve rakam taşıyan bir kod (MK3S, R4514, DDL-9000C, 800a3) varsa ve kod
// kılavuzun hiçbir yerinde (başlık + metin, tire/boşluk/nokta yok sayılarak) geçmiyorsa soru başka bir ürünü soruyordur:
// aranmaz, LLM'e gitmez, servise aktarılır. Kılavuzda geçen kod (AS-7, 8700L, MG22, E-12, M8) engellenmez.
import { normalize } from "./text";

// Rakamlı ölçü/birim ("250ft", "100scfm", "0.6mm", "3hp", "45°") ve sıra sayısı ("1st", "2nd") kod değildir.
const BIRIM =
  /^\d+(?:[.,/]\d+)*(?:mm|cm|m|km|in|inch|ft|hp|ps|psi|bar|kpa|mpa|v|vac|vdc|a|ma|w|kw|hz|rpm|spm|scfm|cfm|kg|g|lb|lbs|l|ml|gal|qt|oz|s|sec|min|h|hr|hrs|c|f|nm|x|st|nd|rd|th|ste|te|er|e|x\d+)$/;
const SAYFA = /^(?:p|s|pp)\d+$/;
const TEKNIK =
  /^(?:\d+-(?:phase|pin|wire|pole|way|speed|stroke|ply|layer|step|hole|point|faz|polig|adrig)|\d+v(?:\/\d+v)+|\d+w-\d+|m\d+x[\d.]+)$/;

/** Soru metnindeki model kodu adayları (normalize edilmiş, ayırıcısız: "ddl-9000c" → "ddl9000c"). */
export function modelKodlari(soru: string): string[] {
  const out = new Set<string>();
  for (const ham of normalize(soru).match(/[a-z0-9][a-z0-9\-/.]*[a-z0-9]/g) ?? []) {
    const k = ham.replace(/[-/.]/g, "");
    if (k.length < 3 || !/[a-z]/.test(k) || !/\d/.test(k)) continue;
    if (BIRIM.test(ham.replace(/-/g, "")) || BIRIM.test(k) || SAYFA.test(k)) continue;
    // Rakamla başlayıp yalnızca kısa harf ekiyle biten sözcük ölçü ya da Türkçe ektir ("64gb", "2.85lik", "40lık"): kod değil.
    if (/^\d+(?:[.,]\d+)?[a-z]{1,4}$/.test(ham)) continue;
    // Tireli/eğik çizgili teknik terim (güvenlik incelemesi 2026-12-17): "3-phase", "4-pin", "2-wire", "110v/220v", yağ sınıfı
    // "5w-30", "80w-90", vida dişi "m8x1.25" kod değildir.
    if (TEKNIK.test(ham)) continue;
    out.add(k);
  }
  return [...out];
}

/** Kılavuz metninin ayırıcısız biçimi (kod araması için). */
export const kodMetni = (parcalar: { sectionTitle: string; content: string }[]): string =>
  normalize(parcalar.map((c) => `${c.sectionTitle} ${c.content}`).join(" ")).replace(/[\s\-/.]+/g, "");

/**
 * Karşılaştırma ipucu: kod kılavuzda yalnızca başka bir ürünle karşılaştırırken geçer (MINI kılavuzu: "as opposed to 3D printers
 * like MK2 or MK3S", "compared to the Original Prusa i3 MK3S"). Kodun her geçişinden önceki 80 karakterde bu ipuçlarından biri
 * varsa kod bu ürünün değildir.
 */
const KARSILASTIRMA =
  /\b(as opposed to|compared (?:to|with)|in comparison|unlike|other than|im gegensatz|verglichen mit|anders als|kiyasla|aksine|farkli olarak)\b/;

/** Kodun kılavuzdaki geçişleri (ayırıcılar yok sayılarak) yalnızca karşılaştırma bağlamında mı. */
function yalnizKarsilastirmada(kod: string, kilavuzMetni: string): boolean {
  const re = new RegExp(kod.split("").map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[\\s\\-/.]*"), "g");
  let gecis = 0;
  for (const m of kilavuzMetni.matchAll(re)) {
    gecis++;
    if (!KARSILASTIRMA.test(kilavuzMetni.slice(Math.max(0, m.index - 80), m.index))) return false;
  }
  return gecis > 0;
}

/** Kılavuzun normalize edilmiş metni (karşılaştırma bağlamı için; ayırıcılar korunur). */
export const kilavuzMetni = (parcalar: { sectionTitle: string; content: string }[]): string =>
  normalize(parcalar.map((c) => `${c.sectionTitle} ${c.content}`).join(" \n "));

/**
 * Güç değeri ("250 hp", "7.5HP", "250 horsepower", "15 kW", "250 PS", "250 Pferdestärken", "250 beygirlik", "250 bg"; aralıkta ve
 * sıralamada iki uç: "5-10 Hp", "5 and 10 hp"). İki aile: kW ve beygir gücü (hp, PS, CV, pk, beygir: aralarındaki fark ~%1,4).
 */
const GUC =
  /(\d+(?:[.,]\d+)?)(?:\s*(?:-|–|\/|to|bis|ile|and|und|ve|or|oder|veya)\s*(\d+(?:[.,]\d+)?))?\s*-?\s*(kw|hp|horse\s?-?power\w*|ps|cv|pk|pferdest\w*|beygir\w*|bg)\b/g;
const gucSayisi = (s: string) => String(Number(s.replace(",", ".")));
type GucAilesi = "kw" | "hp";
function gucDegerleri(normalMetin: string): Map<GucAilesi, Set<string>> {
  const out = new Map<GucAilesi, Set<string>>([
    ["kw", new Set()],
    ["hp", new Set()],
  ]);
  for (const m of normalMetin.matchAll(GUC)) {
    const aile = out.get(m[3] === "kw" ? "kw" : "hp")!;
    aile.add(gucSayisi(m[1]));
    if (m[2]) aile.add(gucSayisi(m[2]));
  }
  return out;
}

/**
 * Çok modelli kılavuzda model güç değeriyle anılır ("the 150hp unit"); kılavuzda olmayan güç değeri başka bir modeli sorar.
 * Canlı ölçüm v0.1.70 ve v0.1.71: EMAX kılavuzunda (7.5–200 HP) olmayan "250 hp model" sorulunca LLM 25 HP satırını anlattı.
 * Ölçü sayılan güç (`modelKodlari` "3hp"i kod saymaz) yalnızca kılavuz aynı ailede en az 3 farklı değer taşıyorsa model adıdır:
 * tek modelli kılavuzda "2 hp jeneratör" gibi sorular engellenmez. Soru başka ailedeyse (HP kılavuzunda "11 kW") denetlenmez:
 * çeviri yaklaşık, şüphede engelleme yok (güvenlik denetçisi 2026-12-21, G2). Bilinen sınır: güç değerleri sıralayan çok
 * modelli bir kılavuzda uyumluluk sorusu ("my tractor is 45 hp") da servise aktarılır; birimsiz "the 250 model" denetlenmez.
 * `metin`: `kilavuzMetni`. Kılavuzda olmayan ilk değeri döndürür.
 */
export function yabanciGucDegeri(soru: string, metin: string): string | undefined {
  const kilavuz = gucDegerleri(metin);
  for (const [aile, degerler] of gucDegerleri(normalize(soru))) {
    const k = kilavuz.get(aile)!;
    if (k.size < 3) continue;
    const yok = [...degerler].find((v) => !k.has(v));
    if (yok) return yok;
  }
  return undefined;
}

/**
 * Soruda başka ürünün kodu varsa onu döndürür (yoksa undefined): kod kılavuzda hiç geçmiyor ya da yalnızca karşılaştırma
 * bağlamında geçiyor. `metin` verilmezse yalnızca ilk koşul denetlenir.
 */
export function yabanciModelKodu(soru: string, kilavuzKodMetni: string, metin?: string): string | undefined {
  return modelKodlari(soru).find((k) => !kilavuzKodMetni.includes(k) || (metin !== undefined && yalnizKarsilastirmada(k, metin)));
}

/**
 * Konuşmada başka ürün: soru kendi model kodunu ya da güç değerini taşıyorsa yalnız soru denetlenir ("what does E-12 mean"
 * önceki turdaki bilinmeyen koddan etkilenmez). Taşımıyorsa son iki kullanıcı turu da: takip sorusu ("how much oil does it
 * take?") önceki turdaki modeli sorar ve LLM o turu bağlam olarak görür (güvenlik denetçisi 2026-12-21, G3).
 */
export function konusmadaYabanciModel(soru: string, oncekiKullanici: string[], kilavuzKodMetni: string, metin: string): string | undefined {
  const tek = (t: string) => yabanciModelKodu(t, kilavuzKodMetni, metin) ?? yabanciGucDegeri(t, metin);
  const y = tek(soru);
  if (y !== undefined) return y;
  const norm = normalize(soru);
  const kendiVar = modelKodlari(soru).length > 0 || [...gucDegerleri(norm).values()].some((d) => d.size > 0);
  if (kendiVar) return undefined;
  for (const t of oncekiKullanici.slice(-2)) {
    const o = tek(t);
    if (o !== undefined) return o;
  }
  return undefined;
}
