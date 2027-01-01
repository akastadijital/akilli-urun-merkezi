"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useSyncExternalStore } from "react";
import { firmaYolu, plakaYolu, teklifYolu, yol } from "../adres";
import { belirsizSayi, hesapla, KAT, type Olcu as OlcuSecimi, sayiOku, SINIR, VARSAYILAN_FIRE } from "../hesap";
import { MEKAN_ADLARI, type MekanAdi } from "../mekan";
import { METIN, virgul, yon } from "../metin";
import { olcumHedefi } from "../olcum";
import { kanallar, ozetKodu, para, sayi, tarihYaz, type TeklifSecimi, teklifSorgusu } from "../teklif";
import type { Dizilim, Plaka, TasDili, TasFirmasi } from "../tip";
import { type FotoTeklifi, KendiMekani, KendiMekaniDugmesi } from "./KendiMekani";
import { Mekan } from "./Mekan";
import { AcilisOlcumu, KanalDugmeleri } from "./Olcum";
import { BIRINCIL, DilSecici, GizlilikBaglantisi, IKINCIL, Olcu, OrnekUyarisi } from "./ortak";
import { PlakaGorunumu } from "./PlakaGorunumu";

export type Gorunum = "plaka" | MekanAdi;
type Satir = { id: number; en: string; boy: string; adet: string };

const ALAN = "min-h-12 w-full min-w-0 border border-(--soluk)/60 bg-white px-3 text-lg aria-invalid:border-2 aria-invalid:border-(--boya)";

const abone = () => () => {};
/** Sayfanın kök adresi; sunucuda boş (mesajdaki bağlantı tarayıcıda tamamlanır). */
const useKok = () => useSyncExternalStore(abone, () => window.location.origin, () => "");

/** Birbirini dışlayan seçenekler: gerçek radyo düğmeleri, ok tuşlarıyla gezilir. */
function Secenek<T extends string>({ ad, secenekler, deger, sec, koyu }: {
  ad: string; secenekler: { deger: T; ad: string }[]; deger: T; sec: (d: T) => void; koyu?: boolean;
}) {
  const grup = useId();
  return (
    <fieldset>
      <legend className={koyu ? "sr-only" : "mb-1.5 font-semibold"}>{ad}</legend>
      <div className={`grid ${koyu ? "grid-cols-4" : "auto-cols-fr grid-flow-col gap-px border border-(--soluk)/60 bg-(--cizgi)"}`}>
        {secenekler.map((s) => (
          <label
            key={s.deger}
            className={`relative grid min-h-12 cursor-pointer place-items-center px-1.5 py-2 text-center text-[15px] leading-tight has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 ${
              koyu
                ? "border-b-2 border-transparent text-(--islak-soluk) has-checked:border-white has-checked:font-semibold has-checked:text-white has-focus-visible:outline-white"
                : "bg-white has-checked:bg-(--murekkep) has-checked:font-semibold has-checked:text-white has-focus-visible:outline-(--boya)"
            }`}
          >
            <input type="radio" name={grup} value={s.deger} checked={deger === s.deger} onChange={() => sec(s.deger)} className="absolute inset-0 cursor-pointer appearance-none outline-none" />
            {s.ad}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Stok ya da fiyat ve ihracatçının bunu bildirdiği gün. */
const Dogrulanan = ({ tarih, dil, children }: { tarih?: string; dil: TasDili; children: React.ReactNode }) => (
  <>
    {children}
    {tarih && <span className="block text-sm font-normal text-(--soluk)">{METIN[dil].dogrulandi(tarihYaz(tarih))}</span>}
  </>
);

export function PlakaEkrani({ firma, plaka: p, dil, elle, gorunum: ilkGorunum, dizilim: ilkDizilim, secim, stoktakiler }: {
  firma: TasFirmasi; plaka: Plaka; dil: TasDili; elle: boolean; gorunum: Gorunum; dizilim: Dizilim; secim: TeklifSecimi | null;
  /** Firmanın yayındaki bütün plakaları: kendi fotoğrafında değiştirilerek bakılır */
  stoktakiler?: Plaka[];
}) {
  const t = METIN[dil];
  const gezgin = useRouter();
  const [kendi, setKendi] = useState(false);
  const kok = useKok();
  const hedef = olcumHedefi(firma, p.id, dil);
  const fireAciklama = useId();
  const [gorunum, setGorunum] = useState<Gorunum>(ilkGorunum);
  const [dizilim, setDizilim] = useState<Dizilim>(ilkDizilim);
  const [fire, setFire] = useState<string | null>(secim ? String(secim.fire) : null); // null: dizilimin varsayılanı
  const [bicim, setBicim] = useState<"alan" | "olcu">(secim && "parcalar" in secim.olcu ? "olcu" : "alan");
  const [m2, setM2] = useState(secim && "m2" in secim.olcu ? String(secim.olcu.m2) : "");
  const [satirlar, setSatirlar] = useState<Satir[]>(
    secim && "parcalar" in secim.olcu
      ? secim.olcu.parcalar.map((s, id) => ({ id, en: String(s.enCm), boy: String(s.boyCm), adet: String(s.adet) }))
      : [{ id: 0, en: "", boy: "", adet: "1" }],
  );
  const satirYaz = (id: number, alan: keyof Omit<Satir, "id">, deger: string) =>
    setSatirlar((o) => o.map((s) => (s.id === id ? { ...s, [alan]: deger } : s)));

  const fireMetni = fire ?? String(VARSAYILAN_FIRE[dizilim]);
  const fireSayi = sayiOku(fireMetni);
  const bos = bicim === "alan" ? !m2.trim() : satirlar.every((s) => !s.en.trim() && !s.boy.trim());
  const belirsiz = [...(bicim === "alan" ? [m2] : satirlar.flatMap((s) => [s.en, s.boy, s.adet])), fireMetni].some(belirsizSayi);
  const olcu: OlcuSecimi =
    bicim === "alan"
      ? { m2: Math.round((sayiOku(m2) ?? 0) * 100) / 100 }
      : {
          parcalar: satirlar.map((s) => ({
            enCm: Math.round((sayiOku(s.en) ?? 0) * 10) / 10,
            boyCm: Math.round((sayiOku(s.boy) ?? 0) * 10) / 10,
            adet: sayiOku(s.adet) ?? 0,
          })),
        };
  const fireDeger = fireSayi === null ? null : Math.round(fireSayi * 100) / 100;
  const sonuc = bos || fireDeger === null ? null : hesapla(p, olcu, dizilim, fireDeger);
  const yeni: TeklifSecimi | null = sonuc && fireDeger !== null ? { plaka: p.id, dizilim, fire: fireDeger, olcu } : null;
  const ozetYolu = yeni && yol(teklifYolu(firma.slug), elle ? dil : null, teklifSorgusu(yeni));
  const kod = yeni && ozetKodu(firma, yeni, p);
  const mesaj =
    sonuc && yeni && kod
      ? t.mesaj({
          firma: firma.ad, plaka: p.ad[dil], lot: p.lot, dizilim: t.dizilim[dizilim], net: `${sayi(sonuc.netM2, dil)} m²`, adet: sonuc.plaka,
          alinan: `${sayi(sonuc.alinanM2, dil)} m²`, tutar: sonuc.tutarSent === null ? null : para(sonuc.tutarSent, firma.paraBirimi, dil), kod, adres: `${kok}${ozetYolu}`,
        })
      : "";

  /** Kendi fotoğrafından dönüş: aynı plakada hesap dolar, başka plaka seçildiyse onun sayfası dolu açılır. */
  const fotodan = (f: FotoTeklifi) => {
    setKendi(false);
    const parcalar = [{ enCm: f.enCm, boyCm: f.boyCm, adet: 1 }];
    if (f.plaka !== p.id)
      return gezgin.push(`${yol(plakaYolu(firma.slug, f.plaka), elle ? dil : null, teklifSorgusu({ plaka: f.plaka, dizilim: f.dizilim, fire: VARSAYILAN_FIRE[f.dizilim], olcu: { parcalar } }))}#hesap`);
    setDizilim(f.dizilim);
    setBicim("olcu");
    setSatirlar([{ id: 0, en: String(f.enCm), boy: String(f.boyCm), adet: "1" }]);
    requestAnimationFrame(() => document.getElementById("hesap")?.scrollIntoView({ block: "start" }));
  };

  const bilgi: [string, React.ReactNode][] = [
    [t.turAdi, t.tur[p.tur]],
    [t.yuzeyAdi, t.yuzey[p.yuzey]],
    [t.olcu, <Olcu key="o">{`${p.enCm} × ${p.boyCm} cm`}</Olcu>],
    [t.kalinlik, <Olcu key="k">{`${p.kalinlikMm} mm`}</Olcu>],
    [t.stok, p.stok === null ? t.guncelStok : <Dogrulanan key="s" tarih={p.stokTarihi} dil={dil}>{t.plakaAdet(p.stok)}</Dogrulanan>],
    [
      t.fiyat,
      p.m2Sent === null ? (p.fiyatEski ? t.guncelFiyat : t.fiyatSor) : <Dogrulanan key="f" tarih={p.fiyatTarihi} dil={dil}><Olcu>{para(p.m2Sent, firma.paraBirimi, dil)}</Olcu></Dogrulanan>,
    ],
  ];

  return (
    <div lang={dil} dir={yon(dil)} className="mx-auto w-full max-w-6xl lg:grid lg:grid-cols-[1.05fr_1fr] lg:gap-10 lg:px-6 lg:py-6">
      <AcilisOlcumu hedef={hedef} olay="open" />
      <section aria-label={t.gorunum} className="koyu bg-(--islak) text-white lg:sticky lg:top-6 lg:self-start">
        <div className="flex items-center justify-between gap-2 px-4 pt-2">
          <Link href={yol(firmaYolu(firma.slug), elle ? dil : null)} className="inline-flex min-h-11 items-center gap-2 text-(--islak-soluk) hover:text-white">
            <span aria-hidden className="rtl:-scale-x-100">←</span>
            {t.geri}
          </Link>
          <DilSecici dil={dil} koyu />
        </div>
        <div className="px-4 pt-1 pb-3">
          <h1 className="baslik text-4xl leading-tight">{p.ad[dil]}</h1>
          <p className="mt-1 text-(--islak-soluk)">
            {t.lot}{" "}
            <Olcu className="font-semibold text-white">{p.lot}</Olcu>
          </p>
        </div>
        <div className="aspect-4/5 w-full overflow-hidden bg-(--islak-2)">
          {gorunum === "plaka" ? <PlakaGorunumu plaka={p} dizilim={dizilim} dil={dil} /> : <Mekan mekan={gorunum} plaka={p} dizilim={dizilim} dil={dil} />}
        </div>
        <Secenek
          koyu
          ad={t.gorunum}
          deger={gorunum}
          sec={setGorunum}
          secenekler={[{ deger: "plaka", ad: t.plakaGorunumu }, ...MEKAN_ADLARI.map((m) => ({ deger: m as Gorunum, ad: t.mekan[m] }))]}
        />
        {stoktakiler && (
          <div className="p-4">
            <KendiMekaniDugmesi dil={dil} ac={() => setKendi(true)} />
          </div>
        )}
      </section>
      {kendi && stoktakiler && (
        <KendiMekani
          plakalar={stoktakiler.some((x) => x.id === p.id) ? stoktakiler : [p, ...stoktakiler]}
          ilk={p.id}
          ilkDizilim={dizilim}
          dil={dil}
          kapat={() => setKendi(false)}
          teklif={fotodan}
        />
      )}

      <div className="flex flex-col gap-9 px-4 py-6 lg:p-0">
        <section aria-label={t.dizilimAdi}>
          {p.kelebek ? (
            <>
              <Secenek ad={t.dizilimAdi} deger={dizilim} sec={setDizilim} secenekler={(["duz", "ikili", "dortlu"] as const).map((d) => ({ deger: d, ad: t.dizilim[d] }))} />
              <p className="mt-2 text-(--soluk)" data-testid="tas-dizilim-notu">
                {t.dizilimNotu[dizilim]}
              </p>
            </>
          ) : (
            <p className="text-(--soluk)">{t.kelebekYok}</p>
          )}
          <p className="mt-1 text-sm text-(--soluk)">{t.mekanNotu}</p>
        </section>

        {firma.ornek && <OrnekUyarisi dil={dil} />}

        <dl className="grid grid-cols-2 gap-x-5 border-t border-(--cizgi)">
          {bilgi.map(([ad, deger]) => (
            <div key={ad} className="border-b border-(--cizgi) py-2.5">
              <dt className="text-sm text-(--soluk)">{ad}</dt>
              <dd className="font-semibold">{deger}</dd>
            </div>
          ))}
        </dl>

        <section aria-labelledby="hesap" className="flex flex-col gap-4">
          <h2 id="hesap" className="baslik text-3xl leading-tight">
            {t.hesapBaslik}
          </h2>
          <Secenek ad={t.olcuBicimi} deger={bicim} sec={setBicim} secenekler={[{ deger: "alan", ad: t.alanGir }, { deger: "olcu", ad: t.olcuGir }]} />
          {bicim === "alan" ? (
            <label className="block">
              <span className="mb-1.5 block font-semibold">{t.alanEtiket}</span>
              <input dir="ltr" inputMode="decimal" autoComplete="off" maxLength={12} value={m2} onChange={(e) => setM2(e.target.value)} aria-invalid={!bos && !sonuc && !hesapla(p, olcu, dizilim, 0)} className={ALAN} />
            </label>
          ) : (
            <div className="flex flex-col gap-3">
              {satirlar.map((s, i) => (
                <fieldset key={s.id} className="border border-(--cizgi) bg-(--yuz) p-3">
                  <legend className="px-1 text-sm font-semibold">{t.satir(i + 1)}</legend>
                  <div className="grid grid-cols-[1fr_1fr_4.2rem] gap-2">
                    {(["en", "boy", "adet"] as const).map((alan) => (
                      <label key={alan} className="block min-w-0">
                        <span className="mb-1 block text-sm">{t[alan]}</span>
                        <input
                          dir="ltr"
                          inputMode={alan === "adet" ? "numeric" : "decimal"}
                          autoComplete="off"
                          maxLength={7}
                          value={s[alan]}
                          onChange={(e) => satirYaz(s.id, alan, e.target.value)}
                          aria-invalid={!bos && !(sayiOku(s[alan]) ?? 0)}
                          className={ALAN}
                        />
                      </label>
                    ))}
                  </div>
                  {satirlar.length > 1 && (
                    <button type="button" onClick={() => setSatirlar((o) => o.filter((x) => x.id !== s.id))} className="mt-1 min-h-11 underline underline-offset-4">
                      {t.satirSil(i + 1)}
                    </button>
                  )}
                </fieldset>
              ))}
              {satirlar.length < SINIR.satir && (
                <button
                  type="button"
                  onClick={() => setSatirlar((o) => [...o, { id: Math.max(...o.map((s) => s.id)) + 1, en: "", boy: "", adet: "1" }])}
                  className={IKINCIL}
                >
                  {t.satirEkle}
                </button>
              )}
            </div>
          )}
          <label className="block">
            <span className="mb-1.5 block font-semibold">{t.fire}</span>
            <input dir="ltr" inputMode="decimal" autoComplete="off" maxLength={5} value={fireMetni} onChange={(e) => setFire(e.target.value)} aria-describedby={fireAciklama} aria-invalid={fireSayi === null || fireSayi > SINIR.fire} className={`${ALAN} max-w-28`} />
          </label>
          <p id={fireAciklama} className="-mt-2 text-sm text-(--soluk)">
            {t.fireNotu}
          </p>

          <div aria-live="polite" data-testid="tas-sonuc" className="koyu bg-(--islak) p-5 text-white">
            {!sonuc ? (
              <p className="text-lg">{belirsiz ? t.belirsizSayi : bos && fireSayi !== null && fireSayi <= SINIR.fire ? t.olcuBekleniyor : t.olcuHatasi}</p>
            ) : (
              <>
                <p className="flex items-end justify-between gap-4">
                  <span className="pb-1 text-(--islak-soluk)">{t.gerekenPlaka}</span>
                  <span className="baslik text-6xl leading-none" data-testid="tas-plaka-sayisi">
                    {sonuc.plaka}
                  </span>
                </p>
                <dl className="mt-4 border-t border-white/20">
                  {(
                    [
                      [t.netAlan, `${sayi(sonuc.netM2, dil)} m²`],
                      [t.fireliAlan, `${sayi(sonuc.gerekliM2, dil)} m²`],
                      [t.alinanAlan, `${sayi(sonuc.alinanM2, dil)} m²`],
                      ...(sonuc.tutarSent === null ? [] : [[t.tutar, para(sonuc.tutarSent, firma.paraBirimi, dil)] as const]),
                    ] as const
                  ).map(([ad, deger], i) => (
                    <div key={ad} className={`flex items-baseline justify-between gap-4 border-b border-white/20 py-2 ${i === 3 ? "text-xl font-semibold" : ""}`}>
                      <dt className={i === 3 ? "" : "text-(--islak-soluk)"}>{ad}</dt>
                      <dd>
                        <Olcu>{deger}</Olcu>
                      </dd>
                    </div>
                  ))}
                </dl>
                <ul className="mt-3 flex flex-col gap-2 text-[15px]">
                  {p.stok === null && <li>{t.guncelStokNotu}</li>}
                  {p.stok !== null && sonuc.eksik > 0 && (
                    <li data-testid="tas-eksik" className="border-s-4 border-[#ff9b80] ps-3 font-semibold">
                      {t.eksik(p.stok, sonuc.eksik)}
                    </li>
                  )}
                  {sonuc.sigmayan.length > 0 && <li>{t.sigmayan(sonuc.sigmayan.map((i) => t.satir(i + 1)).join(virgul(dil)))}</li>}
                  {sonuc.kesimBelirledi && <li>{t.kesimNotu}</li>}
                  {KAT[dizilim] > 1 && <li>{t.katNotu(KAT[dizilim])}</li>}
                  <li className="text-(--islak-soluk)">{sonuc.tutarSent === null ? t.fiyatSorNotu : t.tutarNotu}</li>
                </ul>
              </>
            )}
          </div>
        </section>

        {sonuc && yeni && ozetYolu && kod && (
          <section aria-labelledby="teklif" className="flex flex-col gap-3" data-testid="tas-teklif">
            <h2 id="teklif" className="baslik text-3xl leading-tight">
              {t.teklifBaslik}
            </h2>
            <Link href={ozetYolu} prefetch={false} className={BIRINCIL}>
              {t.teklifAc}
            </Link>
            <div className="grid gap-3 sm:auto-cols-fr sm:grid-flow-col">
              <KanalDugmeleri dil={dil} kanal={kanallar(firma, t.konu(p.ad[dil], kod), mesaj)} hedef={hedef} />
            </div>
            {firma.ornek && <p className="text-sm font-semibold">{t.ornekAlici}</p>}
            <p className="text-sm text-(--soluk)">{t.gizlilik}</p>
          </section>
        )}
        <GizlilikBaglantisi dil={dil} />
      </div>
    </div>
  );
}
