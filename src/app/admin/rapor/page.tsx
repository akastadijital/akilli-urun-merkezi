// Sahip: B. Firma raporu: aylık rapor ve pilot dönem sonu raporu (skill: aylik-rapor). Basic Auth (src/proxy.ts).
// Ekranda dönem seçimi; baskıda A4 tek sayfa ("Yazdır / PDF kaydet"). Yalnızca sayılar ve konu özeti, kişisel veri yok.
// Rapor dosyası repoya yazılmaz: müşteri verisi depoda tutulmaz, PDF müşteriye gönderilir.
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  ayDonemi,
  kirpilmisDonem,
  pilotDonemi,
  raporFirmalari,
  raporVerisi,
  type Donem,
  type Rapor,
} from "@/modules/olcum/rapor";
import { istanbulBugun } from "@/modules/olcum/huni";
import { ACIKLAMA, AYRAC, BAGLANTI, H1, ODAK, SOLUK, VURGU, YUZEY } from "../_panel/stil";
import { Yazdir } from "./Yazdir";

export const metadata: Metadata = {
  title: "Panel · Firma raporu",
  robots: { index: false, follow: false },
};

type Arama = Record<string, string | string[] | undefined>;
const tek = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const sayi = new Intl.NumberFormat("tr-TR");
const DILLER: Record<string, string> = { tr: "Türkçe", en: "İngilizce", de: "Almanca", fr: "Fransızca", ru: "Rusça", ar: "Arapça", "??": "Bilinmiyor" };
const ulkeAdi = (kod: string) => {
  if (kod === "??") return "Bilinmiyor";
  try {
    return new Intl.DisplayNames(["tr"], { type: "region" }).of(kod) ?? kod;
  } catch {
    return kod;
  }
};

export default function RaporSayfasi(props: PageProps<"/admin/rapor">) {
  return (
    <div className="rapor mx-auto w-full max-w-3xl flex-1 px-5 pt-10 pb-16 print:max-w-none print:p-0">
      <style>{`
        @page { size: A4; margin: 12mm; }
        @media print {
          body { background: #fff !important; color: #111 !important; }
          .rapor { font-size: 10.5px; }
          .rapor h2 { font-size: 12px; }
        }
      `}</style>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-neutral-100 dark:bg-neutral-900" />}>
        <RaporIcerik searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

function donemOku(a: Arama, bugun: string): { donem: Donem; hata?: string } {
  const bas = tek(a.bas);
  const son = tek(a.son);
  if (bas || son) {
    const d = pilotDonemi(bas, son);
    if (d) return { donem: d };
    return { donem: ayDonemi(bugun.slice(0, 7))!, hata: "Pilot tarihleri geçersiz (başlangıç ≤ bitiş, en fazla 1 yıl). Bu ay gösteriliyor." };
  }
  const ay = tek(a.ay);
  const d = ay ? ayDonemi(ay) : null;
  if (ay && !d) return { donem: ayDonemi(bugun.slice(0, 7))!, hata: "Ay YYYY-AA olmalı. Bu ay gösteriliyor." };
  return { donem: d ?? ayDonemi(bugun.slice(0, 7))! };
}

async function RaporIcerik({ searchParams }: { searchParams: Promise<Arama> }) {
  const a = await searchParams;
  await connection();
  const bugun = istanbulBugun(new Date());
  const firma = tek(a.firma);

  if (!firma) return <FirmaListesi />;

  const okunan = donemOku(a, bugun);
  const hata = okunan.hata;
  // Süren dönem bugünle kırpılır; karşılaştırma aynı uzunlukta önceki dönemle (yarım ay ↔ tam ay olmasın).
  const donem = kirpilmisDonem(okunan.donem, bugun);
  const veri = await raporVerisi(firma, donem);

  return (
    <div className="flex flex-col gap-6">
      <Kontroller firma={firma} donem={donem} bugun={bugun} />
      {hata && <Uyari baslik="Dönem">{hata}</Uyari>}
      {veri.durum === "anahtar-yok" && (
        <Uyari baslik="Sunucu anahtarı yok">
          Rapor verisi yalnızca sunucuda, servis rolüyle okunur: <code>SUPABASE_SERVICE_ROLE_KEY</code> gerekir.
        </Uyari>
      )}
      {veri.durum === "hata" && (
        <Uyari baslik="Veri okunamadı">
          {veri.mesaj}. Rapor fonksiyonu (migration <code>20261208110000_ext_aylik_rapor.sql</code>) uygulanmamış olabilir.
        </Uyari>
      )}
      {veri.durum === "firma-yok" && <Uyari baslik="Firma bulunamadı">&quot;{firma}&quot; adlı firma yok.</Uyari>}
      {veri.durum === "tamam" && (
        <>
          {veri.ornek && (
            <div className="print:hidden">
              <Uyari baslik="Örnek veri">Supabase bağlı değil; sayılar örnektir, müşteriye gönderilmez.</Uyari>
            </div>
          )}
          <RaporGovdesi r={veri.rapor} ornek={veri.ornek} />
        </>
      )}
    </div>
  );
}

async function FirmaListesi() {
  const firmalar = await raporFirmalari();
  return (
    <div className="flex flex-col gap-8">
      <header>
        <h1 className={H1}>Firma raporu</h1>
        <p className={ACIKLAMA}>Aylık rapor ya da pilot dönem sonu raporu için firma seçin.</p>
      </header>
      {firmalar === null ? (
        <Uyari baslik="Firmalar okunamadı">
          <code>SUPABASE_SERVICE_ROLE_KEY</code> gerekir.
        </Uyari>
      ) : firmalar.length === 0 ? (
        <p className="text-sm">Henüz firma yok.</p>
      ) : (
        <ul className={`divide-y rounded-xl px-2 ${YUZEY} ${AYRAC}`}>
          {firmalar.map((f) => (
            <li key={f.slug}>
              <Link
                href={`/admin/rapor?firma=${encodeURIComponent(f.slug)}`}
                className={`${ODAK} flex min-h-12 items-center rounded-md px-4 py-2 text-[15px] hover:underline underline-offset-4`}
              >
                {f.ad}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Kontroller({ firma, donem, bugun }: { firma: string; donem: Donem; bugun: string }) {
  const giris = `${ODAK} min-h-11 rounded-md border border-[#d5dbe1] bg-white px-3 text-sm dark:border-[#33404c] dark:bg-[#12171c]`;
  const dugme = `${ODAK} min-h-11 rounded-md bg-white px-4 text-sm font-medium shadow-[inset_0_0_0_1px_#d5dbe1] hover:bg-[#f3f5f7] dark:bg-transparent dark:shadow-[inset_0_0_0_1px_#33404c] dark:hover:bg-[#1a2128]`;
  return (
    <div className="flex flex-col gap-4 print:hidden">
      <p className="text-sm">
        <Link href="/admin/rapor" className={`${BAGLANTI} ${VURGU}`}>
          Tüm firmalar
        </Link>
      </p>
      <div className={`flex flex-wrap items-end gap-x-6 gap-y-4 rounded-xl px-5 py-4 ${YUZEY}`}>
        <form className="flex items-end gap-2" action="/admin/rapor">
          <input type="hidden" name="firma" value={firma} />
          <label className={`flex flex-col gap-1 text-xs ${SOLUK}`}>
            Ay
            <input
              type="month"
              name="ay"
              max={bugun.slice(0, 7)}
              defaultValue={donem.tur === "ay" ? donem.bas.slice(0, 7) : bugun.slice(0, 7)}
              className={giris}
            />
          </label>
          <button className={dugme}>Aylık rapor</button>
        </form>
        <form className="flex flex-wrap items-end gap-2" action="/admin/rapor">
          <input type="hidden" name="firma" value={firma} />
          <label className={`flex flex-col gap-1 text-xs ${SOLUK}`}>
            Pilot başlangıç
            <input type="date" name="bas" required defaultValue={donem.tur === "pilot" ? donem.bas : undefined} className={giris} />
          </label>
          <label className={`flex flex-col gap-1 text-xs ${SOLUK}`}>
            Pilot bitiş
            <input type="date" name="son" required className={giris} />
          </label>
          <button className={dugme}>Pilot raporu</button>
        </form>
        <Yazdir />
      </div>
    </div>
  );
}

function Degisim({ v }: { v: number | null }) {
  if (v === null) return <span>önceki dönemde veri yok</span>;
  const isaret = v > 0 ? "+" : v < 0 ? "−" : "±";
  return (
    <span>
      önceki döneme göre {isaret}%{sayi.format(Math.abs(v))}
    </span>
  );
}

function RaporGovdesi({ r, ornek }: { r: Rapor; ornek: boolean }) {
  const kutu = "rounded-lg border border-neutral-200 p-4 dark:border-neutral-800 print:break-inside-avoid print:p-2";
  const ulkeToplam = r.ulkeler.reduce((t, x) => t + x.oturum, 0);
  const dilToplam = r.diller.reduce((t, x) => t + x.oturum, 0);
  const konuToplam = r.sohbet.soru;
  const yayinda = r.kilavuzlar.filter((k) => k.durum === "published");
  const eskiSayisi = r.kilavuzlar.length - yayinda.length;
  const urunler = [...new Set(r.kilavuzlar.map((k) => k.urun))];

  return (
    <article className="flex flex-col gap-5 print:gap-2" aria-labelledby="rapor-baslik">
      <header className="flex items-start justify-between gap-4 border-b border-neutral-200 pb-3 dark:border-neutral-800">
        <div>
          <p className="text-sm text-neutral-500">{r.donem.tur === "ay" ? "Aylık rapor" : "Pilot dönem raporu"}</p>
          <h1 id="rapor-baslik" className="text-2xl font-semibold print:text-xl">
            {r.firma.ad}
          </h1>
          <p className="text-sm" data-testid="rapor-donem">
            {r.donem.etiket}
          </p>
        </div>
        <p className="text-right text-xs text-neutral-500">
          Akıllı Ürün Merkezi
          {ornek && (
            <>
              <br />
              ÖRNEK VERİ
            </>
          )}
        </p>
      </header>

      <section aria-label="Özet" className="rounded-lg bg-neutral-100 p-4 dark:bg-neutral-900 print:bg-neutral-100 print:p-2">
        <ul className="flex flex-col gap-1 text-base font-medium print:text-[12px]" data-testid="rapor-ozet">
          {r.ozet.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="gostergeler">
        <h2 id="gostergeler" className="sr-only">
          Göstergeler
        </h2>
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3 print:grid-cols-3">
          {r.gostergeler.map((g) => (
            <div key={g.ad} className={kutu}>
              <dt className="text-sm text-neutral-500">{g.ad}</dt>
              <dd className="text-3xl font-semibold tabular-nums print:text-2xl">{sayi.format(g.deger)}</dd>
              <dd className="text-xs text-neutral-500">
                <Degisim v={g.degisim} /> ({r.oncekiDonem.etiket}: {sayi.format(g.onceki)})
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 print:grid-cols-2">
        <section aria-labelledby="sorular" className={kutu}>
          <h2 id="sorular" className="mb-2 font-semibold">
            En sık sorulan konular
          </h2>
          {r.konular.length === 0 ? (
            <p className="text-sm text-neutral-500">Bu dönemde kılavuzdan cevaplanan soru yok.</p>
          ) : (
            <ol className="flex flex-col gap-1 text-sm">
              {r.konular.map((k) => (
                <li key={k.konu} className="flex justify-between gap-3">
                  <span>{k.konu}</span>
                  <span className="tabular-nums text-neutral-600 dark:text-neutral-400">
                    {sayi.format(k.soru)} · %{sayi.format(Math.round((k.soru / Math.max(konuToplam, 1)) * 100))}
                  </span>
                </li>
              ))}
            </ol>
          )}
          <p className="mt-2 text-xs text-neutral-500">
            Toplam {sayi.format(r.sohbet.soru)} soru; {sayi.format(r.sohbet.riskli)} tanesinde güvenlik uyarısı gösterildi
            ve yetkili teknisyene yönlendirildi.
          </p>
        </section>

        <section aria-labelledby="eksik" className={kutu}>
          <h2 id="eksik" className="mb-2 font-semibold">
            Kılavuza eklenmesi önerilen konular
          </h2>
          {r.aktarim_konulari.length > 0 ? (
            <ol className="flex flex-col gap-1 text-sm">
              {r.aktarim_konulari.map((k) => (
                <li key={k.konu}>
                  {k.konu} ({sayi.format(k.soru)} soru)
                </li>
              ))}
            </ol>
          ) : r.sohbet.aktarim > 0 ? (
            <p className="text-sm" data-testid="eksik-konu-yok">
              {sayi.format(r.sohbet.aktarim)} soru kılavuzda bulunamadı ve servise aktarıldı. Bu soruların konusu henüz
              kaydedilmiyor; konu listesi sonraki raporlarda yer alacak.
            </p>
          ) : (
            <p className="text-sm text-neutral-500">Kılavuzda bulunamayan soru olmadı.</p>
          )}
        </section>

        <section aria-labelledby="ulkeler" className={kutu}>
          <h2 id="ulkeler" className="mb-2 font-semibold">
            QR açılışı: ülke
          </h2>
          <Dagilim satirlar={r.ulkeler.slice(0, 5).map((x) => ({ ad: ulkeAdi(x.ulke), n: x.oturum }))} toplam={ulkeToplam} />
        </section>

        <section aria-labelledby="diller" className={kutu}>
          <h2 id="diller" className="mb-2 font-semibold">
            QR açılışı: dil
          </h2>
          <Dagilim satirlar={r.diller.slice(0, 5).map((x) => ({ ad: DILLER[x.dil] ?? x.dil, n: x.oturum }))} toplam={dilToplam} />
        </section>
      </div>

      <section aria-labelledby="urunler" className={kutu}>
        <h2 id="urunler" className="mb-2 font-semibold">
          Ürün bazında
        </h2>
        <div className="overflow-x-auto" role="region" aria-label="Ürün bazında tablo" tabIndex={0}>
          <table className="w-full min-w-[520px] text-sm print:min-w-0">
            <thead className="text-left text-xs text-neutral-500">
              <tr>
                <th scope="col" className="py-1 pr-2 font-normal">Ürün</th>
                {["QR", "PDF", "Soru", "Servis", "3D", "AR", "Teklif"].map((b) => (
                  <th key={b} scope="col" className="py-1 pl-2 text-right font-normal">
                    {b}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {r.urunler.map((u) => (
                <tr key={u.slug} className="border-t border-neutral-200 dark:border-neutral-800">
                  <th scope="row" className="py-1 pr-2 text-left font-normal">
                    {u.ad} ({u.model})
                  </th>
                  {[u.acilis, u.pdf, u.soru_oturum, u.aktarim_oturum, u.goruntu_3d, u.ar, u.teklif].map((n, i) => (
                    <td key={i} className="py-1 pl-2 text-right">
                      {sayi.format(n)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-neutral-500">Sayılar oturum sayısıdır (aynı kişinin tekrar açması bir kez sayılır).</p>
      </section>

      <section aria-labelledby="uyum" className={kutu}>
        <h2 id="uyum" className="mb-2 font-semibold">
          Uyum durumu (2023/1230)
        </h2>
        {yayinda.length === 0 ? (
          <p className="text-sm">Yayında kılavuz yok.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {urunler.map((slug) => {
              const ky = yayinda.filter((k) => k.urun === slug);
              return (
                <li key={slug}>
                  <span className="font-medium">{r.urunler.find((u) => u.slug === slug)?.model ?? slug}:</span>{" "}
                  {ky.length} dilde yayında ({ky.map((k) => `${DILLER[k.dil] ?? k.dil} ${k.revizyon}`).join(", ")}).
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-2 text-xs text-neutral-500">
          Kılavuz QR&apos;dan açılır, PDF olarak indirilebilir ve yazdırılabilir; basılı kopya istenebilir.
          {eskiSayisi > 0 && ` Eski revizyonlar (${sayi.format(eskiSayisi)}) erişilebilir durumda.`}
        </p>
      </section>

      <footer className="border-t border-neutral-200 pt-2 text-[11px] leading-snug text-neutral-500 dark:border-neutral-800">
        Kaynak: ürün sayfası ölçümleri ve asistan kayıtları, {r.donem.bas} – {r.donem.bit} (İstanbul saati, bitiş hariç).
        Kişisel veri tutulmaz: kullanıcı adı, telefon, e-posta ya da soru metni kaydedilmez; yalnızca anonim oturum ve konu
        özeti. Yüzdeler en yakın tam sayıya yuvarlanmıştır. Sorgu: <code>rapor_ozet(&apos;{r.firma.slug}&apos;, …)</code>.
      </footer>
    </article>
  );
}

function Dagilim({ satirlar, toplam }: { satirlar: { ad: string; n: number }[]; toplam: number }) {
  if (satirlar.length === 0) return <p className="text-sm text-neutral-500">Bu dönemde açılış yok.</p>;
  return (
    <ul className="flex flex-col gap-1.5 text-sm">
      {satirlar.map((s) => {
        const yuzde = Math.round((s.n / Math.max(toplam, 1)) * 100);
        return (
          <li key={s.ad}>
            <div className="flex justify-between gap-3">
              <span>{s.ad}</span>
              <span className="tabular-nums text-neutral-600 dark:text-neutral-400">
                {sayi.format(s.n)} · %{yuzde}
              </span>
            </div>
            <div className="mt-0.5 h-1.5 rounded-full bg-neutral-100 dark:bg-neutral-800 print:bg-neutral-200" aria-hidden>
              <div className="h-1.5 rounded-full bg-[#257de0]" style={{ width: `${yuzde}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Uyari({ baslik, children }: { baslik: string; children: React.ReactNode }) {
  return (
    <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
      <p className="font-semibold">{baslik}</p>
      <p className="mt-1">{children}</p>
    </div>
  );
}
