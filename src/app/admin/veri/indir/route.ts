// Tek tıkla yedek: bütün veriyi zip olarak indirir. GET /admin/veri/indir[?dosya=0]
// Yetki: src/proxy.ts (Basic Auth) + burada ayrıca (derinlemesine savunma).
import { getServiceSupabase } from "@/lib/supabase";
import { atlananOzeti, yedekDosyaAdi } from "@/modules/yedek/bicim";
import { yedekOlustur } from "@/modules/yedek/disa-aktar";
import { adminYetkisi } from "../../yetki";

export const maxDuration = 300;

export async function GET(istek: Request): Promise<Response> {
  const yetki = adminYetkisi(istek.headers.get("authorization"), process.env.ADMIN_KULLANICI, process.env.ADMIN_PAROLA);
  if (yetki === "kapali") return new Response(null, { status: 404 });
  if (yetki === "red") {
    return new Response("Yetkisiz.", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="admin"' } });
  }
  const sb = getServiceSupabase();
  if (!sb) return new Response("Sunucu anahtarı yok; yedek alınamaz.", { status: 503 });
  const dosyalarla = new URL(istek.url).searchParams.get("dosya") !== "0";
  try {
    const { zip, atlanan } = await yedekOlustur(sb, dosyalarla);
    return new Response(new Uint8Array(zip), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${yedekDosyaAdi(new Date())}"`,
        "Cache-Control": "no-store",
        "X-Atlanan-Dosya": String(atlanan.length),
        "X-Atlanan-Neden": encodeURIComponent(atlananOzeti(atlanan)),
      },
    });
  } catch {
    return new Response("Yedek alınamadı; veritabanına ulaşılamadı.", { status: 502 });
  }
}
