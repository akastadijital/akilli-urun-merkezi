// Sahip: A. Panelin taş showroom'u okuması (servis anahtarı: taslaklar dahil).
import { getServiceSupabase } from "@/lib/supabase";
import { PLAKA_SUTUNLARI, type FirmaSatiri } from "@/modules/tas/depo";

export type PanelFirmasi = FirmaSatiri & { id: string; published: boolean };
type Sonuc<T> = { tamam: true; veri: T } | { tamam: false; neden: string };

const hata = (e: { code?: string }): { tamam: false; neden: string } => ({
  tamam: false,
  neden:
    e.code === "PGRST205" || e.code === "42P01"
      ? "Taş showroom tabloları bu veritabanında kurulu değil (20270104090000_core_tas_showroom)."
      : "Veritabanına ulaşılamadı.",
});
const YOK = { tamam: false, neden: "Sunucu anahtarı yok; stok okunamıyor." } as const;
const FIRMA = `id, slug, name, currency, whatsapp, email, published, stone_slabs(${PLAKA_SUTUNLARI})`;

export async function tasFirmalari(): Promise<Sonuc<PanelFirmasi[]>> {
  const sb = getServiceSupabase();
  if (!sb) return YOK;
  const r = await sb.from("stone_companies").select(FIRMA).order("name").returns<PanelFirmasi[]>();
  return r.error ? hata(r.error) : { tamam: true, veri: r.data };
}

export async function tasFirmasi(slug: string): Promise<Sonuc<PanelFirmasi | null>> {
  const sb = getServiceSupabase();
  if (!sb) return YOK;
  const r = await sb
    .from("stone_companies")
    .select(FIRMA)
    .eq("slug", slug)
    .order("created_at", { referencedTable: "stone_slabs", ascending: false })
    .maybeSingle<PanelFirmasi>();
  return r.error ? hata(r.error) : { tamam: true, veri: r.data };
}
