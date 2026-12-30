// Adres kurma. Yalnızca sunucuda çağrılır.
import type { TasDili } from "./tip";

export const TANITIM_YOLU = "/dogal-tas";
export const firmaYolu = (firma: string) => `/tas/${firma}`;
/** QR'ın ve paylaşımın adresi; yayına çıkan plaka için değişmez. */
export const plakaYolu = (firma: string, plaka: string) => `/tas/${firma}/${plaka}`;
export const teklifYolu = (firma: string) => `/tas/${firma}/teklif`;

/** Yola sorgu ekler; dil yalnızca kullanıcı elle seçtiyse taşınır (yoksa karşı telefonun kendi dili geçerli olsun). */
export function yol(taban: string, dil: TasDili | null, sorgu = ""): string {
  const q = new URLSearchParams(sorgu);
  if (dil) q.set("dil", dil);
  const s = q.toString();
  return s ? `${taban}?${s}` : taban;
}

export function kokAdres(h: Headers): string {
  const site = process.env.SITE_URL?.replace(/\/+$/, "");
  if (site) return site;
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const yerel = /^(localhost|127\.|192\.168\.|10\.)/.test(host);
  return `${h.get("x-forwarded-proto") ?? (yerel ? "http" : "https")}://${host}`;
}
