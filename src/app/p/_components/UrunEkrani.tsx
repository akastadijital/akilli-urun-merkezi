// Sahip: A. Ürün ekranı (sunucu): /p/<slug> ve satış demosu aynı ekranı çizer. Görünüm tanıtım sitesindeki telefon ekranıdır:
// ürün başlığı + revizyon, dil seçici, Kılavuz / AI Destek / 3D & AR sekmeleri.
import type { ReactNode } from "react";
import { safeHttpUrl } from "@/lib/export/html";
import { defaultLocale, dict, dilAdi, kaynakDiliMi, sayfaDilleri, yon } from "@/lib/i18n";
import { SISTEM_METNI } from "@/lib/sistem-metni";
import type { OkuyucuKilavuz } from "@/lib/manual/okuyucu";
import type { Company, Locale, ManualVersion, Product, SayfaDili } from "@/lib/types";
import { BAYI_METNI, bayiTeklifi, type Bayi } from "@/modules/bayi/metin";
import { TrackedLink } from "@/modules/olcum";
import { TalepBaglantisi } from "@/modules/talep/TalepBaglantisi";
import type { Model3D } from "@/modules/viewer3d/katalog";
import { CEVRIMDISI_YUVA, CevrimdisiKayit } from "./CevrimdisiKayit";
import { Ikon } from "./ikonlar";
import { KilavuzOkuyucu } from "./KilavuzOkuyucu";
import { UrunSekmeleri, type SekmeAdi } from "./UrunSekmeleri";

/** İstenen dil yoksa varsayılan dil (en), o da yoksa ilk kılavuz. Asistan deposuyla aynı sıra (src/lib/ai/store.ts). */
export const kilavuzSec = (kilavuzlar: ManualVersion[], dil: SayfaDili): ManualVersion | null =>
  kilavuzlar.find((m) => m.locale === dil) ?? kilavuzlar.find((m) => m.locale === defaultLocale) ?? kilavuzlar[0] ?? null;

/** Asistanın kaynağı: gösterilen kılavuz özgünse o; çeviriyse çevrildiği kılavuz (sayfa numaraları onun). Çeviri kaynak olmaz. */
export const kaynakDiliSec = (kilavuzlar: ManualVersion[], dil: SayfaDili): Locale => {
  const ozgun = kilavuzlar.filter((m) => !m.sourceLocale && kaynakDiliMi(m.locale));
  const k = (ozgun.find((m) => m.locale === kilavuzSec(kilavuzlar, dil)?.sourceLocale) ?? kilavuzSec(ozgun, dil))?.locale;
  return k && kaynakDiliMi(k) ? k : kaynakDiliMi(dil) ? dil : defaultLocale;
};

export const sekmeAdi = (s: string | string[] | undefined): SekmeAdi | null => (s === "kilavuz" || s === "asistan" || s === "3d" ? s : null);

// Belge bağlantıları: HTML/PDF'te `download` yok: başarıda sunucu dosyayı verir (HTML'de Content-Disposition: attachment, PDF yeni
// sekmede), hatada tarayıcı dilindeki hata sayfasını gösterir; `download` ile hata "indirme başarısız"a düşüyordu.
const BELGE = "flex min-h-11 items-center gap-2.5 py-2 text-sm font-medium";

export function UrunEkrani({
  product,
  company,
  dil,
  dilElle,
  sekme,
  model,
  bayi = null,
  demo,
}: {
  product: Product;
  company: Company | null;
  dil: SayfaDili;
  dilElle: boolean;
  sekme: SekmeAdi;
  model: Model3D | null;
  /** Bayi bağlantısıyla açıldıysa: teklif ona gider. Servis, emniyet ve basılı kopya üreticide kalır. */
  bayi?: Bayi | null;
  /** Satış demosu: üretici onayı yoktur; dışa aktarma ve çevrimdışı kayıt yapılmaz, uyarı notu gösterilir. */
  demo?: { not: string; kilavuz: { dil: Locale; icerik: OkuyucuKilavuz } | null; ornekSorular?: string[] };
}) {
  const t = dict[dil];
  const manual = demo ? null : kilavuzSec(product.manuals, dil);
  const kilavuzDili: SayfaDili | null = demo ? (demo.kilavuz?.dil ?? null) : (manual?.locale ?? null);
  const dosya = (m: Pick<ManualVersion, "locale">, bicim: string, revizyon?: string) =>
    `/api/export?slug=${encodeURIComponent(product.slug)}&locale=${m.locale}${revizyon ? `&revision=${encodeURIComponent(revizyon)}` : ""}&format=${bicim}`;

  // Yalnızca http(s) adresi; "#" örnek (demo) veri yer tutucusudur. Gerçek PDF dışa aktarma uç noktasından verilir:
  // bizim depodaki dosyanın açık adresi yoktur (imzalı adrese yönlendirilir), üreticinin sitesindekine doğrudan gider.
  const pdfHref = manual ? (safeHttpUrl(manual.pdfUrl) ? dosya(manual, "pdf") : manual.pdfUrl === "#" ? "#" : null) : null;
  const previous = manual ? (product.previousManuals ?? []).filter((m) => m.locale === manual.locale) : [];
  const whatsappHref = company?.serviceWhatsapp
    ? `https://wa.me/${company.serviceWhatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(t.serviceMessage(product.name, product.model))}`
    : null;
  // Yalnız e-postası olan firmada da servis yolu kapanmaz.
  const servisHref =
    whatsappHref ??
    (company?.serviceEmail
      ? `mailto:${company.serviceEmail}?subject=${encodeURIComponent(`${t.contactService}: ${product.model}`)}&body=${encodeURIComponent(t.serviceMessage(product.name, product.model))}`
      : null);
  const declarationHref = product.declarationUrl
    ? (safeHttpUrl(product.declarationUrl) ?? (product.declarationUrl === "#" ? "#" : null))
    : null;
  const basiliMesaj = manual ? encodeURIComponent(t.printedMessage(product.name, product.model, dilAdi(manual.locale, dil), manual.revision)) : "";
  const printedHref = !manual
    ? null
    : company?.serviceEmail
      ? `mailto:${company.serviceEmail}?subject=${encodeURIComponent(`${t.printedCopy}: ${product.model}`)}&body=${basiliMesaj}`
      : company?.serviceWhatsapp
        ? `https://wa.me/${company.serviceWhatsapp.replace(/\D/g, "")}?text=${basiliMesaj}`
        : null;
  const logo = safeHttpUrl(company?.logoUrl ?? null);
  const gorsel = safeHttpUrl(product.imageUrl);
  const okuyucu = {
    dil: kilavuzDili ?? dil,
    yon: yon(kilavuzDili ?? dil),
    sayfaDili: dil,
    sayfaYon: yon(dil),
    t: { icindekiler: t.contents, sayfa: t.page, hataKodlari: t.errorCodes, risk: t.riskSection, yukleniyor: t.manualLoading, yuklenemedi: t.manualFailed, tekrar: SISTEM_METNI[dil].tekrar },
  };

  // Çevrimdışı kayıt: yayındaki her dilin kılavuz HTML'i ve güvenlik föyü, gösterilen kılavuzun okuyucu verisi.
  const cevrimdisiAdresler = demo
    ? []
    : [...product.manuals.flatMap((m) => [dosya(m, "html"), dosya(m, "guvenlik")]), ...(manual ? [dosya(manual, "json")] : [])];

  // Sayfa çeviri kılavuzu (fr, it, es, ar) gösteriyorsa asistanın sayfa numaraları başka belgeye aittir: hangisi olduğu
  // yazılır ve o belge açılabilir. Yoksa kullanıcı yanlış belgenin 12. sayfasına bakar.
  const kaynakDili = demo ? (demo.kilavuz?.dil ?? kaynakDiliSec([], dil)) : kaynakDiliSec(product.manuals, dil);
  const kaynakKilavuz = manual && manual.locale !== kaynakDili ? product.manuals.find((m) => m.locale === kaynakDili) : undefined;
  const kaynakNotu = kaynakKilavuz
    ? {
        metin: t.assistantManualLanguage(dilAdi(kaynakDili, dil)),
        adres: dosya(kaynakKilavuz, safeHttpUrl(kaynakKilavuz.pdfUrl) ? "pdf" : "html"),
        baglanti: `${t.manual} (${kaynakDili.toUpperCase()})`,
        kod: kaynakDili.toUpperCase(),
      }
    : null;

  const belgeler: ReactNode[] = [];
  if (manual) {
    belgeler.push(
      <a key="html" href={dosya(manual, "html")} className={BELGE}>
        <Ikon ad="belge" className="size-4 text-fg-muted" />
        {t.downloadHtml}
      </a>,
    );
  }
  if (declarationHref && !demo) {
    belgeler.push(
      <a key="beyan" href={declarationHref} target="_blank" rel="noopener" data-testid="uygunluk-beyani" className={BELGE}>
        <Ikon ad="belge" className="size-4 text-fg-muted" />
        {t.declaration}
      </a>,
    );
  }
  if (printedHref && !demo) {
    belgeler.push(
      <TalepBaglantisi key="basili" href={printedHref} tur="basili" productSlug={product.slug} locale={dil} className={BELGE}>
        <Ikon ad="belge" className="size-4 text-fg-muted" />
        {t.printedCopy}
      </TalepBaglantisi>,
    );
  }

  const guvenlikKutusu = (
    <div className="rounded-md border border-danger/30 bg-danger/[0.04] p-3">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-danger">
        <Ikon ad="uyari" />
        {t.safetyHead}
      </p>
      <p className="mt-1.5 text-sm leading-relaxed">{t.safetyGeneral}</p>
      {manual && (
        <a
          href={dosya(manual, "guvenlik")}
          target="_blank"
          rel="noopener"
          data-testid="guvenlik-foyu"
          className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-2"
        >
          {t.safetySheet}
        </a>
      )}
    </div>
  );
  // Yalnız 3D/AR ürünü ya da kılavuzu henüz yayınlanmamış ürün: kullanıcı kılavuzsuz kaldığını bilsin, üreticiden isteyebilsin.
  const kilavuzIstegi = encodeURIComponent(t.requestManualMessage(product.name, product.model));
  const kilavuzIsteHref = company?.serviceWhatsapp
    ? `https://wa.me/${company.serviceWhatsapp.replace(/\D/g, "")}?text=${kilavuzIstegi}`
    : company?.serviceEmail
      ? `mailto:${company.serviceEmail}?subject=${encodeURIComponent(`${t.requestManual}: ${product.model}`)}&body=${kilavuzIstegi}`
      : null;
  const kilavuzYok = (
    <div role="note" data-testid="kilavuz-yok" className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
      <p className="font-semibold">{t.noManual}</p>
      {kilavuzIsteHref && (
        <TalepBaglantisi href={kilavuzIsteHref} tur="servis" productSlug={product.slug} locale={dil} kaydet={!demo} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">
          {t.requestManual}
        </TalepBaglantisi>
      )}
    </div>
  );
  const yalniz3d = !demo && product.manuals.length === 0 && model !== null;

  const kilavuz = (
    <>
      <section aria-labelledby="manual" className="flex flex-col gap-4 px-4 pt-3 pb-5">
        <p className={`etiket flex items-center gap-1.5 ${dilElle ? "text-fg-muted" : "text-ok"}`}>
          <span aria-hidden className="size-1.5 rounded-full bg-current" />
          {dilElle ? t.chosen : t.detected}
        </p>
        <h2 id="manual" className="text-lg leading-snug font-semibold">
          {t.manual}
        </h2>
        {kilavuzDili && kilavuzDili !== dil && (
          <p role="note" data-testid="kilavuz-dili-notu" className="rounded-md border border-line bg-canvas px-3 py-2 text-sm">
            {t.manualOtherLanguage(dilAdi(kilavuzDili, dil))}
          </p>
        )}
        {guvenlikKutusu}
        {manual ? (
          <KilavuzOkuyucu {...okuyucu} adres={dosya(manual, "json")} revizyon={manual.revision} olcumSlug={demo ? undefined : product.slug} />
        ) : demo?.kilavuz ? (
          <KilavuzOkuyucu {...okuyucu} hazir={demo.kilavuz.icerik} revizyon={demo.kilavuz.icerik.revizyon} />
        ) : (
          kilavuzYok
        )}
        {belgeler.length > 0 && (
          <div>
            <h3 className="etiket text-fg-muted">{t.documents}</h3>
            <ul className="mt-1 divide-y divide-line border-y border-line">
              {belgeler.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          </div>
        )}
        {previous.length > 0 && (
          <details className="text-sm">
            <summary className="flex min-h-11 cursor-pointer items-center font-medium">{t.previousRevisions}</summary>
            <ul className="flex flex-col">
              {previous.map((p) => (
                <li key={p.revision} className="flex flex-wrap items-center justify-between gap-x-3">
                  <span>
                    {p.revision} · {p.publishedAt}
                  </span>
                  <a href={dosya(p, "html", p.revision)} className="inline-flex min-h-11 items-center underline">
                    HTML
                  </a>
                </li>
              ))}
            </ul>
          </details>
        )}
        {product.serialRange && (
          <p className="text-sm text-fg-muted">
            {t.serial}: <span dir="ltr">{product.serialRange}</span>
          </p>
        )}
      </section>
      {manual && pdfHref && (
        <div className="sticky bottom-0 border-t border-line bg-surface p-3 print:hidden">
          <TrackedLink
            event="pdf_download"
            productSlug={product.slug}
            locale={dil}
            href={pdfHref}
            target="_blank"
            rel="noopener"
            className="flex min-h-12 items-center justify-between gap-3 rounded-md border border-line px-3.5 text-sm font-semibold"
          >
            <span className="flex items-center gap-2">
              <Ikon ad="indir" />
              {t.downloadPdf}
            </span>
            <span dir="ltr" aria-hidden className="etiket text-fg-muted">
              {manual.revision}
            </span>
          </TrackedLink>
        </div>
      )}
    </>
  );

  return (
    <div lang={dil} dir={yon(dil)} className="flex flex-1 flex-col">
      <div id={CEVRIMDISI_YUVA} className="contents" />
      <header className="px-4 pt-4 pb-3">
        <div className="flex items-start gap-3">
          {gorsel && (
            // eslint-disable-next-line @next/next/no-img-element -- üreticinin deposundaki görsel; alan adı firmaya göre değişir
            <img src={gorsel} alt="" width={56} height={56} className="size-14 shrink-0 rounded-md border border-line object-contain" />
          )}
          <div className="min-w-0 flex-1">
            <p className="etiket text-fg-muted">{t.passport}</p>
            <h1 className="mt-1 text-xl leading-tight font-semibold break-words">
              <bdi>{product.name}</bdi>
            </h1>
            <p className="mt-1 text-sm break-words text-fg-muted">
              <span dir="ltr">{product.model}</span>
              {company && (
                <>
                  {" · "}
                  <bdi>{company.name}</bdi>
                </>
              )}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2">
            {logo && (
              // eslint-disable-next-line @next/next/no-img-element -- üretici logosu
              <img src={logo} alt={company?.name ?? ""} className="h-7 max-w-24 object-contain" />
            )}
            {manual && (
              <span dir="ltr" title={`${t.revision} · ${manual.publishedAt}`} data-testid="revizyon" className="etiket rounded-[4px] border border-accent/40 px-1.5 py-0.5 text-accent">
                {manual.revision}
              </span>
            )}
          </div>
        </div>
        {demo && (
          <p role="note" data-testid="demo-notu" className="mt-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {demo.not}
          </p>
        )}
        {bayi && (
          <div data-testid="bayi" className="mt-3 flex items-center justify-between gap-3 rounded-md border border-line bg-canvas px-3 py-2">
            <p className="min-w-0 text-sm break-words">
              <span className="text-fg-muted">{BAYI_METNI[dil].bayi}: </span>
              <bdi className="font-semibold">{bayi.ad}</bdi>
            </p>
            <TrackedLink
              event="quote_click"
              productSlug={product.slug}
              locale={dil}
              href={bayiTeklifi(bayi, dil, product) ?? undefined}
              className="flex min-h-11 shrink-0 items-center rounded-md bg-fg px-4 text-sm font-semibold text-white"
            >
              {BAYI_METNI[dil].teklif}
            </TrackedLink>
          </div>
        )}
      </header>

      {yalniz3d && (
        <div className="flex flex-col gap-3 px-4 pb-3">
          {kilavuzYok}
          {guvenlikKutusu}
        </div>
      )}
      <UrunSekmeleri
        productSlug={product.slug}
        kaynakDili={kaynakDili}
        kaynakNotu={kaynakNotu}
        sayfaDili={dil}
        dilElle={dilElle}
        diller={sayfaDilleri.map((kod) => ({ kod, ad: dilAdi(kod, kod) }))}
        baslangic={sekme}
        yalniz3d={yalniz3d}
        model={model && bayi ? { ...model, iletisim: { whatsapp: bayi.whatsapp, email: bayi.eposta } } : model}
        bayi={bayi?.kod ?? null}
        urunAdi={`${product.name} ${product.model}`}
        kilavuz={kilavuz}
        metin={{
          sekmeler: { kilavuz: t.tabs.kilavuz, asistan: t.tabs.asistan, "3d": t.tabs.uc },
          sekmeListesi: t.tabsLabel,
          dil: t.language,
          asistan: t.assistantTitle,
          ucYuklenemedi: t.view3dFailed,
        }}
        demo={Boolean(demo)}
        serviceHref={servisHref}
        serviceEmail={company?.serviceEmail || null}
        kartEtiketi={`AI · ${product.model}`}
        ornekSorular={demo?.ornekSorular}
      />

      <footer className="mt-auto flex flex-col items-center gap-1 px-4 py-4 text-center text-xs text-fg-muted">
        {!demo && <CevrimdisiKayit locale={dil} adresler={cevrimdisiAdresler} kilavuzVar={manual !== null} />}
        {servisHref && (
          <a href={servisHref} className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-fg underline underline-offset-2">
            {t.contactService}
          </a>
        )}
        <a href={`/gizlilik${dilElle ? `?dil=${dil}` : ""}`} className="inline-flex min-h-11 items-center px-2 underline" data-testid="gizlilik-baglantisi">
          {t.privacy}
        </a>
      </footer>
    </div>
  );
}

export function UrunIskeleti() {
  return (
    <div className="flex animate-pulse flex-col gap-4 p-4 motion-reduce:animate-none" aria-hidden>
      <div className="h-3 w-40 rounded bg-line" />
      <div className="h-6 w-56 rounded bg-line" />
      <div className="h-11 rounded bg-canvas" />
      <div className="h-12 rounded bg-canvas" />
    </div>
  );
}
