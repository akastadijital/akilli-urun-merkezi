// Sahip: A. GS1 Digital Link çözümü (/01/<GTIN>[/21/<seri>] → /p/<slug>) iki rotanın ortak gövdesi.
import { getSlugByGtin } from "@/lib/data";
import { geciciHata } from "@/lib/export/hata";
import { pickLocale } from "@/lib/i18n";
import { gtin14, seriGecerli } from "./gtin";

export async function gs1Coz(istek: Request, gtin: string, seri?: string): Promise<Response> {
  const g = gtin14(gtin);
  if (!g || (seri !== undefined && !seriGecerli(seri))) return yok();
  let slug: string | null;
  try {
    slug = await getSlugByGtin(g);
  } catch (e) {
    // Veritabanı hatası/zaman aşımı "ürün yok" sayılmaz (404 okuyucuya kalıcı yanlış bilgi verir): 503, dilinde sayfa.
    console.error("gs1:", e instanceof Error ? e.message : e);
    return geciciHata(istek, pickLocale(istek.headers.get("accept-language")));
  }
  if (!slug) return yok();
  // 307: eşleme ileride değişebilir; /p/<slug> kalıcıdır, GTIN adresi ona taşınır.
  return Response.redirect(new URL(`/p/${slug}`, istek.url), 307);
}

const yok = () => new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
