// Sahip: A. Teslim paketinin HTTP cevabı: panel ve müşteri sayfası aynı zip'i verir. Yetkiyi çağıran denetler.
import { zipSync } from "fflate";
import { SITE_URL } from "@/app/(site)/site";
import { getServiceSupabase } from "@/lib/supabase";
import { bugunTr } from "@/lib/tarih";
import { teslimDosyalari } from "./paket";
import { EksikDosya, teslimVerisi } from "./veri";

export const metin = (durum: number, m: string, ek: Record<string, string> = {}) =>
  new Response(m, { status: durum, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", ...ek } });

export async function teslimYaniti(slug: string): Promise<Response> {
  const sb = getServiceSupabase();
  if (!sb) return metin(503, "Sunucu anahtarı yok; paket hazırlanamaz.");
  try {
    const v = await teslimVerisi(sb, slug, SITE_URL);
    if (!v) return metin(404, "Firma bulunamadı.");
    if (v.urunler.length === 0) return metin(409, "Bu firmanın yayında ürünü yok.");
    const tarih = bugunTr();
    const zip = zipSync(teslimDosyalari(v.firma, v.urunler, tarih), { level: 6 });
    return new Response(new Uint8Array(zip), {
      headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${slug}-teslim-${tarih}.zip"`, "Cache-Control": "no-store" },
    });
  } catch (e) {
    console.error("teslim paketi:", e instanceof Error ? e.message : e);
    return metin(502, e instanceof EksikDosya ? `Bir dosya depodan okunamadı (${e.message}); eksik paket hazırlanmadı.` : "Paket hazırlanamadı; veritabanına ulaşılamadı.");
  }
}
