// Teklif özeti bağlantısı ve hazır mesaj. Bağlantı yalnızca plaka, dizilim, fire ve ölçü taşır: fiyat, ad, telefon
// taşımaz. Fiyatı özet sayfası stok kaydından okur; bağlantıyı değiştiren fiyatı değiştiremez.
import { hesapla, type Olcu, type Sonuc, VARSAYILAN_FIRE } from "./hesap";
import type { Dizilim, Parca, Plaka, TasDili, TasFirmasi } from "./tip";

export interface TeklifSecimi {
  plaka: string;
  dizilim: Dizilim;
  fire: number;
  olcu: Olcu;
}

type Sorgu = Record<string, string | string[] | undefined>;
const DIZILIMLER: Dizilim[] = ["duz", "ikili", "dortlu"];
export const dizilimMi = (s: unknown): s is Dizilim => DIZILIMLER.includes(s as Dizilim);

export function teklifSorgusu(s: TeklifSecimi): string {
  const q = new URLSearchParams({ plaka: s.plaka, dizilim: s.dizilim, fire: String(s.fire) });
  if ("m2" in s.olcu) q.set("m2", String(s.olcu.m2));
  else q.set("olcu", s.olcu.parcalar.map((p) => `${p.enCm}x${p.boyCm}x${p.adet}`).join("_"));
  return q.toString();
}

/** Adresi çözer; bozuk ya da eksikse null. Sınırları `hesapla` denetler. */
export function teklifCoz(q: Sorgu): TeklifSecimi | null {
  const tek = (k: string) => (typeof q[k] === "string" ? (q[k] as string) : null);
  const plaka = tek("plaka");
  const dizilim = tek("dizilim") ?? "duz";
  if (!plaka || !dizilimMi(dizilim)) return null;
  const fireHam = tek("fire");
  const fire = fireHam === null ? VARSAYILAN_FIRE[dizilim] : /^\d{1,2}(\.\d{1,2})?$/.test(fireHam) ? Number(fireHam) : null;
  if (fire === null) return null;
  const m2 = tek("m2");
  if (m2 !== null) return /^\d{1,6}(\.\d{1,2})?$/.test(m2) ? { plaka, dizilim, fire, olcu: { m2: Number(m2) } } : null;
  const parcalar: Parca[] = [];
  for (const s of (tek("olcu") ?? "").split("_")) {
    const e = /^(\d{1,5}(?:\.\d{1,2})?)x(\d{1,5}(?:\.\d{1,2})?)x(\d{1,5})$/.exec(s);
    if (!e) return null;
    parcalar.push({ enCm: Number(e[1]), boyCm: Number(e[2]), adet: Number(e[3]) });
  }
  return { plaka, dizilim, fire, olcu: { parcalar } };
}

export interface Teklif {
  secim: TeklifSecimi;
  plaka: Plaka;
  sonuc: Sonuc;
  kod: string;
}

export function teklifKur(firma: TasFirmasi, secim: TeklifSecimi | null): Teklif | null {
  const plaka = secim && firma.plakalar.find((p) => p.id === secim.plaka);
  if (!plaka || plaka.arsiv || (secim.dizilim !== "duz" && !plaka.kelebek)) return null;
  const sonuc = hesapla(plaka, secim.olcu, secim.dizilim, secim.fire);
  return sonuc && { secim, plaka, sonuc, kod: ozetKodu(firma, secim, plaka) };
}

/** Telefonda söylenebilir kısa kod. Aynı seçim ve fiyat aynı kodu verir; fiyat değişirse kod da değişir. */
export function ozetKodu(firma: TasFirmasi, secim: TeklifSecimi, plaka: Plaka): string {
  let h = 0x811c9dc5;
  for (const c of `${firma.slug}|${teklifSorgusu(secim)}|${plaka.lot}|${plaka.m2Sent}|${firma.paraBirimi}`) {
    h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  }
  // 0/O ve 1/I karışmasın.
  const harfler = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  let kod = "";
  for (let i = 0; i < 6; i++) {
    kod += harfler[h & 31];
    h = (h >>> 5) | ((h & 31) << 27);
  }
  return kod;
}

const YEREL: Record<TasDili, string> = { tr: "tr-TR", en: "en-GB", ar: "ar-u-nu-latn" };
export const sayi = (n: number, dil: TasDili, enCok = 2) =>
  new Intl.NumberFormat(YEREL[dil], { maximumFractionDigits: enCok }).format(n);
/** Tutar: para birimi kodu yazıyla (EUR), her dilde aynı okunur. */
export const para = (sent: number, birim: string, dil: TasDili) =>
  `${new Intl.NumberFormat(YEREL[dil], { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(sent / 100)} ${birim}`;

/** YYYY-AA-GG → GG.AA.YYYY (her dilde Latin rakam). */
export const tarihYaz = (gun: string) => gun.split("-").reverse().join(".");

/** Teklif isteğinin gidebileceği yerler: yalnızca firmanın tanımladığı kanal. */
export interface Kanallar {
  whatsapp: string | null;
  eposta: string | null;
}
/** Alıcısız bağlantı (kullanıcı kime göndereceğini seçer) yalnızca kurgusal örnek firmada vardır; ekran bunu söyler. */
export function kanallar(f: Pick<TasFirmasi, "ornek" | "whatsapp" | "eposta">, konu: string, metin: string): Kanallar {
  const numara = f.whatsapp?.replace(/\D/g, "") || (f.ornek ? "" : null);
  const adres = f.eposta || (f.ornek ? "" : null);
  return {
    whatsapp: numara === null ? null : `https://wa.me/${numara}?text=${encodeURIComponent(metin)}`,
    eposta: adres === null ? null : `mailto:${adres}?subject=${encodeURIComponent(konu)}&body=${encodeURIComponent(metin)}`,
  };
}
