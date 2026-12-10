// Sahip: A. Üretici onay bağlantısında kaynak PDF: yetki bağlantıdaki jeton (sayfayla aynı). Yalnızca bağlantı açıkken
// ya da onaylanmışken verilir. Bizim depodaki dosya özel kovadan kısa ömürlü imzalı adresle; üreticinin kendi
// sitesindeki PDF'e doğrudan yönlendirilir (yalnızca https).
import { allowRequest, createRateLimiter } from "@/lib/ai/ratelimit";
import { safeHttpUrl } from "@/lib/export/html";
import { imzaliPdfAdresi, kendiPdfYolu, yayinOneki, yonlendir } from "@/lib/export/pdf-depo";
import { getServiceSupabase } from "@/lib/supabase";
import { istekOku } from "@/modules/onay/deposu";
import { jetonGecerliMi, jetonOzeti } from "@/modules/onay/jeton";

const sinir = createRateLimiter({ limit: 60, windowMs: 10 * 60_000 });
const YOK = () => Response.json({ error: "not_found" }, { status: 404, headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request, { params }: { params: Promise<{ jeton: string }> }) {
  const { jeton } = await params;
  if (!jetonGecerliMi(jeton)) return YOK();
  const h = request.headers;
  const ip =
    h.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    h.get("cf-connecting-ip") ||
    h.get("x-real-ip") ||
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "bilinmiyor";
  if (!allowRequest(sinir, ip)) return Response.json({ error: "rate_limited" }, { status: 429 });

  const r = await istekOku(jetonOzeti(jeton));
  if (!r.tamam) return Response.json({ error: "unavailable" }, { status: 503 });
  if (r.veri === "yok" || (r.veri.durum !== "open" && r.veri.durum !== "approved")) return YOK();

  const sb = getServiceSupabase();
  const adres = r.veri.kilavuz.pdf;
  const yol = sb ? kendiPdfYolu(adres, yayinOneki(sb)) : null;
  if (sb && yol) {
    const imzali = await imzaliPdfAdresi(sb, yol);
    return imzali ? yonlendir(imzali) : YOK();
  }
  const dis = safeHttpUrl(adres);
  return dis && dis.startsWith("https://") ? yonlendir(dis) : YOK();
}
