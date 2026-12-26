// Sahip: A. Panel "3D model" ekranının verisi: ürün, yayındaki model kaydı (assets_3d'nin en yenisi) ve parça listesi.
// Modelin parça adları (malzemeler) kendi kovamızdaki GLB okunarak çıkarılır: veritabanında olmayan parçalar listelenir.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { yayinOneki } from "@/lib/export/pdf-depo";
import type { ParcaSatiri } from "@/lib/parca";
import { getServiceSupabase } from "@/lib/supabase";
import { demoCompanies, demoProducts } from "@/lib/demo-data";
import { GLB_YOLU } from "@/lib/glb-yolu";
import { AZAMI_BAYT, ozetCikar } from "@/modules/viewer3d/hazirlik";
import { MODEL_SURUMU } from "@/modules/parca-tanima/model";
import { ornekModel } from "@/modules/viewer3d/katalog";
import type { Bolum } from "@/modules/gelisim/veri";

export const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;
export { GLB_YOLU };

export interface Urun3D {
  urun: { id: string; slug: string; ad: string; model: string; durum: string; firma: string; firmaAd: string };
  model: { adres: string; boyut: number | null; tarih: string } | null;
  parcalar: ParcaSatiri[];
  /** false: core_parca_bilgisi migration'ı uygulanmamış; parça no ve stok kaydedilemez. */
  parcaBilgisiVar: boolean;
  /** Modelde olup veritabanında olmayan parça adları; model okunamadıysa null. */
  modeldeFazla: string[] | null;
  /** Fotoğraftan tanımaya hazır parçalar (bu GLB ve bu tanıma modeliyle); null: tablo yok ya da model okunamadı. */
  tanimaHazir: string[] | null;
}

/** Kendi kovamızdaki GLB; başka adres ya da okuma hatası null. */
export async function kovadanGlb(adres: string): Promise<Uint8Array | null> {
  const sb = getServiceSupabase();
  if (!sb) return null;
  const onek = yayinOneki(sb);
  if (!adres.startsWith(onek)) return null;
  const yol = decodeURIComponent(adres.slice(onek.length));
  if (!GLB_YOLU.test(yol)) return null;
  try {
    const r = await sb.storage.from("yayin").download(yol);
    if (r.error || !r.data || r.data.size > AZAMI_BAYT) return null;
    return new Uint8Array(await r.data.arrayBuffer());
  } catch {
    return null;
  }
}

/** GLB'nin parça (malzeme) adları; okunamazsa null. */
async function modelParcalari(adres: string): Promise<string[] | null> {
  const glb = await kovadanGlb(adres);
  if (!glb) return null;
  try {
    return ozetCikar(await new NodeIO().registerExtensions(ALL_EXTENSIONS).readBinary(glb)).parcalar;
  } catch {
    return null;
  }
}

export async function urun3d(firma: string, urun: string): Promise<Bolum<Urun3D> | null> {
  if (!SLUG.test(firma) || !SLUG.test(urun)) return null;
  const sb = getServiceSupabase();
  if (!sb) return ornekVeri(firma, urun) ?? { durum: "yok", neden: "Sunucu anahtarı yok" };
  try {
    const u = await sb
      .from("products")
      .select("id, slug, name, model, status, companies!inner(slug, name)")
      .eq("slug", urun)
      .eq("companies.slug", firma)
      .maybeSingle();
    if (u.error) throw u.error;
    if (!u.data) return null;
    const f = u.data.companies as unknown as { slug: string; name: string };
    const [a, p] = await Promise.all([
      sb.from("assets_3d").select("glb_url, size_bytes, created_at").eq("product_id", u.data.id).order("created_at", { ascending: false }).limit(1),
      sb.from("parts").select("tag, label, labels, sku, stock_status, lead_days, stock_date").eq("product_id", u.data.id).order("tag"),
    ]);
    const eski = p.error?.code === "42703" ? await sb.from("parts").select("tag, label").eq("product_id", u.data.id).order("tag") : null;
    if (a.error) throw a.error;
    const parcaHatasi = eski ? eski.error : p.error;
    if (parcaHatasi) throw parcaHatasi;
    const kayit = a.data?.[0];
    const parcalar = ((eski ? eski.data : p.data) ?? []) as ParcaSatiri[];
    const modelde = kayit ? await modelParcalari(kayit.glb_url as string) : null;
    const dbde = new Set(parcalar.map((x) => x.tag));
    const g = modelde && kayit ? await sb.from("part_looks").select("tag").eq("product_id", u.data.id).eq("glb_url", kayit.glb_url).eq("model_version", MODEL_SURUMU) : null;
    return {
      durum: "tamam",
      veri: {
        urun: { id: u.data.id, slug: u.data.slug, ad: u.data.name, model: u.data.model, durum: u.data.status, firma: f.slug, firmaAd: f.name },
        model: kayit ? { adres: kayit.glb_url as string, boyut: (kayit.size_bytes as number | null) ?? null, tarih: kayit.created_at as string } : null,
        parcalar,
        parcaBilgisiVar: !eski,
        modeldeFazla: modelde ? modelde.filter((t) => !dbde.has(t)) : null,
        tanimaHazir: g && !g.error ? g.data.map((x) => x.tag as string) : null,
      },
    };
  } catch {
    return { durum: "yok", neden: "Veritabanına ulaşılamadı" };
  }
}

/** Veritabanı yokken (geliştirme, e2e) örnek katalog: önizleme ve formlar görünür, kayıt "anahtar yok" der. */
function ornekVeri(firma: string, urun: string): Bolum<Urun3D> | null {
  const u = demoProducts.find((p) => p.slug === urun && p.companySlug === firma);
  const f = demoCompanies.find((c) => c.slug === firma);
  const m = ornekModel(urun, "tr");
  if (!u || !f) return null;
  return {
    durum: "tamam",
    veri: {
      urun: { id: urun, slug: urun, ad: u.name, model: u.model, durum: "published", firma, firmaAd: f.name },
      model: m ? { adres: m.glbUrl, boyut: null, tarih: "2026-12-07T00:00:00Z" } : null,
      parcalar: m ? m.parts.map((p) => ({ tag: p.tag, label: p.label, sku: p.no, stock_status: p.stok?.durum, lead_days: p.stok?.gun })) : [],
      parcaBilgisiVar: true,
      modeldeFazla: m ? [] : null,
      tanimaHazir: null,
    },
  };
}
