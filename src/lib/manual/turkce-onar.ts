// PDF'ten çıkan Türkçe metindeki harf bozulmaları (KOBİ kılavuzları: eski Windows yazı tipi, yanlış kodlama, ayrık aksan).
// Bozuk harfli metinde ne uyarı ne arıza kodu tanınır ve denetim bunu söylemezdi. Yalnız kesin eşlemeler onarılır:
//  1. Ayrık aksan ("ş" = s + çengel): tek harfe birleştirilir (NFC).
//  2. Windows-1254 metnin 1252 diye okunması: ý þ ð Ý Þ Ð -> ı ş ğ İ Ş Ğ. Bu harfler tr/en/de metinde geçmez.
//  3. UTF-8 metnin 1252 diye okunması: "Ä±" -> ı, "ÅŸ" -> ş, "Ã¼" -> ü …
// Türkçe harfleri tümden düşmüş metin ("calisirken") onarılmaz: uyarılar yine tanınır, kalite denetimi üreticiye söyler.

const CP1254: Record<string, string> = { ý: "ı", þ: "ş", ð: "ğ", Ý: "İ", Þ: "Ş", Ð: "Ğ" };
const UTF8: [RegExp, string][] = [
  [/Ä±/g, "ı"],
  [/Ä°/g, "İ"],
  [/ÄŸ/g, "ğ"],
  [/Ä\u009e|Äž/g, "Ğ"],
  [/ÅŸ/g, "ş"],
  [/Å\u009e|Åž/g, "Ş"],
  [/Ã¼/g, "ü"],
  [/Ãœ/g, "Ü"],
  [/Ã¶/g, "ö"],
  [/Ã–/g, "Ö"],
  [/Ã§/g, "ç"],
  [/Ã‡/g, "Ç"],
  [/ÃŸ/g, "ß"],
  [/Ã¤/g, "ä"],
];
/** İzlanda harfleri gerçek İzlandaca metinde "á/é/ö/æ" ile birlikte geçer; kılavuz dilleri (tr/en/de) arasında yoktur. */
const CP1254_IZI = /\p{L}[ýþð]|[ýþð]\p{L}|[ÝÞÐ]\p{L}/gu;
const UTF8_IZI = /Ä[±°Ÿž]|Å[Ÿž]|Ã[¼œ¶–§‡Ÿ¤]/g;
/** Tek tük geçen işaret özel ad olabilir; bozuk kodlama metnin her yerindedir. */
const EN_AZ = 3;

export function turkceHarfOnar(sayfalar: string[]): string[] {
  const nfc = sayfalar.map((s) => s.normalize("NFC"));
  const tum = nfc.join("\n");
  const utf8 = (tum.match(UTF8_IZI) ?? []).length >= EN_AZ;
  const cp = (tum.match(CP1254_IZI) ?? []).length >= EN_AZ;
  if (!utf8 && !cp) return nfc;
  return nfc.map((s) => {
    let t = s;
    if (utf8) for (const [re, h] of UTF8) t = t.replace(re, h);
    if (cp) t = t.replace(/[ýþðÝÞÐ]/g, (x) => CP1254[x]);
    return t;
  });
}

/** Metinde hâlâ harf bozukluğu izi var mı: "kodlama" (bozuk harf), "harfsiz" (Türkçe harf hiç yok) ya da null. */
export function turkceHarfKusuru(metin: string, dil: string): "kodlama" | "harfsiz" | null {
  if ((metin.match(CP1254_IZI) ?? []).length >= EN_AZ || (metin.match(UTF8_IZI) ?? []).length >= EN_AZ) return "kodlama";
  if (dil !== "tr") return null;
  const harf = metin.match(/\p{L}/gu)?.length ?? 0;
  // Türkçe metinde ı, ş, ğ harflerinin payı %8 dolayındadır.
  return harf >= 600 && (metin.match(/[ışğİŞĞ]/g)?.length ?? 0) / harf < 0.005 ? "harfsiz" : null;
}
