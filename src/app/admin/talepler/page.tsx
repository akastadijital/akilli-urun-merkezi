// Sahip: A. Panel "Talepler": numaralı servis, yedek parça, basılı kopya talepleri ve müşterinin kendi sayfasından istekleri.
import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import { dilAdi, sayfaDiliMi } from "@/lib/i18n";
import { istekDosyasi, suzgecOku, TALEP_ADI, talepler, type TalepSatiri, type TalepSuzgeci } from "@/modules/talep/deposu";
import { Bos, Kisalt, Yok } from "../_panel/Parcalar";
import { ACIKLAMA, AYRAC, BAGLANTI, CIZGI, H1, MUREKKEP, ODAK, SAYFA, SOLUK, VURGU, YER_TUTUCU } from "../_panel/stil";
import { talepKapat, topluKapat } from "./eylemler";

export const metadata: Metadata = { title: "Panel · Talepler", robots: { index: false, follow: false } };

const ULKELER = new Intl.DisplayNames(["tr"], { type: "region" });

type Sorgu = Promise<Record<"firma" | "urun" | "tur" | "sayfa", string | string[] | undefined>>;

const adres = (s: TalepSuzgeci, sayfa = 1) => {
  const q = new URLSearchParams();
  for (const k of ["firma", "urun", "tur"] as const) if (s[k]) q.set(k, s[k]);
  if (sayfa > 1) q.set("sayfa", String(sayfa));
  return `/admin/talepler${q.size ? `?${q}` : ""}`;
};
const turAdi = (t: TalepSatiri["tur"]) => (t === "istek" ? "Üreticinin isteği" : TALEP_ADI[t]);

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
  const ham = await searchParams;
  const suzgec = suzgecOku(ham);
  const simdi = new Date().toISOString();
  const sonuc = await talepler(suzgec, Number(ham.sayfa));
  if (!sonuc) return <div className="mt-6"><Yok neden="Talepler okunamadı (veritabanı ya da migration 20261230090000_core_talepler)" /></div>;
  const { satirlar: liste, toplam, acik, sayfa, sayfaSayisi } = sonuc;
  const suzulu = Boolean(suzgec.firma || suzgec.urun || suzgec.tur);
  if (liste.length === 0)
    return (
      <div className="mt-6">
        <Bos>{suzulu ? "Bu süzgece uyan talep yok." : "Henüz talep yok."}</Bos>
        {suzulu && <Link href={adres({})} className={`${BAGLANTI} ${VURGU} mt-2 inline-flex min-h-11 items-center text-sm`}>Süzgeci kaldır</Link>}
      </div>
    );
  const kapanacak = suzgec.tur ? "açık talebi" : "açık son kullanıcı talebini";
  const dosyalar = new Map(await Promise.all(liste.filter((t) => t.dosya).map(async (t) => [t.no, await istekDosyasi(t.dosya as string)] as const)));
  const hucre = "py-3 pr-6 align-top last:pr-0";
  return (
    <>
    <div className="mt-8 flex flex-wrap items-center gap-x-5 text-sm">
      <span className={SOLUK}>
        {toplam} talep, {acik} açık
      </span>
      {(Object.keys(TALEP_ADI) as TalepSatiri["tur"][]).map((t) => (
        <Link key={t} href={adres({ ...suzgec, tur: t })} aria-current={suzgec.tur === t ? "true" : undefined} className={`${BAGLANTI} inline-flex min-h-11 items-center ${suzgec.tur === t ? "font-semibold underline" : ""}`}>
          {turAdi(t)}
        </Link>
      ))}
      {suzulu && (
        <Link href={adres({})} className={`${BAGLANTI} ${VURGU} inline-flex min-h-11 items-center`}>
          Süzgeci kaldır{suzgec.urun ? ` (${suzgec.urun})` : suzgec.firma ? ` (${suzgec.firma})` : ""}
        </Link>
      )}
    </div>
    {acik > 0 && (
      <details className="mt-2 text-sm">
        <summary className={`inline-flex min-h-11 cursor-pointer items-center ${BAGLANTI}`}>Toplu kapat</summary>
        <form action={topluKapat} className="mt-1 flex flex-wrap items-center gap-3">
          {(["firma", "urun", "tur"] as const).map((k) => suzgec[k] && <input key={k} type="hidden" name={k} value={suzgec[k]} />)}
          <input type="hidden" name="once" value={simdi} />
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" name="onay" value="1" required className="size-5" />
            {suzulu ? "Bu süzgece uyan her" : "Bütün firmaların her"} {kapanacak} kapat
          </label>
          <button className={`min-h-11 rounded-md border px-3 font-medium ${CIZGI} ${MUREKKEP} ${ODAK}`}>Hepsini kapat</button>
        </form>
      </details>
    )}
    <div className="relative mt-4 overflow-x-auto" role="region" aria-label="Talep tablosu" tabIndex={0}>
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
              <td className={hucre}>{turAdi(t.tur)}</td>
              <td className={hucre}>
                <Link href={adres({ firma: t.firmaSlug })} className={BAGLANTI}>
                  {t.firma}
                </Link>
                {t.urun && t.urunSlug && (
                  <Link href={adres({ urun: t.urunSlug })} className={`${BAGLANTI} block text-sm`}>
                    {t.urun}
                  </Link>
                )}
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
    {sayfaSayisi > 1 && (
      <nav aria-label="Talep sayfaları" className="mt-4 flex items-center gap-5 text-sm">
        {sayfa > 1 && <Link href={adres(suzgec, sayfa - 1)} className={`${BAGLANTI} inline-flex min-h-11 items-center`}>Önceki</Link>}
        <span className={SOLUK}>
          Sayfa {sayfa} / {sayfaSayisi}
        </span>
        {sayfa < sayfaSayisi && <Link href={adres(suzgec, sayfa + 1)} className={`${BAGLANTI} inline-flex min-h-11 items-center`}>Sonraki</Link>}
      </nav>
    )}
    </>
  );
}
