// Sahip: A. Bayinin raf bağlantısının QR'ı (PNG). /admin altında: src/proxy.ts Basic Auth'tan geçirir, rota da denetler; QR herkese açık adresi taşır.
import { SITE_URL } from "@/app/(site)/site";
import { BAYI_KODU } from "@/modules/bayi/metin";
import { qrPng } from "@/modules/demo/qr-png";
import { firmaKoku } from "@/modules/panel/firma-koku";
import { rotaEngeli } from "../../../../yetki";

const metin = (durum: number, m: string) => new Response(m, { status: durum, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

export async function GET(istek: Request, ctx: { params: Promise<{ slug: string; kod: string }> }) {
  const engel = rotaEngeli(istek);
  if (engel) return engel;
  const { slug, kod } = await ctx.params;
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(slug) || !BAYI_KODU.test(kod)) return metin(400, "Geçersiz adres.");
  const kok = await firmaKoku(slug, SITE_URL);
  if (!kok) return metin(409, "Site adresi tanımlı değil; QR basılamaz.");
  const png = qrPng(`${kok}/c/${slug}?bayi=${kod}`, { olcek: 12, kenar: 4 });
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png", "Content-Disposition": `attachment; filename="${slug}-${kod}-qr.png"`, "Cache-Control": "no-store" },
  });
}
