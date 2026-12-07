// Sahip: B. Firma kur sihirbazı: süren kurulum. Yollar: ?adim=1|2 (firma düzeyi), ?urun=<slug>&adim=3..8 (ürün başına).
// Parametresiz: kurulum 1–2. adımdaysa o adım, değilse ürünlerin özeti (her ürün kendi adımından sürer).
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ortamBilgisi } from "@/modules/gelisim/ortam";
import { cekirdekFirma } from "@/modules/kurulum/cekirdek";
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
import { KilavuzFormu } from "../_bilesen/KilavuzFormu";
import { UrunEklemeBaslat } from "../_bilesen/UrunEklemeBaslat";
import { UrunlerFormu } from "../_bilesen/UrunlerFormu";

export const metadata: Metadata = {
  title: "Panel · Firma kurulumu",
  robots: { index: false, follow: false },
};

export default function KurulumSayfasi({ params, searchParams }: PageProps<"/admin/kurulum/[firma]">) {
  return (
    <div className={SAYFA}>
      <Link href="/admin/firmalar" className={`${BAGLANTI} text-sm ${SOLUK}`}>
        ← Tüm firmalar
      </Link>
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

function Baslik({ t, alt }: { t: KurulumTaslagi; alt?: string }) {
  return (
    <header className="mt-6">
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
          urunler={t.veri.urunler.map(({ slug, ad, model, seri, foto, kilitli }) => ({ slug, ad, model, seri, foto, kilitli }))}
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

function UrunAdimi({ t, u, adim }: { t: KurulumTaslagi; u: UrunTaslagi; adim: number }) {
  const baglanti = (n: number) => (n <= 2 ? yol(t.firmaSlug, `?adim=${n}`) : yol(t.firmaSlug, `?urun=${u.slug}&adim=${n}`));
  return (
    <>
      <Baslik t={t} alt={`${u.ad} (${u.model})`} />
      <AdimCubugu etkin={adim} ulasilan={u.adim} baglanti={baglanti} />
      <p className="mt-4 text-sm">
        <Link href={yol(t.firmaSlug)} className={`${BAGLANTI} ${SOLUK}`}>
          Tüm ürünler
        </Link>
      </p>
      {adim === 3 ? (
        <KilavuzFormu
          firma={t.firmaSlug}
          urun={u.slug}
          guncelleme={t.guncelleme}
          mevcut={u.kilavuz}
          geri={yol(t.firmaSlug, "?adim=2")}
        />
      ) : (
        <div className="mt-8 max-w-xl">
          <h2 className={H2}>
            {adim}. {ADIMLAR[adim - 1]}
          </h2>
          <p className={ACIKLAMA}>Bu adım yakında.</p>
          <Link href={baglanti(adim - 1)} className={`mt-4 inline-flex min-h-11 items-center ${BAGLANTI} underline`}>
            Geri
          </Link>
        </div>
      )}
    </>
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
              Sürdür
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
  const c = await cekirdekFirma(firma);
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
