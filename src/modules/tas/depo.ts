// Stok kaydını okur (stone_companies, stone_slabs). Kendi istemcisi: showroom ayrı depoya taşınabilir kalsın.
// Herkese açık anahtarla okur; neyin görüneceğine veritabanı kuralı (RLS) karar verir. Stok sayısı ve fiyat ayrıdır: güncel olanı
// tas_guncel fonksiyonu verir, yalnız sunucudaki servis anahtarıyla çağrılır. Örnek firma dosyadan gelir.
import { createClient } from "@supabase/supabase-js";
import { cache } from "react";
import { ORNEK_FIRMA } from "./ornek";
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
  bookmatch: boolean;
  photo_url: string | null;
  photo_small_url: string | null;
  status: "draft" | "published" | "archived";
}
/** Panelin okuduğu satır (servis anahtarı). */
export interface PanelSatiri extends PlakaSatiri {
  stock: number;
  m2_cents: number | null;
  /** İhracatçının bilgiyi verdiği gün. Yok: tarih bilinmiyor ya da 20270110090000 uygulanmamış; ikisi de eski sayılır. */
  price_verified_on?: string | null;
  stock_verified_on?: string | null;
}
/** tas_guncel satırı: eski ya da tarihi bilinmeyen değer null gelir. */
export interface GuncelDeger {
  code: string;
  stock: number | null;
  stock_verified_on: string | null;
  m2_cents: number | null;
  price_verified_on: string | null;
  price_stale: boolean;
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
  "code, name_tr, name_en, name_ar, kind, finish, lot, width_cm, height_cm, thickness_mm, bookmatch, photo_url, photo_small_url, status";

export const PANEL_SUTUNLARI = `${PLAKA_SUTUNLARI}, stock, m2_cents`;
export const TARIH_SUTUNLARI = "price_verified_on, stock_verified_on";

/** Çevirisi girilmemiş ad: İngilizce yoksa Türkçesi, Arapça yoksa İngilizcesi. */
const adlar = (p: PlakaSatiri): CokDilli => ({ tr: p.name_tr, en: p.name_en ?? p.name_tr, ar: p.name_ar ?? p.name_en ?? p.name_tr });

/** `g` yoksa stok ve fiyat "sorun" yazar. */
export const plakaCevir = (p: PlakaSatiri, g?: GuncelDeger): Plaka => ({
  id: p.code,
  ad: adlar(p),
  tur: p.kind,
  yuzey: p.finish,
  lot: p.lot,
  enCm: Number(p.width_cm),
  boyCm: Number(p.height_cm),
  kalinlikMm: Number(p.thickness_mm),
  stok: g?.stock ?? null,
  ...(g?.stock_verified_on ? { stokTarihi: g.stock_verified_on } : {}),
  m2Sent: g?.m2_cents ?? null,
  ...(g?.price_verified_on ? { fiyatTarihi: g.price_verified_on } : {}),
  ...(g?.price_stale ? { fiyatEski: true as const } : {}),
  kelebek: p.bookmatch,
  doku: { buyuk: p.photo_url ?? "", kucuk: p.photo_small_url ?? "" },
  ...(p.status === "archived" ? { arsiv: true as const } : {}),
});
export const firmaCevir = (f: FirmaSatiri, guncel: GuncelDeger[] = []): TasFirmasi => ({
  slug: f.slug,
  ad: f.name,
  ornek: false,
  paraBirimi: f.currency,
  whatsapp: f.whatsapp,
  eposta: f.email,
  plakalar: f.stone_slabs.map((p) => plakaCevir(p, guncel.find((g) => g.code === p.code))),
});

const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;

/** Güncel stok ve fiyat. Servis anahtarı ya da fonksiyon (20270110090000) yoksa boş: sayfa "sorun" yazar. */
async function guncelOku(url: string, slug: string, kod: string | null): Promise<GuncelDeger[]> {
  const servis = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!servis) return [];
  const r = await createClient(url, servis, { auth: { persistSession: false }, db: { timeout: 10_000 } })
    .rpc("tas_guncel", { p_firma: slug, p_kod: kod })
    .returns<GuncelDeger[]>();
  if (!r.error) return r.data as GuncelDeger[];
  if (["PGRST202", "42883"].includes(r.error.code)) return [];
  throw new Error(`Taş stoku okunamadı: ${r.error.message}`);
}

/** Hata "yok" sayılmaz: veritabanına ulaşılamıyorsa atar, sayfa "tekrar dene" gösterir. */
async function oku(slug: string, suzgec: { sutun: "status" | "code"; deger: string }): Promise<TasFirmasi | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anahtar = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anahtar || !SLUG.test(slug)) return null;
  const sb = createClient(url, anahtar, { auth: { persistSession: false }, db: { timeout: 10_000 } });
  const [r, guncel] = await Promise.all([
    sb
      .from("stone_companies")
      .select(`slug, name, currency, whatsapp, email, stone_slabs(${PLAKA_SUTUNLARI})`)
      .eq("slug", slug)
      .eq(`stone_slabs.${suzgec.sutun}`, suzgec.deger)
      .order("created_at", { referencedTable: "stone_slabs", ascending: false })
      .maybeSingle<FirmaSatiri>(),
    guncelOku(url, slug, suzgec.sutun === "code" ? suzgec.deger : null),
  ]);
  if (r.error) {
    // Tablo henüz kurulmamış ortam: firma yok demektir.
    if (r.error.code === "PGRST205" || r.error.code === "42P01") return null;
    throw new Error(`Taş stoku okunamadı: ${r.error.message}`);
  }
  return r.data && firmaCevir(r.data, guncel);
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
