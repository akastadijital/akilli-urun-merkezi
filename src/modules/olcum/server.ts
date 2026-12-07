// Sahip: B. Ölçüm olayını analytics_events tablosuna yazar (yalnızca sunucuda çağrılır).
import type { TrackEvent } from "../../lib/contracts";
import { getSupabase } from "../../lib/supabase";

export type RecordResult = "stored" | "skipped" | "unknown_product";

/**
 * @param country IP'den türetilmiş 2 harfli ülke kodu (IP adresi saklanmaz) ya da null.
 * Supabase ortam değişkenleri yoksa (örnek veri modu) hiçbir şey yazmaz.
 */
export async function recordEvent(e: TrackEvent, country: string | null): Promise<RecordResult> {
  const db = getSupabase();
  if (!db) return "skipped";

  const { data: product, error: lookupError } = await db
    .from("products")
    .select("id")
    .eq("slug", e.productSlug)
    .eq("status", "published")
    .maybeSingle();
  if (lookupError) throw new Error(`products sorgusu başarısız: ${lookupError.message}`);
  if (!product) return "unknown_product";

  const { error } = await db.from("analytics_events").insert({
    product_id: product.id,
    session_id: e.sessionId,
    event: e.event,
    locale: e.locale,
    country,
  });
  if (error) throw new Error(`analytics_events yazımı başarısız: ${error.message}`);
  return "stored";
}
