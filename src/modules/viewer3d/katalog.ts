// Sahip: B. 3D model verisi: Supabase (assets_3d + parts) ya da Supabase yokken örnek katalog.
import { demoCompanies, demoProducts } from "../../lib/demo-data";
import { getSupabase } from "../../lib/supabase";
import type { PartTag, ProductSlug } from "../../lib/contracts";
import type { SayfaDili } from "../../lib/types";
import type { Iletisim } from "./teklif";

export interface Part3D {
  /** parts.tag; GLB'de bu parçanın malzeme adı da aynıdır. */
  tag: PartTag;
  label: string;
}

export interface Model3D {
  glbUrl: string;
  /** GLB dosya boyutu (bayt; assets_3d.size_bytes). Bilinmiyorsa null. Büyük model veri tasarrufu için dokununca yüklenir. */
  boyut?: number | null;
  parts: Part3D[];
  /** Teklif mesajında geçen ürün adı ve modeli. */
  urun: { name: string; model: string };
  /** Üreticinin servis kanalı; yoksa teklif bağlantısı gösterilmez. */
  iletisim: Iletisim | null;
}

// Örnek veri: gerçek müşteri modeli değildir. GLB: scripts/3d/ornek-model.mjs üretir.
const ORNEK: Record<string, { glbUrl: string; boyut: number; parts: { tag: PartTag; label: Record<SayfaDili, string> }[] }> = {
  "pk-200": {
    glbUrl: "/3d/ornek-pk-200.glb",
    boyut: 7164,
    parts: [
      { tag: "basinc_sensoru", label: { tr: "Basınç sensörü", en: "Pressure sensor", de: "Drucksensor", fr: "Capteur de pression", it: "Sensore di pressione", es: "Sensor de presión", ar: "مستشعر الضغط" } },
      { tag: "kontrol_paneli", label: { tr: "Kontrol paneli", en: "Control panel", de: "Bedienfeld", fr: "Panneau de commande", it: "Pannello di comando", es: "Panel de control", ar: "لوحة التحكم" } },
      { tag: "acil_stop", label: { tr: "Acil stop butonu", en: "Emergency stop", de: "Not-Halt-Taster", fr: "Bouton d’arrêt d’urgence", it: "Pulsante di arresto di emergenza", es: "Botón de parada de emergencia", ar: "زر التوقف الطارئ" } },
      { tag: "konveyor", label: { tr: "Konveyör", en: "Conveyor", de: "Förderband", fr: "Convoyeur", it: "Nastro trasportatore", es: "Cinta transportadora", ar: "السير الناقل" } },
      { tag: "govde", label: { tr: "Gövde", en: "Housing", de: "Gehäuse", fr: "Carter", it: "Carcassa", es: "Carcasa", ar: "الهيكل الخارجي" } },
    ],
  },
};

/** Örnek katalogdan model (demo sayfası ve Supabase'siz geliştirme için). */
export function ornekModel(slug: ProductSlug, locale: SayfaDili): Model3D | null {
  const m = ORNEK[slug];
  if (!m) return null;
  const urun = demoProducts.find((p) => p.slug === slug);
  const firma = urun && demoCompanies.find((c) => c.slug === urun.companySlug);
  return {
    glbUrl: m.glbUrl,
    boyut: m.boyut,
    parts: m.parts.map((p) => ({ tag: p.tag, label: p.label[locale] })),
    urun: { name: urun?.name ?? slug, model: urun?.model ?? slug },
    iletisim: firma ? { whatsapp: firma.serviceWhatsapp, email: firma.serviceEmail } : null,
  };
}

/**
 * Ürünün 3D modelini ve parçalarını getirir. Supabase bağlıysa yalnızca oradan (yayınlanmış ürün, RLS);
 * değilse örnek katalogdan. Model yoksa null.
 */
export async function modelGetir(slug: ProductSlug, locale: SayfaDili): Promise<Model3D | null> {
  const db = getSupabase();
  if (!db) return ornekModel(slug, locale);

  const { data, error } = await db
    .from("products")
    .select(
      "name, model, assets_3d(glb_url, size_bytes, created_at), parts(tag, label), companies(service_whatsapp, service_email)",
    )
    .eq("slug", slug)
    .maybeSingle();
  if (error || !data) return null;

  const assets = [...(data.assets_3d ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const glbUrl = assets[0]?.glb_url;
  const boyut = (assets[0]?.size_bytes as number | null | undefined) ?? null;
  if (!glbUrl) return null;
  // Tekil ilişki PostgREST'te nesne döner; tip üretimi olmadığı için dizi ihtimaline karşı da bakılır.
  const firma = Array.isArray(data.companies) ? data.companies[0] : data.companies;
  return {
    glbUrl,
    boyut,
    parts: (data.parts ?? []).map((p) => ({ tag: p.tag, label: p.label })),
    urun: { name: data.name, model: data.model },
    iletisim: firma ? { whatsapp: firma.service_whatsapp, email: firma.service_email } : null,
  };
}
