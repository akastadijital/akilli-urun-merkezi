// Sahip: B. Panel "Gelen kutusu": AI'ın servise aktardığı son 30 günün soruları (salt okunur, soru metni yok).
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { gelenKutusu } from "@/modules/panel/gelen-kutusu";
import { SOLUK, Yok } from "../_panel/Parcalar";
import { BASLIK_YAZISI } from "../_panel/stil";

export const metadata: Metadata = {
  title: "Panel · Gelen kutusu",
  robots: { index: false, follow: false },
};

const zamanMetni = (iso: string) => {
  const t = Date.parse(iso);
  return Number.isNaN(t)
    ? iso
    : new Date(t).toLocaleString("tr-TR", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Europe/Istanbul",
      });
};

export default function GelenKutusuSayfasi() {
  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 lg:py-8">
      <header>
        <h1 className={`${BASLIK_YAZISI} text-3xl font-semibold tracking-wide text-[#18222c] dark:text-[#e6ebf0]`}>
          Gelen kutusu
        </h1>
        <p className={`mt-1 max-w-prose text-sm ${SOLUK}`}>
          Asistanın kılavuzdan cevaplayamayıp servise aktardığı sorular. Soru metni saklanmaz; yalnızca konu görünür.
        </p>
      </header>
      <Suspense
        fallback={<div className="mt-6 h-64 animate-pulse rounded-md bg-[#eef1f4] dark:bg-[#151d25]" aria-hidden />}
      >
        <Icerik />
      </Suspense>
    </div>
  );
}

async function Icerik() {
  await connection();
  const sonuc = await gelenKutusu(30);
  if (sonuc.durum === "yok") return <Yok neden={sonuc.neden} />;
  if (sonuc.veri.length === 0) return <p className={`mt-6 text-sm ${SOLUK}`}>Son 30 günde servise aktarılan soru yok.</p>;
  return (
    <div className="mt-6 overflow-x-auto rounded-md border border-[#d3dae1] dark:border-[#2a3540]">
      <table className="w-full min-w-[34rem] border-collapse text-left text-sm">
        <thead className="bg-[#eef1f4] text-xs tracking-wide text-[#5c6b79] uppercase dark:bg-[#151d25] dark:text-[#93a1ae]">
          <tr>
            {["Zaman", "Firma", "Ürün", "Dil", "Konu", "Risk"].map((b) => (
              <th key={b} scope="col" className="px-3 py-2 font-semibold">
                {b}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#e3e8ec] text-[#18222c] dark:divide-[#222c36] dark:text-[#d5dde4]">
          {sonuc.veri.map((a, n) => (
            <tr key={`${a.zaman}-${n}`}>
              <td className="px-3 py-2 whitespace-nowrap tabular-nums">{zamanMetni(a.zaman)}</td>
              <td className="px-3 py-2">{a.firma}</td>
              <td className="px-3 py-2">{a.urun}</td>
              <td className="px-3 py-2 uppercase">{a.dil ?? "—"}</td>
              <td className="px-3 py-2">{a.konu ?? "—"}</td>
              <td className="px-3 py-2">
                {a.risk ? (
                  <span className="rounded-[3px] bg-[#b3261e] px-2 py-0.5 text-xs font-semibold text-white">Risk</span>
                ) : (
                  <span className={SOLUK}>—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
