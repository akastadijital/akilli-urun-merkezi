import Link from "next/link";
import { firmaYolu, plakaYolu, yol } from "../adres";
import { METIN, virgul, yon } from "../metin";
import { olcumHedefi } from "../olcum";
import { kanallar, para, sayi, tarihYaz, type Teklif, teklifSorgusu } from "../teklif";
import type { TasDili, TasFirmasi } from "../tip";
import { BIRINCIL, DilSecici, Olcu, OrnekUyarisi } from "./ortak";
import { TeklifDugmeleri } from "./TeklifDugmeleri";

/** `satildi`: arşivlenen plakanın QR'ı da bir yere varır. */
export function TeklifYok({ firma, dil, elle, satildi = false }: { firma: TasFirmasi; dil: TasDili; elle: boolean; satildi?: boolean }) {
  const t = METIN[dil];
  return (
    <div lang={dil} dir={yon(dil)} className="mx-auto flex w-full max-w-xl flex-col items-start gap-4 px-4 py-12" data-testid="tas-ozet-yok">
      <h1 className="baslik text-4xl">{satildi ? t.satildi : t.ozetYok}</h1>
      <p className="text-lg text-(--soluk)">{satildi ? t.satildiNotu : t.ozetYokNotu}</p>
      <Link href={yol(firmaYolu(firma.slug), elle ? dil : null)} className={BIRINCIL}>
        {t.geri}
      </Link>
    </div>
  );
}

/** A4'e sığan özet. `adres`: bu sayfanın paylaşılacak tam adresi. */
export function TeklifOzeti({ firma, teklif, dil, elle, adres, tarih }: { firma: TasFirmasi; teklif: Teklif; dil: TasDili; elle: boolean; adres: string; tarih: Date }) {
  const t = METIN[dil];
  const { plaka: p, sonuc: s, secim, kod } = teklif;
  const sorgu = teklifSorgusu(secim);
  const alan = (n: number) => `${sayi(n, dil)} m²`;
  const satir = (n: number) => t.satir(n + 1);
  const satirlar: [string, React.ReactNode][] = [
    [t.turAdi, `${t.tur[p.tur]}${virgul(dil)}${t.yuzey[p.yuzey]}`],
    [t.lot, <Olcu key="l">{p.lot}</Olcu>],
    [t.olcu, <Olcu key="o">{`${p.enCm} × ${p.boyCm} cm, ${p.kalinlikMm} mm`}</Olcu>],
    [t.dizilimAdi, t.dizilim[secim.dizilim]],
    ...("parcalar" in secim.olcu
      ? secim.olcu.parcalar.map((x, i): [string, React.ReactNode] => [satir(i), <Olcu key={i}>{`${sayi(x.enCm, dil)} × ${sayi(x.boyCm, dil)} cm × ${x.adet}`}</Olcu>])
      : []),
    [t.netAlan, <Olcu key="n">{alan(s.netM2)}</Olcu>],
    [`${t.fireliAlan} (${dil === "tr" ? `%${sayi(secim.fire, dil)}` : `${sayi(secim.fire, dil)}%`})`, <Olcu key="g">{alan(s.gerekliM2)}</Olcu>],
    [t.gerekenPlaka, <Olcu key="p">{s.plaka}</Olcu>],
    [t.alinanAlan, <Olcu key="a">{alan(s.alinanM2)}</Olcu>],
    [
      t.birimFiyat,
      p.m2Sent === null ? (p.fiyatEski ? t.guncelFiyat : t.fiyatSor) : (
        <span key="b">
          <Olcu>{para(p.m2Sent, firma.paraBirimi, dil)}</Olcu>
          {p.fiyatTarihi && <span className="block text-sm font-normal text-(--soluk)">{t.dogrulandi(tarihYaz(p.fiyatTarihi))}</span>}
        </span>
      ),
    ],
  ];
  const mesaj = t.mesaj({
    firma: firma.ad, plaka: p.ad[dil], lot: p.lot, dizilim: t.dizilim[secim.dizilim], net: alan(s.netM2), adet: s.plaka, alinan: alan(s.alinanM2),
    tutar: s.tutarSent === null ? null : para(s.tutarSent, firma.paraBirimi, dil), kod, adres,
  });
  return (
    <div lang={dil} dir={yon(dil)} className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-4 print:max-w-none print:p-0">
      <div className="yazdirma flex items-center justify-between gap-3">
        <Link href={yol(plakaYolu(firma.slug, p.id), elle ? dil : null, sorgu)} className="inline-flex min-h-11 items-center gap-2 underline underline-offset-4">
          {t.duzenle}
        </Link>
        <DilSecici dil={dil} sorgu={sorgu} />
      </div>
      <article className="bg-white p-5 shadow-[0_10px_30px_-20px_rgba(23,32,31,.6)] sm:p-8 print:p-0 print:text-[10pt] print:leading-snug print:shadow-none" data-testid="tas-ozet">
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b-2 border-(--murekkep) pb-3">
          <div>
            <p className="font-semibold">
              <bdi>{firma.ad}</bdi>
            </p>
            <h1 className="baslik text-4xl leading-tight">{t.ozetBaslik}</h1>
          </div>
          <dl className="grid grid-cols-[auto_auto] gap-x-3 text-sm">
            <dt className="text-(--soluk)">{t.kod}</dt>
            <dd className="font-semibold" data-testid="tas-kod">
              <Olcu>{kod}</Olcu>
            </dd>
            <dt className="text-(--soluk)">{t.tarih}</dt>
            <dd>
              <Olcu>{new Intl.DateTimeFormat("tr-TR", { dateStyle: "short", timeZone: "Europe/Istanbul" }).format(tarih)}</Olcu>
            </dd>
          </dl>
        </header>
        <p className="mt-3 font-semibold text-(--boya)">{t.ozetDegil}</p>
        {firma.ornek && (
          <div className="mt-3">
            <OrnekUyarisi dil={dil} />
          </div>
        )}
        <div className="mt-5 grid gap-5 sm:grid-cols-[13rem_1fr] print:grid-cols-[13rem_1fr]">
          <figure>
            {/* eslint-disable-next-line @next/next/no-img-element -- yazdırmada da görünmeli, hazır WebP */}
            <img src={p.doku.kucuk} alt="" width={720} height={Math.round((720 * p.boyCm) / p.enCm)} className="w-full" />
            <figcaption className="baslik mt-2 text-2xl">{p.ad[dil]}</figcaption>
          </figure>
          <dl className="border-t border-(--cizgi)">
            {satirlar.map(([ad, deger], i) => (
              <div key={i} className="flex justify-between gap-4 border-b border-(--cizgi) py-1.5 print:py-1">
                <dt className="text-(--soluk)">{ad}</dt>
                <dd className="text-end font-semibold">{deger}</dd>
              </div>
            ))}
            {s.tutarSent !== null && (
              <div className="flex justify-between gap-4 py-3 text-xl font-semibold">
                <dt>{t.tutar}</dt>
                <dd data-testid="tas-tutar">
                  <Olcu>{para(s.tutarSent, firma.paraBirimi, dil)}</Olcu>
                </dd>
              </div>
            )}
          </dl>
        </div>
        <ul className="mt-2 flex flex-col gap-1 text-sm">
          {p.stok === null && <li>{t.guncelStokNotu}</li>}
          {p.stok !== null && s.eksik > 0 && <li className="font-semibold text-(--boya)">{t.eksik(p.stok, s.eksik)}</li>}
          {s.sigmayan.length > 0 && <li className="font-semibold">{t.sigmayan(s.sigmayan.map(satir).join(virgul(dil)))}</li>}
        </ul>
        <section aria-label={t.doldur} className="mt-5">
          <p className="text-sm text-(--soluk)">{t.doldur}</p>
          <dl>
            {[t.alici, t.yetkili, t.teslim].map((x) => (
              <div key={x} className="flex items-end gap-3 pt-5 print:pt-4">
                <dt className="shrink-0">{x}</dt>
                <dd className="flex-1 border-b border-(--soluk)">&nbsp;</dd>
              </div>
            ))}
          </dl>
        </section>
        <ul className="mt-6 list-disc ps-5 text-sm text-(--soluk) print:mt-4 print:text-[9pt]">
          {t.kosullar.map((k) => (
            <li key={k}>{k}</li>
          ))}
        </ul>
        <p className="mt-4 hidden text-xs break-all print:block" dir="ltr">
          {adres}
        </p>
      </article>
      <TeklifDugmeleri
        dil={dil}
        adres={adres}
        kanal={kanallar(firma, t.konu(p.ad[dil], kod), mesaj)}
        hedef={olcumHedefi(firma, p.id, dil)}
      />
    </div>
  );
}
