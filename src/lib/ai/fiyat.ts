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
/**
 * "cost/price" sözcüğü olmadan fiyat soran kalıplar. Bağımsız sınav v0.1.59 (ABI): "how much is a full set of replacement
 * tines for the 5'?" parça listesindeki adetle cevaplandı (uydurma). "how much is/are/for …" yalnızca ardından satın
 * alınan bir şey (yeni, yedek, takım, parça, tane) gelirse fiyattır; "how much oil", "how much is the capacity" değildir.
 * Para birimi, "wie teuer", "pahalı", "kaça" (ama "kaça kadar" değil) de fiyattır.
 */
const FIYAT_KALIP =
  /\bhow much (?:is|are|for|would) (?:(?:a|an|the|my|these|those|this|that|\d+|two|three|four)\s+)?(?:[\w'’-]+\s+){0,4}?(?:new|replacement|spare|set|kit|parts?|pair)\b|\bwie teuer\b|\bteuer\w*|\bpahali\w*|\bkaca\b(?! kadar)|(?:\$|€|£)\s*\d|\b(?:dollars?|bucks|euros?|usd|eur|lira|tl)\b/;
/** Ölçü/ayar sorusu: "how much is the new belt supposed to deflect" fiyat değildir. */
const OLCU_FIILI = /\b(?:supposed|should|deflect\w*|move|moves|turn|turns|tighten\w*|hold|holds|take|takes|weigh\w*|stretch\w*|need|needs)\b/;
const GARANTI = /\b(?:warrant\w*|guarantee\w*|garanti\w*|gewahrleistung\w*)\b/;

export function fiyatSorusu(soru: string): boolean {
  const q = normalize(soru);
  return (FIYAT.test(q) || (FIYAT_KALIP.test(q) && !OLCU_FIILI.test(q))) && !GARANTI.test(q);
}
