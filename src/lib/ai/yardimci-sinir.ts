// Sahip: A. Sohbetin yardımcı uçlarının (servis özeti, fotoğraf) hız sınırı: bellek içi + veritabanında ortak (hiz-siniri.ts).
import { dagitikIzin, istemciIp } from "@/lib/hiz-siniri";
import { getServiceSupabase } from "@/lib/supabase";
import { ACIK_OKUMA_ZAMAN_ASIMI_MS } from "@/lib/zaman-asimi";
import { allowRequest, createRateLimiter } from "./ratelimit";

const PENCERE_MS = 10 * 60_000;

export function yardimciSinir(ad: string, oturumSiniri: number, ipSiniri: number, genelSinir: number) {
  const oturum = createRateLimiter({ limit: oturumSiniri, windowMs: PENCERE_MS });
  const ip = createRateLimiter({ limit: ipSiniri, windowMs: PENCERE_MS });
  const genel = createRateLimiter({ limit: genelSinir, windowMs: PENCERE_MS });
  return async (request: Request, sessionId: string): Promise<boolean> => {
    const adres = istemciIp(request.headers);
    if (!allowRequest(oturum, sessionId) || !allowRequest(ip, adres) || !allowRequest(genel, "tum")) return false;
    return dagitikIzin(
      getServiceSupabase({ zamanAsimiMs: ACIK_OKUMA_ZAMAN_ASIMI_MS }),
      [
        { tur: `${ad}:oturum`, deger: sessionId, sinir: oturumSiniri },
        { tur: `${ad}:ip`, deger: adres, sinir: ipSiniri },
        { tur: `${ad}:tum`, deger: "tum", sinir: genelSinir },
      ],
      PENCERE_MS / 1000,
    );
  };
}
