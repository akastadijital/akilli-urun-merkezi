import Link from "next/link";
import { plakaYolu, yol } from "../adres";
import { METIN, yon } from "../metin";
import { para } from "../teklif";
import type { TasDili, TasFirmasi, TasTuru } from "../tip";
import { DilSecici, Olcu, OrnekUyarisi } from "./ortak";

export function StokListesi({ firma, dil, elle, tur }: { firma: TasFirmasi; dil: TasDili; elle: boolean; tur: TasTuru | null }) {
  const t = METIN[dil];
  const turler = [...new Set(firma.plakalar.map((p) => p.tur))];
  const secili = tur && turler.includes(tur) ? tur : null;
  const plakalar = secili ? firma.plakalar.filter((p) => p.tur === secili) : firma.plakalar;
  const cip = (ad: string, deger: TasTuru | null) => (
    <li key={ad}>
      <Link
        href={yol("", elle ? dil : null, deger ? `tur=${deger}` : "") || "?"}
        scroll={false}
        aria-current={secili === deger ? "true" : undefined}
        className={`inline-flex min-h-11 items-center border px-4 ${secili === deger ? "border-(--murekkep) bg-(--murekkep) text-white" : "border-(--cizgi) bg-(--yuz)"}`}
      >
        {ad}
      </Link>
    </li>
  );
  return (
    <div lang={dil} dir={yon(dil)} className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pt-3 pb-12 sm:px-6">
      <header className="flex items-center justify-between gap-3">
        <p className="baslik text-xl">
          <bdi>{firma.ad}</bdi>
        </p>
        <DilSecici dil={dil} sorgu={secili ? `tur=${secili}` : ""} />
      </header>
      {firma.ornek && <OrnekUyarisi dil={dil} />}
      <div>
        <h1 className="baslik text-4xl leading-tight sm:text-5xl">{t.stokBaslik}</h1>
        <p className="mt-2 max-w-prose text-lg text-(--soluk)">{t.stokGiris}</p>
      </div>
      {turler.length > 1 && (
        <nav aria-label={t.filtre}>
          <ul className="flex flex-wrap gap-2">
            {cip(t.hepsi, null)}
            {turler.map((x) => cip(t.tur[x], x))}
          </ul>
        </nav>
      )}
      {firma.plakalar.length === 0 && <p className="text-lg">{t.stokBos}</p>}
      <ul className="grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3" data-testid="tas-stok">
        {plakalar.map((p, i) => (
          <li key={p.id}>
            <Link href={yol(plakaYolu(firma.slug, p.id), elle ? dil : null)} className="group block">
              {/* eslint-disable-next-line @next/next/no-img-element -- hazır küçük WebP; dönüştürme gerekmez */}
              <img
                src={p.doku.kucuk}
                alt=""
                width={720}
                height={Math.round((720 * p.boyCm) / p.enCm)}
                loading={i < 2 ? "eager" : "lazy"}
                className="w-full bg-(--cizgi) shadow-[0_10px_24px_-14px_rgba(23,32,31,.7)] transition-transform duration-300 motion-safe:group-hover:-translate-y-1"
              />
              <span className="mt-3 flex items-baseline justify-between gap-3">
                <span className="baslik text-2xl">{p.ad[dil]}</span>
                {p.fiyatEski && <span className="shrink-0 text-sm text-(--soluk)">{t.guncelFiyat}</span>}
                {p.m2Sent !== null && <Olcu className="shrink-0 font-semibold">{para(p.m2Sent, firma.paraBirimi, dil)}/m²</Olcu>}
              </span>
              <span className="mt-1 flex flex-wrap gap-x-3 text-(--soluk)">
                <span>{t.tur[p.tur]}</span>
                <Olcu>{`${p.enCm} × ${p.boyCm} cm`}</Olcu>
                <span>{p.stok === null ? t.guncelStok : t.plakaAdet(p.stok)}</span>
                <Olcu className="font-semibold text-(--boya)">{p.lot}</Olcu>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
