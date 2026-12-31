// Sahip: B. Firma raporunun kendisi: panel (/admin/rapor) ve müşteri sayfası (/musteri/<jeton>/rapor) aynı belgeyi gösterir.
import { dilAdi } from "@/lib/uyum/diller";
import { ulkeAdi } from "@/modules/olcum/karne";
import type { Rapor } from "@/modules/olcum/rapor";

const sayi = new Intl.NumberFormat("tr-TR");
const dilYaz = (kod: string) => (kod === "??" ? "Bilinmiyor" : dilAdi(kod));
const ulkeYaz = (kod: string) => (kod === "??" ? "Bilinmiyor" : ulkeAdi(kod));

function Degisim({ v }: { v: number | null }) {
  if (v === null) return <span>önceki dönemde veri yok</span>;
  const isaret = v > 0 ? "+" : v < 0 ? "−" : "±";
  return (
    <span>
      önceki döneme göre {isaret}%{sayi.format(Math.abs(v))}
    </span>
  );
}

export function RaporGovdesi({ r, ornek }: { r: Rapor; ornek: boolean }) {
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
                {g.onceki === null ? "Önceki dönemin kaydı yok" : <><Degisim v={g.degisim} /> ({r.oncekiDonem.etiket}: {sayi.format(g.onceki)})</>}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 print:grid-cols-4 print:gap-2">
        <section aria-labelledby="sorular" className={`${kutu} print:col-span-2`}>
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

        <section aria-labelledby="eksik" className={`${kutu} print:col-span-2`}>
          <h2 id="eksik" className="mb-2 font-semibold">
            Servise aktarılan konular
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
              {sayi.format(r.sohbet.aktarim)} soru servise aktarıldı; ortak bir konu ayırt edilemedi.
            </p>
          ) : (
            <p className="text-sm text-neutral-500">Servise aktarılan soru olmadı.</p>
          )}
        </section>

        <section aria-labelledby="ulkeler" className={kutu}>
          <h2 id="ulkeler" className="mb-2 font-semibold">
            QR açılışı: ülke
          </h2>
          <Dagilim satirlar={r.ulkeler.slice(0, 5).map((x) => ({ ad: ulkeYaz(x.ulke), n: x.oturum }))} toplam={ulkeToplam} />
        </section>

        <section aria-labelledby="diller" className={kutu}>
          <h2 id="diller" className="mb-2 font-semibold">
            QR açılışı: dil
          </h2>
          <Dagilim satirlar={r.diller.slice(0, 5).map((x) => ({ ad: dilYaz(x.dil), n: x.oturum }))} toplam={dilToplam} />
        </section>

        {r.bolumler && (
          <section aria-labelledby="bolumler" className={`${kutu} sm:col-span-2`} data-testid="rapor-bolumler">
            <h2 id="bolumler" className="mb-2 font-semibold">
              En çok okunan kılavuz bölümleri
            </h2>
            {r.bolumler.bolumler.length === 0 ? (
              <p className="text-sm text-neutral-500">Bu dönemde sayfada açılan kılavuz bölümü yok.</p>
            ) : (
              <>
                <ol className="grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-2 print:grid-cols-1">
                  {r.bolumler.bolumler.map((b, i) => (
                    <li key={i} className="flex justify-between gap-3">
                      <span className="min-w-0 break-words">
                        {b.bolum ?? "Arıza kodları"}
                        <span className="text-neutral-600 dark:text-neutral-400">
                          {" "}
                          · {b.model} · {dilYaz(b.dil)}
                          {b.sayfa !== null && ` · s. ${b.sayfa}`}
                        </span>
                      </span>
                      <span className="tabular-nums">{sayi.format(b.oturum)}</span>
                    </li>
                  ))}
                </ol>
                <p className="mt-2 text-xs text-neutral-500">
                  {sayi.format(r.bolumler.okuyan)} oturumda sayfa içi kılavuz okundu. PDF&apos;te okunan bölümler ölçülmez.
                </p>
              </>
            )}
          </section>
        )}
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
        {r.bayiler.length > 0 && (
          <p className="mt-2 text-sm print:mt-1 print:text-[10px]" data-testid="rapor-bayiler">
            Bayi bağlantılarından:{" "}
            {r.bayiler
              .slice(0, 6)
              .map((b) => `${b.ad} ${sayi.format(b.teklif)} teklif, ${sayi.format(b.ar)} AR`)
              .join("; ")}
            {r.bayiler.length > 6 && `; ${r.bayiler.length - 6} bayi daha`}.
          </p>
        )}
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
                  {ky.length} dilde yayında ({ky.map((k) => `${dilYaz(k.dil)} ${k.revizyon}`).join(", ")}).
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
        özeti. Yüzdeler en yakın tam sayıya yuvarlanmıştır.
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
