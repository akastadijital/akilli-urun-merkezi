// Sahip: A. Alan adı denetimi: panel `https://<alan adı>/api/alan-adi` ister; cevap doğru firmaysa DNS ve sertifika bu sunucuya geliyor.
import { alanAdiFirmasi, yabanciAlan } from "@/lib/alan-adi";

export async function GET(istek: Request): Promise<Response> {
  // `?domain=`: Caddy sertifika almadan önce sorar (barindirma/Caddyfile). İstek müşteri adresinden geldiyse o adres geçerlidir.
  const alan = yabanciAlan(istek.headers.get("host")) ?? yabanciAlan(new URL(istek.url).searchParams.get("domain"));
  const firma = alan ? await alanAdiFirmasi(alan) : null;
  return Response.json({ firma }, { status: firma ? 200 : 404, headers: { "Cache-Control": "no-store" } });
}
