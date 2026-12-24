// Sahip: B. Firma raporu: aylık rapor ve pilot dönem sonu raporu (skill: aylik-rapor). Basic Auth (src/proxy.ts).
// Ekranda dönem seçimi; baskıda A4 tek sayfa ("Yazdır / PDF kaydet"). Yalnızca sayılar ve konu özeti, kişisel veri yok.
// Rapor dosyası repoya yazılmaz: müşteri verisi depoda tutulmaz, PDF müşteriye gönderilir.
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { donemOku, kirpilmisDonem, raporFirmalari, raporVerisi } from "@/modules/olcum/rapor";
import { istanbulBugun } from "@/modules/olcum/huni";
import { ACIKLAMA, AYRAC, H1, ODAK, VURGU, YUZEY } from "../_panel/stil";
import { RaporGovdesi } from "./govde";
import { Kontroller, Uyari } from "./ortak";

export const metadata: Metadata = {
  title: "Panel · Firma raporu",
  robots: { index: false, follow: false },
};

type Arama = Record<string, string | string[] | undefined>;
const tek = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function RaporSayfasi(props: PageProps<"/admin/rapor">) {
  return (
    <div className="rapor mx-auto w-full max-w-3xl flex-1 px-5 pt-10 pb-16 print:max-w-none print:p-0">
      <style>{`
        @page { size: A4; margin: 12mm; }
        @media print {
          body { background: #fff !important; color: #111 !important; }
          .rapor { font-size: 10.5px; }
          .rapor h2 { font-size: 12px; }
        }
      `}</style>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-neutral-100 dark:bg-neutral-900" />}>
        <RaporIcerik searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function RaporIcerik({ searchParams }: { searchParams: Promise<Arama> }) {
  const a = await searchParams;
  await connection();
  const bugun = istanbulBugun(new Date());
  const firma = tek(a.firma);

  if (!firma) return <FirmaListesi />;

  const okunan = donemOku({ ay: tek(a.ay), bas: tek(a.bas), son: tek(a.son) }, bugun);
  const hata = okunan.hata;
  // Süren dönem bugünle kırpılır; karşılaştırma aynı uzunlukta önceki dönemle (yarım ay ↔ tam ay olmasın).
  const donem = kirpilmisDonem(okunan.donem, bugun);
  const veri = await raporVerisi(firma, donem);

  return (
    <div className="flex flex-col gap-6">
      <Kontroller ekran="rapor" firma={firma} donem={okunan.donem} bugun={bugun} />
      {hata && <Uyari baslik="Dönem">{hata}</Uyari>}
      {veri.durum === "anahtar-yok" && (
        <Uyari baslik="Sunucu anahtarı yok">
          Rapor verisi yalnızca sunucuda, servis rolüyle okunur: <code>SUPABASE_SERVICE_ROLE_KEY</code> gerekir.
        </Uyari>
      )}
      {veri.durum === "hata" && (
        <Uyari baslik="Veri okunamadı">
          {veri.mesaj}. Rapor fonksiyonu (migration <code>20261208110000_ext_aylik_rapor.sql</code>) uygulanmamış olabilir.
        </Uyari>
      )}
      {veri.durum === "firma-yok" && <Uyari baslik="Firma bulunamadı">&quot;{firma}&quot; adlı firma yok.</Uyari>}
      {veri.durum === "tamam" && (
        <>
          {veri.ornek && (
            <div className="print:hidden">
              <Uyari baslik="Örnek veri">Supabase bağlı değil; sayılar örnektir, müşteriye gönderilmez.</Uyari>
            </div>
          )}
          <RaporGovdesi r={veri.rapor} ornek={veri.ornek} />
        </>
      )}
    </div>
  );
}

async function FirmaListesi() {
  const firmalar = await raporFirmalari();
  return (
    <div className="flex flex-col gap-8">
      <header>
        <h1 className={H1}>Firma raporu</h1>
        <p className={ACIKLAMA}>Aylık rapor, pilot dönem sonu raporu ya da tek sayfalık yönetim karnesi için firma seçin.</p>
      </header>
      {firmalar === null ? (
        <Uyari baslik="Firmalar okunamadı">
          <code>SUPABASE_SERVICE_ROLE_KEY</code> gerekir.
        </Uyari>
      ) : firmalar.length === 0 ? (
        <p className="text-sm">Henüz firma yok.</p>
      ) : (
        <ul className={`divide-y rounded-xl px-2 ${YUZEY} ${AYRAC}`}>
          {firmalar.map((f) => (
            <li key={f.slug} className="flex flex-wrap items-center justify-between gap-x-4 px-4">
              <Link
                href={`/admin/rapor?firma=${encodeURIComponent(f.slug)}`}
                className={`${ODAK} flex min-h-12 items-center rounded-md py-2 text-[15px] hover:underline underline-offset-4`}
              >
                {f.ad}
              </Link>
              <Link
                href={`/admin/rapor/karne?firma=${encodeURIComponent(f.slug)}`}
                aria-label={`Yönetim karnesi: ${f.ad}`}
                className={`${ODAK} ${VURGU} flex min-h-12 items-center rounded-md text-sm underline-offset-4 hover:underline`}
              >
                Yönetim karnesi
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
