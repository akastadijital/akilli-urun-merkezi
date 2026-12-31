// Sahip: A. Panelin taş showroom'u okuması (servis anahtarı: taslaklar dahil).
import { bugunTr, gunEkle } from "@/lib/tarih";
import { getServiceSupabase } from "@/lib/supabase";
import { PLAKA_SUTUNLARI, TARIH_SUTUNLARI, type FirmaSatiri, type PlakaSatiri } from "@/modules/tas/depo";
import { guncelMi } from "@/modules/tas/tazelik";
import type { KanitSatiri } from "./kanit";

export type PanelPlakasi = PlakaSatiri & { evidence_id?: string | null };
export type PanelFirmasi = Omit<FirmaSatiri, "stone_slabs"> & { id: string; published: boolean; stone_slabs: PanelPlakasi[] };
type Sonuc<T> = { tamam: true; veri: T } | { tamam: false; neden: string };

const tabloYok = (e: { code?: string }) => e.code === "PGRST205" || e.code === "42P01";
const hata = (e: { code?: string }): { tamam: false; neden: string } => ({
  tamam: false,
  neden: tabloYok(e) ? "Taş showroom tabloları bu veritabanında kurulu değil (20270104090000_core_tas_showroom)." : "Veritabanına ulaşılamadı.",
});
const YOK = { tamam: false, neden: "Sunucu anahtarı yok; stok okunamıyor." } as const;
const FIRMA = (ek: string) => `id, slug, name, currency, whatsapp, email, published, stone_slabs(${PLAKA_SUTUNLARI}${ek})`;
const YENI = `, ${TARIH_SUTUNLARI}, evidence_id`;

/** 20270110090000 uygulanmamış ortamda ek sütunlar olmadan yeniden sorar. */
async function sor<T extends { error: { code?: string } | null }>(f: (sutunlar: string) => PromiseLike<T>): Promise<T> {
  const r = await f(FIRMA(YENI));
  return r.error?.code === "42703" ? f(FIRMA("")) : r;
}

export async function tasFirmalari(): Promise<Sonuc<PanelFirmasi[]>> {
  const sb = getServiceSupabase();
  if (!sb) return YOK;
  const r = await sor((s) => sb.from("stone_companies").select(s).order("name").returns<PanelFirmasi[]>());
  return r.error ? hata(r.error) : { tamam: true, veri: r.data ?? [] };
}

export async function tasFirmasi(slug: string): Promise<Sonuc<PanelFirmasi | null>> {
  const sb = getServiceSupabase();
  if (!sb) return YOK;
  const r = await sor((s) =>
    sb.from("stone_companies").select(s).eq("slug", slug).order("created_at", { referencedTable: "stone_slabs", ascending: false }).maybeSingle<PanelFirmasi>(),
  );
  return r.error ? hata(r.error) : { tamam: true, veri: r.data };
}

/** Firmanın son kanıtları (en yeni önce). Tablo kurulu değilse ya da okunamazsa null. */
export async function tasKanitlari(firmaId: string): Promise<KanitSatiri[] | null> {
  const r = await getServiceSupabase()
    ?.from("stone_evidence")
    .select("id, kind, informant, channel, stated_on, place")
    .eq("company_id", firmaId)
    .order("created_at", { ascending: false })
    .limit(30)
    .returns<KanitSatiri[]>();
  return r && !r.error ? r.data : null;
}

/** Alıcıya stok sayısı ya da fiyatı gösterilmeyen yayındaki plakalar. */
export function eskiyenler(plakalar: PanelPlakasi[], bugun: string = bugunTr()): { plaka: PanelPlakasi; stok: boolean; fiyat: boolean }[] {
  return plakalar
    .filter((p) => p.status === "published")
    .map((plaka) => ({ plaka, stok: !guncelMi(plaka.stock_verified_on ?? null, bugun), fiyat: plaka.m2_cents !== null && !guncelMi(plaka.price_verified_on ?? null, bugun) }))
    .filter((x) => x.stok || x.fiyat);
}

export interface SayimSatiri {
  /** null: firmanın toplamı */
  code: string | null;
  open: number;
  summary: number;
  whatsapp: number;
  email: number;
  /** Plaka sayfasını açan farklı oturum */
  ziyaret: number;
}
/** Son `gun` günün (bugün dahil) sayımı; ilk satır toplam. */
export async function tasSayimi(firmaId: string, gun: number): Promise<Sonuc<SayimSatiri[]>> {
  const sb = getServiceSupabase();
  if (!sb) return YOK;
  const bit = bugunTr();
  const r = await sb.rpc("tas_olcum_ozeti", { p_firma: firmaId, p_bas: gunEkle(bit, 1 - gun), p_bit: bit });
  if (r.error)
    return { tamam: false, neden: ["PGRST202", "42883"].includes(r.error.code) ? "Sayım bu veritabanında kurulu değil (20270110090000_core_tas_kanit_olcum)." : "Sayım okunamadı." };
  const m = new Map<string | null, SayimSatiri>([[null, { code: null, open: 0, summary: 0, whatsapp: 0, email: 0, ziyaret: 0 }]]);
  for (const x of r.data as { code: string | null; event: "open" | "summary" | "whatsapp" | "email"; adet: number; oturum: number }[]) {
    const s = m.get(x.code) ?? { code: x.code, open: 0, summary: 0, whatsapp: 0, email: 0, ziyaret: 0 };
    s[x.event] = Number(x.adet);
    if (x.event === "open") s.ziyaret = Number(x.oturum);
    m.set(x.code, s);
  }
  return { tamam: true, veri: [...m.values()].sort((a, b) => Number(a.code !== null) - Number(b.code !== null) || b.open - a.open || (a.code ?? "").localeCompare(b.code ?? "")) };
}
