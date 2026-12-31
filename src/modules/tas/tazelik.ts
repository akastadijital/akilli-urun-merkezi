// Stok ve fiyatın tazeliği: ihracatçının son bildirdiği gün 30 günden eskiyse ya da bilinmiyorsa alıcıya gösterilmez.

/** Alıcı için kural veritabanında uygulanır (tas_guncel, 20270110090000); panel eskiyenleri bununla listeler. */
export const TAZE_GUN = 30;

/** YYYY-AA-GG, Türkiye saatiyle. */
export const bugunTr = (simdi: Date = new Date()) => simdi.toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });

/** Tarihi bilinmeyen bilgi eski sayılır. */
export const guncelMi = (tarih: string | null, bugun: string): tarih is string =>
  tarih !== null && Date.parse(`${bugun}T00:00:00Z`) - Date.parse(`${tarih}T00:00:00Z`) <= TAZE_GUN * 86_400_000;
