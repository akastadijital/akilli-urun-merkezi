// Sahip: B. Panel "Gelen kutusu": AI'ın servise aktardığı ve kılavuzda uyarısı eksik çıkan son 30 günün soruları (salt okunur, soru metni yok).
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { gelenKutusu } from "@/modules/panel/gelen-kutusu";
import { Bos, Yok } from "../_panel/Parcalar";
import { ACIKLAMA, AYRAC, CIZGI, H1, MUREKKEP, SAYFA, SOLUK, YER_TUTUCU } from "../_panel/stil";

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
    <div className={SAYFA}>
      <header>
        <h1 className={H1}>Gelen kutusu</h1>
        <p className={ACIKLAMA}>
          Asistanın kılavuzdan cevaplayamayıp servise aktardığı sorular ve kılavuzda uyarısı eksik çıkan cevaplar (asistan
          tehlikeli bir adım anlattı ama kılavuzda o adım için uyarı yoktu: üretici kılavuzu düzeltmeli), son 30 gün. Soru metni
          saklanmaz; yalnızca konu görünür.
        </p>
      </header>
      <Suspense fallback={<div className={`mt-10 h-64 ${YER_TUTUCU}`} aria-hidden />}>
        <Icerik />
      </Suspense>
    </div>
  );
}

async function Icerik() {
  await connection();
  const sonuc = await gelenKutusu(30);
  if (sonuc.durum === "yok") return <div className="mt-6"><Yok neden={sonuc.neden} /></div>;
  if (sonuc.veri.length === 0) return <div className="mt-6"><Bos>Son 30 günde servise aktarılan soru ya da eksik uyarı yok.</Bos></div>;
  const hucre = "py-3 pr-6 last:pr-0";
  return (
    <div className="mt-10 overflow-x-auto" role="region" aria-label="Gelen kutusu tablosu" tabIndex={0}>
      <table className="w-full min-w-[44rem] border-collapse text-left text-[15px]">
        <caption className="sr-only">Servise aktarılan sorular ve kılavuzda eksik uyarılar, en yeni önce</caption>
        <thead className={`border-b text-xs ${CIZGI} ${SOLUK}`}>
          <tr>
            {["Zaman", "Firma", "Ürün", "Dil", "Konu", "Durum", "Risk"].map((b) => (
              <th key={b} scope="col" className="pr-6 pb-2.5 font-medium last:pr-0">
                {b}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className={`divide-y ${AYRAC} ${MUREKKEP}`}>
          {sonuc.veri.map((a, n) => (
            <tr key={`${a.zaman}-${n}`}>
              <td className={`${hucre} whitespace-nowrap tabular-nums ${SOLUK}`}>{zamanMetni(a.zaman)}</td>
              <td className={hucre}>{a.firma}</td>
              <td className={hucre}>{a.urun}</td>
              <td className={`${hucre} text-sm uppercase ${SOLUK}`}>{a.dil ?? "—"}</td>
              <td className={hucre}>{a.konu ?? <span className={SOLUK}>—</span>}</td>
              <td className={`${hucre} text-sm`}>{a.eksikUyari ? "Kılavuzda eksik uyarı" : "Servise aktarıldı"}</td>
              <td className={hucre}>
                {a.risk ? (
                  <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#fbeae8] px-2 py-0.5 text-xs font-medium text-[#8c1d16] dark:bg-[#3a1a18] dark:text-[#f4b4ad]">
                    <span aria-hidden className="size-1.5 rounded-full bg-current" />
                    Risk
                  </span>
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
