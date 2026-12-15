// Sahip: A. Üretici onay bağlantısında kaynak PDF: yetki bağlantıdaki jeton (sayfayla aynı). Yalnızca bağlantı açıkken
// ya da onaylanmışken verilir. Bizim depodaki dosya özel kovadan kısa ömürlü imzalı adresle; üreticinin kendi
// sitesindeki PDF'e doğrudan yönlendirilir (yalnızca https).
import { allowRequest, createRateLimiter } from "@/lib/ai/ratelimit";
import { istemciIp } from "@/lib/hiz-siniri";
import { safeHttpUrl } from "@/lib/export/html";
import { hataBasliklari, hataSayfasi, tarayicidan } from "@/lib/export/hata";
import { imzaliYonlendir, kendiPdfYolu, yayinOneki, yonlendir } from "@/lib/export/pdf-depo";
import { getServiceSupabase } from "@/lib/supabase";
import { istekOku } from "@/modules/onay/deposu";
import { jetonGecerliMi, jetonOzeti } from "@/modules/onay/jeton";

const sinir = createRateLimiter({ limit: 60, windowMs: 10 * 60_000 });

// Bağlantı onay sayfasında yeni sekmede açılır: tarayıcıya ham JSON yerine kısa Türkçe sayfa (üretici Türkçe panelden
// gelir). Sayfa jetonu içermez; diğer istemcilere JSON.
type Kod = "not_found" | "rate_limited" | "unavailable";
const METIN: Record<Kod, [string, string]> = {
  not_found: ["Kaynak PDF bulunamadı", "Bu bağlantı için PDF yok ya da bağlantı artık geçerli değil. Bu sekmeyi kapatıp onay sayfasına dönün."],
  rate_limited: ["Çok fazla deneme", "Birkaç dakika sonra tekrar deneyin. Bu sırada onay sayfasındaki metni okumaya devam edebilirsiniz."],
  unavailable: [
    "Kaynak PDF şu an açılamıyor",
    "Teknik bir sorun var. Biraz sonra tekrar deneyin; bu sırada onay sayfasındaki metni okumaya devam edebilirsiniz.",
  ],
};
function hata(request: Request, durum: number, kod: Kod): Response {
  if (!tarayicidan(request)) return Response.json({ error: kod }, { status: durum, headers: hataBasliklari(durum) });
  return hataSayfasi(durum, "tr", METIN[kod][0], [METIN[kod][1]]);
}

export async function GET(request: Request, { params }: { params: Promise<{ jeton: string }> }) {
  const { jeton } = await params;
  const YOK = () => hata(request, 404, "not_found");
  if (!jetonGecerliMi(jeton)) return YOK();
  const ip = istemciIp(request.headers);
  if (!allowRequest(sinir, ip)) return hata(request, 429, "rate_limited");

  const r = await istekOku(jetonOzeti(jeton));
  if (!r.tamam) return hata(request, 503, "unavailable");
  if (r.veri === "yok" || (r.veri.durum !== "open" && r.veri.durum !== "approved")) return YOK();

  const sb = getServiceSupabase();
  const adres = r.veri.kilavuz.pdf;
  const yol = sb ? kendiPdfYolu(adres, yayinOneki(sb)) : null;
  if (sb && yol) {
    // İmzalı adres zaman aşımında pdf-depo kendi JSON 503'ünü döner; tarayıcıya sayfa olarak çevrilir.
    const y = await imzaliYonlendir(sb, yol, YOK);
    return y.status === 503 ? hata(request, 503, "unavailable") : y;
  }
  const dis = safeHttpUrl(adres);
  return dis && dis.startsWith("https://") ? yonlendir(dis) : YOK();
}
