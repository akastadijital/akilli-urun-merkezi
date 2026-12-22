// Panel: tamamlanan çevirinin yazdırılabilir hali. Masaüstü uygulaması bundan PDF üretir; tarayıcıda "PDF olarak kaydet".
// Onaydan önceki içeriktir: yalnızca /admin altında, önbelleğe alınmaz.
import { renderManualHtml } from "@/lib/export/html";
import { sayfaDiliMi } from "@/lib/i18n";
import { bugunTr } from "@/lib/tarih";
import { ceviriBaglami, ceviriOgeleri, taslakDurumu } from "@/modules/ceviri/veri";
import { adminYetkisi } from "../../../../../yetki";

const metin = (durum: number, m: string) => new Response(m, { status: durum, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

export async function GET(request: Request, { params }: { params: Promise<{ slug: string; urun: string }> }) {
  if (adminYetkisi(request.headers.get("authorization"), process.env.ADMIN_KULLANICI, process.env.ADMIN_PAROLA) !== "izin") return metin(401, "Yetkisiz.");
  const { slug, urun } = await params;
  const q = new URL(request.url).searchParams;
  const dil = q.get("dil");
  const b = await ceviriBaglami(slug, urun, q.get("kaynak"));
  if (!b || !sayfaDiliMi(dil)) return metin(404, "Çeviri bulunamadı.");
  if (b.durum === "yok") return metin(503, b.neden);
  const kaynak = b.veri.kaynak;
  if (!kaynak || !b.veri.diller.some((d) => d.dil === dil)) return metin(404, "Çeviri bulunamadı.");
  const o = await ceviriOgeleri(b.veri, dil);
  if (o.durum === "yok") return metin(503, o.neden);
  if (o.veri.length === 0 || o.veri.some((x) => x.durum !== "auto" && x.durum !== "human")) return metin(409, "Çeviri bitmedi ya da kontrol bekleyen bölüm var.");
  const { revizyon } = await taslakDurumu(b.veri, dil, o.veri);
  const u = b.veri.urun;
  const html = renderManualHtml({
    productName: u.ad,
    model: u.model,
    companyName: u.firmaAd,
    locale: dil,
    revision: revizyon,
    publishedAt: bugunTr(),
    pdfUrl: null,
    approvedBy: "",
    approvedAt: null,
    source: { locale: kaynak.dil, revision: kaynak.revizyon },
    chunks: o.veri.filter((x) => x.tur === "bolum").map((x) => ({ pageStart: x.sayfa ?? 0, sectionTitle: x.ceviri!.baslik ?? "", isRisk: x.risk, content: x.ceviri!.metin })),
    errorCodes: o.veri.filter((x) => x.tur === "kod").map((x) => ({ code: x.kod!, meaning: x.ceviri!.metin, page: x.sayfa, cause: x.ceviri!.neden, remedy: x.ceviri!.cozum })),
  });
  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'" },
  });
}
