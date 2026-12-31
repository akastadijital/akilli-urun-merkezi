// Stok ve fiyatın tazeliği: ihracatçının son bildirdiği gün 30 günden eskiyse ya da bilinmiyorsa alıcıya gösterilmez.
import type { Plaka } from "./tip";

export const TAZE_GUN = 30;

/** YYYY-AA-GG, Türkiye saatiyle. */
export const bugunTr = (simdi: Date = new Date()) => simdi.toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });

/** Tarihi bilinmeyen bilgi eski sayılır. */
export const guncelMi = (tarih: string | null, bugun: string): tarih is string =>
  tarih !== null && Date.parse(`${bugun}T00:00:00Z`) - Date.parse(`${tarih}T00:00:00Z`) <= TAZE_GUN * 86_400_000;

/** Eski stok sayısı ve fiyat burada düşer: hesap, teklif, mesaj ve tarayıcıya giden veri bunları hiç görmez. */
export function tazele(p: Plaka, stokTarihi: string | null, fiyatTarihi: string | null, bugun: string): Plaka {
  return {
    ...p,
    ...(guncelMi(stokTarihi, bugun) ? { stokTarihi } : { stok: null }),
    ...(p.m2Sent === null ? {} : guncelMi(fiyatTarihi, bugun) ? { fiyatTarihi } : { m2Sent: null, fiyatEski: true as const }),
  };
}
