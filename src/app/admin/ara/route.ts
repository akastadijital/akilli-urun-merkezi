// Sahip: A. Ctrl+K aramasının verisi: firmalar ve ürünler. Yetki: src/proxy.ts (Basic Auth) + burada ayrıca.
import type { AramaOgesi } from "@/modules/isler/ara";
import { isVerisi } from "@/modules/isler/veri";
import { adminYetkisi } from "../yetki";

const BASLIK = { "Cache-Control": "no-store" };

export async function GET(istek: Request): Promise<Response> {
  const yetki = adminYetkisi(istek.headers.get("authorization"), process.env.ADMIN_KULLANICI, process.env.ADMIN_PAROLA);
  if (yetki !== "izin") return new Response("", { status: yetki === "kapali" ? 404 : 401, headers: BASLIK });
  const v = await isVerisi();
  if (v.durum === "yok") return Response.json({ neden: v.neden }, { status: 503, headers: BASLIK });
  const ogeler = v.veri.firmalar.flatMap((f): AramaOgesi[] => {
    const yol = `/admin/firmalar/${f.slug}`;
    const urunler = new Map(f.urunler.map((u) => [u.slug, u.ad]));
    for (const u of f.taslak?.veri.urunler ?? []) if (!urunler.has(u.slug)) urunler.set(u.slug, `${u.ad} ${u.model}`);
    return [{ ad: f.ad, alt: `Firma · ${f.slug}`, href: yol }, ...[...urunler].map(([slug, ad]) => ({ ad, alt: `${f.ad} · ${slug}`, href: `${yol}#${slug}` }))];
  });
  return Response.json({ ogeler }, { headers: BASLIK });
}
