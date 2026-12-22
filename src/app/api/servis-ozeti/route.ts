// Sahip: A. Servise giden Türkçe özet (src/lib/ai/servis-ozeti.ts). Konuşma tarayıcıdan gelir, saklanmaz, günlüğe yazılmaz.
import { pickProvider } from "@/lib/ai/provider";
import { servisOzetiMetni } from "@/lib/ai/servis-ozeti";
import { yardimciSinir } from "@/lib/ai/yardimci-sinir";
import { getDemoProduct, getProduct } from "@/lib/data";
import { AZAMI_SOHBET_GOVDE, sinirliGovdeOku } from "@/lib/govde";
import { parseServisOzeti } from "@/lib/validate";

const izin = yardimciSinir("servis-ozeti", 15, 40, 300);

export const maxDuration = 30;

export async function POST(request: Request) {
  const govde = await sinirliGovdeOku(request, AZAMI_SOHBET_GOVDE);
  if (govde.tur === "buyuk") return Response.json({ error: "too_large" }, { status: 413 });
  let body: unknown;
  try {
    body = govde.tur === "tamam" ? JSON.parse(govde.metin) : null;
  } catch {
    body = null;
  }
  const istek = parseServisOzeti(body);
  if (!istek) return Response.json({ error: "invalid_request" }, { status: 400 });
  try {
    if (!(await izin(request, istek.sessionId))) return Response.json({ error: "rate_limited" }, { status: 429 });
    const urun = await (istek.demo ? getDemoProduct(istek.productSlug) : getProduct(istek.productSlug));
    if (!urun) return Response.json({ error: "not_found" }, { status: 404 });
    return Response.json(await servisOzetiMetni(istek, `${urun.name} ${urun.model}`.trim(), pickProvider()));
  } catch (err) {
    console.error("/api/servis-ozeti hatası:", err instanceof Error ? err.message : err);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}
