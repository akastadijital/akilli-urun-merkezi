// GS1 Digital Link, seri numaralı biçim: /01/<GTIN>/21/<seri> → /p/<slug>. Seri şimdilik yalnızca doğrulanır.
import { getSlugByGtin } from "@/lib/data";
import { gtin14, seriGecerli } from "@/lib/gs1/gtin";

export async function GET(istek: Request, ctx: { params: Promise<{ gtin: string; serial: string }> }) {
  const { gtin, serial } = await ctx.params;
  const g = gtin14(gtin);
  const slug = g && seriGecerli(serial) ? await getSlugByGtin(g) : null;
  if (!slug) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  return Response.redirect(new URL(`/p/${slug}`, istek.url), 307);
}
