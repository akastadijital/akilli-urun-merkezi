// Sahip: B. Sihirbazın çekirdek firma sorgusu (companies, yalnızca okuma; servis rolü, sunucu tarafı).
import { getServiceSupabase } from "@/lib/supabase";

export interface CekirdekFirma {
  slug: string;
  ad: string;
  logo: string | null;
}

/** Çekirdekte bu adresle firma varsa döner; yoksa, anahtar yoksa ya da okunamazsa null. */
export async function cekirdekFirma(slug: string): Promise<CekirdekFirma | null> {
  const sb = getServiceSupabase();
  if (!sb) return null;
  try {
    const r = await sb.from("companies").select("slug, name, logo_url").eq("slug", slug).maybeSingle();
    if (r.error || !r.data) return null;
    const c = r.data as { slug: string; name: string; logo_url: string | null };
    return { slug: c.slug, ad: c.name, logo: c.logo_url ?? null };
  } catch {
    return null;
  }
}

/** Sunucu anahtarı tanımlı mı (yazma ekranları anahtarsız kapalı gösterilir). */
export const servisVar = (): boolean => getServiceSupabase() !== null;
