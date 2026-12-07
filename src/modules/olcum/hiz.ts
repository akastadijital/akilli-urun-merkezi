// Sahip: B. /api/track hız sınırı (bellek içi, sunucu örneği başına; kalıcı ikinci katman veritabanında:
// migration 20261208100000_ext_olcum_hiz_siniri.sql, oturum başına saatte 100 olay).
// IP adresi yalnızca bellek içinde sayaç anahtarı olarak kullanılır; saklanmaz, günlüğe yazılmaz.
import { allowRequest, createRateLimiter, type RateLimiter } from "@/lib/ai/ratelimit";

/** Ölçüm gövdesi küçük bir JSON'dur (~150 bayt); büyüğü okumadan reddedilir. */
export const AZAMI_GOVDE = 2048;

const PENCERE = 10 * 60_000;

export interface OlcumSinirlari {
  oturum: RateLimiter;
  ip: RateLimiter;
}

/** Oturum: 10 dakikada 60 olay (gerçek kullanım birkaç düzine). IP: 10 dakikada 300 (fabrika ağı arkasında çok kullanıcı). */
export function olcumSinirlari(): OlcumSinirlari {
  return {
    oturum: createRateLimiter({ limit: 60, windowMs: PENCERE }),
    ip: createRateLimiter({ limit: 300, windowMs: PENCERE }),
  };
}

/** Sayaç anahtarı için istemci IP'si: önce CDN'in güvenilir başlığı, sonra x-forwarded-for'un ilk değeri. */
export function istemciAnahtari(h: Headers): string {
  return (
    h.get("cf-connecting-ip")?.trim() ||
    h.get("x-real-ip")?.trim() ||
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "bilinmiyor"
  );
}

/** Content-Length bildirilmiş ve sınırı aşıyorsa true. */
export function govdeCokBuyuk(h: Headers): boolean {
  const n = Number(h.get("content-length"));
  return Number.isFinite(n) && n > AZAMI_GOVDE;
}

/** IP sınırı önce: aşılmışsa oturum sayacı hiç artmaz. */
export function izinVar(s: OlcumSinirlari, ip: string, oturum: string, simdi = Date.now()): boolean {
  return allowRequest(s.ip, ip, simdi) && allowRequest(s.oturum, oturum, simdi);
}
