// Sahip: A. Tarayıcı oturum kimliği (ölçüm ve sohbet ortak; kişiye bağlanamaz, sekme kapanınca silinir).
// crypto.randomUUID yalnızca güvenli bağlamda (HTTPS, localhost) vardır: telefonla yerel ağdan http://192.168… adresine
// bağlanınca yoktur. Yedek: crypto.getRandomValues (her bağlamda var). Biçim validate.ts SESSION'a uyar.

const ANAHTAR = "aum_sid";

/** Rastgele kimlik: UUID ya da 32 hex karakter. */
export function rastgeleKimlik(c: Pick<Crypto, "getRandomValues"> & { randomUUID?: () => string } = globalThis.crypto): string {
  if (typeof c.randomUUID === "function") return c.randomUUID();
  const b = c.getRandomValues(new Uint8Array(16));
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

/** Sekme boyunca aynı kimlik; sessionStorage kapalıysa (gizli mod vb.) her çağrıda yeni rastgele kimlik. */
export function oturumKimligi(depo: Pick<Storage, "getItem" | "setItem"> | null = depoAl()): string {
  try {
    if (!depo) return rastgeleKimlik();
    let id = depo.getItem(ANAHTAR);
    if (!id) {
      id = rastgeleKimlik();
      depo.setItem(ANAHTAR, id);
    }
    return id;
  } catch {
    return rastgeleKimlik();
  }
}

function depoAl(): Storage | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}
