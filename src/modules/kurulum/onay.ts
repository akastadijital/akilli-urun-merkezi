// Sahip: B. Sihirbaz adım 7 (onay) ve 8 (QR) saf kuralları: onaylayan metni, onay formu denetimi, QR içeriği.
// Onaylayan metni yalnızca sunucuda hesaplanır (istemcinin gönderdiği tam metne güvenilmez); ad ve unvan
// yalnızca approvals'a (kilavuz_yayinla) yazılır, taslağa kaydedilmez.
import type { AlanHatalari } from "./form";

export const TEST_ONAY_ONEKI = "TEST — üretici onayı değildir";

const EN_COK = 200;
const UZUN = "En çok 200 karakter.";

/** CANLI: "Ad Soyad, Unvan"; diğer ortamlar (TEST, GELİŞTİRME): "TEST — üretici onayı değildir: Ad Soyad, Unvan". */
export function onaylayanMetni(ortam: "TEST" | "CANLI" | "GELİŞTİRME", ad: string, unvan: string): string {
  const kisi = `${ad.trim()}, ${unvan.trim()}`;
  return ortam === "CANLI" ? kisi : `${TEST_ONAY_ONEKI}: ${kisi}`;
}

export function onayDenetle(ad: string, unvan: string): AlanHatalari {
  const h: AlanHatalari = {};
  if (!ad.trim()) h.ad = "Onaylayanın adı gerekli.";
  else if (ad.trim().length > EN_COK) h.ad = UZUN;
  if (!unvan.trim()) h.unvan = "Unvan gerekli.";
  else if (unvan.trim().length > EN_COK) h.unvan = UZUN;
  return h;
}

/** QR'ın taşıdığı adres: site adresi varsa tam adres, yoksa ürün sayfasının kalıcı yolu (etikette test uyarısı). */
export function qrMetni(site: string | null, urunSlug: string): string {
  return `${site ?? ""}/p/${urunSlug}`;
}
