// Sahip: A. Panel "Değişiklikler": içerik değişikliklerinin kaydı (salt okunur; kayıt panelden de silinemez).
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { degisiklikler, type DegisiklikAlani } from "@/modules/panel/degisiklikler";
import { Bos, Yok } from "../_panel/Parcalar";
import { ACIKLAMA, AYRAC, BAGLANTI, CIZGI, H1, MUREKKEP, ODAK, SAYFA, SOLUK, VURGU, YER_TUTUCU } from "../_panel/stil";

export const metadata: Metadata = { title: "Panel · Değişiklikler", robots: { index: false, follow: false } };

const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;
const ACIK_ALAN = 3;

export default function DegisikliklerSayfasi({ searchParams }: { searchParams: Promise<{ firma?: string | string[] }> }) {
  return (
    <div className={SAYFA}>
      <header>
        <h1 className={H1}>Değişiklikler</h1>
        <p className={ACIKLAMA}>
          Firma, ürün, kılavuz, parça, 3D model, bayi ve elle düzeltilen çevirilerde kimin neyi ne zaman değiştirdiği. Kayıt
          değiştirilemez ve silinemez. En yeni 200 değişiklik gösterilir.
        </p>
      </header>
      <Suspense fallback={<div className={`mt-10 h-64 ${YER_TUTUCU}`} aria-hidden />}>
        <Icerik searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function Alan({ a }: { a: DegisiklikAlani }) {
  return (
    <li className="break-words [overflow-wrap:anywhere]">
      <span className={SOLUK}>{a.ad}: </span>
      {a.once !== null && a.sonra !== null ? (
        <>
          <del className={`no-underline ${SOLUK}`}>{a.once}</del>
          <span aria-hidden> → </span>
          <span className="sr-only"> yeni değer: </span>
          <ins className="font-medium no-underline">{a.sonra}</ins>
        </>
      ) : (
        (a.sonra ?? a.once)
      )}
    </li>
  );
}

async function Icerik({ searchParams }: { searchParams: Promise<{ firma?: string | string[] }> }) {
  await connection();
  const { firma: ham } = await searchParams;
  const firma = typeof ham === "string" && SLUG.test(ham) ? ham : null;
  const sonuc = await degisiklikler(firma);
  if (sonuc.durum === "yok") return <div className="mt-6"><Yok neden={sonuc.neden} /></div>;
  const { satirlar, firmaAdi } = sonuc.veri;
  const hucre = "py-3 pr-6 align-top last:pr-0";
  return (
    <>
      {firmaAdi && (
        <p className={`mt-6 text-[15px] ${MUREKKEP}`}>
          Firma: <strong className="font-semibold">{firmaAdi}</strong>{" "}
          <Link href="/admin/degisiklikler" className={`ml-3 rounded-[2px] underline-offset-4 hover:underline ${VURGU} ${ODAK}`}>
            Tüm firmaları göster
          </Link>
        </p>
      )}
      {satirlar.length === 0 ? (
        <div className="mt-6"><Bos>Henüz değişiklik kaydı yok. Kayıt, bu özellik kurulduktan sonraki değişikliklerle başlar.</Bos></div>
      ) : (
        // relative: ekran okuyucu metni (sr-only, mutlak konumlu) kaydırma kabında kalsın; yoksa 375px'te sayfa taşar.
        <div className="relative mt-8 overflow-x-auto" role="region" aria-label="Değişiklik tablosu" tabIndex={0}>
          <table className="w-full min-w-[52rem] border-collapse text-left text-[15px]">
            <caption className="sr-only">Değişiklikler, en yeni önce</caption>
            <thead className={`border-b text-xs ${CIZGI} ${SOLUK}`}>
              <tr>
                {["Zaman", "Kim", "Firma", "Değişiklik", "Ayrıntı"].map((b) => (
                  <th key={b} scope="col" className="pr-6 pb-2.5 font-medium last:pr-0">
                    {b}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className={`divide-y ${AYRAC} ${MUREKKEP}`}>
              {satirlar.map((d) => (
                <tr key={d.id}>
                  <td className={`${hucre} whitespace-nowrap tabular-nums ${SOLUK}`}>{d.zaman}</td>
                  <td className={`${hucre} max-w-40 break-words`}>{d.kim}</td>
                  <td className={`${hucre} max-w-48 break-words`}>
                    {d.firma ? (
                      <Link href={`/admin/firmalar/${encodeURIComponent(d.firma.adres)}`} className={BAGLANTI}>
                        {d.firma.ad}
                      </Link>
                    ) : (
                      <span className={SOLUK}>—</span>
                    )}
                  </td>
                  <td className={`${hucre} max-w-64 break-words`}>
                    <span className="font-medium">{d.ne}</span>
                    {d.kayit && <span className="block text-sm">{d.kayit}</span>}
                    {d.urun && <span className={`block text-sm ${SOLUK}`}>{d.urun}</span>}
                  </td>
                  <td className={`${hucre} text-sm`}>
                    <ul className="flex flex-col gap-1">
                      {d.alanlar.slice(0, ACIK_ALAN).map((a) => (
                        <Alan key={a.ad} a={a} />
                      ))}
                    </ul>
                    {d.alanlar.length > ACIK_ALAN && (
                      <details>
                        <summary className={`mt-1 cursor-pointer rounded-[2px] text-xs font-medium ${VURGU} ${ODAK}`}>{d.alanlar.length - ACIK_ALAN} alan daha</summary>
                        <ul className="mt-1 flex flex-col gap-1">
                          {d.alanlar.slice(ACIK_ALAN).map((a) => (
                            <Alan key={a.ad} a={a} />
                          ))}
                        </ul>
                      </details>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
