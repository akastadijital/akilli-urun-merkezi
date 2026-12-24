// Sahip: A. Teslim paketi: firmanın yayındaki kılavuzları, föyleri, PDF'leri ve QR'ları sunucusuz site olarak (zip).
// Yetki: src/proxy.ts (Basic Auth) + burada ayrıca (derinlemesine savunma).
import { metin, teslimYaniti } from "@/modules/teslim/yanit";
import { adminYetkisi } from "../../../yetki";

export const maxDuration = 300;

export async function GET(istek: Request, { params }: { params: Promise<{ slug: string }> }): Promise<Response> {
  const yetki = adminYetkisi(istek.headers.get("authorization"), process.env.ADMIN_KULLANICI, process.env.ADMIN_PAROLA);
  if (yetki === "kapali") return metin(404, "");
  if (yetki === "red") return metin(401, "Yetkisiz.", { "WWW-Authenticate": 'Basic realm="admin"' });
  const { slug } = await params;
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(slug)) return metin(400, "Geçersiz adres.");
  return teslimYaniti(slug);
}
