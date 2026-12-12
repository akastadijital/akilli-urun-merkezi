import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ACIK_OKUMA_ZAMAN_ASIMI_MS } from "./zaman-asimi";

export { ACIK_OKUMA_ZAMAN_ASIMI_MS };

/**
 * Tarayıcıya açık (anon) istemci. Ortam değişkenleri yoksa null döner; çağıranlar
 * bu durumda src/lib/demo-data.ts örnek verisiyle çalışır. İstekler süre sınırlı: veritabanı takılırsa
 * kalıcı QR sayfası süresiz beklemez.
 */
export function getSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false },
    db: { timeout: ACIK_OKUMA_ZAMAN_ASIMI_MS },
  });
}

/**
 * SUNUCU TARAFI servis rolü istemcisi (RLS'i aşar; manual_chunks, chat_logs için). Yalnızca route handler /
 * sunucu kodunda çağrılır; anahtar asla istemciye gitmez. Anahtar yoksa null.
 * Hem secret (sb_secret_...) hem eski service_role anahtarı çalışır.
 * Süre sınırı varsayılan olarak yok: panelin yedek, büyük kılavuz aktarımı ve dosya yüklemesi uzun sürebilir.
 * Herkese açık uçlar (kılavuz indirme, sohbet, ölçüm, onay sayfası okuması) `{ zamanAsimiMs: ACIK_OKUMA_ZAMAN_ASIMI_MS }`
 * verir. Yan etkili yazmada (yayınlama) verilmez: istemci vazgeçse de veritabanı işlemi sürüp tamamlanabilir.
 */
export function getServiceSupabase(secenek: { zamanAsimiMs?: number } = {}): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false },
    ...(secenek.zamanAsimiMs ? { db: { timeout: secenek.zamanAsimiMs } } : {}),
  });
}
