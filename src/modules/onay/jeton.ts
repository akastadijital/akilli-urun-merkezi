// Sahip: A. Üretici onay bağlantısı jetonu: 256 bit rastgele, base64url (43 karakter). Veritabanına yalnızca SHA-256
// özeti yazılır; ham jeton yalnızca bağlantıda yaşar ve oluşturulurken bir kez gösterilir.
import { createHash, randomBytes } from "node:crypto";

export const JETON_BICIMI = /^[A-Za-z0-9_-]{43}$/;

export function jetonUret(): { jeton: string; ozet: string } {
  const jeton = randomBytes(32).toString("base64url");
  return { jeton, ozet: jetonOzeti(jeton) };
}

export const jetonOzeti = (jeton: string): string => createHash("sha256").update(jeton, "utf8").digest("hex");

/** Bağlantıdan gelen değer geçerli biçimde mi? (Veritabanına gitmeden elenir.) */
export const jetonGecerliMi = (jeton: unknown): jeton is string => typeof jeton === "string" && JETON_BICIMI.test(jeton);

/** Üreticiye gönderilecek adres: site adresi varsa tam adres, yoksa yol (kopyalamadan önce SITE_URL tanımlanmalı). */
export const onayAdresi = (site: string | null, jeton: string): string => `${site ?? ""}/onay/${jeton}`;
