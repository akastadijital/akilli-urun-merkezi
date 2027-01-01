// Sahip: B. 3D model verisi: Supabase (assets_3d + parts) ya da Supabase yokken örnek katalog.
import { demoCompanies, demoProducts, demoYalniz3d } from "../../lib/demo-data";
import { gecerliStok, parcaAdi, type ParcaSatiri, type Stok } from "../../lib/parca";
import { getSupabase } from "../../lib/supabase";
import { bugunTr } from "../../lib/tarih";
import type { PartTag, ProductSlug } from "../../lib/contracts";
import type { SayfaDili } from "../../lib/types";
import type { Iletisim } from "./teklif";

export interface Part3D {
  /** parts.tag; GLB'de bu parçanın malzeme adı da aynıdır. */
  tag: PartTag;
  label: string;
  /** Üreticinin parça numarası (parts.sku) */
  no?: string | null;
  /** Güncel stok bilgisi; yoksa ya da 30 günden eskiyse null */
  stok?: Stok | null;
}

export interface Model3D {
  glbUrl: string;
  /** GLB dosya boyutu (bayt; assets_3d.size_bytes). Bilinmiyorsa null. Büyük model veri tasarrufu için dokununca yüklenir. */
  boyut?: number | null;
  /** Model yüklenene kadar gösterilen ürün görseli (http/https ya da kendi dosyamız); yoksa sade stüdyo sahnesi. */
  gorsel?: string | null;
  /** true: görsel 3D'nin açılış karesidir, sahneyi birebir kaplar; yoksa ürün fotoğrafı kenar boşluğuyla durur. */
  gorselTam?: boolean;
  parts: Part3D[];
  /** Teklif mesajında geçen ürün adı ve modeli. */
  urun: { name: string; model: string };
  /** Üreticinin servis kanalı; yoksa teklif bağlantısı gösterilmez. */
  iletisim: Iletisim | null;
}

// Örnek veri: gerçek müşteri modeli değildir. GLB: scripts/3d/ornek-model.mjs üretir.
const ORNEK: Record<string, { glbUrl: string; boyut: number; gorsel: string; parts: { tag: PartTag; no: string; stok: Stok | null; label: Record<SayfaDili, string> }[] }> = {
  "pk-200": {
    glbUrl: "/3d/ornek-pk-200.glb",
    boyut: 501368,
    gorsel: "/3d/ornek-pk-200.webp",
    parts: [
      { tag: "basinc_sensoru", no: "200-PS-01", stok: { durum: "stokta", gun: 2, tarih: null }, label: { tr: "Basınç sensörü", en: "Pressure sensor", de: "Drucksensor", fr: "Capteur de pression", it: "Sensore di pressione", es: "Sensor de presión", ar: "مستشعر الضغط" } },
      { tag: "kontrol_paneli", no: "200-HMI-02", stok: { durum: "stokta", gun: 3, tarih: null }, label: { tr: "Kontrol paneli", en: "Control panel", de: "Bedienfeld", fr: "Panneau de commande", it: "Pannello di comando", es: "Panel de control", ar: "لوحة التحكم" } },
      { tag: "acil_stop", no: "200-ES-03", stok: { durum: "stokta", gun: 2, tarih: null }, label: { tr: "Acil stop butonu", en: "Emergency stop", de: "Not-Halt-Taster", fr: "Bouton d’arrêt d’urgence", it: "Pulsante di arresto di emergenza", es: "Botón de parada de emergencia", ar: "زر التوقف الطارئ" } },
      { tag: "konveyor", no: "200-CB-04", stok: { durum: "tedarik", gun: 5, tarih: null }, label: { tr: "Konveyör", en: "Conveyor", de: "Förderband", fr: "Convoyeur", it: "Nastro trasportatore", es: "Cinta transportadora", ar: "السير الناقل" } },
      { tag: "govde", no: "200-HS-05", stok: null, label: { tr: "Gövde", en: "Housing", de: "Gehäuse", fr: "Carter", it: "Carcassa", es: "Carcasa", ar: "الهيكل الخارجي" } },
    ],
  },
};

/** Örnek katalogdan model (demo sayfası ve Supabase'siz geliştirme için). */
export function ornekModel(slug: ProductSlug, locale: SayfaDili): Model3D | null {
  const m = ORNEK[slug === demoYalniz3d.slug ? "pk-200" : slug];
  if (!m) return null;
  const urun = [...demoProducts, demoYalniz3d].find((p) => p.slug === slug);
  const firma = urun && demoCompanies.find((c) => c.slug === urun.companySlug);
  return {
    glbUrl: m.glbUrl,
    boyut: m.boyut,
    gorsel: m.gorsel,
    gorselTam: true,
    parts: m.parts.map((p) => ({ tag: p.tag, label: p.label[locale], no: p.no, stok: p.stok })),
    urun: { name: urun?.name ?? slug, model: urun?.model ?? slug },
    iletisim: firma ? { whatsapp: firma.serviceWhatsapp, email: firma.serviceEmail } : null,
  };
}

type FirmaSatiri = { service_whatsapp: string | null; service_email: string | null };
interface UrunSatiri {
  name: string;
  model: string;
  image_url: string | null;
  assets_3d: { glb_url: string; size_bytes: number | null; created_at: string }[] | null;
  parts: ParcaSatiri[] | null;
  companies: FirmaSatiri | FirmaSatiri[] | null;
}

/**
 * Ürünün 3D modelini ve parçalarını getirir. Supabase bağlıysa yalnızca oradan (yayınlanmış ürün, RLS);
 * değilse örnek katalogdan. Model yoksa null.
 */
export async function modelGetir(slug: ProductSlug, locale: SayfaDili): Promise<Model3D | null> {
  const db = getSupabase();
  if (!db) return ornekModel(slug, locale);

  const oku = (parcaAlanlari: string) =>
    db
      .from("products")
      .select(`name, model, image_url, assets_3d(glb_url, size_bytes, created_at), parts(${parcaAlanlari}), companies(service_whatsapp, service_email)`)
      .eq("slug", slug)
      .maybeSingle<UrunSatiri>();
  let { data, error } = await oku("tag, label, labels, sku, stock_status, lead_days, stock_date");
  // core_parca_bilgisi uygulanmamış ortam (bilinmeyen sütun): 3D parça numarası ve stok olmadan yine açılır.
  if (error?.code === "42703") ({ data, error } = await oku("tag, label"));
  if (error || !data) return null;

  const assets = [...(data.assets_3d ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const glbUrl = assets[0]?.glb_url;
  const boyut = assets[0]?.size_bytes ?? null;
  if (!glbUrl) return null;
  // Satış demosundaki örnek model: açılış karesi modelle birlikte bizim dosyamız.
  const ornekKare = Object.values(ORNEK).find((o) => o.glbUrl === glbUrl)?.gorsel;
  const bugun = bugunTr();
  // Tekil ilişki PostgREST'te nesne döner; tip üretimi olmadığı için dizi ihtimaline karşı da bakılır.
  const firma = Array.isArray(data.companies) ? data.companies[0] : data.companies;
  return {
    glbUrl,
    boyut,
    gorsel: ornekKare ?? (/^https?:\/\//i.test(data.image_url ?? "") ? data.image_url : null),
    gorselTam: ornekKare !== undefined,
    parts: (data.parts ?? []).map((p) => ({ tag: p.tag, label: parcaAdi(p, locale), no: p.sku ?? null, stok: gecerliStok(p, bugun) })),
    urun: { name: data.name, model: data.model },
    iletisim: firma ? { whatsapp: firma.service_whatsapp, email: firma.service_email } : null,
  };
}
