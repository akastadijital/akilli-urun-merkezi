// Stok kaydını okur (stone_companies, stone_slabs). Kendi istemcisi: showroom ayrı depoya taşınabilir kalsın.
// Herkese açık anahtarla okur; neyin görüneceğine veritabanı kuralı (RLS) karar verir. Örnek firma dosyadan gelir.
import { createClient } from "@supabase/supabase-js";
import { cache } from "react";
import { ORNEK_FIRMA } from "./ornek";
import { bugunTr, tazele } from "./tazelik";
import type { CokDilli, Plaka, TasFirmasi } from "./tip";

export interface PlakaSatiri {
  code: string;
  name_tr: string;
  name_en: string | null;
  name_ar: string | null;
  kind: Plaka["tur"];
  finish: Plaka["yuzey"];
  lot: string;
  width_cm: number;
  height_cm: number;
  thickness_mm: number;
  stock: number;
  m2_cents: number | null;
  bookmatch: boolean;
  photo_url: string | null;
  photo_small_url: string | null;
  status: "draft" | "published" | "archived";
  /** İhracatçının bilgiyi verdiği gün. Yok: tarih bilinmiyor ya da 20270110090000 uygulanmamış; ikisi de eski sayılır. */
  price_verified_on?: string | null;
  stock_verified_on?: string | null;
}
export interface FirmaSatiri {
  slug: string;
  name: string;
  currency: TasFirmasi["paraBirimi"];
  whatsapp: string | null;
  email: string | null;
  stone_slabs: PlakaSatiri[];
}
export const PLAKA_SUTUNLARI =
  "code, name_tr, name_en, name_ar, kind, finish, lot, width_cm, height_cm, thickness_mm, stock, m2_cents, bookmatch, photo_url, photo_small_url, status";

export const TARIH_SUTUNLARI = "price_verified_on, stock_verified_on";

/** Çevirisi girilmemiş ad: İngilizce yoksa Türkçesi, Arapça yoksa İngilizcesi. */
const adlar = (p: PlakaSatiri): CokDilli => ({ tr: p.name_tr, en: p.name_en ?? p.name_tr, ar: p.name_ar ?? p.name_en ?? p.name_tr });

/** Eski ya da tarihi bilinmeyen stok sayısı ve fiyat burada düşer; alıcının tarayıcısına hiç gitmez. */
export const plakaCevir = (p: PlakaSatiri, bugun: string = bugunTr()): Plaka =>
  tazele(duzCevir(p), p.stock_verified_on ?? null, p.price_verified_on ?? null, bugun);
const duzCevir = (p: PlakaSatiri): Plaka => ({
  id: p.code,
  ad: adlar(p),
  tur: p.kind,
  yuzey: p.finish,
  lot: p.lot,
  enCm: Number(p.width_cm),
  boyCm: Number(p.height_cm),
  kalinlikMm: Number(p.thickness_mm),
  stok: p.stock,
  m2Sent: p.m2_cents,
  kelebek: p.bookmatch,
  doku: { buyuk: p.photo_url ?? "", kucuk: p.photo_small_url ?? "" },
  ...(p.status === "archived" ? { arsiv: true as const } : {}),
});
export const firmaCevir = (f: FirmaSatiri, bugun?: string): TasFirmasi => ({
  slug: f.slug,
  ad: f.name,
  ornek: false,
  paraBirimi: f.currency,
  whatsapp: f.whatsapp,
  eposta: f.email,
  plakalar: f.stone_slabs.map((p) => plakaCevir(p, bugun)),
});

const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;

/** Hata "yok" sayılmaz: veritabanına ulaşılamıyorsa atar, sayfa "tekrar dene" gösterir. */
async function oku(slug: string, suzgec: { sutun: "status" | "code"; deger: string }): Promise<TasFirmasi | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anahtar = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anahtar || !SLUG.test(slug)) return null;
  const sb = createClient(url, anahtar, { auth: { persistSession: false }, db: { timeout: 10_000 } });
  const sor = (sutunlar: string) =>
    sb
      .from("stone_companies")
      .select(`slug, name, currency, whatsapp, email, stone_slabs(${sutunlar})`)
      .eq("slug", slug)
      .eq(`stone_slabs.${suzgec.sutun}`, suzgec.deger)
      .order("created_at", { referencedTable: "stone_slabs", ascending: false })
      .maybeSingle<FirmaSatiri>();
  let r = await sor(`${PLAKA_SUTUNLARI}, ${TARIH_SUTUNLARI}`);
  // Doğrulama tarihi henüz kurulmamış ortam: sayfa açılır, tarih bilinmediği için stok ve fiyat "sorun" yazar.
  if (r.error?.code === "42703") r = await sor(PLAKA_SUTUNLARI);
  if (r.error) {
    // Tablo henüz kurulmamış ortam: firma yok demektir.
    if (r.error.code === "PGRST205" || r.error.code === "42P01") return null;
    throw new Error(`Taş stoku okunamadı: ${r.error.message}`);
  }
  return r.data && firmaCevir(r.data);
}

/** Firma ve stoktaki bütün plakaları. */
export const firmaOku = cache(async (slug: string): Promise<TasFirmasi | null> =>
  slug === ORNEK_FIRMA.slug ? ORNEK_FIRMA : oku(slug, { sutun: "status", deger: "published" }),
);
/** Firma ve yalnızca istenen plaka (arşivdeyse `arsiv` ile). Plaka yoksa null. */
export const plakaOku = cache(async (slug: string, kod: string): Promise<TasFirmasi | null> => {
  if (!SLUG.test(kod)) return null;
  const f = slug === ORNEK_FIRMA.slug ? { ...ORNEK_FIRMA, plakalar: ORNEK_FIRMA.plakalar.filter((p) => p.id === kod) } : await oku(slug, { sutun: "code", deger: kod });
  return f?.plakalar.length ? f : null;
});
