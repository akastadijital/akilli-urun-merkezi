// Sahip: A. Yedek parça bilgisi: parça adı (dillere göre), parça numarası, stok. Veritabanı kısıtlarıyla aynı kurallar
// (supabase/migrations/20261222090000_core_parca_bilgisi.sql). Eski stok bilgisi kullanıcıyı yanıltmasın diye gösterilmez.
import { gunEkle } from "./tarih";
import type { SayfaDili } from "./types";

export const PARCA_CEVIRI_DILLERI = ["en", "de", "fr", "it", "es", "ar"] as const satisfies readonly SayfaDili[];
export const SKU = /^[A-Za-z0-9]([A-Za-z0-9 ._/+-]{0,62}[A-Za-z0-9])?$/;
export const STOK_DURUMLARI = ["stokta", "tedarik"] as const;
export type StokDurumu = (typeof STOK_DURUMLARI)[number];
export const STOK_GECERLI_GUN = 30;

export interface Stok {
  durum: StokDurumu;
  /** Teslim süresi, iş günü */
  gun: number | null;
  /** Bilginin girildiği gün (YYYY-AA-GG); örnek veride null */
  tarih: string | null;
}

export interface ParcaSatiri {
  tag: string;
  label: string;
  labels?: unknown;
  sku?: string | null;
  stock_status?: string | null;
  lead_days?: number | null;
  stock_date?: string | null;
}

/** Çeviriler: yalnızca bilinen diller ve dolu metinler. */
export function parcaCevirileri(v: unknown): Partial<Record<SayfaDili, string>> {
  if (typeof v !== "object" || v === null) return {};
  const o = v as Record<string, unknown>;
  return Object.fromEntries(PARCA_CEVIRI_DILLERI.filter((d) => typeof o[d] === "string" && (o[d] as string).trim()).map((d) => [d, o[d] as string]));
}

/** Sayfanın dilindeki ad; yoksa (Türkçe dışında) İngilizcesi, o da yoksa ana ad. */
export function parcaAdi(p: Pick<ParcaSatiri, "label" | "labels">, dil: SayfaDili): string {
  if (dil === "tr") return p.label;
  const c = parcaCevirileri(p.labels);
  return c[dil] ?? c.en ?? p.label;
}

/** Gösterilecek stok bilgisi; tarihi yoksa, gelecekteyse ya da 30 günden eskiyse null. */
export function gecerliStok(p: ParcaSatiri, bugun: string): Stok | null {
  const durum = STOK_DURUMLARI.find((d) => d === p.stock_status);
  if (!durum || !p.stock_date || p.stock_date > bugun || gunEkle(p.stock_date, STOK_GECERLI_GUN) < bugun) return null;
  return { durum, gun: p.lead_days ?? null, tarih: p.stock_date };
}

export type ParcaGirdisi = { label: string; labels: Partial<Record<SayfaDili, string>>; sku: string | null; stock_status: StokDurumu | null; lead_days: number | null };

/** Panel formu: alan → değer. Hata metni ya da yazılacak değerler. */
export function parcaDenetle(al: (alan: string) => string): { hata: string } | { deger: ParcaGirdisi } {
  const oku = (alan: string) => al(alan).replace(/\s+/g, " ").trim();
  const label = oku("ad");
  if (!label) return { hata: "Parça adı boş olamaz." };
  const labels: Partial<Record<SayfaDili, string>> = {};
  for (const d of PARCA_CEVIRI_DILLERI) {
    const m = oku(`ad_${d}`);
    if (m) labels[d] = m;
  }
  if ([label, ...Object.values(labels)].some((m) => m.length > 80)) return { hata: "Parça adı en çok 80 karakter olabilir." };
  const sku = oku("sku") || null;
  if (sku && !SKU.test(sku)) return { hata: "Parça numarası harf ya da rakamla başlayıp bitmeli; arada boşluk . _ / + - olabilir (en çok 64 karakter)." };
  const stok = oku("stok");
  const stock_status = STOK_DURUMLARI.find((d) => d === stok) ?? null;
  if (stok && !stock_status) return { hata: "Stok durumu geçersiz." };
  const gun = oku("gun");
  if (gun && !/^\d{1,3}$/.test(gun)) return { hata: "Teslim süresi 1 ile 365 arasında iş günü olmalı." };
  const lead_days = gun ? Number(gun) : null;
  if (lead_days !== null && (lead_days < 1 || lead_days > 365)) return { hata: "Teslim süresi 1 ile 365 arasında iş günü olmalı." };
  if (lead_days !== null && !stock_status) return { hata: "Teslim süresi için stok durumunu da seçin." };
  return { deger: { label, labels, sku, stock_status, lead_days } };
}
