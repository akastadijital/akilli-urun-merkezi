// Sahip: B. Panel "Firmalar": firma kartları, ürün sayısı ve yayın durumu (salt okunur; firma kurma aşama 4).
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

export default function FirmalarSayfasi() {
  return (
    <div className={SAYFA}>
      <header>
        <h1 className={H1}>Firmalar</h1>
        <p className={ACIKLAMA}>Müşteri firmalar, ürün sayıları ve yayın durumları.</p>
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
  if (sonuc.veri.length === 0) return <div className="mt-6"><Bos>Henüz firma yok; eklenen firmalar burada görünür.</Bos></div>;
  return (
    <ul className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {sonuc.veri.map((f) => (
        <li key={f.slug} className="min-w-0">
          <Link
            href={`/admin/firmalar/${f.slug}`}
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
              <span aria-hidden className={`size-1.5 rounded-full ${NOKTA[f.adim]}`} />
              {f.adim}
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
