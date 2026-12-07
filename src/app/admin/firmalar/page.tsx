// Sahip: B. Panel "Firmalar": firma kartları, ürün sayısı ve yayın durumu; "Yeni firma" sihirbazı ve kurulumdaki firmalar.
import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import { firmalar, type FirmaKarti } from "@/modules/panel/firmalar";
import { Bos, Yok } from "../_panel/Parcalar";
import { ACIKLAMA, BASLIK_YAZISI, CIP, H1, MUREKKEP, ODAK, SAYFA, SOLUK, YER_TUTUCU, YUZEY } from "../_panel/stil";

export const metadata: Metadata = {
  title: "Panel · Firmalar",
  robots: { index: false, follow: false },
};

// Durum metni her zaman yazılı; renk yalnızca nokta.
const NOKTA: Record<FirmaKarti["adim"], string> = {
  yayında: "bg-[#2e7d32] dark:bg-[#6fbf73]",
  taslak: "bg-[#d99a00] dark:bg-[#f0c04a]",
  boş: "bg-[#c3cbd3] dark:bg-[#4a5866]",
};
const KURULUM_NOKTA = NOKTA.taslak;

export default function FirmalarSayfasi() {
  return (
    <div className={SAYFA}>
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h1 className={H1}>Firmalar</h1>
          <p className={ACIKLAMA}>Müşteri firmalar, ürün sayıları ve yayın durumları.</p>
        </div>
        <Link
          href="/admin/kurulum/yeni"
          className={`flex min-h-11 shrink-0 items-center rounded-md bg-[#2b5a86] px-5 text-[15px] font-medium text-white hover:bg-[#244d73] dark:bg-[#8db4dc] dark:text-[#12171c] ${ODAK}`}
        >
          Yeni firma
        </Link>
      </header>
      <Suspense fallback={<div className={`mt-10 h-48 ${YER_TUTUCU}`} aria-hidden />}>
        <Icerik />
      </Suspense>
    </div>
  );
}

async function Icerik() {
  await connection();
  const sonuc = await firmalar();
  if (sonuc.durum === "yok") return <div className="mt-6"><Yok neden={sonuc.neden} /></div>;
  if (sonuc.veri.length === 0) return <div className="mt-6"><Bos>Henüz firma yok; &quot;Yeni firma&quot; ile ilk firmayı kurun.</Bos></div>;
  return (
    <ul className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {sonuc.veri.map((f) => (
        <li key={f.slug} className="min-w-0">
          <Link
            href={f.kurulum ? `/admin/kurulum/${f.slug}` : `/admin/firmalar/${f.slug}`}
            className={`flex h-full min-w-0 flex-col gap-6 rounded-xl px-6 py-5 transition-colors hover:bg-[#e9edf1] dark:hover:bg-[#212a33] ${YUZEY} ${ODAK}`}
          >
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              {f.logo && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={f.logo} alt="" className="size-8 shrink-0 rounded-md object-contain" />
              )}
              <h2 className={`${BASLIK_YAZISI} min-w-0 text-lg leading-snug font-semibold break-words ${MUREKKEP}`}>{f.ad}</h2>
            </div>
            <span className={`${CIP} shrink-0 pt-1.5 ${SOLUK}`}>
              <span aria-hidden className={`size-1.5 rounded-full ${f.kurulum ? KURULUM_NOKTA : NOKTA[f.adim]}`} />
              {f.kurulum?.adim ?? f.adim}
            </span>
          </div>
          <div className="flex items-end justify-between gap-4">
            <dl className="flex gap-8">
              {(
                [
                  ["Ürün", f.urun],
                  ["Yayında", f.yayindaUrun],
                ] as const
              ).map(([ad, deger]) => (
                <div key={ad} className="flex flex-col-reverse gap-1">
                  <dt className={`text-xs ${SOLUK}`}>{ad}</dt>
                  <dd className={`${BASLIK_YAZISI} text-2xl leading-none font-semibold tabular-nums ${MUREKKEP}`}>{deger}</dd>
                </div>
              ))}
            </dl>
            <p className={`truncate text-xs ${SOLUK}`}>/c/{f.slug}</p>
          </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
