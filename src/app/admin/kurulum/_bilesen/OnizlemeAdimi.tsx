"use client";
// Sahip: B. Sihirbaz adım 6 (ürün başına): aktarılan kılavuzun üreticiye gönderilecek özeti. Bölümler sayfa
// aralığıyla, riskli bölümler kırmızı kenarlı "Risk" etiketiyle (metniyle), hata kodları tablosu. "Yazdır" →
// tarayıcı yazdırma (PDF); panel çubuğu, adım çubuğu ve düğmeler baskıda gizli.
import Link from "next/link";
import type { TaslakIcerik } from "@/modules/kurulum/cekirdek";
import { AYRAC, CIZGI, H2, MUREKKEP, SOLUK, YUZEY } from "../../_panel/stil";
import { onizlemeGec } from "../eylemler";
import { ANA_DUGME, GenelHata, IKINCIL_DUGME, useFormGonder } from "./alanlar";
import { A4Stili, YazdirDugmesi } from "./YazdirDugmesi";

export function OnizlemeAdimi({
  firma,
  urun,
  guncelleme,
  kunye,
  icerik,
  yayinda,
  geri,
  ileri,
}: {
  firma: string;
  urun: string;
  guncelleme: string;
  /** "Türkçe · Rev. 3 · 2026-11-01" */
  kunye: string;
  icerik: TaslakIcerik;
  yayinda: boolean;
  geri: string;
  /** Onay adımı zaten açıksa bağlantı (form yerine). */
  ileri?: string;
}) {
  const { durum, bekliyor, onSubmit } = useFormGonder(onizlemeGec);
  const riskSayisi = icerik.parcalar.filter((p) => p.risk).length;
  return (
    <div className="mt-8 flex max-w-3xl flex-col gap-8 print:mt-4 print:max-w-none print:gap-4">
      <A4Stili />
      <section aria-label="Özet">
        <h2 className={H2}>Üreticiye gönderilecek özet</h2>
        <p className={`mt-1 text-sm ${SOLUK}`}>
          {kunye} · {icerik.parcalar.length} bölüm · {riskSayisi} riskli · {icerik.hataKodlari.length} hata kodu ·{" "}
          {yayinda ? "yayında" : "taslak"}
        </p>
      </section>

      <section aria-label="Bölümler">
        <h2 className={H2}>Bölümler</h2>
        <ul className={`mt-3 divide-y rounded-xl px-5 ${AYRAC} ${YUZEY} print:bg-transparent print:px-0`}>
          {icerik.parcalar.map((p, i) => (
            <li
              key={i}
              className={`min-w-0 py-3 print:break-inside-avoid ${
                p.risk ? "-mx-2 my-2 rounded-md border-2 border-[#b3261e] px-2 dark:border-[#f2b8b5]" : ""
              }`}
            >
              <p className={`flex min-w-0 items-baseline justify-between gap-3 ${MUREKKEP}`}>
                <span className="min-w-0 font-medium break-words">
                  {p.risk && (
                    <span className="mr-2 rounded bg-[#b3261e] px-1.5 py-0.5 text-xs font-semibold text-white">Risk</span>
                  )}
                  {p.baslik}
                </span>
                <span className={`shrink-0 text-sm tabular-nums ${SOLUK}`}>s. {p.sayfa}</span>
              </p>
              {p.risk && (
                <p className="mt-1 text-sm break-words whitespace-pre-line text-[#8c1d18] dark:text-[#f2b8b5]">{p.metin}</p>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Hata kodları">
        <h2 className={H2}>Hata kodları</h2>
        {icerik.hataKodlari.length === 0 ? (
          <p className={`mt-2 text-sm ${SOLUK}`}>Kılavuzda hata kodu yok.</p>
        ) : (
          <div className="mt-3 overflow-x-auto" role="region" aria-label="Hata kodları tablosu" tabIndex={0}>
            <table className={`w-full text-left text-sm ${MUREKKEP}`}>
              <thead>
                <tr className={`border-b ${CIZGI}`}>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Kod
                  </th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Anlamı
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    Sayfa
                  </th>
                </tr>
              </thead>
              <tbody className={`divide-y ${AYRAC}`}>
                {icerik.hataKodlari.map((k, i) => (
                  <tr key={`${k.kod}-${i}`} className="align-top print:break-inside-avoid">
                    <td className="py-2 pr-3 font-medium whitespace-nowrap">{k.kod}</td>
                    <td className="py-2 pr-3 break-words">{k.anlam}</td>
                    <td className={`py-2 text-right tabular-nums ${SOLUK}`}>{k.sayfa}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <form onSubmit={onSubmit} className="flex flex-col gap-4 print:hidden">
        <input type="hidden" name="firma" value={firma} />
        <input type="hidden" name="urun" value={urun} />
        <input type="hidden" name="guncelleme" value={guncelleme} />
        <GenelHata durum={durum} />
        <div className="flex flex-wrap items-center gap-3">
          {ileri ? (
            <Link href={ileri} className={`${ANA_DUGME} inline-flex items-center`}>
              Onay adımına geç
            </Link>
          ) : (
            <button type="submit" disabled={bekliyor} className={ANA_DUGME}>
              {bekliyor ? "Kaydediliyor…" : "Onaya geç"}
            </button>
          )}
          <YazdirDugmesi etiket="Yazdır" />
          <Link href={geri} className={IKINCIL_DUGME}>
            Geri
          </Link>
        </div>
      </form>
    </div>
  );
}
