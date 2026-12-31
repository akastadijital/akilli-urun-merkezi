// Sahip: A. Kaç etiket basılacak: plaka kaydı başına adet (varsayılan stok). Aynı lotun etiketleri aynı kalıcı QR'ı taşır.
export const AZAMI_ETIKET = 200;
export const SAYFADA = 8;

/** Adresteki `a_<plaka>` değeri; yoksa ya da bozuksa stok. Sınırın üstü sınıra iner. */
export function etiketAdedi(q: Record<string, string | string[] | undefined>, kod: string, stok: number): number {
  const v = q[`a_${kod}`];
  return Math.min(AZAMI_ETIKET, typeof v === "string" && /^\d{1,6}$/.test(v) ? Number(v) : stok);
}
