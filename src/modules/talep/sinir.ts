// Sahip: A. /api/talep sınırı: bellek içi + veritabanında ortak (hiz-siniri.ts). Sınır yalnızca panel kaydını durdurur;
// kullanıcının WhatsApp/e-posta mesajı bu uçtan geçmez.
import { allowRequest, createRateLimiter } from "@/lib/ai/ratelimit";
import { dagitikIzin, istemciIp } from "@/lib/hiz-siniri";
import { getServiceSupabase } from "@/lib/supabase";
import { ACIK_OKUMA_ZAMAN_ASIMI_MS } from "@/lib/zaman-asimi";
import type { Talep } from "./deposu";

const ON_DAKIKA = 10 * 60;
const SAAT = 60 * 60;
const GUN = 24 * SAAT;

/**
 * Ürün tavanı en son sayılır: kendi sınırına takılan istemci ürünün hakkını tüketemez. Tek istemcinin günlük hakkı (60)
 * ürünün saatlik tavanından (100) küçüktür: bir kişi ürünün kayıtlarını durduramaz; dağıtık saldırıda da en geç bir saatte açılır.
 */
const KURALLAR = [
  { tur: "talep:oturum", deger: (t: Talep) => t.sessionId, sinir: 20, pencereSn: ON_DAKIKA },
  { tur: "talep:ip", deger: (_t: Talep, ip: string) => ip, sinir: 20, pencereSn: ON_DAKIKA },
  { tur: "talep:ip-gun", deger: (_t: Talep, ip: string) => ip, sinir: 60, pencereSn: GUN },
  { tur: "talep:urun", deger: (t: Talep) => t.productSlug, sinir: 100, pencereSn: SAAT },
].map((k) => ({ ...k, bellek: createRateLimiter({ limit: k.sinir, windowMs: k.pencereSn * 1000 }) }));

export async function talepIzni(h: Headers, t: Talep): Promise<boolean> {
  const ip = istemciIp(h);
  const sb = getServiceSupabase({ zamanAsimiMs: ACIK_OKUMA_ZAMAN_ASIMI_MS });
  for (const k of KURALLAR) {
    const deger = k.deger(t, ip);
    if (!allowRequest(k.bellek, deger)) return false;
    if (!(await dagitikIzin(sb, [{ tur: k.tur, deger, sinir: k.sinir }], k.pencereSn))) return false;
  }
  return true;
}
