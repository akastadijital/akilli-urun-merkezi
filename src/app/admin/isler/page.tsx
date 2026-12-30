// Sahip: A. Panel "İşler": açılış ekranı. Hangi müşteride ne yapılacak, sıra kimde; düğme doğrudan o adımı açar.
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { isListesi } from "@/modules/isler/liste";
import { isVerisi } from "@/modules/isler/veri";
import { IsSatirlari } from "../_panel/IsSatirlari";
import { Bos, Yok } from "../_panel/Parcalar";
import { ANA_DUGME, H1, H2, SAYFA, SOLUK, YER_TUTUCU } from "../_panel/stil";

export const metadata: Metadata = { title: "Panel · İşler", robots: { index: false, follow: false } };

export default function IslerSayfasi() {
  return (
    <div className={SAYFA}>
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h1 className={H1}>İşler</h1>
        <Link href="/admin/kurulum/yeni" className={`flex items-center ${ANA_DUGME}`}>
          Yeni firma
        </Link>
      </header>
      <Suspense fallback={<div className={`mt-6 h-64 ${YER_TUTUCU}`} aria-hidden />}>
        <Icerik />
      </Suspense>
    </div>
  );
}

async function Icerik() {
  await connection();
  const v = await isVerisi();
  if (v.durum === "yok") return <Yok neden={v.neden} />;
  const isler = isListesi(v.veri, new Date());
  const bizde = isler.filter((i) => i.sira === "biz");
  const uretici = isler.filter((i) => i.sira === "uretici");
  return (
    <>
      <section aria-labelledby="bizde" className="mt-6">
        <h2 id="bizde" className={H2}>
          Sıra bizde <span className={`font-normal ${SOLUK}`}>{bizde.length}</span>
        </h2>
        {bizde.length > 0 ? <IsSatirlari isler={bizde} firmaGoster /> : <Bos>Bekleyen iş yok.</Bos>}
      </section>
      <section aria-labelledby="uretici" className="mt-8">
        <h2 id="uretici" className={H2}>
          Üreticiden bekliyoruz <span className={`font-normal ${SOLUK}`}>{uretici.length}</span>
        </h2>
        {uretici.length > 0 ? <IsSatirlari isler={uretici} firmaGoster /> : <Bos>Üreticide bekleyen onay yok.</Bos>}
      </section>
      {!v.veri.teslimVar && <p className={`mt-8 text-sm ${SOLUK}`}>Teslim işleri gösterilmiyor: 20270103090000_core_firma_teslimi migration&apos;ı uygulanmamış.</p>}
    </>
  );
}
