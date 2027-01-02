// Sahip: B. Firma kur sihirbazı: süren kurulum (adım 1–8). Yollar: ?adim=1|2 (firma düzeyi), ?urun=<slug>&adim=3..8 (ürün başına).
// Parametresiz: kurulum 1–2. adımdaysa o adım, değilse ürünlerin özeti (her ürün kendi adımından sürer).
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { SITE_URL } from "@/app/(site)/site";
import { firmaKoku } from "@/modules/panel/firma-koku";
import { ortamBilgisi } from "@/modules/gelisim/ortam";
import { kaliteDegerlendir } from "@/lib/manual/kalite";
import { kaliteGirdisi, kontrolMaddeleri } from "@/modules/kurulum/akis";
import { cekirdekFirma, kilavuzDurumu, taslakIcerik } from "@/modules/kurulum/cekirdek";
import { istekDurumu } from "@/modules/onay/deposu";
import { DIL_ADI } from "@/modules/kurulum/form";
import { taslakOku, type KurulumTaslagi, type UrunTaslagi } from "@/modules/kurulum/taslak";
import { Yok } from "../../_panel/Parcalar";
import {
  ACIKLAMA,
  AYRAC,
  BAGLANTI,
  BASLIK_YAZISI,
  H1,
  H2,
  MUREKKEP,
  SAYFA,
  SOLUK,
  YER_TUTUCU,
  YUZEY,
} from "../../_panel/stil";
import { ADIMLAR, AdimCubugu } from "../_bilesen/AdimCubugu";
import { FirmaFormu } from "../_bilesen/FirmaFormu";
import { IslemeAdimi } from "../_bilesen/IslemeAdimi";
import { KilavuzFormu } from "../_bilesen/KilavuzFormu";
import { KaliteKutusu } from "../_bilesen/KaliteKutusu";
import { KontrolAdimi } from "../_bilesen/KontrolAdimi";
import { OnayAdimi, YayinTamamla } from "../_bilesen/OnayAdimi";
import { OnizlemeAdimi } from "../_bilesen/OnizlemeAdimi";
import { QrAdimi } from "../_bilesen/QrAdimi";
import { UrunEklemeBaslat } from "../_bilesen/UrunEklemeBaslat";
import { YeniSurumNotu } from "../_bilesen/YeniSurum";
import { UrunlerFormu } from "../_bilesen/UrunlerFormu";

export const metadata: Metadata = {
  title: "Panel · Firma kurulumu",
  robots: { index: false, follow: false },
};

export default function KurulumSayfasi({ params, searchParams }: PageProps<"/admin/kurulum/[firma]">) {
  return (
    <div className={SAYFA}>
      <Suspense fallback={<div className={`mt-8 h-96 ${YER_TUTUCU}`} aria-hidden />}>
        <Icerik params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const tek = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const yol = (firma: string, sorgu = "") => `/admin/kurulum/${firma}${sorgu}`;

async function Icerik({ params, searchParams }: Pick<PageProps<"/admin/kurulum/[firma]">, "params" | "searchParams">) {
  await connection();
  const { firma } = await params;
  const sp = await searchParams;
  const r = await taslakOku(firma);
  if (r.durum === "yok")
    return (
      <>
        <h1 className={`mt-6 ${H1}`}>Firma kurulumu</h1>
        <Yok neden={r.neden} />
      </>
    );
  if (!r.veri) return <KurulumYok firma={firma} />;
  const t = r.veri;
  const istenen = Number(tek(sp.adim));
  const urunSlug = tek(sp.urun);

  if (urunSlug) {
    const u = t.veri.urunler.find((x) => x.slug === urunSlug);
    if (!u) notFound();
    // Atlanamaz: ürünün ulaştığı adımdan ileri gidilmez.
    const adim = Number.isInteger(istenen) && istenen >= 3 && istenen <= u.adim ? istenen : u.adim;
    return <UrunAdimi t={t} u={u} adim={adim} />;
  }
  const adim: 1 | 2 | null = istenen === 1 || istenen === 2 ? istenen : t.adim <= 1 ? 1 : t.adim === 2 ? 2 : null;
  if (adim === null) return <Ozet t={t} />;
  return <FirmaAdimi t={t} adim={adim} />;
}

function Baslik({ t, alt, baskidaGizli }: { t: KurulumTaslagi; alt?: string; baskidaGizli?: boolean }) {
  return (
    <header className={`${baskidaGizli ? "print:hidden" : "print:mt-0"}`}>
      <Link href={`/admin/firmalar/${t.firmaSlug}`} className={`${BAGLANTI} mb-3 inline-block text-sm print:hidden ${SOLUK}`}>
        ← Firma sayfası
      </Link>
      <h1 className={`${H1} break-words`}>{t.veri.firma.ad || t.firmaSlug}</h1>
      <p className={`mt-2 text-[15px] ${SOLUK}`}>
        {t.veri.urunEkleme ? "Ürün ekleme" : "Firma kurulumu"}
        {alt ? ` · ${alt}` : ""}
      </p>
    </header>
  );
}

/** Firma düzeyindeki adımlar (1–2) bağlantı olur; ürün adımları ürün seçilince. */
const firmaBaglantisi = (t: KurulumTaslagi) => (n: number) => (n <= 2 ? yol(t.firmaSlug, `?adim=${n}`) : null);

function FirmaAdimi({ t, adim }: { t: KurulumTaslagi; adim: 1 | 2 }) {
  return (
    <>
      <Baslik t={t} alt={`${adim}. ${ADIMLAR[adim - 1]}`} />
      <AdimCubugu etkin={adim} ulasilan={Math.max(t.adim, adim)} baglanti={firmaBaglantisi(t)} />
      {adim === 1 ? (
        t.veri.urunEkleme ? (
          <FirmaSaltOkunur t={t} />
        ) : (
          <FirmaFormu
            canli={ortamBilgisi().ortam === "CANLI"}
            mevcut={{ ...t.veri.firma, kilitli: t.veri.firmaKilitli, guncelleme: t.guncelleme }}
          />
        )
      ) : (
        <UrunlerFormu
          firma={t.firmaSlug}
          guncelleme={t.guncelleme}
          urunler={t.veri.urunler.map(({ slug, ad, model, seri, foto, kilitli, yeniRevizyon }) => ({ slug, ad, model, seri, foto, kilitli: kilitli || !!yeniRevizyon }))}
          geri={yol(t.firmaSlug, "?adim=1")}
        />
      )}
    </>
  );
}

function FirmaSaltOkunur({ t }: { t: KurulumTaslagi }) {
  const f = t.veri.firma;
  return (
    <section aria-label="Firma bilgileri" className={`mt-8 max-w-xl rounded-xl px-6 py-5 ${YUZEY}`}>
      <div className="flex min-w-0 items-center gap-4">
        {f.logo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={f.logo} alt="" className="size-12 shrink-0 rounded-md object-contain" />
        )}
        <div className="min-w-0">
          <p className={`${BASLIK_YAZISI} font-semibold break-words ${MUREKKEP}`}>{f.ad}</p>
          <p className={`text-sm ${SOLUK}`}>
            /c/{f.slug} <span className="text-xs">kilitli</span>
          </p>
        </div>
      </div>
      <p className={`mt-4 text-sm ${SOLUK}`}>Bu firma zaten kurulu; firma bilgileri burada değiştirilmez.</p>
      <Link href={yol(t.firmaSlug, "?adim=2")} className={`mt-4 inline-flex min-h-11 items-center ${BAGLANTI} underline`}>
        Ürünlere geç
      </Link>
    </section>
  );
}

async function UrunAdimi({ t, u, adim }: { t: KurulumTaslagi; u: UrunTaslagi; adim: number }) {
  const baglanti = (n: number) => (n <= 2 ? yol(t.firmaSlug, `?adim=${n}`) : yol(t.firmaSlug, `?urun=${u.slug}&adim=${n}`));
  return (
    <>
      <Baslik t={t} alt={`${u.ad} (${u.model})`} baskidaGizli={adim === 8} />
      <AdimCubugu etkin={adim} ulasilan={u.adim} baglanti={baglanti} />
      <p className="mt-4 text-sm print:hidden">
        <Link href={yol(t.firmaSlug)} className={`${BAGLANTI} ${SOLUK}`}>
          Tüm ürünler
        </Link>
      </p>
      {u.yeniRevizyon && !u.yayinda && <YeniSurumNotu firma={t.firmaSlug} urun={u.slug} guncelleme={t.guncelleme} />}
      {adim < 7 && u.yayinda && !u.kilavuz ? (
        <Yok neden="Ürün yayında. Yeni kılavuz sürümü firma sayfasından eklenir." />
      ) : adim === 3 && u.yayinda && u.kilavuz ? (
        <KilavuzSaltOkunur u={u} ileri={baglanti(4)} />
      ) : adim === 3 ? (
        <KilavuzFormu
          firma={t.firmaSlug}
          urun={u.slug}
          guncelleme={t.guncelleme}
          mevcut={u.kilavuz}
          aktarildi={u.kilitli}
          ileri={baglanti(4)}
          geri={yol(t.firmaSlug, "?adim=2")}
        />
      ) : adim === 4 ? (
        <IslemeAdimi
          firma={t.veri.firma}
          urun={u}
          guncelleme={t.guncelleme}
          geri={baglanti(3)}
          kontrol={u.kilitli && u.adim >= 5 ? baglanti(5) : undefined}
        />
      ) : adim === 5 ? (
        <KontrolBolumu t={t} u={u} />
      ) : adim === 6 ? (
        <OnizlemeBolumu t={t} u={u} geri={baglanti(5)} ileri={u.adim >= 7 ? baglanti(7) : undefined} />
      ) : adim === 7 ? (
        u.yayinda ? (
          <section aria-label="Onay" className={`mt-8 max-w-xl rounded-xl px-6 py-5 ${YUZEY}`}>
            <h2 className={H2}>Yayında</h2>
            <p className={ACIKLAMA}>Bu kılavuz onaylandı ve yayında. Onay kaydı değiştirilemez.</p>
            <Link href={baglanti(8)} className={`mt-4 inline-flex min-h-11 items-center ${BAGLANTI} underline`}>
              QR etiketine geç
            </Link>
          </section>
        ) : (
          <OnayBolumu t={t} u={u} geri={baglanti(6)} />
        )
      ) : (
        <QrAdimi
          firma={t.firmaSlug}
          urun={{ slug: u.slug, ad: u.ad, model: u.model }}
          test={ortamBilgisi().ortam !== "CANLI"}
          kok={await firmaKoku(t.firmaSlug, SITE_URL)}
          geri={baglanti(7)}
        />
      )}
    </>
  );
}

/** Yayındaki ürünün kılavuz bilgisi (3. adım): kilitli, değiştirilemez. */
function KilavuzSaltOkunur({ u, ileri }: { u: UrunTaslagi; ileri: string }) {
  const k = u.kilavuz!;
  return (
    <section aria-label="Kılavuz bilgileri" className={`mt-8 max-w-xl rounded-xl px-6 py-5 ${YUZEY}`}>
      <dl className={`grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[15px] ${MUREKKEP}`}>
        <dt className={SOLUK}>Dil</dt>
        <dd>{DIL_ADI[k.dil]}</dd>
        <dt className={SOLUK}>Revizyon</dt>
        <dd className="break-words">{k.revizyon}</dd>
        <dt className={SOLUK}>Yayın tarihi</dt>
        <dd>{k.tarih}</dd>
        <dt className={SOLUK}>PDF</dt>
        <dd>
          {k.pdf ? (
            <a href={`/admin/kurulum/pdf?adres=${encodeURIComponent(k.pdf)}`} target="_blank" rel="noreferrer" className={`${BAGLANTI} underline`}>
              Yüklü PDF&apos;i aç
            </a>
          ) : (
            "—"
          )}
        </dd>
      </dl>
      <p className={`mt-4 text-sm ${SOLUK}`}>
        Kılavuz yayında, bilgileri kilitli. Yeni sürüm firma sayfasından eklenir.
      </p>
      <Link href={ileri} className={`mt-4 inline-flex min-h-11 items-center ${BAGLANTI} underline`}>
        İşleme adımına geç
      </Link>
    </section>
  );
}

const kunye = (k: NonNullable<UrunTaslagi["kilavuz"]>) => `${DIL_ADI[k.dil]} · ${k.revizyon} · ${k.tarih}`;

/**
 * 7. adım (ürün henüz taslakta yayında değil): çekirdekte kılavuz zaten yayındaysa (önceki deneme yarıda kaldı)
 * ad/unvan formu yerine "Kurulumu tamamla"; değilse onay formu.
 */
async function OnayBolumu({ t, u, geri }: { t: KurulumTaslagi; u: UrunTaslagi; geri: string }) {
  if (!u.kilavuz || !u.kilitli) return <Yok neden="Önce paketi aktarın (4. adım)." />;
  const r = await kilavuzDurumu(t.firmaSlug, u.slug, u.kilavuz.dil, u.kilavuz.revizyon);
  if (r.durum === "yok") return <Yok neden={r.neden} />;
  if (r.veri === "published") return <YayinTamamla firma={t.firmaSlug} urun={u.slug} guncelleme={t.guncelleme} />;
  const istek = await istekDurumu({ urun: u.slug, dil: u.kilavuz.dil, revizyon: u.kilavuz.revizyon });
  return (
    <OnayAdimi
      istek={istek.tamam ? istek.veri : null}
      siteVar={SITE_URL !== null}
      firma={t.firmaSlug}
      urun={u.slug}
      guncelleme={t.guncelleme}
      ortam={ortamBilgisi().ortam}
      kunye={kunye(u.kilavuz)}
      geri={geri}
    />
  );
}

/** 6. adım: aktarılan kılavuzun özeti (veritabanından). */
async function OnizlemeBolumu({ t, u, geri, ileri }: { t: KurulumTaslagi; u: UrunTaslagi; geri: string; ileri?: string }) {
  if (!u.kilavuz || !u.kilitli) return <Yok neden="Önce paketi aktarın (4. adım)." />;
  const r = await taslakIcerik(t.firmaSlug, u.slug, u.kilavuz.dil, u.kilavuz.revizyon);
  if (r.durum === "yok") return <Yok neden={r.neden} />;
  return (
    <OnizlemeAdimi
      firma={t.firmaSlug}
      urun={u.slug}
      guncelleme={t.guncelleme}
      kunye={kunye(u.kilavuz)}
      icerik={r.veri}
      yayinda={!!u.yayinda}
      geri={geri}
      ileri={ileri}
    />
  );
}

/** 5. adım: taslak kılavuzun içeriği veritabanından okunur, maddeler sunucuda hesaplanır. */
async function KontrolBolumu({ t, u }: { t: KurulumTaslagi; u: UrunTaslagi }) {
  if (!u.kilavuz || !u.kilitli) return <Yok neden="Önce paketi aktarın (4. adım)." />;
  const r = await taslakIcerik(t.firmaSlug, u.slug, u.kilavuz.dil, u.kilavuz.revizyon);
  if (r.durum === "yok") return <Yok neden={r.neden} />;
  const maddeler = kontrolMaddeleri(r.veri, u.paketUyarilari ?? [], { dil: u.kilavuz.dil, oneriler: u.uyariOnerileri });
  const kalite = kaliteDegerlendir(kaliteGirdisi(r.veri, u.kilavuz.dil));
  return (
    <div className="flex flex-col gap-8">
      <KaliteKutusu kalite={kalite} />
      <KontrolAdimi
        firma={t.firmaSlug}
        urun={u.slug}
        guncelleme={t.guncelleme}
        maddeler={maddeler}
        isaretli={Object.keys(u.kontrol ?? {})}
      />
    </div>
  );
}

function Ozet({ t }: { t: KurulumTaslagi }) {
  return (
    <>
      <Baslik t={t} alt="Ürünler" />
      <AdimCubugu etkin={null} ulasilan={3} baglanti={firmaBaglantisi(t)} />
      <p className={ACIKLAMA}>Kılavuz ve sonraki adımlar her ürün için ayrı yürür. Sürdürmek için ürünü seçin.</p>
      <ul className={`mt-6 max-w-xl divide-y rounded-xl px-6 ${AYRAC} ${YUZEY}`}>
        {t.veri.urunler.map((u) => (
          <li key={u.slug} className="flex min-w-0 items-center justify-between gap-4 py-4">
            <div className="min-w-0">
              <p className={`font-medium break-words ${MUREKKEP}`}>
                {u.ad} <span className={SOLUK}>({u.model})</span>
              </p>
              <p className={`text-xs ${SOLUK}`}>
                {u.yayinda ? "yayında" : `adım ${u.adim}: ${ADIMLAR[u.adim - 1]}`} · /p/{u.slug}
              </p>
            </div>
            <Link
              href={yol(t.firmaSlug, `?urun=${u.slug}&adim=${u.adim}`)}
              className={`flex min-h-11 shrink-0 items-center ${BAGLANTI} underline`}
            >
              {u.yayinda ? "QR etiketi" : "Sürdür"}
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <Link href={yol(t.firmaSlug, "?adim=1")} className={`${BAGLANTI} underline`}>
          Firma bilgileri
        </Link>
        <Link href={yol(t.firmaSlug, "?adim=2")} className={`${BAGLANTI} underline`}>
          Ürünleri düzenle
        </Link>
      </p>
    </>
  );
}

/** Taslak yok: çekirdekte firma varsa ürün ekleme kipi önerilir, yoksa 404. */
async function KurulumYok({ firma }: { firma: string }) {
  const r = await cekirdekFirma(firma);
  if (r.durum === "yok")
    return (
      <>
        <h1 className={`mt-6 ${H1}`}>Firma kurulumu</h1>
        <Yok neden={r.neden} />
      </>
    );
  const c = r.veri;
  if (!c) notFound();
  return (
    <>
      <header className="mt-6">
        <h1 className={`${H1} break-words`}>{c.ad}</h1>
        <p className={ACIKLAMA}>
          Bu firma kurulu (/c/{c.slug}). Yeni ürün ve kılavuz eklemek için ürün ekleme kipini açın; firma bilgileri
          değişmez.
        </p>
      </header>
      <UrunEklemeBaslat firma={c.slug} />
    </>
  );
}
