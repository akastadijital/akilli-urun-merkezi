// Sahip: A. Panel "Talepler": numaralı servis, yedek parça, basılı kopya talepleri ve müşterinin kendi sayfasından istekleri.
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { dilAdi, sayfaDiliMi } from "@/lib/i18n";
import { istekDosyasi, TALEP_ADI, talepler } from "@/modules/talep/deposu";
import { Bos, Kisalt, Yok } from "../_panel/Parcalar";
import { ACIKLAMA, AYRAC, BAGLANTI, CIZGI, H1, MUREKKEP, ODAK, SAYFA, SOLUK, VURGU, YER_TUTUCU } from "../_panel/stil";
import { talepKapat } from "./eylemler";

export const metadata: Metadata = { title: "Panel · Talepler", robots: { index: false, follow: false } };

const ULKELER = new Intl.DisplayNames(["tr"], { type: "region" });

type Sorgu = Promise<{ firma?: string | string[] }>;

export default function TaleplerSayfasi({ searchParams }: { searchParams: Sorgu }) {
  return (
    <div className={SAYFA}>
      <header>
        <h1 className={H1}>Talepler</h1>
        <p className={ACIKLAMA}>
          Son kullanıcının servis, parça ve basılı kopya talepleri; üreticinin bizden istekleri. Son kullanıcının kimliği tutulmaz.
        </p>
      </header>
      <Suspense fallback={<div className={`mt-10 h-64 ${YER_TUTUCU}`} aria-hidden />}>
        <Icerik searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Icerik({ searchParams }: { searchParams: Sorgu }) {
  await connection();
  const { firma } = await searchParams;
  const liste = await talepler(typeof firma === "string" ? firma : null);
  if (!liste) return <div className="mt-6"><Yok neden="Talepler okunamadı (veritabanı ya da migration 20261230090000_core_talepler)" /></div>;
  if (liste.length === 0) return <div className="mt-6"><Bos>Henüz talep yok.</Bos></div>;
  const dosyalar = new Map(await Promise.all(liste.filter((t) => t.dosya).map(async (t) => [t.no, await istekDosyasi(t.dosya as string)] as const)));
  const hucre = "py-3 pr-6 align-top last:pr-0";
  return (
    <div className="relative mt-10 overflow-x-auto" role="region" aria-label="Talep tablosu" tabIndex={0}>
      <table className="w-full min-w-[56rem] border-collapse text-left text-[15px]">
        <caption className="sr-only">Talepler, açık olanlar önce</caption>
        <thead className={`border-b text-xs ${CIZGI} ${SOLUK}`}>
          <tr>
            {["Talep no", "Zaman", "Tür", "Firma ve ürün", "Konu", "Ülke, dil", "Durum"].map((b) => (
              <th key={b} scope="col" className="pr-6 pb-2.5 font-medium last:pr-0">
                {b}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className={`divide-y ${AYRAC} ${MUREKKEP}`}>
          {liste.map((t) => (
            <tr key={t.no} className={t.kapandi ? SOLUK : ""}>
              <td className={`${hucre} font-mono whitespace-nowrap select-all`}>{t.no}</td>
              <td className={`${hucre} whitespace-nowrap tabular-nums ${SOLUK}`}>
                {new Date(t.zaman).toLocaleString("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" })}
              </td>
              <td className={hucre}>{t.tur === "istek" ? "Üreticinin isteği" : TALEP_ADI[t.tur]}</td>
              <td className={hucre}>
                {t.firma}
                {t.urun && <span className={`block text-sm ${SOLUK}`}>{t.urun}</span>}
              </td>
              <td className={`${hucre} max-w-80 break-words`}>
                {t.not ? <Kisalt metin={t.not} sinif="whitespace-pre-line" /> : (t.konu ?? <span className={SOLUK}>—</span>)}
                {t.dosya &&
                  (dosyalar.get(t.no) ? (
                    <a href={dosyalar.get(t.no) as string} target="_blank" rel="noreferrer" className={`${BAGLANTI} ${VURGU} mt-1 inline-block text-sm`}>
                      Eklenen PDF
                    </a>
                  ) : (
                    <span className={`mt-1 block text-sm ${SOLUK}`}>PDF eklemek istedi, yükleme tamamlanmadı</span>
                  ))}
              </td>
              <td className={hucre}>
                {[t.ulke ? ULKELER.of(t.ulke) : null, t.dil && sayfaDiliMi(t.dil) ? dilAdi(t.dil, "tr") : null].filter(Boolean).join(", ") || <span className={SOLUK}>—</span>}
              </td>
              <td className={hucre}>
                <form action={talepKapat}>
                  <input type="hidden" name="no" value={t.no} />
                  <input type="hidden" name="kapali" value={t.kapandi ? "" : "1"} />
                  <button className={`min-h-11 rounded-md border px-3 text-sm font-medium ${CIZGI} ${MUREKKEP} ${ODAK}`}>{t.kapandi ? "Yeniden aç" : "Kapat"}</button>
                </form>
                <span className={`text-xs ${SOLUK}`}>{t.kapandi ? "Kapandı" : "Açık"}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
