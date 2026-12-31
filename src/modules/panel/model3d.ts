// Sahip: A. Panel "3D model" ekranının verisi: ürün, yayındaki model (assets_3d'nin en yenisi), onay bekleyen taslak, son onay ve parçalar.
// Modelin parça adları (malzemeler) kendi kovamızdaki GLB okunarak çıkarılır: veritabanında olmayan parçalar listelenir.
import { createHash } from "node:crypto";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { IMZA_SURESI, yayinOneki } from "@/lib/export/pdf-depo";
import { parcaCevirileri, type ParcaSatiri } from "@/lib/parca";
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
  /** Yayındaki model */
  model: { adres: string; boyut: number | null; tarih: string } | null;
  /** Onay bekleyen değişiklik; ürün sayfası onaya kadar değişmez. `adres`: özel kovadaki yeni modelin imzalı adresi, model değişmiyorsa null. */
  taslak: { adres: string | null; model: boolean; boyut: number | null; parcaDegisti: boolean } | null;
  /** Son üretici onayı */
  onay: { onaylayan: string; kanit: string; tarih: string } | null;
  /** true: yayındaki dosyanın içeriği onaylanan dosya değil (depoda değiştirilmiş) */
  dosyaDegismis: boolean;
  /** Onaya sunulan içeriğin özeti (uc3d_ozeti); null: core_3d_onay uygulanmamış, 3D değiştirilemez. */
  ozet: string | null;
  /** Onay bekleyen parçalar, yoksa yayındakiler; stok hep yayındaki. */
  parcalar: ParcaSatiri[];
  /** false: core_parca_bilgisi migration'ı uygulanmamış; parça no ve stok kaydedilemez. */
  parcaBilgisiVar: boolean;
  /** Modelde olup veritabanında olmayan parça adları; model okunamadıysa null. */
  modeldeFazla: string[] | null;
  /** Fotoğraftan tanımaya hazır parçalar (bu GLB ve bu tanıma modeliyle); null: tablo yok ya da model okunamadı. */
  tanimaHazir: string[] | null;
}

/** Üretici onayına giren parça alanları (stok ve teslim süresi girmez). */
export interface OnayParcasi {
  tag: string;
  label: string;
  labels: Record<string, string>;
  sku: string | null;
}

/** Etikete göre sıralı, yalnızca onaya giren alanlar: iki liste metin olarak karşılaştırılabilir. */
export const parcaListesi = (l: unknown): OnayParcasi[] =>
  (Array.isArray(l) ? (l as ParcaSatiri[]) : [])
    .map((p) => ({
      tag: p.tag,
      label: p.label,
      labels: Object.fromEntries(Object.entries(parcaCevirileri(p.labels)).sort(([a], [b]) => (a < b ? -1 : 1))) as Record<string, string>,
      sku: p.sku ?? null,
    }))
    .sort((a, b) => (a.tag < b.tag ? -1 : 1));

/** Veritabanında tablo ya da fonksiyon yok (migration uygulanmamış). */
export const tabloYok = (e: { code?: string } | null): boolean => ["42P01", "PGRST205", "PGRST202"].includes(e?.code ?? "");

/** Modelin dış ölçüsü (metre): en = x, boy = z (derinlik), yükseklik = y. Onay kaydına yazılır. */
export const modelOlcusu = (b: [number, number, number] | null | undefined) =>
  b ? { en: +b[0].toFixed(3), boy: +b[2].toFixed(3), yukseklik: +b[1].toFixed(3) } : null;

/** Özel kovadaki taslak GLB. */
export async function kaynakGlb(yol: string): Promise<Uint8Array | null> {
  const sb = getServiceSupabase();
  if (!sb || !GLB_YOLU.test(yol)) return null;
  try {
    const r = await sb.storage.from("kaynak").download(yol);
    if (r.error || !r.data || r.data.size > AZAMI_BAYT) return null;
    return new Uint8Array(await r.data.arrayBuffer());
  } catch {
    return null;
  }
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
async function modelParcalari(glb: Uint8Array | null): Promise<string[] | null> {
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
    const id = u.data.id as string;
    const [a, p, t, o, z] = await Promise.all([
      sb.from("assets_3d").select("glb_url, size_bytes, created_at").eq("product_id", u.data.id).order("created_at", { ascending: false }).limit(1),
      sb.from("parts").select("tag, label, labels, sku, stock_status, lead_days, stock_date").eq("product_id", u.data.id).order("tag"),
      sb.from("model_drafts").select("glb_path, size_bytes, parts").eq("product_id", id).maybeSingle(),
      sb.from("model_approvals").select("approved_by, note, approved_at, glb_url, glb_sha256").eq("product_id", id).order("seq", { ascending: false }).limit(1),
      sb.rpc("uc3d_ozeti", { p_urun: id }),
    ]);
    for (const e of [t.error, o.error, z.error]) if (e && !tabloYok(e)) throw e;
    const eski = p.error?.code === "42703" ? await sb.from("parts").select("tag, label").eq("product_id", u.data.id).order("tag") : null;
    if (a.error) throw a.error;
    const parcaHatasi = eski ? eski.error : p.error;
    if (parcaHatasi) throw parcaHatasi;
    const kayit = a.data?.[0];
    const canliParcalar = ((eski ? eski.data : p.data) ?? []) as ParcaSatiri[];
    const yol = (t.data?.glb_path as string | null | undefined) ?? null;
    const taslakParcalar = t.data?.parts ? parcaListesi(t.data.parts) : null;
    const parcalar: ParcaSatiri[] =
      taslakParcalar?.map((x) => {
        const c = canliParcalar.find((y) => y.tag === x.tag);
        return { ...x, stock_status: c?.stock_status, lead_days: c?.lead_days, stock_date: c?.stock_date };
      }) ?? canliParcalar;
    const canliGlb = kayit ? await kovadanGlb(kayit.glb_url as string) : null;
    const sonOnay = o.data?.[0];
    const [modelde, imza] = await Promise.all([
      modelParcalari(yol ? await kaynakGlb(yol) : canliGlb),
      yol ? sb.storage.from("kaynak").createSignedUrl(yol, IMZA_SURESI) : null,
    ]);
    const dbde = new Set(parcalar.map((x) => x.tag));
    const g = modelde && kayit && !yol ? await sb.from("part_looks").select("tag").eq("product_id", u.data.id).eq("glb_url", kayit.glb_url).eq("model_version", MODEL_SURUMU) : null;
    return {
      durum: "tamam",
      veri: {
        urun: { id: u.data.id, slug: u.data.slug, ad: u.data.name, model: u.data.model, durum: u.data.status, firma: f.slug, firmaAd: f.name },
        model: kayit ? { adres: kayit.glb_url as string, boyut: (kayit.size_bytes as number | null) ?? null, tarih: kayit.created_at as string } : null,
        taslak: t.data ? { adres: imza?.data?.signedUrl ?? null, model: yol !== null, boyut: (t.data.size_bytes as number | null) ?? null, parcaDegisti: taslakParcalar !== null } : null,
        onay: o.data?.[0] ? { onaylayan: o.data[0].approved_by as string, kanit: o.data[0].note as string, tarih: o.data[0].approved_at as string } : null,
        dosyaDegismis: Boolean(canliGlb && sonOnay && sonOnay.glb_url === kayit!.glb_url && createHash("sha256").update(canliGlb).digest("hex") !== sonOnay.glb_sha256),
        ozet: t.error || o.error || z.error ? null : (z.data as string),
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
      taslak: null,
      onay: null,
      dosyaDegismis: false,
      ozet: "0".repeat(64),
      parcalar: m ? m.parts.map((p) => ({ tag: p.tag, label: p.label, sku: p.no, stock_status: p.stok?.durum, lead_days: p.stok?.gun })) : [],
      parcaBilgisiVar: true,
      modeldeFazla: m ? [] : null,
      tanimaHazir: null,
    },
  };
}
