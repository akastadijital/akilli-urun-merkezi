// Sahip: A. Tek tıkla dışa aktarma: GET /api/export?slug=<ürün>&locale=<sayfa dili>&format=html|json|pdf|guvenlik
//  - html: onaylı kılavuzun tek dosyalık, yazdırılabilir HTML'i (indirme)
//  - json: sayfa içi okuyucunun verisi (aynı onaylı metin, bölüm bölüm)
//  - guvenlik: riskli bölümlerden baskıya hazır güvenlik föyü (tarayıcıda açılır, yazdırılır; 2023/1230)
//  - pdf : onaylı kılavuzun PDF'ine yönlendirir: bizim depodaki dosyaya kısa ömürlü imzalı adresle (özel kovada durur,
//          onaydan önce açık adresi yoktur; `@/lib/export/pdf-depo`), üreticinin kendi sitesindekine doğrudan
//  - revision (isteğe bağlı): yerini yenisine bırakmış onaylı eski revizyon; dosyada "geçersiz" uyarısı olur
// Yalnızca yayınlanmış + onay kaydı olan kılavuz çıkar; aksi halde 404.
import { musteriKoku } from "@/lib/alan-adi";
import { allowRequest, createRateLimiter } from "@/lib/ai/ratelimit";
import { kaliciKok, renderSafetySheetHtml } from "@/lib/export/guvenlik";
import { exportHatasi } from "@/lib/export/hata";
import { exportFileName, renderManualHtml, safeHttpUrl } from "@/lib/export/html";
import { imzaliYonlendir, kendiPdfYolu, yayinOneki } from "@/lib/export/pdf-depo";
import { createDemoExportStore, createSupabaseExportStore, type ExportStore } from "@/lib/export/store";
import { pickLocale, sayfaDiliMi } from "@/lib/i18n";
import { bolumlereAyir, type OkuyucuKilavuz } from "@/lib/manual/okuyucu";
import { istemciIp } from "@/lib/hiz-siniri";
import { getServiceSupabase } from "@/lib/supabase";
import { ACIK_OKUMA_ZAMAN_ASIMI_MS } from "@/lib/zaman-asimi";

const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;
const BICIMLER = ["html", "json", "pdf", "guvenlik"];
const REVISION = /^[\p{L}\p{N} ._()\-/]{1,40}$/u;

// Herkese açık ve her istekte kılavuzun tamamını veritabanından okur: bellek içi sınır (örnek başına).
// Ürün sayfası her açılışta HTML kılavuz + güvenlik föyünü çevrimdışı için arka planda ister (public/sw.js), yani
// IP sınırı bol: fabrika ağı arkasında çok kullanıcı. Genel tavan, IP başlığı döndürülerek aşılmaya karşı.
const ipSiniri = createRateLimiter({ limit: 600, windowMs: 10 * 60_000 });
const genelTavan = createRateLimiter({ limit: 6000, windowMs: 10 * 60_000 });

function resolveStore(): ExportStore | null {
  const service = getServiceSupabase({ zamanAsimiMs: ACIK_OKUMA_ZAMAN_ASIMI_MS });
  if (service) return createSupabaseExportStore(service);
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return createDemoExportStore();
  console.warn("SUPABASE_SERVICE_ROLE_KEY yok: /api/export kılavuzu okuyamaz.");
  return null;
}

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const slug = q.get("slug") ?? "";
  const locale = q.get("locale") ?? "";
  const format = q.get("format") ?? "html";
  const revParam = q.get("revision");
  const revision = revParam === null || revParam === "" ? undefined : revParam;
  if (!SLUG.test(slug) || !sayfaDiliMi(locale) || !BICIMLER.includes(format) || (revision !== undefined && !REVISION.test(revision))) {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }
  const dil = locale;
  // Tarayıcıda açılan bağlantıya kısa sayfa, diğer istemcilere JSON (src/lib/export/hata.ts). Sayfa kullanıcının
  // dilinde (ürün sayfasıyla aynı seçim): bağlantı kılavuzun dilini taşır, Türkçe telefona İngilizce kılavuz
  // gösterilebilir; hata ve acil durdurma notu yine Türkçe olmalı.
  const arayuzDili = pickLocale(request.headers.get("accept-language"));
  const hata = (durum: number, kod: Parameters<typeof exportHatasi>[2]) => exportHatasi(request, durum, kod, arayuzDili, slug);
  if (!allowRequest(ipSiniri, istemciIp(request.headers)) || !allowRequest(genelTavan, "tum")) return hata(429, "rate_limited");

  let manual;
  try {
    // İstemci kurulumu da burada: bozuk Supabase adresinde genel 500 değil 503.
    const store = resolveStore();
    if (!store) return hata(503, "unavailable");
    manual = await store.load(slug, dil, revision);
  } catch (e) {
    console.error("export hatası:", e instanceof Error ? e.message : e);
    return hata(503, "unavailable");
  }
  if (!manual) return hata(404, "not_found");

  if (format === "json") {
    const govde: OkuyucuKilavuz = {
      revizyon: manual.revision,
      bolumler: bolumlereAyir(manual.chunks),
      hataKodlari: manual.errorCodes.map((e) => ({ kod: e.code, anlam: e.meaning ?? "", sayfa: e.page })),
    };
    return Response.json(govde, { headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  }

  const service = getServiceSupabase();
  const kendiYol = service ? kendiPdfYolu(manual.pdfUrl, yayinOneki(service)) : null;

  if (format === "pdf") {
    if (service && kendiYol) {
      const r = await imzaliYonlendir(service, kendiYol, () => hata(404, "pdf_not_available"));
      // Depo geçici hatası (imzalı adres alınamadı): pdf-depo JSON 503 döner; tarayıcıya dilinde sayfa.
      return r.status === 503 ? hata(503, "unavailable") : r;
    }
    const pdf = safeHttpUrl(manual.pdfUrl);
    if (!pdf) return hata(404, "pdf_not_available");
    return Response.redirect(pdf, 302);
  }

  if (kendiYol) {
    // Depodaki dosyanın açık adresi yok: indirilen HTML'deki PDF bağlantısı bu uç noktaya gider. Yalnızca kalıcı kök:
    // yerel makinede (masaüstü paneli rastgele port, localhost) yazılan adres uygulama kapanınca ölür; o zaman bağlantı
    // hiç yazılmaz (indirilen dosya üreticiye teslim edilir).
    const kok = (await musteriKoku(request.headers.get("host"))) || process.env.SITE_URL?.replace(/\/+$/, "") || kaliciKok(new URL(request.url));
    const p = new URLSearchParams({ slug, locale, format: "pdf" });
    if (revision !== undefined) p.set("revision", revision);
    manual = { ...manual, pdfUrl: kok ? `${kok}/api/export?${p}` : null };
  }

  if (format === "guvenlik") {
    // Föydeki adres basılıp makineye asılır: yalnızca kalıcı adres yazılır. Üretimde SITE_URL; yoksa isteğin kökü,
    // ama yerel makine (masaüstü paneli, geliştirme: localhost/127.0.0.1) ise HİÇ yazılmaz (basılınca işe yaramaz).
    const kok = (await musteriKoku(request.headers.get("host"))) || process.env.SITE_URL?.replace(/\/+$/, "") || kaliciKok(new URL(request.url));
    return new Response(renderSafetySheetHtml(manual, kok ? `${kok}/p/${slug}` : null), {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Disposition": `inline; filename="${exportFileName(slug, manual).replace(/\.html$/, "-guvenlik.html")}"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
      },
    });
  }

  return new Response(renderManualHtml(manual), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Disposition": `attachment; filename="${exportFileName(slug, manual)}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
