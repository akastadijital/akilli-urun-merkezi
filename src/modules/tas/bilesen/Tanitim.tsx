import { encode } from "uqr";
import Link from "next/link";
import { firmaYolu, kokAdres, plakaYolu, yol } from "../adres";
import { MEKAN_ADLARI, type MekanAdi } from "../mekan";
import { METIN, virgul, yon } from "../metin";
import { ORNEK_FIRMA, plakaBul } from "../ornek";
import { TANITIM } from "../tanitim-metni";
import type { Dizilim, Plaka, TasDili } from "../tip";
import { BIRINCIL, DilSecici, Olcu } from "./ortak";

const F = ORNEK_FIRMA;
const plaka = (id: string) => plakaBul(F, id) as Plaka;
const KAPAK = plaka("al-1187");
/** scripts/tas/tanitim-gorselleri.ts ile aynı eşleşme */
const SAHNE: Record<MekanAdi, { p: Plaka; dizilim: Dizilim }> = {
  banyo: { p: KAPAK, dizilim: "ikili" },
  lobi: { p: plaka("gs-0932"), dizilim: "dortlu" },
  mutfak: { p: plaka("oz-0778"), dizilim: "duz" },
};

/** Aynı bloktan iki dilim kitap gibi açılır: sağdaki, soldakinin arkasından dönerek aynalı yerine oturur. */
function AcilanPlaka({ ad }: { ad: string }) {
  const doku = (
    // eslint-disable-next-line @next/next/no-img-element -- hazır WebP
    <img src={KAPAK.doku.buyuk} alt="" className="absolute top-1/2 left-1/2 max-w-none" style={{ width: `${(KAPAK.enCm / KAPAK.boyCm) * 100}%`, transform: "translate(-50%, -50%) rotate(90deg)" }} />
  );
  const kutu = { aspectRatio: `${KAPAK.boyCm} / ${KAPAK.enCm}` };
  return (
    <div dir="ltr" role="img" aria-label={ad} className="grid w-full grid-cols-2 [perspective:1600px]">
      <div className="relative overflow-hidden" style={kutu}>
        {doku}
      </div>
      <div className="tas-acilan origin-left" style={kutu}>
        <div className="relative h-full w-full -scale-x-100 overflow-hidden">{doku}</div>
      </div>
      <style>{`
        @keyframes tas-ac { from { transform: rotateY(-180deg) } to { transform: none } }
        @media (prefers-reduced-motion: no-preference) { .tas-acilan { animation: tas-ac 1.5s cubic-bezier(.3,.05,.15,1) .35s both } }
      `}</style>
    </div>
  );
}

function Qr({ adres }: { adres: string }) {
  const { data, size } = encode(adres, { ecc: "H", border: 2 });
  const d = data.flatMap((s, y) => s.flatMap((dolu, x) => (dolu ? [`M${x} ${y}h1v1h-1z`] : []))).join("");
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="block w-full bg-white" shapeRendering="crispEdges" role="img" aria-label={`QR: ${adres}`}>
      <path d={d} fill="#17201f" />
    </svg>
  );
}

export function Tanitim({ dil, elle, basliklar }: { dil: TasDili; elle: boolean; basliklar: Headers }) {
  const t = TANITIM[dil];
  const m = METIN[dil];
  const secili = elle ? dil : null;
  const showroom = yol(firmaYolu(F.slug), secili);
  const p = plaka("bk-0415");
  const qrAdres = `${kokAdres(basliklar)}${plakaYolu(F.slug, p.id)}`;
  return (
    <div lang={dil} dir={yon(dil)}>
      <header className="koyu bg-(--islak) text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex items-center justify-end pt-2">
            <DilSecici dil={dil} koyu />
          </div>
          <div className="grid items-center gap-8 pt-2 pb-12 lg:grid-cols-[1fr_1.05fr] lg:gap-14 lg:pt-6 lg:pb-20">
            <div>
              <h1 className="baslik text-[2.7rem] leading-[1.08] sm:text-6xl">{t.h1}</h1>
              <p className="mt-5 max-w-prose text-lg leading-relaxed text-(--islak-soluk)">{t.giris}</p>
              <Link href={showroom} className="mt-7 inline-flex min-h-12 items-center justify-center bg-white px-6 py-3 text-center font-semibold text-(--murekkep) hover:bg-(--zemin)">
                {t.dene}
              </Link>
            </div>
            <figure>
              <AcilanPlaka ad={`${KAPAK.ad[dil]}${virgul(dil)}${m.dizilim.ikili}`} />
              <figcaption className="mt-3 flex flex-wrap justify-between gap-x-4 text-(--islak-soluk)">
                <span>{`${KAPAK.ad[dil]}${virgul(dil)}${m.dizilim.ikili}`}</span>
                <Olcu>{`2 × ${KAPAK.enCm} × ${KAPAK.boyCm} cm`}</Olcu>
              </figcaption>
            </figure>
          </div>
        </div>
      </header>

      <main>
        <section aria-labelledby="mekan" className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
          <h2 id="mekan" className="baslik text-4xl leading-tight">{t.mekanBaslik}</h2>
          <p className="mt-3 max-w-prose text-lg text-(--soluk)">{t.mekanGiris}</p>
          <ul className="mt-8 grid gap-8 md:grid-cols-3 md:gap-5">
            {MEKAN_ADLARI.map((ad) => {
              const s = SAHNE[ad];
              return (
                <li key={ad}>
                  <Link href={yol(plakaYolu(F.slug, s.p.id), secili, `gorunum=${ad}&dizilim=${s.dizilim}`)} className="group block">
                    {/* eslint-disable-next-line @next/next/no-img-element -- hazır WebP */}
                    <img src={`/tas/mekan/tanitim-${ad}.webp`} alt="" width={800} height={1000} loading="lazy" className="w-full bg-(--cizgi)" />
                    <span className="baslik mt-3 block text-2xl underline-offset-4 group-hover:underline">{m.mekan[ad]}</span>
                    <span className="text-(--soluk)">{`${s.p.ad[dil]}${virgul(dil)}${m.dizilim[s.dizilim]}`}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-labelledby="adimlar" className="border-y border-(--cizgi) bg-(--yuz)">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
            <h2 id="adimlar" className="baslik text-4xl leading-tight">{t.adimBaslik}</h2>
            <ol className="mt-8 grid gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-4">
              {t.adimlar.map(([ad, metin]) => (
                <li key={ad} className="border-t-2 border-(--murekkep) pt-3">
                  <h3 className="baslik text-2xl">{ad}</h3>
                  <p className="mt-1.5 leading-relaxed text-(--soluk)">{metin}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section aria-labelledby="etiket" className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-14 sm:px-6 md:grid-cols-2 lg:py-20">
          <div>
            <h2 id="etiket" className="baslik text-4xl leading-tight">{t.etiketBaslik}</h2>
            <p className="mt-3 max-w-prose text-lg leading-relaxed text-(--soluk)">{t.etiketMetin}</p>
          </div>
          <div className="relative flex justify-center bg-cover bg-center px-5 py-10" style={{ backgroundImage: `url(${p.doku.buyuk})` }}>
            <Link href={yol(plakaYolu(F.slug, p.id), secili)} data-testid="tas-qr" className="block w-60 bg-white p-4 shadow-[0_18px_30px_-14px_rgba(0,0,0,.7)]">
              <span className="flex items-baseline justify-between gap-2">
                <span className="baslik text-xl">{p.ad[dil]}</span>
                <Olcu className="font-semibold text-(--boya)">{p.lot}</Olcu>
              </span>
              <Olcu className="text-sm text-(--soluk)">{`${p.enCm} × ${p.boyCm} cm, ${p.kalinlikMm} mm`}</Olcu>
              <Qr adres={qrAdres} />
              <span className="block text-center text-sm">{t.etiketQr}</span>
            </Link>
          </div>
        </section>

        <section aria-labelledby="bilgi" className="border-t border-(--cizgi)">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
            <h2 id="bilgi" className="baslik text-4xl leading-tight">{t.durustBaslik}</h2>
            <dl className="mt-6 grid gap-x-10 gap-y-6 md:grid-cols-3">
              {t.durust.map(([soru, cevap]) => (
                <div key={soru}>
                  <dt className="text-lg font-semibold">{soru}</dt>
                  <dd className="mt-1.5 leading-relaxed text-(--soluk)">{cevap}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-12 flex flex-col gap-5 border-t-2 border-(--murekkep) pt-6 md:flex-row md:items-center md:justify-between">
              <p className="baslik text-3xl leading-tight">{t.kapanis}</p>
              <Link href={showroom} className={BIRINCIL}>
                {t.dene}
              </Link>
            </div>
          </div>
        </section>
      </main>
      <footer className="border-t border-(--cizgi) bg-(--yuz)">
        <p className="mx-auto max-w-6xl px-4 py-4 sm:px-6">
          <Link href="/" className="inline-flex min-h-11 items-center underline underline-offset-4">
            {t.makine}
          </Link>
        </p>
      </footer>
    </div>
  );
}
