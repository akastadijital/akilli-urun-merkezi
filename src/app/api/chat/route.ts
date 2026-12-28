// Sahip: A. AI servis asistanı uç noktası. Sözleşme: ChatRequest -> ChatAnswer (src/lib/contracts.ts).
// Akış: doğrula -> hız sınırı -> onaylı kılavuz parçalarını getir -> ara -> (varsa LLM) -> kaynak sayfayla cevap.
// Bilmiyorsa uydurmaz (handoff), riskte uyarı verir; chat_logs'a yalnızca konu özeti yazılır.
import type { ChatAnswer, ChatRequest } from "@/lib/contracts";
import { cokDilliCevap, kullaniciDili, sabitAktarma, sabitMetin } from "@/lib/ai/cok-dilli";
import { ekDilMi } from "@/lib/ai/diller";
import { pickProvider } from "@/lib/ai/provider";
import { allowRequest, createRateLimiter } from "@/lib/ai/ratelimit";
import { createDemoStore, createSupabaseLogger, createSupabaseStore, type ChatLogger, type ChunkStore } from "@/lib/ai/store";
import { dagitikIzin, istemciIp } from "@/lib/hiz-siniri";
import { AZAMI_SOHBET_GOVDE, sinirliGovdeOku } from "@/lib/govde";
import { getServiceSupabase } from "@/lib/supabase";
import { ACIK_OKUMA_ZAMAN_ASIMI_MS } from "@/lib/zaman-asimi";
import { parseChatRequest } from "@/lib/validate";
import { taniAcik } from "@/lib/ai/tani";
import type { GolgeCumlesi } from "@/lib/ai/answer";
import { golgeDenetci } from "@/modules/cevap-denetci/golge";
import { denetciPuani } from "@/modules/cevap-denetci/model";
import { onbelleksizCalistir } from "@/lib/ai/butce";

const perSession = createRateLimiter({ limit: 20, windowMs: 10 * 60_000 });
const perIp = createRateLimiter({ limit: 60, windowMs: 10 * 60_000 });
// Oturum kimliği ve (taklit edilebilen) IP başlıkları döndürülerek aşılabildiği için, LLM maliyetini sınırlayan genel tavan:
// örnek başına 10 dakikada en çok 600 soru. Aynı sınırlar veritabanında bütün örnekler için ortak sayılır (dagitikIzin).
const globalCeiling = createRateLimiter({ limit: 600, windowMs: 10 * 60_000 });

// Önce platformun kendi yazdığı başlıklar (istemci taklit edemez), en son x-forwarded-for (src/lib/hiz-siniri.ts).
const clientIp = (request: Request): string => istemciIp(request.headers);

/** Supabase ayarlıysa servis rolüyle gerçek veri; hiç ayarlı değilse örnek veri; ayarlı ama anahtar yoksa güvenli yol (aktarma). */
function resolveBackend(): { store: ChunkStore; log?: ChatLogger } | null {
  // Veritabanı süre sınırlı (LLM çağrıları ayrı, kendi süreleriyle: src/lib/ai/provider.ts).
  const service = getServiceSupabase({ zamanAsimiMs: ACIK_OKUMA_ZAMAN_ASIMI_MS });
  if (service) return { store: createSupabaseStore(service), log: createSupabaseLogger(service) };
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return { store: createDemoStore() };
  console.warn("SUPABASE_SERVICE_ROLE_KEY yok: /api/chat kılavuz parçalarını okuyamaz, her soruyu servise aktarır.");
  return null;
}

// Kılavuz okunamadı (arıza, ayar eksiği): "kılavuzda bulamadım" demek yanıltır, kullanıcı bilginin kılavuzda olmadığını sanar.
// Özne asistan: makinedeki basılı kılavuz ve sayfadaki PDF kullanılabilir kalır (çeviri denetimi önerisi).
const ULASILAMIYOR: Record<ChatRequest["locale"], string> = {
  tr: "Asistan teknik bir sorun nedeniyle şu an kılavuza erişemiyor. Yanlış yönlendirmemek için tahmin yürütmüyorum; biraz sonra tekrar deneyin ya da yetkili servise başvurun.",
  en: "The assistant cannot access the manual right now due to a technical problem. To avoid misleading you, I will not guess; please try again a little later or contact an authorized service.",
  de: "Der Assistent kann wegen eines technischen Problems gerade nicht auf die Betriebsanleitung zugreifen. Um Sie nicht in die Irre zu führen, spekuliere ich nicht; bitte versuchen Sie es etwas später erneut oder wenden Sie sich an den autorisierten Service.",
};

/**
 * Kılavuza sorulamadan verilen cevap (hız sınırı, servis anahtarı yok, iç hata, veritabanı zaman aşımı): uydurmaz, servise
 * aktarır; kullanıcının dilinde. Riskli soruda kırmızı uyarı yine başta durur: risk konuşmanın HERHANGİ bir kullanıcı turunda
 * sayılır, 3D'de seçili parçanın etiketi de taranır (örn. basinc_sensoru, isitici). tr/en/de dışındaki dilde risk okunamadığı
 * için uyarı her zaman vardır (şüphede uyar).
 */
function aktarmaCevabi(req: ChatRequest, metin?: string): ChatAnswer {
  const dil = kullaniciDili(req);
  const yerel = dil === "tr" || dil === "de" ? ULASILAMIYOR[dil] : ekDilMi(dil) ? sabitMetin(dil).teknikSorun : ULASILAMIYOR.en;
  return sabitAktarma(dil, metin ?? yerel, [
    req.question,
    ...(req.history ?? []).filter((t) => t.role === "user").map((t) => t.text),
    ...(req.partContext ? [req.partContext.split("_").join(" ")] : []),
  ]);
}

// Hız sınırı: soru işlenmedi; riskli soruda uyarı yine başta durur.
const hizSiniriCevabi = (req: ChatRequest) =>
  Response.json({ error: "rate_limited", ...aktarmaCevabi(req, sabitMetin(kullaniciDili(req)).hizSiniri) }, { status: 429 });

/**
 * Tam kılavuzda en uzun yol ~105 sn (answer.ts DUZELTME_SON_MS + bir tam kılavuz çağrı payı, provider.ts); tarayıcı 120 sn bekler.
 * Barındırmanın varsayılanı daha kısa olabilir.
 */
export const maxDuration = 115;

export async function POST(request: Request) {
  const govde = await sinirliGovdeOku(request, AZAMI_SOHBET_GOVDE);
  if (govde.tur === "buyuk") return Response.json({ error: "too_large" }, { status: 413 });
  if (govde.tur === "hata") return Response.json({ error: "invalid_json" }, { status: 400 });
  let body: unknown;
  try {
    body = JSON.parse(govde.metin);
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }
  // Cevap (ve aktarma/hız sınırı metinleri) sorunun dilinde; kılavuz ziyaretçinin açtığı sayfanın dilinden (`locale`) seçilir.
  const req = parseChatRequest(body);
  if (!req) return Response.json({ error: "invalid_request" }, { status: 400 });

  if (!allowRequest(perSession, req.sessionId) || !allowRequest(perIp, clientIp(request)) || !allowRequest(globalCeiling, "tum")) {
    return hizSiniriCevabi(req);
  }
  // Buradan sonraki her beklenmeyen hata (örn. bozuk Supabase adresinde istemci kurulumu) da 503 aktarma yoluna düşer:
  // riskli soruda uyarı kaybolmaz, istemci genel hata göstermez.
  try {
    // Bellek sınırı yalnızca bu örneği görür; birden çok örnekte (sunucusuz) ortak tavan veritabanında.
    const dagitik = await dagitikIzin(
      getServiceSupabase({ zamanAsimiMs: ACIK_OKUMA_ZAMAN_ASIMI_MS }),
      [
        { tur: "sohbet:oturum", deger: req.sessionId, sinir: perSession.limit },
        { tur: "sohbet:ip", deger: clientIp(request), sinir: perIp.limit },
        { tur: "sohbet:tum", deger: "tum", sinir: globalCeiling.limit },
      ],
      perIp.windowMs / 1000,
    );
    if (!dagitik) return hizSiniriCevabi(req);

    const backend = resolveBackend();
    if (!backend) return Response.json(aktarmaCevabi(req));

    // Demo sohbeti gerçek ürün istatistiğine (chat_logs, aylık rapor) karışmaz: kayıt yazılmaz.
    const tanilar: string[] = [];
    const tani = taniAcik(request) ? (ad: string, veri: string) => void tanilar.push(`${ad}: ${veri}`) : undefined;
    const cumleler: GolgeCumlesi[] = [];
    const sor = () =>
      cokDilliCevap(req, {
        ...backend,
        log: req.demo ? undefined : backend.log,
        provider: pickProvider(),
        sayfaDili: req.locale,
        // Ana yol tam kılavuz (kararlar.md 2026-12-20); AI_KILAVUZ_MODU=parca acil geri dönüş içindir.
        mod: process.env.AI_KILAVUZ_MODU === "parca" ? "parca" : "tam",
        // Cevap denetçisi varsayılan olarak yalnız ölçülür, cevabı değiştirmez; CEVAP_DENETCISI=acik ise kuralların atacağı cümleyi
        // geri alabilir (kararlar.md 2026-12-28).
        ...(process.env.CEVAP_DENETCISI === "acik" ? { denetci: denetciPuani } : {}),
        ...(tani ? { tani, golge: (x: GolgeCumlesi) => void cumleler.push(x) } : {}),
      });
    // Ölçüm kipinde cevap önbelleği atlanır (tekrarlı koşu her seferinde gerçek çağrı yapsın).
    const answer = await (tani ? onbelleksizCalistir(sor) : sor());
    if (!answer) return Response.json({ error: "not_found" }, { status: 404 });
    if (tani) await golgeDenetci(cumleler, tani);
    return Response.json(tani ? { ...answer, tani: tanilar } : answer);
  } catch (err) {
    console.error("/api/chat hatası:", err instanceof Error ? err.message : err);
    // Hata durumunda da uydurmayız: servise aktar (riskli soruda uyarıyla).
    return Response.json(aktarmaCevabi(req), { status: 503 });
  }
}
