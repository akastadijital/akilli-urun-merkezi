// Sahip: B. Sihirbaz adım 8: GET /admin/kurulum/<firma>/qr/<urun> → ürün sayfasının QR'ı (PNG, indirme).
// /admin altında olduğu için src/proxy.ts (matcher /admin/:path*) Basic Auth'tan geçirir. Kurallar: qr-etiket.ts.
import { SITE_URL } from "@/app/(site)/site";
import { qrYaniti } from "@/modules/kurulum/qr-etiket";

export async function GET(_istek: Request, ctx: RouteContext<"/admin/kurulum/[firma]/qr/[urun]">) {
  const { firma, urun } = await ctx.params;
  return qrYaniti(firma, urun, SITE_URL);
}
