// Sahip: B. 3D model verisi: Supabase (assets_3d + parts) ya da Supabase yokken örnek katalog.
import { getSupabase } from "../../lib/supabase";
import type { PartTag, ProductSlug } from "../../lib/contracts";
import type { Locale } from "../../lib/types";

export interface Part3D {
  /** parts.tag; GLB'de bu parçanın malzeme adı da aynıdır. */
  tag: PartTag;
  label: string;
}

export interface Model3D {
  glbUrl: string;
  parts: Part3D[];
}

// Örnek veri: gerçek müşteri modeli değildir. GLB: scripts/3d/ornek-model.mjs üretir.
const ORNEK: Record<string, { glbUrl: string; parts: { tag: PartTag; label: Record<Locale, string> }[] }> = {
  "pk-200": {
    glbUrl: "/3d/ornek-pk-200.glb",
    parts: [
      { tag: "basinc_sensoru", label: { tr: "Basınç sensörü", en: "Pressure sensor", de: "Drucksensor" } },
      { tag: "kontrol_paneli", label: { tr: "Kontrol paneli", en: "Control panel", de: "Bedienfeld" } },
      { tag: "acil_stop", label: { tr: "Acil stop butonu", en: "Emergency stop", de: "Not-Halt-Taster" } },
      { tag: "konveyor", label: { tr: "Konveyör", en: "Conveyor", de: "Förderband" } },
      { tag: "govde", label: { tr: "Gövde", en: "Housing", de: "Gehäuse" } },
    ],
  },
};

/** Örnek katalogdan model (demo sayfası ve Supabase'siz geliştirme için). */
export function ornekModel(slug: ProductSlug, locale: Locale): Model3D | null {
  const m = ORNEK[slug];
  if (!m) return null;
  return { glbUrl: m.glbUrl, parts: m.parts.map((p) => ({ tag: p.tag, label: p.label[locale] })) };
}

/**
 * Ürünün 3D modelini ve parçalarını getirir. Supabase bağlıysa yalnızca oradan (yayınlanmış ürün, RLS);
 * değilse örnek katalogdan. Model yoksa null.
 */
export async function modelGetir(slug: ProductSlug, locale: Locale): Promise<Model3D | null> {
  const db = getSupabase();
  if (!db) return ornekModel(slug, locale);

  const { data, error } = await db
    .from("products")
    .select("assets_3d(glb_url, created_at), parts(tag, label)")
    .eq("slug", slug)
    .maybeSingle();
  if (error || !data) return null;

  const assets = [...(data.assets_3d ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const glbUrl = assets[0]?.glb_url;
  if (!glbUrl) return null;
  return { glbUrl, parts: (data.parts ?? []).map((p) => ({ tag: p.tag, label: p.label })) };
}
