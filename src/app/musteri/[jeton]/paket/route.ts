// Sahip: A. Müşteri sayfası: firmanın bütün içeriği (teslim paketi). Yetki bağlantıdaki jeton.
import { iletisimBaglantisi } from "@/app/(site)/site";
import { allowRequest, createRateLimiter } from "@/lib/ai/ratelimit";
import { hataSayfasi } from "@/lib/export/hata";
import { istemciIp } from "@/lib/hiz-siniri";
import { erisim } from "@/modules/musteri/veri";
import { teslimYaniti } from "@/modules/teslim/yanit";

export const maxDuration = 300;

// Paket bütün PDF ve 3D dosyalarını okur: seyrek.
const sinir = createRateLimiter({ limit: 6, windowMs: 10 * 60_000 });
const hata = (durum: number, baslik: string, metin: string) => hataSayfasi(durum, "tr", baslik, [metin]);

export async function GET(istek: Request, { params }: { params: Promise<{ jeton: string }> }): Promise<Response> {
  if (!allowRequest(sinir, istemciIp(istek.headers))) return hata(429, "Çok fazla deneme", "Birkaç dakika sonra tekrar deneyin.");
  const e = await erisim((await params).jeton);
  if (e.durum === "yok") return hata(404, "Sayfa bulunamadı", "Bu bağlantı artık geçerli değil. Yeni bağlantıyı, size bu bağlantıyı gönderen kişiden isteyin.");
  const y = e.durum === "tamam" ? await teslimYaniti(e.firma) : null;
  if (y?.ok) return y;
  const yaz = iletisimBaglantisi("Paket indirilemiyor", "Merhaba, müşteri sayfasından içerik paketini indiremiyoruz.");
  const ek = yaz ? `; sürerse <a href="${yaz.replaceAll("&", "&amp;")}">bize yazın</a>` : "";
  return hata(503, "Paket şu an hazırlanamıyor", `Teknik bir sorun var. Biraz sonra tekrar deneyin${ek}.`);
}
