// Sahip: A. Panel "Seri numaraları" ekranının verisi: ürünün onaylı kılavuzları ve teslim kayıtları (deliveries).
import { demoCompanies, demoProducts } from "@/lib/demo-data";
import { getServiceSupabase } from "@/lib/supabase";
import type { Bolum } from "@/modules/gelisim/veri";
import { tumunuOku } from "@/modules/kurulum/oku";
import { makineler, type Makine, type TeslimKaydi, type TeslimKilavuzu } from "./seri";

const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;
export const MIGRATION = "20270102090000_core_teslim_kaydi";
export const tabloYok = (e: unknown): boolean => ["42P01", "PGRST205"].includes((e as { code?: string } | null)?.code ?? "");

export interface UrunSerileri {
  urun: { slug: string; ad: string; model: string; seriAraligi: string | null; firma: string; firmaAd: string };
  kilavuzlar: TeslimKilavuzu[];
  makineler: Makine[];
}

interface UrunSatiri {
  id: string;
  slug: string;
  name: string;
  model: string;
  serial_range: string | null;
  companies: { slug: string; name: string };
}

/** null: böyle bir ürün bu firmada yok. */
export async function urunSerileri(firma: string, urun: string): Promise<Bolum<UrunSerileri> | null> {
  if (!SLUG.test(firma) || !SLUG.test(urun)) return null;
  const sb = getServiceSupabase();
  if (!sb) return ornek(firma, urun) ?? { durum: "yok", neden: "Sunucu anahtarı yok" };
  try {
    const u = await sb
      .from("products")
      .select("id, slug, name, model, serial_range, companies!inner(slug, name)")
      .eq("slug", urun)
      .eq("companies.slug", firma)
      .maybeSingle<UrunSatiri>();
    if (u.error) throw u.error;
    if (!u.data) return null;
    const id = u.data.id;
    const [k, d] = await Promise.all([
      sb
        .from("manuals")
        .select("id, locale, revision, status, published_at")
        .eq("product_id", id)
        .in("status", ["published", "superseded"])
        .order("published_at", { ascending: false })
        .returns<{ id: string; locale: string; revision: string; status: string; published_at: string | null }[]>(),
      tumunuOku<{ id: string; manual_id: string; serial: string; delivered_on: string; customer: string | null }>(
        (bas, son) => sb.from("deliveries").select("id, manual_id, serial, delivered_on, customer, manuals!inner(product_id)").eq("manuals.product_id", id).order("id").range(bas, son),
      ),
    ]);
    if (k.error) throw k.error;
    const kilavuzlar = k.data.map((x) => ({ id: x.id, dil: x.locale, revizyon: x.revision, yayinda: x.status === "published", yayinTarihi: x.published_at?.slice(0, 10) ?? null }));
    const kayitlar = d.map((x): TeslimKaydi => ({ id: x.id, kilavuz: x.manual_id, seri: x.serial, tarih: x.delivered_on, musteri: x.customer }));
    return {
      durum: "tamam",
      veri: {
        urun: { slug: u.data.slug, ad: u.data.name, model: u.data.model, seriAraligi: u.data.serial_range, firma, firmaAd: u.data.companies.name },
        kilavuzlar,
        makineler: makineler(kayitlar, kilavuzlar),
      },
    };
  } catch (e) {
    return { durum: "yok", neden: tabloYok(e) ? `Migration uygulanmamış: ${MIGRATION}` : "Veritabanına ulaşılamadı" };
  }
}

/** Veritabanı yokken (geliştirme, e2e) örnek ürün: ekran görünür, kayıt "anahtar yok" der. */
function ornek(firma: string, urun: string): Bolum<UrunSerileri> | null {
  const u = demoProducts.find((p) => p.slug === urun && p.companySlug === firma);
  const f = demoCompanies.find((c) => c.slug === firma);
  if (!u || !f || u.manuals.length === 0) return null;
  const kilavuzlar: TeslimKilavuzu[] = [
    ...u.manuals.map((m) => ({ id: m.locale, dil: m.locale, revizyon: m.revision, yayinda: true, yayinTarihi: m.publishedAt })),
    { id: "eski", dil: u.manuals[0].locale, revizyon: "ÖRNEK-0", yayinda: false, yayinTarihi: "2025-06-01" },
  ];
  const kayit = (id: string, kilavuz: string, seri: string, tarih: string, musteri: string | null): TeslimKaydi => ({ id, kilavuz, seri, tarih, musteri });
  return {
    durum: "tamam",
    veri: {
      urun: { slug: urun, ad: u.name, model: u.model, seriAraligi: u.serialRange ?? null, firma, firmaAd: f.name },
      kilavuzlar,
      makineler: makineler(
        [kayit("1", "eski", "PK200-0041", "2025-09-12", "Örnek Gıda GmbH"), kayit("2", "eski", "PK200-0042", "2025-10-03", null), kayit("3", kilavuzlar[0].id, "PK200-0042", "2026-12-15", null)],
        kilavuzlar,
      ),
    },
  };
}
