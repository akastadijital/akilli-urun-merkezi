// Sahip: B. Fiyat sorusu: kılavuz fiyat vermez; soru aranmaz, LLM'e gitmez, servise aktarılır.
import { normalize } from "./text";

/**
 * Fiyat/ücret sorusu (tr/en/de). Kılavuzda makine fiyatı yoktur; "Replacement part prices available on request" gibi bir
 * cümle soruyu cevaplamaz. Canlı ölçüm t4b (3M): "what does a new one of these cost these days" sorusuna LLM yedek parça
 * fiyatı cümlesiyle cevap verdi. Depodaki test setlerinde fiyat soran 19 sorunun hepsi servise aktarma bekler.
 * Garanti sorusu ("does the warranty cover the cost of parts") kılavuzda cevaplanabilir: kural uygulanmaz.
 */
const FIYAT =
  /\b(?:cost|costs|costing|price|prices|pricing|priced|kostet|kosten|preis\w*|fiyat\w*|ucret\w*|maliyet\w*)\b|\bkac para\b|\bne kadar tutar\w*/;
const GARANTI = /\b(?:warrant\w*|guarantee\w*|garanti\w*|gewahrleistung\w*)\b/;

export function fiyatSorusu(soru: string): boolean {
  const q = normalize(soru);
  return FIYAT.test(q) && !GARANTI.test(q);
}
