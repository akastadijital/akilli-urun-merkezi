import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Tarayıcıya açık (anon) istemci. Ortam değişkenleri yoksa null döner; çağıranlar
 * bu durumda src/lib/demo-data.ts örnek verisiyle çalışır.
 */
export function getSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

/**
 * SUNUCU TARAFI servis rolü istemcisi (RLS'i aşar; manual_chunks, chat_logs için). Yalnızca route handler /
 * sunucu kodunda çağrılır; anahtar asla istemciye gitmez. Anahtar yoksa null.
 * Hem secret (sb_secret_...) hem eski service_role anahtarı çalışır.
 */
export function getServiceSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}
