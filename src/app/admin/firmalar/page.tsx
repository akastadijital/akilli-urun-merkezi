// Sahip: B. Panel "Firmalar": firma kartları, ürün sayısı ve yayın durumu (salt okunur; firma kurma aşama 4).
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { firmalar, type FirmaKarti } from "@/modules/panel/firmalar";
import { SOLUK, Yok } from "../_panel/Parcalar";
import { BASLIK_YAZISI } from "../_panel/stil";

export const metadata: Metadata = {
  title: "Panel · Firmalar",
  robots: { index: false, follow: false },
};

const ROZET: Record<FirmaKarti["adim"], string> = {
  yayında: "bg-[#2e7d32] text-white",
  taslak: "bg-[#f0b429] text-[#1b1300]",
  boş: "bg-[#d3dae1] text-[#18222c] dark:bg-[#2a3540] dark:text-[#d5dde4]",
};

export default function FirmalarSayfasi() {
  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 lg:py-8">
      <header>
        <h1 className={`${BASLIK_YAZISI} text-3xl font-semibold tracking-wide text-[#18222c] dark:text-[#e6ebf0]`}>
          Firmalar
        </h1>
        <p className={`mt-1 max-w-prose text-sm ${SOLUK}`}>Müşteri firmalar, ürün sayıları ve yayın durumları.</p>
      </header>
      <Suspense
        fallback={<div className="mt-6 h-48 animate-pulse rounded-md bg-[#eef1f4] dark:bg-[#151d25]" aria-hidden />}
      >
        <Icerik />
      </Suspense>
    </div>
  );
}

async function Icerik() {
  await connection();
  const sonuc = await firmalar();
  if (sonuc.durum === "yok") return <Yok neden={sonuc.neden} />;
  if (sonuc.veri.length === 0)
    return <p className={`mt-6 text-sm ${SOLUK}`}>Henüz firma yok; eklenen firmalar burada görünür.</p>;
  return (
    <ul className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {sonuc.veri.map((f) => (
        <li key={f.slug} className="flex min-w-0 flex-col gap-3 rounded-md bg-[#eef1f4] p-4 dark:bg-[#151d25]">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              {f.logo && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={f.logo} alt="" className="size-8 shrink-0 rounded-sm object-contain" />
              )}
              <h2 className={`${BASLIK_YAZISI} min-w-0 text-lg font-semibold break-words text-[#18222c] dark:text-[#e6ebf0]`}>
                {f.ad}
              </h2>
            </div>
            <span className={`shrink-0 rounded-[3px] px-2 py-0.5 text-xs font-semibold ${ROZET[f.adim]}`}>{f.adim}</span>
          </div>
          <dl className="grid grid-cols-2 gap-2">
            <div className="flex flex-col-reverse">
              <dt className={`text-xs ${SOLUK}`}>Ürün</dt>
              <dd className={`${BASLIK_YAZISI} text-2xl font-semibold tabular-nums text-[#18222c] dark:text-[#e6ebf0]`}>{f.urun}</dd>
            </div>
            <div className="flex flex-col-reverse">
              <dt className={`text-xs ${SOLUK}`}>Yayında</dt>
              <dd className={`${BASLIK_YAZISI} text-2xl font-semibold tabular-nums text-[#18222c] dark:text-[#e6ebf0]`}>{f.yayindaUrun}</dd>
            </div>
          </dl>
          <p className={`text-xs ${SOLUK}`}>/c/{f.slug}</p>
        </li>
      ))}
    </ul>
  );
}
