// Sahip: B. Panelin ortak düzeni: solda (dar ekranda üstte) ad, sürüm, ortam plakası, arama, menü. Masaüstü uygulaması /admin/isler'de açılır.
// Ortam bilgisi istek anında okunur (kabuğun verdiği değişkenler); bu yüzden Suspense içinde, connection() sonrası.
// Baskıda (rapor A4) menü gizlenir, zemin beyaz kalır.
import { connection } from "next/server";
import { Suspense } from "react";
import { ortamBilgisi } from "@/modules/gelisim/ortam";
import { Ara } from "./_panel/Ara";
import { Gezinme } from "./_panel/Gezinme";
import { BASLIK_YAZISI, CIZGI, MUREKKEP, ORTAM_RENGI, SOLUK, ZEMIN } from "./_panel/stil";

export default function PanelDuzeni({ children }: LayoutProps<"/admin">) {
  return (
    <div className={`flex w-full flex-1 flex-col lg:flex-row ${ZEMIN} ${MUREKKEP} print:bg-white`}>
      <header className={`border-b lg:w-56 lg:shrink-0 lg:border-r lg:border-b-0 ${CIZGI} print:hidden`}>
        <div className="flex flex-col gap-3 px-5 py-3 lg:sticky lg:top-0 lg:max-h-screen lg:gap-5 lg:overflow-y-auto lg:px-4 lg:py-5">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 lg:px-2">
            <p className={`${BASLIK_YAZISI} text-[17px] leading-tight font-semibold tracking-[0.02em]`}>Ürün Merkezi</p>
            <Suspense fallback={<span className="h-7 w-28" aria-hidden />}>
              <OrtamPlakasi />
            </Suspense>
          </div>
          <Ara />
          <Suspense fallback={<div className="h-11" aria-hidden />}>
            <Gezinme />
          </Suspense>
        </div>
      </header>
      <div className="flex w-full min-w-0 flex-1 flex-col">
        <Suspense fallback={null}>
          <GuncellemeUyarisi />
        </Suspense>
        <main className="flex w-full flex-1 flex-col">{children}</main>
      </div>
    </div>
  );
}

async function OrtamPlakasi() {
  await connection();
  const { ortam, surum } = ortamBilgisi();
  return (
    <div className="flex items-center gap-3 text-sm">
      {surum && (
        <span className={`${BASLIK_YAZISI} ${SOLUK} tabular-nums`}>
          <span className="sr-only">Sürüm </span>v{surum}
        </span>
      )}
      <span
        data-testid="ortam-etiketi"
        className={`${BASLIK_YAZISI} ${ORTAM_RENGI[ortam]} rounded-[4px] px-2.5 py-1.5 text-xs leading-none font-semibold tracking-[0.12em]`}
      >
        {ortam}
      </span>
    </div>
  );
}

async function GuncellemeUyarisi() {
  await connection();
  if (ortamBilgisi().guncelleme !== "denetlenemedi") return null;
  return (
    <div role="status" className="bg-[#fbf6e9] text-sm text-[#4a3a0a] print:hidden dark:bg-[#252012] dark:text-[#eedfb4]">
      <p className="w-full px-5 py-2.5 sm:px-8">
        Güncelleme denetlenemedi; internet bağlantısını kontrol edip uygulamayı yeniden açın.
      </p>
    </div>
  );
}
