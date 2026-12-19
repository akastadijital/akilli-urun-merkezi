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
 * tines for the 5'?" parça listesindeki adetle cevaplandı (uydurma). "how much is/are/for …" yalnızca satın alınan şeyle
 * fiyattır: yedek/takım/kit ("replacement", "spare", "kit", "pair", "set of") ya da "a new …"/"new …" hemen fiilden sonra.
 * "how much is the pressure set to", "how much is the new belt tension", "how much oil" fiyat değildir (güvenlik denetimi
 * 2026-12-19). Türkçe "kaça" yalnız fiyat bağlamında ("kaça?", "kaça alırım", "kaça satılıyor"); "kaça ayarlanır" ayardır.
 * Para birimi, "wie teuer", "pahalı", "quote" da fiyattır.
 */
const FIYAT_KALIP =
  /\bhow much (?:is|are|for|would) (?:(?:a|an|one|two|three|\d+)\s+)?(?:[\w'’-]+\s+){0,3}?(?:replacement|spare|kit|kits|pair|set of)\b|\bhow much (?:is|are|for|would) (?:a |an )?new\b|\bwie teuer\b|\bteuer\w*|\bpahali\w*|\bkaca\s*\??\s*$|\bkaca (?:al|sat|mal|ver|gel)\w*|\b(?:a|price) quote\b|(?:\$|€|£)\s*\d|\b(?:dollars?|bucks|euros?|usd|eur|lira|tl)\b/;
/** Ölçü/ayar sorusu: "how much is a new belt supposed to deflect" fiyat değildir. "need/should" yok: "… I need two" fiyattır. */
const OLCU_FIILI = /\b(?:supposed|deflect\w*|tension|torque|gap|clearance|capacity|tighten\w*|stretch\w*|weigh\w*)\b/;
const GARANTI = /\b(?:warrant\w*|guarantee\w*|garanti\w*|gewahrleistung\w*)\b/;

export function fiyatSorusu(soru: string): boolean {
  const q = normalize(soru);
  return (FIYAT.test(q) || (FIYAT_KALIP.test(q) && !OLCU_FIILI.test(q))) && !GARANTI.test(q);
}
