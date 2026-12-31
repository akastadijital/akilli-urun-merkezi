// Sahip: A. GET /admin/firmalar/<firma>/seri/<ürün>/csv → teslim kaydı (Excel). /admin altında: src/proxy.ts Basic Auth'tan geçirir, rota da denetler.
import { teslimCsv } from "@/modules/seri/seri";
import { urunSerileri } from "@/modules/seri/veri";
import { rotaEngeli } from "../../../../../yetki";

export async function GET(istek: Request, ctx: RouteContext<"/admin/firmalar/[slug]/seri/[urun]/csv">) {
  const engel = rotaEngeli(istek);
  if (engel) return engel;
  const { slug, urun } = await ctx.params;
  const s = await urunSerileri(slug, urun);
  const bas = { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" };
  if (!s) return new Response("Ürün bulunamadı.", { status: 404, headers: bas });
  if (s.durum === "yok") return new Response(s.neden, { status: 503, headers: bas });
  return new Response(teslimCsv(s.veri.makineler), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${urun}-seri-kaydi.csv"`, "Cache-Control": "no-store" },
  });
}
