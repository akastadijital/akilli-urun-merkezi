// Sahip: A. Yönetim özet karnesi: şirket sahibine giden tek sayfa (skill: aylik-rapor). Sayılar aylık raporla aynı kaynaktan
// (rapor_ozet, rapor_bolumleri), uyum durumu Uyum ekranıyla aynı denetimden. A4 tek sayfa basılır.
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { istanbulBugun } from "@/modules/olcum/huni";
import { karneKur } from "@/modules/olcum/karne";
import { donemOku, kirpilmisDonem, raporVerisi } from "@/modules/olcum/rapor";
import { YER_TUTUCU } from "../../_panel/stil";
import { Kontroller, Uyari } from "../ortak";
import { KarneGovdesi, uyumOku } from "./govde";

export const metadata: Metadata = { title: "Panel · Yönetim karnesi", robots: { index: false, follow: false } };

type Arama = Record<string, string | string[] | undefined>;
const tek = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function KarneSayfasi({ searchParams }: { searchParams: Promise<Arama> }) {
  return (
    <div className="mx-auto w-full max-w-3xl flex-1 px-5 pt-10 pb-16 print:max-w-none print:p-0">
      <style>{`@page { size: A4; margin: 14mm; } @media print { body { background: #fff !important; color: #111 !important; } }`}</style>
      <Suspense fallback={<div className={`h-96 ${YER_TUTUCU}`} aria-hidden />}>
        <Icerik searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Icerik({ searchParams }: { searchParams: Promise<Arama> }) {
  const a = await searchParams;
  await connection();
  const bugun = istanbulBugun(new Date());
  const firma = tek(a.firma);
  const okunan = donemOku({ ay: tek(a.ay), bas: tek(a.bas), son: tek(a.son) }, bugun);
  // Süren dönem bugünle kırpılır; önceki dönem aynı uzunlukta (aylık raporla aynı kural).
  const [veri, uyum] = await Promise.all([raporVerisi(firma, kirpilmisDonem(okunan.donem, bugun)), uyumOku(firma)]);

  return (
    <div className="flex flex-col gap-6">
      <Kontroller ekran="karne" firma={firma} donem={okunan.donem} bugun={bugun} />
      {okunan.hata && <Uyari baslik="Dönem">{okunan.hata}</Uyari>}
      {veri.durum === "anahtar-yok" && <Uyari baslik="Sunucu anahtarı yok">Karne yalnızca sunucu anahtarıyla hazırlanır.</Uyari>}
      {veri.durum === "hata" && <Uyari baslik="Veri okunamadı">{veri.mesaj}</Uyari>}
      {veri.durum === "firma-yok" && <Uyari baslik="Firma bulunamadı">&quot;{firma}&quot; adlı firma yok.</Uyari>}
      {veri.durum === "tamam" && <KarneGovdesi r={veri.rapor} k={karneKur(veri.rapor, uyum)} ornek={veri.ornek} />}
    </div>
  );
}
