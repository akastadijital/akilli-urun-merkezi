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
 * Soruda başka ürünün kodu varsa onu döndürür (yoksa undefined): kod kılavuzda hiç geçmiyor ya da yalnızca karşılaştırma
 * bağlamında geçiyor. `metin` verilmezse yalnızca ilk koşul denetlenir.
 */
export function yabanciModelKodu(soru: string, kilavuzKodMetni: string, metin?: string): string | undefined {
  return modelKodlari(soru).find((k) => !kilavuzKodMetni.includes(k) || (metin !== undefined && yalnizKarsilastirmada(k, metin)));
}
