import { randomBytes } from "node:crypto";

export interface Yetki {
  kullanici: string;
  parola: string;
}

/** Her açılışta yeni, yalnızca bellekte tutulan /admin kimlik bilgisi. */
export function rastgeleYetki(): Yetki {
  return {
    kullanici: randomBytes(32).toString("base64url"),
    parola: randomBytes(32).toString("base64url"),
  };
}

export function yetkiBasligi(y: Yetki): string {
  return "Basic " + Buffer.from(`${y.kullanici}:${y.parola}`, "utf8").toString("base64");
}
