// Sahip: B. Panelin ortak düzeni: üst çubuk (ortam plakası, sürüm) + gezinme. Masaüstü uygulaması /admin/gelisim'de açılır.
// Ortam bilgisi istek anında okunur (kabuğun verdiği değişkenler); bu yüzden Suspense içinde, connection() sonrası.
// Baskıda (rapor A4) üst çubuk gizlenir.
import { connection } from "next/server";
import { Suspense } from "react";
import { ortamBilgisi } from "@/modules/gelisim/ortam";
import { Gezinme } from "./_panel/Gezinme";
import { BASLIK_YAZISI, ORTAM_RENGI } from "./_panel/stil";

export default function PanelDuzeni({ children }: LayoutProps<"/admin">) {
  return (
    <>
      <header className="bg-[#18222c] text-white print:hidden dark:bg-[#0d1319]">
        <div className="mx-auto flex w-full max-w-6xl flex-col px-4">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-3 pb-1">
            <p className={`${BASLIK_YAZISI} text-lg leading-tight font-semibold tracking-wide`}>
              Ürün Merkezi <span className="font-normal text-[#a9b6c2]">panel</span>
            </p>
            <Suspense fallback={<span className="h-7 w-28" aria-hidden />}>
              <OrtamPlakasi />
            </Suspense>
          </div>
          <Gezinme />
        </div>
      </header>
      <Suspense fallback={null}>
        <GuncellemeUyarisi />
      </Suspense>
      <main className="flex w-full flex-1 flex-col">{children}</main>
    </>
  );
}

async function OrtamPlakasi() {
  await connection();
  const { ortam, surum, kim } = ortamBilgisi();
  return (
    <div className="flex items-center gap-3 text-sm">
      {kim && <span className="text-[#a9b6c2]">Ortak {kim}</span>}
      {surum && (
        <span className={`${BASLIK_YAZISI} text-[#d5dde4] tabular-nums`}>
          <span className="sr-only">Sürüm </span>v{surum}
        </span>
      )}
      <span
        data-testid="ortam-etiketi"
        className={`${BASLIK_YAZISI} ${ORTAM_RENGI[ortam]} rounded-[3px] px-2.5 py-1 text-sm leading-none font-semibold tracking-[0.08em] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.25)]`}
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
    <div role="status" className="border-b border-[#e3c26b] bg-[#fff6d9] text-sm text-[#4a3800] print:hidden dark:border-[#5c4a14] dark:bg-[#2a2208] dark:text-[#f3dc9a]">
      <p className="mx-auto w-full max-w-6xl px-4 py-2">
        Güncelleme denetlenemedi; internet bağlantısını kontrol edip uygulamayı yeniden açın.
      </p>
    </div>
  );
}
