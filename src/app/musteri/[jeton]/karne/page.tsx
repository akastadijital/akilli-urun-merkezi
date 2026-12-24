// Sahip: A. Müşteri sayfası: yönetim karnesi (paneldekiyle aynı belge).
import { Suspense } from "react";
import { MUREKKEP, YER_TUTUCU } from "@/app/admin/_panel/stil";
import { KarneGovdesi, uyumOku } from "@/app/admin/rapor/karne/govde";
import { karneKur } from "@/modules/olcum/karne";
import { raporVerisi } from "@/modules/olcum/rapor";
import { ACILAMIYOR, donemSec, gizliSayfa, izinli, kapi, Ust, type Arama } from "../ortak";

export const metadata = gizliSayfa("Yönetim karnesi");

type Ozellik = { params: Promise<{ jeton: string }>; searchParams: Arama };

export default function MusteriKarneSayfasi(p: Ozellik) {
  return (
    <main className={`rapor mx-auto w-full max-w-3xl flex-1 px-4 pt-8 pb-16 sm:px-6 print:max-w-none print:p-0 ${MUREKKEP}`}>
      <style>{`@page { size: A4; margin: 14mm; } @media print { body { background: #fff !important; color: #111 !important; } }`}</style>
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
  const [v, uyum] = await Promise.all([raporVerisi(k.firma, d.donem), uyumOku(k.firma)]);
  if (v.durum !== "tamam") return ACILAMIYOR;
  return (
    <>
      <Ust jeton={k.jeton} ekran="karne" istenen={d.istenen} bugun={d.bugun} />
      <KarneGovdesi r={v.rapor} k={karneKur(v.rapor, uyum)} ornek={v.ornek} />
    </>
  );
}
