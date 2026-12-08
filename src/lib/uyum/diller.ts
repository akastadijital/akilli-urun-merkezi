// Sahip: A. Hedef pazar dilleri: girdi ayrıştırma ve okunur ad. DB kısıtıyla aynı kural (products_target_locales_bicim):
// ISO 639-1 iki küçük harf, en çok 30, tekrarsız.
export const HEDEF_DIL_SINIRI = 30;

export type DilAyristirma = { tamam: true; diller: string[] } | { tamam: false; neden: string };

/** "tr, de; FR  en" -> ["tr","de","fr","en"]. Boş girdi = boş liste (bilinmiyor). */
export function hedefDilleriAyristir(girdi: string): DilAyristirma {
  const parcalar = girdi
    .split(/[\s,;/]+/)
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  const gecersiz = parcalar.filter((p) => !/^[a-z]{2}$/.test(p));
  if (gecersiz.length > 0) {
    return { tamam: false, neden: `Geçersiz dil kodu: ${gecersiz.slice(0, 5).join(", ")}. İki harfli ISO kodu yazın (tr, en, de, fr…).` };
  }
  const diller = [...new Set(parcalar)];
  if (diller.length > HEDEF_DIL_SINIRI) return { tamam: false, neden: `En çok ${HEDEF_DIL_SINIRI} dil.` };
  return { tamam: true, diller };
}

const adlar = (() => {
  try {
    return new Intl.DisplayNames(["tr"], { type: "language" });
  } catch {
    return null;
  }
})();

/** "fr" -> "Fransızca"; bilinmeyen kod olduğu gibi. */
export function dilAdi(kod: string): string {
  try {
    const ad = adlar?.of(kod);
    return ad && ad.toLowerCase() !== kod ? ad.charAt(0).toLocaleUpperCase("tr") + ad.slice(1) : kod;
  } catch {
    return kod;
  }
}
