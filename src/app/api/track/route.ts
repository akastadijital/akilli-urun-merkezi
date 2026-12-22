// Sahip: B. Anonim ölçüm uç noktası. Kişisel veri alınmaz; geçersiz istek 400, büyük gövde 413, sınır aşımı 429.
// Tabloya yalnızca bu uç nokta (servis rolüyle) yazar; anon rolün doğrudan yazma izni yok (migration 20261208100000).
import { ilgiIsle } from "@/modules/bayi/ilgi";
import { recordEvent } from "@/modules/olcum/server";
import { sinirliGovdeOku } from "@/lib/govde";
import { AZAMI_GOVDE, istemciAnahtari, izinVar, olcumSinirlari } from "@/modules/olcum/hiz";
import { parseTrackEvent } from "@/lib/validate";

const COUNTRY = /^[A-Za-z]{2}$/;
const sinirlar = olcumSinirlari();

export async function POST(request: Request) {
  // Content-Length bildirilmemiş (chunked) gövde de sınırda kesilir; tamamı belleğe alınmaz.
  const govde = await sinirliGovdeOku(request, AZAMI_GOVDE);
  if (govde.tur === "buyuk") return new Response(null, { status: 413 });
  if (govde.tur === "hata") return new Response(null, { status: 400 });

  let body: unknown;
  try {
    body = JSON.parse(govde.metin);
  } catch {
    return new Response(null, { status: 400 });
  }
  const event = parseTrackEvent(body);
  if (!event) return new Response(null, { status: 400 });

  if (!izinVar(sinirlar, istemciAnahtari(request.headers), event.sessionId)) {
    return new Response(null, { status: 429, headers: { "retry-after": "600" } });
  }

  // Ülke, Cloudflare/Vercel başlığından; IP adresi saklanmaz.
  const raw = request.headers.get("cf-ipcountry") ?? request.headers.get("x-vercel-ip-country");
  const country = raw && COUNTRY.test(raw) ? raw.toUpperCase() : null;

  try {
    await recordEvent(event, country);
  } catch (err) {
    // Ölçüm hatası kullanıcıya yansımaz; sunucu günlüğüne yazılır.
    console.error("[track]", err instanceof Error ? err.message : err);
  }
  try {
    // Potansiyel müşteri (AR yerleştirme, teklif): kaydet ve bildir. Ölçüm yazımından bağımsız.
    await ilgiIsle(event, country);
  } catch (err) {
    console.error("[ilgi]", err instanceof Error ? err.message : err);
  }
  return new Response(null, { status: 204 });
}
