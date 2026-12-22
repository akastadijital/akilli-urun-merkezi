// Sahip: A. Firmanın basılı belgelere ve QR'a yazılacak kök adresi: doğrulanmış kendi alan adı, yoksa sitenin adresi.
import { getServiceSupabase } from "@/lib/supabase";

export async function firmaKoku(firma: string, site: string | null): Promise<string | null> {
  const sb = getServiceSupabase();
  if (!sb) return site;
  const r = await sb.from("companies").select("custom_domain, domain_verified_at").eq("slug", firma).maybeSingle<{ custom_domain: string | null; domain_verified_at: string | null }>();
  // Okunamazsa sitenin adresi: o adres her zaman açılır.
  return !r.error && r.data?.custom_domain && r.data.domain_verified_at ? `https://${r.data.custom_domain}` : site;
}
