// Sahip: A. Yönetim özet karnesi: şirket sahibine giden tek sayfa (skill: aylik-rapor). Sayılar aylık raporla aynı kaynaktan
// (rapor_ozet, rapor_bolumleri), uyum durumu Uyum ekranıyla aynı denetimden. A4 tek sayfa basılır.
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { getServiceSupabase } from "@/lib/supabase";
import { ornekUyumGirdileri, supabaseUyumGirdileri } from "@/lib/uyum/store";
import type { UyumGirdisi } from "@/lib/uyum/denetim";
import { istanbulBugun } from "@/modules/olcum/huni";
import { IYI_CEVAP_ORANI, karneKur, type Karne, type KarneDurumu } from "@/modules/olcum/karne";
import { donemOku, kirpilmisDonem, raporVerisi, type Rapor } from "@/modules/olcum/rapor";
import { BASLIK_YAZISI, CIZGI, SOLUK, YER_TUTUCU } from "../../_panel/stil";
import { Kontroller, Uyari } from "../ortak";

export const metadata: Metadata = { title: "Panel · Yönetim karnesi", robots: { index: false, follow: false } };

type Arama = Record<string, string | string[] | undefined>;
const tek = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

const DURUM: Record<KarneDurumu, { yazi: string; nokta: string }> = {
  iyi: { yazi: "İyi", nokta: "bg-[#2f7d4f]" },
  dikkat: { yazi: "Dikkat", nokta: "bg-[#c99a1e]" },
  eksik: { yazi: "Eksik", nokta: "bg-[#b3261e]" },
  "veri-yok": { yazi: "Veri yok", nokta: "bg-[#8a95a0]" },
};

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

/** Uyum okunamazsa karne yine çıkar; alan "Veri yok" der. */
async function uyumOku(firma: string): Promise<UyumGirdisi[] | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return ornekUyumGirdileri();
  const db = getServiceSupabase();
  if (!db) return null;
  try {
    return await supabaseUyumGirdileri(db, { firma });
  } catch (e) {
    console.error("karne uyum verisi okunamadı:", e instanceof Error ? e.message : e);
    return null;
  }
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
      {veri.durum === "tamam" && <Sayfa r={veri.rapor} k={karneKur(veri.rapor, uyum)} ornek={veri.ornek} />}
    </div>
  );
}

function Sayfa({ r, k, ornek }: { r: Rapor; k: Karne; ornek: boolean }) {
  return (
    <article className="flex flex-col gap-6 print:gap-5" aria-labelledby="karne-baslik" data-testid="karne">
      <header className={`flex items-start justify-between gap-4 border-b ${CIZGI} pb-4`}>
        <div>
          <p className={`text-sm ${SOLUK}`}>Yönetim özet karnesi</p>
          <h1 id="karne-baslik" className={`${BASLIK_YAZISI} text-[1.75rem] leading-tight font-semibold`}>
            {r.firma.ad}
          </h1>
          <p className="mt-1 text-sm" data-testid="karne-donem">
            {r.donem.etiket}
          </p>
        </div>
        {ornek && <p className="text-xs font-semibold">ÖRNEK VERİ</p>}
      </header>

      <p className="text-lg leading-snug font-medium print:text-base" data-testid="karne-ozet">
        {k.ozet}
      </p>

      <div className={`grid grid-cols-1 gap-x-8 border-t ${CIZGI} sm:grid-cols-2 print:grid-cols-2`}>
        {k.alanlar.map((x) => (
          <section key={x.kod} aria-label={x.ad} data-durum={x.durum} className={`flex flex-col gap-1 border-b ${CIZGI} py-5 print:break-inside-avoid print:py-4`}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold">{x.ad}</h2>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap">
                <span aria-hidden className={`size-2.5 rounded-full ${DURUM[x.durum].nokta}`} />
                {DURUM[x.durum].yazi}
              </span>
            </div>
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className={`${BASLIK_YAZISI} text-4xl leading-tight font-semibold tabular-nums print:text-3xl`}>{x.sayi}</span>
              <span className="text-sm">{x.sayiAdi}</span>
            </p>
            {x.onceki !== null && <p className={`text-xs ${SOLUK}`}>Önceki dönem: {x.onceki}</p>}
            {x.aciklama && <p className="mt-1 text-sm leading-relaxed">{x.aciklama}</p>}
          </section>
        ))}
      </div>

      <section aria-labelledby="karne-isler" className="print:break-inside-avoid">
        <h2 id="karne-isler" className={`${BASLIK_YAZISI} text-lg font-semibold`}>
          Öncelikli işler
        </h2>
        {k.isler.length === 0 ? (
          <p className="mt-2 text-sm">Bu dönemin verisinden çıkan öncelikli iş yok.</p>
        ) : (
          <ol className="mt-2 flex list-decimal flex-col gap-2 pl-5 text-sm leading-relaxed" data-testid="karne-isler">
            {k.isler.map((i) => (
              <li key={i} className="pl-1 break-words">
                {i}
              </li>
            ))}
          </ol>
        )}
        {k.kalanIs > 0 && <p className={`mt-2 text-xs ${SOLUK}`}>Önceliği daha düşük {k.kalanIs} iş daha var.</p>}
      </section>

      <footer className={`border-t ${CIZGI} pt-3 text-xs leading-relaxed ${SOLUK}`}>
        Önceki dönem: {r.oncekiDonem.etiket}. Ziyaret, bir tarayıcı oturumudur; kişisel veri tutulmaz, ülke IP adresinden anlık türetilir. Saha
        desteği, soruların en az %{IYI_CEVAP_ORANI}&apos;i kılavuzdan cevaplandıysa &quot;İyi&quot;dir. Kılavuz uyumu bugünkü durumdur ve hukuki
        görüş değildir.
      </footer>
    </article>
  );
}
