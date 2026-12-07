// Sahip: B. Firma kur sihirbazı adım 1 (yeni firma, boş form).
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ortamBilgisi } from "@/modules/gelisim/ortam";
import { servisVar } from "@/modules/kurulum/cekirdek";
import { Yok } from "../../_panel/Parcalar";
import { ACIKLAMA, BAGLANTI, H1, SAYFA, SOLUK, YER_TUTUCU } from "../../_panel/stil";
import { AdimCubugu } from "../_bilesen/AdimCubugu";
import { FirmaFormu } from "../_bilesen/FirmaFormu";

export const metadata: Metadata = {
  title: "Panel · Yeni firma",
  robots: { index: false, follow: false },
};

export default function YeniFirmaSayfasi() {
  return (
    <div className={SAYFA}>
      <Link href="/admin/firmalar" className={`${BAGLANTI} text-sm ${SOLUK}`}>
        ← Tüm firmalar
      </Link>
      <header className="mt-6">
        <h1 className={H1}>Yeni firma</h1>
        <p className={ACIKLAMA}>Firma bilgileri, ürünler ve kılavuz; sonra işleme, onay ve QR. Yarıda bırakırsanız Firmalar&apos;dan sürdürürsünüz.</p>
      </header>
      <AdimCubugu etkin={1} ulasilan={1} />
      <Suspense fallback={<div className={`mt-8 h-96 max-w-xl ${YER_TUTUCU}`} aria-hidden />}>
        <Icerik />
      </Suspense>
    </div>
  );
}

async function Icerik() {
  await connection();
  const anahtar = servisVar();
  return (
    <>
      {!anahtar && <Yok neden="Sunucu anahtarı yok; kayıt yapılamaz." />}
      <FirmaFormu canli={ortamBilgisi().ortam === "CANLI"} kapali={!anahtar} />
    </>
  );
}
