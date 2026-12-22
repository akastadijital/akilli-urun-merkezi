// Sahip: A. Panel "İlgi": ürünü AR ile yerleştiren ya da teklif isteyen ziyaretçiler (son 30 gün, salt okunur, kişisel veri yok).
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { dilAdi, sayfaDiliMi } from "@/lib/i18n";
import { ilgiler } from "@/modules/bayi/panel";
import { Bos, Yok } from "../_panel/Parcalar";
import { ACIKLAMA, AYRAC, CIZGI, H1, MUREKKEP, SAYFA, SOLUK, YER_TUTUCU } from "../_panel/stil";

export const metadata: Metadata = { title: "Panel · İlgi", robots: { index: false, follow: false } };

const ULKELER = new Intl.DisplayNames(["tr"], { type: "region" });
const ulkeAdi = (kod: string) => {
  try {
    return ULKELER.of(kod) ?? kod;
  } catch {
    return kod;
  }
};

export default function IlgiSayfasi() {
  return (
    <div className={SAYFA}>
      <header>
        <h1 className={H1}>İlgi</h1>
        <p className={ACIKLAMA}>
          Artırılmış gerçeklik (AR), teklif ya da yedek parça düğmesine dokunan ziyaretçiler, son 30 gün. Kim oldukları bilinmez; teklif
          mesajını kendileri gönderir. Bildirim bayinin ve üreticinin satış e-postasına gider (Firmalar → firma → Bayiler).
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
  const sonuc = await ilgiler(30);
  if (sonuc.durum === "yok") return <div className="mt-6"><Yok neden={sonuc.neden} /></div>;
  if (sonuc.veri.length === 0) return <div className="mt-6"><Bos>Son 30 günde AR, teklif ya da yedek parça düğmesine dokunan yok.</Bos></div>;
  const hucre = "py-3 pr-6 last:pr-0";
  return (
    <div className="mt-10 overflow-x-auto" role="region" aria-label="İlgi tablosu" tabIndex={0}>
      <table className="w-full min-w-[48rem] border-collapse text-left text-[15px]">
        <caption className="sr-only">Potansiyel müşteri ilgisi, en yeni önce</caption>
        <thead className={`border-b text-xs ${CIZGI} ${SOLUK}`}>
          <tr>
            {["Zaman", "Ne yaptı", "Ürün", "Firma", "Bayi", "Ülke", "Dil", "Bildirim"].map((b) => (
              <th key={b} scope="col" className="pr-6 pb-2.5 font-medium last:pr-0">
                {b}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className={`divide-y ${AYRAC} ${MUREKKEP}`}>
          {sonuc.veri.map((i) => (
            <tr key={i.id}>
              <td className={`${hucre} whitespace-nowrap tabular-nums ${SOLUK}`}>
                {new Date(i.zaman).toLocaleString("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" })}
              </td>
              <td className={`${hucre} ${i.tur === "teklif" ? "font-medium" : ""}`}>{i.tur === "teklif" ? "Teklif / parça istedi" : "AR ile açtı"}</td>
              <td className={hucre}>{i.urun}</td>
              <td className={hucre}>{i.firma}</td>
              <td className={hucre}>{i.bayi ?? <span className={SOLUK}>—</span>}</td>
              <td className={hucre}>{i.ulke ? ulkeAdi(i.ulke) : <span className={SOLUK}>—</span>}</td>
              <td className={hucre}>{i.dil && sayfaDiliMi(i.dil) ? dilAdi(i.dil, "tr") : "—"}</td>
              <td className={`${hucre} text-sm ${SOLUK}`}>{i.bildirildi ? "Gönderildi" : "Gönderilmedi"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
