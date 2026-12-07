// Sahip: B. Anonim ölçüm uç noktası. Kişisel veri alınmaz; geçersiz istek 400.
import { recordEvent } from "@/modules/olcum/server";
import { parseTrackEvent } from "@/lib/validate";

const COUNTRY = /^[A-Za-z]{2}$/;

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(null, { status: 400 });
  }
  const event = parseTrackEvent(body);
  if (!event) return new Response(null, { status: 400 });

  // Ülke, Cloudflare/Vercel başlığından; IP adresi okunmaz ve saklanmaz.
  const raw = request.headers.get("cf-ipcountry") ?? request.headers.get("x-vercel-ip-country");
  const country = raw && COUNTRY.test(raw) ? raw.toUpperCase() : null;

  try {
    await recordEvent(event, country);
  } catch (err) {
    // Ölçüm hatası kullanıcıya yansımaz; sunucu günlüğüne yazılır.
    console.error("[track]", err instanceof Error ? err.message : err);
  }
  return new Response(null, { status: 204 });
}
