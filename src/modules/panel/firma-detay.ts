// Sahip: B. Panel "Firmalar > firma": ürünler ve kılavuz durumları (salt okunur).
import { getServiceSupabase } from "@/lib/supabase";
import type { Bolum } from "@/modules/gelisim/veri";

export interface KilavuzSatiri {
  dil: string;
  revizyon: string;
  durum: "yayında" | "taslak" | "eski";
  yayin: string | null;
  onayli: boolean;
}
export interface UrunSatiri {
  slug: string;
  ad: string;
  model: string;
  durum: "yayında" | "taslak" | "demo" | "arşiv";
  /** Satış demosuysa bitiş tarihi (YYYY-AA-GG) */
  demoBitis: string | null;
  kilavuzlar: KilavuzSatiri[];
  uc3d: boolean;
}
export interface FirmaDetay {
  slug: string;
  ad: string;
  /** Servis kanalları (companies.service_whatsapp / service_email); yoksa null */
  whatsapp: string | null;
  eposta: string | null;
  /** Müşterinin kendi alan adı (qr.firma.com) ve bu sunucuya geldiği doğrulandı mı */
  alanAdi: string | null;
  alanDogrulandi: boolean;
  urunler: UrunSatiri[];
}

export interface FirmaSatiri {
  slug: string;
  name: string;
  service_whatsapp?: string | null;
  service_email?: string | null;
  custom_domain?: string | null;
  domain_verified_at?: string | null;
}
export interface UrunKaydi {
  id: string;
  slug: string;
  name: string;
  model: string | null;
  status: string;
  demo_until?: string | null;
}
export interface KilavuzKaydi {
  id: string;
  product_id: string;
  locale: string;
  revision: string;
  published_at: string | null;
  created_at: string | null;
  status: string;
}

const URUN_DURUMU: Record<string, UrunSatiri["durum"]> = {
  published: "yayında",
  draft: "taslak",
  archived: "arşiv",
};
const KILAVUZ_DURUMU: Record<string, KilavuzSatiri["durum"]> = {
  published: "yayında",
  draft: "taslak",
  superseded: "eski",
};

const zamanDegeri = (k: KilavuzKaydi) => k.published_at ?? k.created_at ?? "";

export function firmaDetayEsle(
  firma: FirmaSatiri,
  urunler: UrunKaydi[],
  kilavuzlar: KilavuzKaydi[],
  onaylar: { manual_id: string }[],
  modeller: { product_id: string }[],
): FirmaDetay {
  const onayli = new Set(onaylar.map((o) => o.manual_id));
  const uc3d = new Set(modeller.map((m) => m.product_id));
  const satirlar: UrunSatiri[] = urunler.map((u) => {
    const hepsi = kilavuzlar.filter((k) => k.product_id === u.id);
    const guncel = hepsi.filter((k) => k.status !== "superseded");
    const secilen = guncel.length > 0 ? guncel : hepsi;
    const kilavuzSatirlari = [...secilen]
      .sort(
        (a, b) =>
          a.locale.localeCompare(b.locale) ||
          zamanDegeri(b).localeCompare(zamanDegeri(a)),
      )
      .map<KilavuzSatiri>((k) => ({
        dil: k.locale,
        revizyon: k.revision,
        durum: KILAVUZ_DURUMU[k.status] ?? "taslak",
        yayin: k.published_at,
        onayli: onayli.has(k.id),
      }));
    return {
      slug: u.slug,
      ad: u.name,
      model: u.model ?? "",
      durum: u.status !== "published" && u.demo_until ? "demo" : (URUN_DURUMU[u.status] ?? "taslak"),
      demoBitis: u.status !== "published" ? (u.demo_until ?? null) : null,
      kilavuzlar: kilavuzSatirlari,
      uc3d: uc3d.has(u.id),
    };
  });
  satirlar.sort(
    (a, b) =>
      Number(b.durum === "yayında") - Number(a.durum === "yayında") ||
      a.ad.localeCompare(b.ad, "tr"),
  );
  return {
    slug: firma.slug,
    ad: firma.name,
    whatsapp: firma.service_whatsapp ?? null,
    eposta: firma.service_email ?? null,
    alanAdi: firma.custom_domain ?? null,
    alanDogrulandi: Boolean(firma.domain_verified_at),
    urunler: satirlar,
  };
}

/** null = böyle bir firma yok (sayfa notFound). */
export async function firmaDetay(
  slug: string,
): Promise<Bolum<FirmaDetay> | null> {
  const sb = getServiceSupabase();
  if (!sb) return { durum: "yok", neden: "Sunucu anahtarı yok" };
  try {
    const f = await sb
      .from("companies")
      .select("id, slug, name, service_whatsapp, service_email, custom_domain, domain_verified_at")
      .eq("slug", slug)
      .maybeSingle();
    if (f.error) throw f.error;
    if (!f.data) return null;
    const u = await sb
      .from("products")
      .select("id, slug, name, model, status, demo_until")
      .eq("company_id", f.data.id as string);
    if (u.error) throw u.error;
    const urunler = (u.data ?? []) as unknown as UrunKaydi[];
    const idler = urunler.map((x) => x.id);
    if (idler.length === 0)
      return {
        durum: "tamam",
        veri: firmaDetayEsle(f.data as FirmaSatiri, [], [], [], []),
      };
    const [k, m] = await Promise.all([
      sb
        .from("manuals")
        .select(
          "id, product_id, locale, revision, published_at, created_at, status",
        )
        .in("product_id", idler),
      sb.from("assets_3d").select("product_id").in("product_id", idler),
    ]);
    if (k.error) throw k.error;
    if (m.error) throw m.error;
    const kilavuzlar = (k.data ?? []) as unknown as KilavuzKaydi[];
    const o = kilavuzlar.length
      ? await sb
          .from("approvals")
          .select("manual_id")
          .in(
            "manual_id",
            kilavuzlar.map((x) => x.id),
          )
      : { data: [], error: null };
    if (o.error) throw o.error;
    return {
      durum: "tamam",
      veri: firmaDetayEsle(
        f.data as FirmaSatiri,
        urunler,
        kilavuzlar,
        (o.data ?? []) as { manual_id: string }[],
        (m.data ?? []) as { product_id: string }[],
      ),
    };
  } catch {
    return { durum: "yok", neden: "Veritabanına ulaşılamadı" };
  }
}
