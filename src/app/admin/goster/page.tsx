// Sahip: A. Panel "Telefonda göster": toplantıda müşteri kendi telefonuyla QR'ı okutur, sayfa bu bilgisayardan açılır.
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { gosterilecekler } from "@/modules/panel/goster";
import { ACIKLAMA, H1, SAYFA, YER_TUTUCU } from "../_panel/stil";
import { Goster } from "./Goster";

export const metadata: Metadata = { title: "Panel · Telefonda göster", robots: { index: false, follow: false } };

export default function GosterSayfasi() {
  return (
    <div className={SAYFA}>
      <h1 className={H1}>Telefonda göster</h1>
      <p className={ACIKLAMA}>Toplantıda müşteri kendi telefonuyla QR kodu okutur; sayfa bu bilgisayardan açılır. Telefon ve bilgisayar aynı Wi-Fi ağında olmalı.</p>
      <Suspense fallback={<div className={`mt-10 h-48 ${YER_TUTUCU}`} aria-hidden />}>
        <Icerik />
      </Suspense>
    </div>
  );
}

async function Icerik() {
  await connection();
  return <Goster liste={await gosterilecekler()} />;
}
