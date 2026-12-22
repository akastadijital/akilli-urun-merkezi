// Sahip: A. Bayi okuma (sunucu). Bayi listesi firmanın ticari bilgisidir: anon okuyamaz, yalnızca kodu bilinen açık bayi döner.
import { getServiceSupabase, getSupabase } from "@/lib/supabase";
import { ACIK_OKUMA_ZAMAN_ASIMI_MS } from "@/lib/zaman-asimi";
import type { Bayi } from "./metin";

/** Supabase bağlı değilken (yerel örnek, uçtan uca test) */
const ORNEK: Bayi & { firma: string } = { firma: "ornek-makine", kod: "ornek-bayi", ad: "Örnek Bayi", whatsapp: "905000000001", eposta: null };

/** Bağlantıdaki bayi. Yoksa, kapalıysa ya da okunamazsa null: sayfa üreticinin iletişimiyle açılır. */
export async function bayiGetir(firmaSlug: string, kod: string | null): Promise<Bayi | null> {
  if (!kod) return null;
  if (!getSupabase()) return ORNEK.firma === firmaSlug && ORNEK.kod === kod ? ORNEK : null;
  const db = getServiceSupabase({ zamanAsimiMs: ACIK_OKUMA_ZAMAN_ASIMI_MS });
  if (!db) return null;
  const { data, error } = await db
    .from("dealers")
    .select("code, name, whatsapp, email, companies!inner(slug)")
    .eq("companies.slug", firmaSlug)
    .eq("code", kod)
    .eq("active", true)
    .maybeSingle<{ code: string; name: string; whatsapp: string | null; email: string | null }>();
  if (error) console.error("bayi okunamadı:", error.message);
  return data ? { kod: data.code, ad: data.name, whatsapp: data.whatsapp, eposta: data.email } : null;
}
