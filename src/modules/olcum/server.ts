// Sahip: B. Ölçüm olayını analytics_events tablosuna yazar (yalnızca sunucuda çağrılır).
import type { TrackEvent } from "../../lib/contracts";
import { getServiceSupabase } from "../../lib/supabase";
import { ACIK_OKUMA_ZAMAN_ASIMI_MS } from "../../lib/zaman-asimi";

export type RecordResult = "stored" | "skipped" | "unknown_product" | "unknown_manual";

/**
 * @param country IP'den türetilmiş 2 harfli ülke kodu (IP adresi saklanmaz) ya da null.
 * Servis rolüyle yazar: anon rolün analytics_events'e yazma izni yok (hız sınırı atlanamasın diye).
 * SUPABASE_SERVICE_ROLE_KEY yoksa (örnek veri modu, yerel geliştirme) hiçbir şey yazmaz.
 * Servis rolü RLS'i aştığı için "yalnızca yayınlanmış ürün" koşulu aşağıda açıkça uygulanır.
 */
export async function recordEvent(e: TrackEvent, country: string | null): Promise<RecordResult> {
  const db = getServiceSupabase({ zamanAsimiMs: ACIK_OKUMA_ZAMAN_ASIMI_MS });
  if (!db) return "skipped";

  const { data: product, error: lookupError } = await db
    .from("products")
    .select("id")
    .eq("slug", e.productSlug)
    .eq("status", "published")
    .maybeSingle();
  if (lookupError) throw new Error(`products sorgusu başarısız: ${lookupError.message}`);
  if (!product) return "unknown_product";

  // Açılan bölüm: yalnızca bu ürünün yayınlanmış (ya da yerini yenisine bırakmış) kılavuzuna yazılır.
  let bolum = {};
  if (e.section) {
    const { data: manual, error: manualError } = await db
      .from("manuals")
      .select("id")
      .eq("product_id", product.id)
      .eq("locale", e.section.locale)
      .eq("revision", e.section.revision)
      .in("status", ["published", "superseded"])
      .maybeSingle();
    if (manualError) throw new Error(`manuals sorgusu başarısız: ${manualError.message}`);
    if (!manual) return "unknown_manual";
    bolum = { manual_id: manual.id, section_no: e.section.no };
  }

  const { error } = await db.from("analytics_events").insert({
    product_id: product.id,
    session_id: e.sessionId,
    event: e.event,
    locale: e.locale,
    country,
    ...bolum,
  });
  if (error) throw new Error(`analytics_events yazımı başarısız: ${error.message}`);
  return "stored";
}
