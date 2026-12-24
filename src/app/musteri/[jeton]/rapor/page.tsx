// Sahip: A. Müşteri sayfası: aylık rapor (paneldekiyle aynı belge).
import { Suspense } from "react";
import { MUREKKEP, YER_TUTUCU } from "@/app/admin/_panel/stil";
import { RaporGovdesi } from "@/app/admin/rapor/govde";
import { raporVerisi } from "@/modules/olcum/rapor";
import { ACILAMIYOR, donemSec, gizliSayfa, izinli, kapi, Ust, type Arama } from "../ortak";

export const metadata = gizliSayfa("Aylık rapor");

type Ozellik = { params: Promise<{ jeton: string }>; searchParams: Arama };

export default function MusteriRaporSayfasi(p: Ozellik) {
  return (
    <main className={`rapor mx-auto w-full max-w-3xl flex-1 px-4 pt-8 pb-16 sm:px-6 print:max-w-none print:p-0 ${MUREKKEP}`}>
      <style>{`@page { size: A4; margin: 12mm; } @media print { body { background: #fff !important; color: #111 !important; } .rapor { font-size: 10.5px; } .rapor h2 { font-size: 12px; } }`}</style>
      <Suspense fallback={<div className={`h-96 ${YER_TUTUCU}`} aria-hidden />}>
        <Icerik {...p} />
      </Suspense>
    </main>
  );
}

async function Icerik({ params, searchParams }: Ozellik) {
  const k = await kapi(params);
  if (!izinli(k)) return k;
  const d = await donemSec(searchParams);
  const v = await raporVerisi(k.firma, d.donem);
  if (v.durum !== "tamam") return ACILAMIYOR;
  return (
    <>
      <Ust jeton={k.jeton} ekran="rapor" istenen={d.istenen} bugun={d.bugun} />
      <RaporGovdesi r={v.rapor} ornek={v.ornek} />
    </>
  );
}
