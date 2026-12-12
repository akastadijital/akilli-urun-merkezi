// Sahip: A. AI servis asistanı uç noktası. Sözleşme: ChatRequest -> ChatAnswer (src/lib/contracts.ts).
// Akış: doğrula -> hız sınırı -> onaylı kılavuz parçalarını getir -> ara -> (varsa LLM) -> kaynak sayfayla cevap.
// Bilmiyorsa uydurmaz (handoff), riskte uyarı verir; chat_logs'a yalnızca konu özeti yazılır.
import type { ChatAnswer, ChatRequest } from "@/lib/contracts";
import { answerQuestion } from "@/lib/ai/answer";
import { messages } from "@/lib/ai/messages";
import { pickProvider } from "@/lib/ai/provider";
import { allowRequest, createRateLimiter } from "@/lib/ai/ratelimit";
import { detectRisk, riskTurleri } from "@/lib/ai/risk";
import { createDemoStore, createSupabaseLogger, createSupabaseStore, type ChatLogger, type ChunkStore } from "@/lib/ai/store";
import { dagitikIzin, istemciIp } from "@/lib/hiz-siniri";
import { AZAMI_SOHBET_GOVDE, sinirliGovdeOku } from "@/lib/govde";
import { getServiceSupabase } from "@/lib/supabase";
import { ACIK_OKUMA_ZAMAN_ASIMI_MS } from "@/lib/zaman-asimi";
import { parseChatRequest } from "@/lib/validate";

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

/**
 * Kılavuza ulaşılamadığında (servis anahtarı yok, iç hata, veritabanı zaman aşımı) cevap: uydurmaz, servise aktarır.
 * Riskli soruda kırmızı uyarı yine başta durur; normal yoldaki kural (src/lib/ai/answer.ts): risk konuşmanın HERHANGİ bir
 * kullanıcı turunda sayılır, uyarı riskin türünü söyler. Kılavuz okunamadığı için 3D'de seçili parçanın risk bayrağı bilinmez.
 */
function aktarmaCevabi(req: ChatRequest): ChatAnswer {
  const msg = messages[req.locale];
  const sorular = [req.question, ...(req.history ?? []).filter((t) => t.role === "user").map((t) => t.text)];
  if (!sorular.some((s) => detectRisk(s))) return { answer: msg.handoff, sources: [], risk: false, handoff: true };
  const turler = riskTurleri(sorular.join(" "));
  const uyari = turler.length > 0 ? msg.riskTurlu(turler.map((t) => msg.riskAdi[t])) : msg.risk;
  return { answer: `${uyari}\n\n${msg.handoff}`, sources: [], risk: true, handoff: true, warning: uyari };
}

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
  const req = parseChatRequest(body);
  if (!req) return Response.json({ error: "invalid_request" }, { status: 400 });

  if (!allowRequest(perSession, req.sessionId) || !allowRequest(perIp, clientIp(request)) || !allowRequest(globalCeiling, "tum")) {
    return Response.json({ error: "rate_limited" }, { status: 429 });
  }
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
  if (!dagitik) return Response.json({ error: "rate_limited" }, { status: 429 });

  const backend = resolveBackend();
  if (!backend) return Response.json(aktarmaCevabi(req));

  try {
    // Demo sohbeti gerçek ürün istatistiğine (chat_logs, aylık rapor) karışmaz: kayıt yazılmaz.
    const answer = await answerQuestion(req, { ...backend, log: req.demo ? undefined : backend.log, provider: pickProvider() });
    if (!answer) return Response.json({ error: "not_found" }, { status: 404 });
    return Response.json(answer);
  } catch (err) {
    console.error("/api/chat hatası:", err instanceof Error ? err.message : err);
    // Hata durumunda da uydurmayız: servise aktar (riskli soruda uyarıyla).
    return Response.json(aktarmaCevabi(req), { status: 503 });
  }
}
