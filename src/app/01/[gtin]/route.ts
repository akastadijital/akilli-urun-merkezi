// GS1 Digital Link çözücü: /01/<GTIN> → /p/<slug>. Barkod/QR okuyucuları (kasa, depo, ERP) GTIN adresini çözer.
import { getSlugByGtin } from "@/lib/data";
import { gtin14 } from "@/lib/gs1/gtin";

export async function GET(istek: Request, ctx: { params: Promise<{ gtin: string }> }) {
  const { gtin } = await ctx.params;
  const g = gtin14(gtin);
  const slug = g ? await getSlugByGtin(g) : null;
  if (!slug) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  // 307: eşleme ileride değişebilir; /p/<slug> kalıcıdır, GTIN adresi ona taşınır.
  return Response.redirect(new URL(`/p/${slug}`, istek.url), 307);
}
