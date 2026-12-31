// Sahip: A. Kayıtların saklama süresi. Silmeyi veritabanı her gece yapar (eski_kayitlari_sil, son tanımı migration 20270110090000);
// süreler orada ve gizlilik metninde de yazar, tests/db/saklama.test.ts üçünü karşılaştırır.
export const SAKLAMA_AY = { olcum: 13, ilgi: 24, talep: 24 } as const;

/** Ölçüm ve sohbet kayıtlarının eksiksiz olduğu ilk gün (YYYY-AA-GG). Öncesi silinmiştir. bugun: İstanbul tarihi. */
export function olcumBasi(bugun: string): string {
  const [y, a] = bugun.split("-").map(Number);
  return new Date(Date.UTC(y, a - 1 - (SAKLAMA_AY.olcum - 1), 1)).toISOString().slice(0, 10);
}
