import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Tarayıcıya açık (anon) istemci. Ortam değişkenleri yoksa null döner; çağıranlar
 * bu durumda src/lib/demo-data.ts örnek verisiyle çalışır.
 * Servis rolü anahtarı (SUPABASE_SERVICE_ROLE_KEY) için ayrı, yalnızca sunucuda kullanılan
 * bir istemci gerekir; o PR'da eklenir (chat_logs yazımı).
 */
export function getSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}
