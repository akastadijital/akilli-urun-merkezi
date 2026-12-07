// Sahip: B. Kalıcı adres (slug) önerisi ve denetimi: /c/<firma>, /p/<ürün>.
export const SLUG_KALIBI = /^[a-z0-9][a-z0-9-]{0,79}$/;

const HARFLER: Record<string, string> = {
  ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", â: "a", î: "i", û: "u",
};
const EK_SOZCUKLER = new Set(["a.ş.", "a.ş", "aş", "ltd.", "ltd", "şti.", "şti", "san.", "san", "tic.", "tic", "ve"]);

export function slugOner(ad: string): string {
  const kucuk = ad.replace(/İ/g, "i").replace(/I/g, "ı").toLowerCase();
  const eksiz = kucuk
    .split(/\s+/)
    .filter((k) => !EK_SOZCUKLER.has(k))
    .join(" ");
  return eksiz
    .replace(/[çğıöşüâîû]/g, (h) => HARFLER[h] ?? h)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

export function adresDenetle(slug: string, dolu: Set<string>): string | null {
  if (!SLUG_KALIBI.test(slug))
    return "Adres yalnızca küçük harf, rakam ve tire içerebilir (en çok 80 karakter, harf ya da rakamla başlar).";
  if (dolu.has(slug)) return "Bu adres kullanılıyor";
  return null;
}
