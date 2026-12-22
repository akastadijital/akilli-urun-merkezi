import { cache, Suspense } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { safeHttpUrl } from "@/lib/export/html";
import { getProductPage } from "@/lib/data";
import { sayfaBasligi } from "@/lib/sayfa-basligi";
import { defaultLocale, dict, pickLocale } from "@/lib/i18n";
import type { Locale } from "@/lib/types";
import { TrackOnMount, TrackedLink } from "@/modules/olcum";
import { CEVRIMDISI_YUVA, CevrimdisiKayit } from "../_components/CevrimdisiKayit";
import { ProductAssistant } from "../_components/ProductAssistant";

const LANGUAGE_NAME: Record<Locale, Record<Locale, string>> = {
  tr: { tr: "Türkçe", en: "İngilizce", de: "Almanca" },
  en: { tr: "Turkish", en: "English", de: "German" },
  de: { tr: "Türkisch", en: "Englisch", de: "Deutsch" },
};

// Ürün + firma, istek başına tek sorgu: sayfa başlığı (generateMetadata) ve içerik aynı sonucu paylaşır.
const urunSayfasi = cache(getProductPage);
// İkincil bağlantılar (HTML, föy, beyan, basılı kopya): 44px dokunma hedefi (sohbet ve 3D düğmeleriyle aynı ölçüt).
// HTML/PDF bağlantılarında `download` yok: başarıda sunucu dosyayı verir (HTML'de Content-Disposition: attachment,
// PDF yeni sekmede), hatada tarayıcı dilindeki hata sayfasını gösterir; `download` ile hata "indirme başarısız"a düşüyordu.
const IKINCIL = "flex min-h-11 items-center justify-center text-center text-sm underline";

// Sekme, yer imi ve paylaşım önizlemesi ürünü ve firmayı göstersin (geçici çalışma adı değil).
// Veritabanı hatasında boş: hatayı içerik (hata sayfası) gösterir.
export async function generateMetadata({ params }: PageProps<"/p/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const s = await urunSayfasi(slug).catch(() => null);
  if (!s) return {};
  const baslik = sayfaBasligi(s.product.name, s.product.model, s.company?.name ?? null);
  return { title: baslik, openGraph: { title: baslik } };
}

// Kalıcı QR adresi: /p/<slug>. Bu yol asla değiştirilmez.
export default function ProductPage(props: PageProps<"/p/[slug]">) {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-6">
      <Suspense fallback={<ProductSkeleton />}>
        <ProductContent params={props.params} />
      </Suspense>
    </main>
  );
}

async function ProductContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const locale = pickLocale((await headers()).get("accept-language"));
  const t = dict[locale];

  // Ürün ve firması tek sorguda (QR açılışında veritabanına tek gidiş).
  const sayfa = await urunSayfasi(slug);
  if (!sayfa) notFound();
  const { product, company } = sayfa;

  // İstenen dil yoksa varsayılan dil (en), o da yoksa ilk yayınlı kılavuz.
  const manual =
    product.manuals.find((m) => m.locale === locale) ??
    product.manuals.find((m) => m.locale === defaultLocale) ??
    product.manuals[0] ??
    null;
  // Yalnızca http(s) adresi; "#" örnek (demo) veri yer tutucusudur. Gerçek PDF dışa aktarma uç noktasından verilir:
  // bizim depodaki dosyanın açık adresi yoktur (imzalı adrese yönlendirilir), üreticinin sitesindekine doğrudan gider.
  const pdfHref = manual
    ? safeHttpUrl(manual.pdfUrl)
      ? `/api/export?slug=${encodeURIComponent(product.slug)}&locale=${manual.locale}&format=pdf`
      : manual.pdfUrl === "#"
        ? "#"
        : null
    : null;

  const previous = (product.previousManuals ?? []).filter((m) => m.locale === (manual?.locale ?? locale));

  const serviceText = encodeURIComponent(t.serviceMessage(product.name, product.model));
  const whatsappHref = company?.serviceWhatsapp
    ? `https://wa.me/${company.serviceWhatsapp.replace(/\D/g, "")}?text=${serviceText}`
    : null;
  // Yalnızca http(s) adresi; "#" örnek (demo) veri yer tutucusudur.
  const declarationHref = product.declarationUrl
    ? (safeHttpUrl(product.declarationUrl) ?? (product.declarationUrl === "#" ? "#" : null))
    : null;
  const printedHref = company?.serviceEmail
    ? `mailto:${company.serviceEmail}?subject=${encodeURIComponent(`${t.printedCopy}: ${product.model}`)}`
    : null;

  // Çevrimdışı kayıt: yayındaki her dilin kılavuz HTML'i ve güvenlik föyü (hizmet çalışanı yalnızca bu türleri kabul eder).
  const cevrimdisiAdresler = product.manuals.flatMap((m) => [
    `/api/export?slug=${encodeURIComponent(product.slug)}&locale=${m.locale}&format=html`,
    `/api/export?slug=${encodeURIComponent(product.slug)}&locale=${m.locale}&format=guvenlik`,
  ]);

  return (
    <div lang={locale} className="flex flex-col gap-6">
      <div id={CEVRIMDISI_YUVA} className="contents" />
      <TrackOnMount event="open" productSlug={product.slug} locale={locale} />
      <header className="flex flex-col gap-1">
        {company && <p className="text-sm text-neutral-500">{company.name}</p>}
        <h1 className="break-words text-2xl font-semibold">{product.name}</h1>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="text-neutral-500">{t.model}</dt>
          <dd className="min-w-0 break-words">{product.model}</dd>
          {product.serialRange && (
            <>
              <dt className="text-neutral-500">{t.serial}</dt>
              <dd>{product.serialRange}</dd>
            </>
          )}
          {manual && (
            <>
              <dt className="text-neutral-500">{t.revision}</dt>
              <dd>
                {manual.revision} · {manual.publishedAt}
              </dd>
            </>
          )}
        </dl>
      </header>

      <section aria-labelledby="manual" className="flex flex-col gap-3">
        <h2 id="manual" className="text-lg font-semibold">
          {t.manual}
        </h2>
        {manual && manual.locale !== locale && (
          <p
            role="note"
            className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
          >
            {t.manualOtherLanguage(LANGUAGE_NAME[locale][manual.locale])}
          </p>
        )}
        {manual && pdfHref ? (
          <TrackedLink
            event="pdf_download"
            productSlug={product.slug}
            locale={locale}
            href={pdfHref}
            target="_blank"
            rel="noopener"
            className="rounded-lg bg-neutral-900 px-4 py-3 text-center font-medium text-white dark:bg-white dark:text-neutral-900"
          >
            {t.downloadPdf}
          </TrackedLink>
        ) : (
          <p className="text-sm text-neutral-500">{t.noManual}</p>
        )}
        {manual && (
          <a
            href={`/api/export?slug=${encodeURIComponent(product.slug)}&locale=${manual.locale}&format=html`}
            className={IKINCIL}
          >
            {t.downloadHtml}
          </a>
        )}
        {manual && (
          <a
            href={`/api/export?slug=${encodeURIComponent(product.slug)}&locale=${manual.locale}&format=guvenlik`}
            target="_blank"
            rel="noopener"
            data-testid="guvenlik-foyu"
            className={IKINCIL}
          >
            {t.safetySheet}
          </a>
        )}
        {previous.length > 0 && (
          <details className="rounded-lg border border-neutral-200 px-3 py-2 text-sm dark:border-neutral-800">
            <summary className="cursor-pointer font-medium">{t.previousRevisions}</summary>
            <ul className="mt-2 flex flex-col gap-2">
              {previous.map((p) => (
                <li key={p.revision} className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span>
                    {p.revision} · {p.publishedAt}
                  </span>
                  <a
                    href={`/api/export?slug=${encodeURIComponent(product.slug)}&locale=${p.locale}&revision=${encodeURIComponent(p.revision)}&format=html`}
                    className="inline-flex min-h-11 items-center underline"
                  >
                    HTML
                  </a>
                </li>
              ))}
            </ul>
          </details>
        )}
        {declarationHref && (
          <a
            href={declarationHref}
            target="_blank"
            rel="noopener"
            data-testid="uygunluk-beyani"
            className={IKINCIL}
          >
            {t.declaration}
          </a>
        )}
        {printedHref && (
          <a href={printedHref} className={IKINCIL}>
            {t.printedCopy}
          </a>
        )}
      </section>

      <ProductAssistant
        productSlug={product.slug}
        locale={locale}
        title={t.assistantTitle}
        show3d={Boolean(product.model3dUrl)}
        serviceHref={whatsappHref}
        serviceEmail={company?.serviceEmail || null}
      />

      {whatsappHref && (
        <a
          href={whatsappHref}
          className="rounded-lg border border-neutral-300 px-4 py-3 text-center font-medium dark:border-neutral-700"
        >
          {t.contactService}
        </a>
      )}

      <CevrimdisiKayit locale={locale} adresler={cevrimdisiAdresler} />

      <footer className="text-center text-xs text-neutral-500">
        <a href="/gizlilik" className="inline-flex min-h-11 items-center px-2 underline" data-testid="gizlilik-baglantisi">
          {t.privacy}
        </a>
      </footer>
    </div>
  );
}

function ProductSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-4" aria-hidden>
      <div className="h-4 w-32 rounded bg-neutral-200 dark:bg-neutral-800" />
      <div className="h-7 w-56 rounded bg-neutral-200 dark:bg-neutral-800" />
      <div className="h-12 rounded bg-neutral-200 dark:bg-neutral-800" />
    </div>
  );
}
