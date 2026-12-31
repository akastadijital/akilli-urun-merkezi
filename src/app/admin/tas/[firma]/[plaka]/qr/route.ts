// Sahip: A. Plakanın QR'ı (PNG). /admin altında: src/proxy.ts Basic Auth'tan geçirir, rota da denetler; QR herkese açık adresi taşır.
import { SITE_URL } from "@/app/(site)/site";
import { qrPng } from "@/modules/demo/qr-png";
import { plakaYolu } from "@/modules/tas/adres";
import { tasFirmasi } from "../../../veri";
import { rotaEngeli } from "../../../../yetki";

const metin = (durum: number, m: string) => new Response(m, { status: durum, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

export async function GET(istek: Request, ctx: { params: Promise<{ firma: string; plaka: string }> }) {
  const engel = rotaEngeli(istek);
  if (engel) return engel;
  const { firma, plaka } = await ctx.params;
  if (!SITE_URL) return metin(409, "Site adresi tanımlı değil; QR basılamaz.");
  const s = await tasFirmasi(firma);
  if (!s.tamam) return metin(503, s.neden);
  if (!s.veri?.stone_slabs.some((p) => p.code === plaka && p.status === "published")) return metin(404, "Plaka yayında değil.");
  const png = qrPng(`${SITE_URL}${plakaYolu(firma, plaka)}`, { olcek: 12, kenar: 4 });
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png", "Content-Disposition": `attachment; filename="${firma}-${plaka}-qr.png"`, "Cache-Control": "no-store" },
  });
}
