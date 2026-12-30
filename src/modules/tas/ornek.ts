// Kurgusal demo firması. Firma, lot, fiyat ve plakalar uydurmadır; dokular hesapla üretilmiştir (scripts/tas/doku.py).
import type { Plaka, TasFirmasi } from "./tip";

const doku = (ad: string) => ({ buyuk: `/tas/doku/${ad}.webp`, kucuk: `/tas/doku/${ad}-kucuk.webp` });

const plakalar: Plaka[] = [
  { id: "kd-2041", ad: { tr: "Kar Damarı", en: "Snow Vein", ar: "عِرق الثلج" }, tur: "mermer", yuzey: "cilali", lot: "KD-2041", enCm: 300, boyCm: 190, kalinlikMm: 20, stok: 24, m2Sent: 7800, kelebek: true, doku: doku("beyaz") },
  { id: "al-1187", ad: { tr: "Altın Nehir", en: "Golden River", ar: "النهر الذهبي" }, tur: "mermer", yuzey: "cilali", lot: "AL-1187", enCm: 300, boyCm: 190, kalinlikMm: 20, stok: 12, m2Sent: 21500, kelebek: true, doku: doku("altin") },
  { id: "gs-0932", ad: { tr: "Gece Şimşeği", en: "Night Lightning", ar: "برق الليل" }, tur: "mermer", yuzey: "cilali", lot: "GS-0932", enCm: 290, boyCm: 184, kalinlikMm: 20, stok: 16, m2Sent: 14200, kelebek: true, doku: doku("siyah") },
  { id: "bk-0415", ad: { tr: "Bal Oniks", en: "Honey Onyx", ar: "أونيكس عسلي" }, tur: "oniks", yuzey: "cilali", lot: "BK-0415", enCm: 270, boyCm: 171, kalinlikMm: 20, stok: 8, m2Sent: 32000, kelebek: true, doku: doku("oniks") },
  { id: "oz-0778", ad: { tr: "Orman Yeşili", en: "Forest Green", ar: "أخضر الغابة" }, tur: "mermer", yuzey: "cilali", lot: "OZ-0778", enCm: 285, boyCm: 180, kalinlikMm: 20, stok: 10, m2Sent: 18900, kelebek: true, doku: doku("yesil") },
  { id: "kv-1503", ad: { tr: "Kestane Kahve", en: "Chestnut Brown", ar: "بني كستنائي" }, tur: "mermer", yuzey: "cilali", lot: "KV-1503", enCm: 280, boyCm: 177, kalinlikMm: 20, stok: 30, m2Sent: 8600, kelebek: true, doku: doku("kahve") },
  { id: "tr-3320", ad: { tr: "Ova Traverten", en: "Meadow Travertine", ar: "ترافرتين السهول" }, tur: "traverten", yuzey: "dolgulu", lot: "TR-3320", enCm: 300, boyCm: 190, kalinlikMm: 20, stok: 42, m2Sent: 5400, kelebek: true, doku: doku("traverten") },
  { id: "gr-2266", ad: { tr: "Kaya Gri Granit", en: "Rock Grey Granite", ar: "غرانيت رمادي صخري" }, tur: "granit", yuzey: "honlu", lot: "GR-2266", enCm: 310, boyCm: 196, kalinlikMm: 30, stok: 36, m2Sent: 6900, kelebek: false, doku: doku("granit") },
];

export const ORNEK_FIRMA: TasFirmasi = {
  slug: "ornek-tas",
  ad: "Örnek Taş",
  ornek: true,
  paraBirimi: "EUR",
  whatsapp: null,
  eposta: null,
  plakalar,
};

const FIRMALAR = [ORNEK_FIRMA];
export const firmaBul = (slug: string): TasFirmasi | null => FIRMALAR.find((f) => f.slug === slug) ?? null;
export const plakaBul = (f: TasFirmasi, id: string): Plaka | null => f.plakalar.find((p) => p.id === id) ?? null;
