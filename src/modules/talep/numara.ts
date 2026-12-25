// Sahip: A. Talep numarası ("T-7K3M9Q"): tarayıcıda üretilir, kullanıcının göndereceği mesaja yazılır; ağ kesik olsa da mesaj numaralıdır.
import type { SayfaDili } from "@/lib/types";

/** Karışan harf ve rakam yok (0/O, 1/I). 32 karakter: 32^6 ≈ 1 milyar. */
const HARFLER = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export const TALEP_NO = /^T-[2-9A-HJ-NP-Z]{6}$/;

export const TALEP_TURLERI = ["servis", "parca", "basili"] as const;
export type TalepTuru = (typeof TALEP_TURLERI)[number];

export function talepNo(c: Pick<Crypto, "getRandomValues"> = globalThis.crypto): string {
  return `T-${Array.from(c.getRandomValues(new Uint8Array(6)), (b) => HARFLER[b % 32]).join("")}`;
}

export const TALEP_ETIKETI: Record<SayfaDili, string> = {
  tr: "Talep no",
  en: "Request no.",
  de: "Anfrage-Nr.",
  fr: "N° de demande",
  it: "N. richiesta",
  es: "N.º de solicitud",
  ar: "رقم الطلب",
};

/** Numarayı WhatsApp ya da e-posta bağlantısının mesajına ekler. Tanınmayan bağlantı değişmeden döner. */
export function numaraEkle(href: string, satir: string): string {
  if (href.startsWith("mailto:")) {
    const [adres, sorgu = ""] = href.split("?", 2);
    const alanlar = sorgu ? sorgu.split("&") : [];
    const i = alanlar.findIndex((x) => x.startsWith("body="));
    if (i >= 0) alanlar[i] = `${alanlar[i]}${encodeURIComponent(`\r\n${satir}`)}`;
    else alanlar.push(`body=${encodeURIComponent(satir)}`);
    return `${adres}?${alanlar.join("&")}`;
  }
  try {
    const u = new URL(href);
    if (u.protocol !== "https:" || u.hostname !== "wa.me") return href;
    const metin = u.searchParams.get("text") ?? "";
    return `${u.origin}${u.pathname}?text=${encodeURIComponent(metin ? `${metin}\n${satir}` : satir)}`;
  } catch {
    return href;
  }
}

/** Kullanıcının yazdığı metindeki arıza koduna benzeyen sözcükler ("E-12", "e 12", "E071"). Metnin kendisi hiçbir yere gitmez. */
export const kodAdaylari = (metinler: string[]): string[] =>
  [...new Set(metinler.flatMap((m) => m.match(/(?<![\p{L}\p{N}])[A-Za-z]{1,3}[- ]?\d{1,4}(?![\p{L}\p{N}])/gu) ?? []))].slice(-10);
