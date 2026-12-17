// Sahip: B. İç panel "Ölçüm" ekranı: ölçüm hunisi (taslak). Üst çubuk/gezinme ve <main> admin/layout.tsx'te. Basic Auth ile korunur (src/proxy.ts); parola yoksa 404.
// Veri yalnızca sayıdır (oturum sayısı); kişisel veri yok. Grafikler tek renk (büyüklük), tablo görünümü her zaman var.
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { llmMaliyetVerisi, type MaliyetSatiri } from "@/modules/olcum/llm-maliyet";
import { ARALIKLAR, huniVerisi, type Aralik, type HuniSatiri, type Toplam } from "@/modules/olcum/huni";
import { Bos, Uyari } from "./_panel/Parcalar";
import { ACIKLAMA, AYRAC, BAGLANTI, BASLIK_YAZISI, CIZGI, H1, H2, MUREKKEP, ODAK, SAYFA, SOLUK, VURGU, YER_TUTUCU, YUZEY } from "./_panel/stil";

export const metadata: Metadata = {
  title: "Panel · Ölçüm",
  robots: { index: false, follow: false },
};

export default function AdminPage(props: PageProps<"/admin">) {
  return (
    <div className={SAYFA}>
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h1 className={H1}>Ölçüm</h1>
          <p className={ACIKLAMA}>QR açılışından teklife kadar ziyaretçi oturumları.</p>
        </div>
        <Link href="/admin/rapor" className={`${BAGLANTI} ${VURGU} text-sm font-medium`}>
          Firma raporu (aylık / pilot)
        </Link>
      </header>
      <Suspense fallback={<div className={`mt-10 h-64 ${YER_TUTUCU}`} aria-hidden />}>
        <AdminIcerik searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

function aralikOku(v: string | string[] | undefined): Aralik {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return (ARALIKLAR as readonly number[]).includes(n) ? (n as Aralik) : 30;
}

const sayi = new Intl.NumberFormat("tr-TR");
const yuzde = (v: number | null) => (v === null ? "–" : `%${v.toLocaleString("tr-TR")}`);

async function AdminIcerik({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const aralik = aralikOku((await searchParams).gun);
  await connection(); // panel her istekte taze veri ve saat ister; ön-render edilmez
  const veri = await huniVerisi(aralik);

  return (
    <div className="mt-8 flex flex-col gap-12">
      <nav aria-label="Tarih aralığı" className={`flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg p-1 ${YUZEY}`}>
        {ARALIKLAR.map((g) => (
          <Link
            key={g}
            href={`/admin?gun=${g}`}
            aria-current={g === aralik ? "page" : undefined}
            className={`${ODAK} flex min-h-11 items-center rounded-md px-4 text-sm whitespace-nowrap ${SOLUK} hover:text-[#1a2430] aria-[current=page]:bg-white aria-[current=page]:font-medium aria-[current=page]:text-[#1a2430] aria-[current=page]:shadow-[0_1px_2px_rgba(26,36,48,0.08)] dark:hover:text-[#e6eaee] dark:aria-[current=page]:bg-[#2a333d] dark:aria-[current=page]:text-[#e6eaee]`}
          >
            Son {g} gün
          </Link>
        ))}
      </nav>

      {veri.durum === "anahtar-yok" && (
        <Uyari baslik="Sunucu anahtarı yok">
          Panel verisi yalnızca sunucu tarafında, servis rolüyle okunur. <code>.env.local</code> dosyasına{" "}
          <code>SUPABASE_SERVICE_ROLE_KEY</code> ekleyin (Supabase → Project Settings → API Keys → secret). Anahtar asla
          commit edilmez.
        </Uyari>
      )}
      {veri.durum === "hata" && (
        <Uyari baslik="Veri okunamadı">
          {veri.mesaj}. Huni fonksiyonları (migration <code>20261208090000_ext_huni.sql</code>) veritabanına
          uygulanmamış olabilir.
        </Uyari>
      )}
      {veri.durum === "tamam" && (
        <>
          {veri.ornek && (
            <Uyari baslik="Örnek veri">
              Supabase bağlı değil; sayılar örnektir, gerçek ölçüm değildir.
            </Uyari>
          )}
          <Kpiler toplam={veri.toplam} />
          <section aria-labelledby="huni" className="flex flex-col gap-6">
            <div>
              <h2 id="huni" className={H2}>
                Huni: QR açılışından teklife
              </h2>
              <p className={`mt-1 max-w-prose text-sm ${SOLUK}`}>
                Her adım bir öncekinin içindedir: açılış, aynı oturumda 3D, aynı oturumda teklif.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-x-12 gap-y-8 lg:grid-cols-2">
              <Huni ad="Tüm ürünler" s={veri.toplam} />
              {veri.satirlar.length > 1 && veri.satirlar.map((s) => <Huni key={s.slug} ad={s.ad} s={s} />)}
            </div>
          </section>
          <GunlukAcilis gunluk={veri.gunluk} />
          <Tablo satirlar={veri.satirlar} />
          <p className={`max-w-prose text-xs leading-relaxed ${SOLUK}`}>
            Demo sayfası (<code>/demo/…</code>) açılış göndermez: yayındaki ürünün demosunda 3D ve teklif oturumları
            KPI&apos;larda sayılır, huniye girmez; taslak satış demosu ürünlerinin olayları kaydedilmez. &quot;Tüm ürünler&quot; ürün başına oturumların toplamıdır. Saatler İstanbul saatidir; bugün henüz bitmediği için son gün eksik görünebilir.
          </p>
        </>
      )}
      <LlmMaliyet gun={aralik} />
    </div>
  );
}

const dolarBicim = (v: number) =>
  new Intl.NumberFormat("tr-TR", { style: "currency", currency: "USD", minimumFractionDigits: v > 0 && v < 1 ? 4 : 2, maximumFractionDigits: v > 0 && v < 1 ? 4 : 2 }).format(v);

/** Yapay zekâ maliyeti: chat_logs jeton sütunlarından tahmini dolar (A, migration 20261218090000_core_llm_kullanim). */
async function LlmMaliyet({ gun }: { gun: number }) {
  const v = await llmMaliyetVerisi(gun);
  const kolonlar: [string, (s: MaliyetSatiri) => string][] = [
    ["Cevap", (s) => sayi.format(s.cevap)],
    ["Çağrı", (s) => sayi.format(s.cagri)],
    ["Giriş jetonu", (s) => sayi.format(s.giris)],
    ["Çıkış jetonu", (s) => sayi.format(s.cikis)],
    ["Önbellekten", (s) => sayi.format(s.onbellekOkuma)],
    ["Tahmini", (s) => (s.dolar === null ? "fiyat yok" : dolarBicim(s.dolar))],
  ];
  return (
    <section aria-labelledby="llm-maliyet" className="flex flex-col gap-4">
      <div>
        <h2 id="llm-maliyet" className={H2}>
          Yapay zekâ maliyeti
        </h2>
        <p className={`mt-1 max-w-prose text-sm ${SOLUK}`}>
          Asistanın LLM çağrıları, son {gun} gün. Tahmindir; kesin fatura Anthropic Console → Usage&apos;ta.
        </p>
      </div>
      {v.durum === "anahtar-yok" && <Bos>Sunucu anahtarı yok; maliyet okunamadı.</Bos>}
      {v.durum === "hata" && (
        <Bos>
          Maliyet okunamadı ({v.mesaj}). Migration <code>20261218090000_core_llm_kullanim</code> uygulanmamış olabilir.
        </Bos>
      )}
      {v.durum === "tamam" && v.satirlar.length === 0 && <Bos>Bu aralıkta LLM çağrısı yok.</Bos>}
      {v.durum === "tamam" && v.satirlar.length > 0 && (
        <>
          <dl className={`grid grid-cols-2 gap-x-6 gap-y-4 rounded-xl px-6 py-5 sm:grid-cols-3 ${YUZEY}`}>
            <div>
              <dt className={`text-xs ${SOLUK}`}>Tahmini toplam{v.ornek ? " (örnek)" : ""}</dt>
              <dd className={`mt-1 text-xl font-semibold tabular-nums ${MUREKKEP}`}>{dolarBicim(v.dolar)}</dd>
            </div>
            <div>
              <dt className={`text-xs ${SOLUK}`}>Cevap</dt>
              <dd className={`mt-1 text-xl font-semibold tabular-nums ${MUREKKEP}`}>{sayi.format(v.cevap)}</dd>
            </div>
            <div>
              <dt className={`text-xs ${SOLUK}`}>Cevap başına</dt>
              <dd className={`mt-1 text-xl font-semibold tabular-nums ${MUREKKEP}`}>
                {v.cevapBasina === null ? "–" : dolarBicim(v.cevapBasina)}
              </dd>
            </div>
          </dl>
          <div className="overflow-x-auto" role="region" aria-label="Model başına yapay zekâ kullanımı" tabIndex={0}>
            <table className="w-full text-[15px] tabular-nums">
              <caption className="sr-only">Model başına cevap, çağrı, jeton ve tahmini maliyet</caption>
              <thead>
                <tr className={`border-b text-left text-xs ${CIZGI} ${SOLUK}`}>
                  <th scope="col" className="pr-4 pb-2.5 font-medium">
                    Model
                  </th>
                  {kolonlar.map(([ad]) => (
                    <th key={ad} scope="col" className="px-3 pb-2.5 text-right font-medium whitespace-nowrap last:pr-0">
                      {ad}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className={`divide-y ${AYRAC} ${MUREKKEP}`}>
                {v.satirlar.map((s) => (
                  <tr key={s.model}>
                    <th scope="row" className="py-3 pr-4 text-left font-medium whitespace-nowrap">
                      {s.model}
                    </th>
                    {kolonlar.map(([ad, f]) => (
                      <td key={ad} className="px-3 py-3 text-right whitespace-nowrap last:pr-0">
                        {f(s)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {v.fiyatsizModel && (
            <p className={`text-xs ${SOLUK}`}>Fiyatı tanımsız model toplama girmedi (<code>src/modules/olcum/llm-maliyet.ts</code>).</p>
          )}
        </>
      )}
    </section>
  );
}

function Kpiler({ toplam }: { toplam: Toplam }) {
  const kutular: [string, number][] = [
    ["QR açılışı", toplam.acilis],
    ["3D görüntüleme", toplam.goruntu_3d],
    ["Teklif tıklaması", toplam.teklif],
    ["PDF indirme", toplam.pdf_indirme],
    ["AI sorusu", toplam.soru],
    ["Servise aktarım", toplam.aktarim],
  ];
  return (
    <section aria-label="Özet" className={`rounded-xl px-6 py-6 ${YUZEY}`}>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-7 sm:grid-cols-3 lg:grid-cols-6">
        {kutular.map(([ad, deger]) => (
          <div key={ad} className="flex flex-col-reverse justify-end gap-1.5">
            <dt className={`text-xs leading-tight ${SOLUK}`}>{ad}</dt>
            <dd className={`${BASLIK_YAZISI} text-[2rem] leading-none font-semibold tabular-nums ${MUREKKEP}`}>
              {sayi.format(deger)}
            </dd>
          </div>
        ))}
      </dl>
      <p className={`mt-5 text-xs ${SOLUK}`}>Sayılar oturum sayısıdır.</p>
    </section>
  );
}

// Tek seri, büyüklük: tek renk (panelin vurgu mavisi). Çubuk ≤ 24px, uç yuvarlak, taban düz; değer uçta, metin renginde.
const CUBUK = "bg-[#2b5a86] dark:bg-[#8db4dc]";

function Huni({ ad, s }: { ad: string; s: Toplam }) {
  const adimlar: { ad: string; deger: number; oran: string | null }[] = [
    { ad: "QR açılışı", deger: s.acilis, oran: null },
    { ad: "3D açtı", deger: s.acilis_3d, oran: `açılışın ${yuzde(s.oran3d)}` },
    { ad: "Teklif istedi", deger: s.acilis_3d_teklif, oran: `3D'nin ${yuzde(s.oranTeklif)}` },
  ];
  const tepe = Math.max(s.acilis, 1);
  return (
    <figure>
      <figcaption className={`text-sm font-medium ${MUREKKEP}`}>{ad}</figcaption>
      <ol className="mt-3 flex flex-col gap-2.5">
        {adimlar.map((a) => {
          const etiket = `${a.ad}: ${sayi.format(a.deger)} oturum${a.oran ? ` (${a.oran})` : ""}`;
          return (
            <li key={a.ad} className="grid grid-cols-[6.5rem_1fr] items-center gap-3" title={etiket}>
              <span className={`text-xs ${SOLUK}`}>{a.ad}</span>
              <span className="flex items-center gap-2" role="img" aria-label={etiket}>
                <span
                  className={`h-4 rounded-r-[3px] ${CUBUK}`}
                  style={{ width: a.deger > 0 ? `max(2px, ${(a.deger / tepe) * 75}%)` : 0 }}
                  aria-hidden
                />
                <span className="text-xs whitespace-nowrap tabular-nums" aria-hidden>
                  <span className={`font-medium ${MUREKKEP}`}>{sayi.format(a.deger)}</span>
                  {a.oran && <span className={`ml-2 ${SOLUK}`}>{a.oran}</span>}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </figure>
  );
}

function GunlukAcilis({ gunluk }: { gunluk: { gun: string; acilis: number }[] }) {
  const tepe = Math.max(...gunluk.map((g) => g.acilis), 0);
  const kisa = (gun: string) => new Date(`${gun}T12:00:00Z`).toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
  return (
    <section aria-labelledby="gunluk" className="flex flex-col gap-4">
      <h2 id="gunluk" className={H2}>
        Günlük QR açılışı
      </h2>
      {tepe === 0 ? (
        <Bos>Bu aralıkta açılış yok.</Bos>
      ) : (
        <figure>
          <div className={`relative border-b ${CIZGI}`}>
            <span className={`absolute top-0 left-0 text-xs tabular-nums ${SOLUK}`}>{sayi.format(tepe)}</span>
            <div className="flex h-32 items-end gap-[2px] pt-5">
              {gunluk.map((g) => {
                const etiket = `${kisa(g.gun)}: ${sayi.format(g.acilis)} açılış`;
                return (
                  <div key={g.gun} className="flex h-full flex-1 items-end" title={etiket} aria-label={etiket} role="img">
                    <div
                      className={`w-full max-w-6 rounded-t-[3px] ${CUBUK}`}
                      style={{ height: g.acilis > 0 ? `max(2px, ${(g.acilis / tepe) * 100}%)` : 0 }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
          <figcaption className={`mt-1.5 flex justify-between text-xs ${SOLUK}`}>
            <span>{kisa(gunluk[0].gun)}</span>
            <span>{kisa(gunluk[gunluk.length - 1].gun)}</span>
          </figcaption>
        </figure>
      )}
    </section>
  );
}

function Tablo({ satirlar }: { satirlar: HuniSatiri[] }) {
  const kolonlar: [string, (s: HuniSatiri) => string][] = [
    ["Açılış", (s) => sayi.format(s.acilis)],
    ["3D", (s) => sayi.format(s.goruntu_3d)],
    ["AR", (s) => sayi.format(s.ar)],
    ["Teklif", (s) => sayi.format(s.teklif)],
    ["PDF", (s) => sayi.format(s.pdf_indirme)],
    ["Soru", (s) => sayi.format(s.soru)],
    ["Aktarım", (s) => sayi.format(s.aktarim)],
    ["Açılış→3D", (s) => yuzde(s.oran3d)],
    ["3D→Teklif", (s) => yuzde(s.oranTeklif)],
  ];
  return (
    <section aria-labelledby="tablo" className="flex flex-col gap-4">
      <h2 id="tablo" className={H2}>
        Ürün tablosu
      </h2>
      {satirlar.length === 0 ? (
        <Bos>Bu aralıkta olay yok.</Bos>
      ) : (
        <div className="overflow-x-auto" role="region" aria-label="Ürün tablosu" tabIndex={0}>
          <table className="w-full text-[15px] tabular-nums">
            <caption className="sr-only">Ürün başına oturum sayıları ve dönüşüm oranları</caption>
            <thead>
              <tr className={`border-b text-left text-xs ${CIZGI} ${SOLUK}`}>
                <th scope="col" className="pr-4 pb-2.5 font-medium">
                  Ürün
                </th>
                {kolonlar.map(([ad]) => (
                  <th key={ad} scope="col" className="px-3 pb-2.5 text-right font-medium whitespace-nowrap last:pr-0">
                    {ad}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className={`divide-y ${AYRAC} ${MUREKKEP}`}>
              {satirlar.map((s) => (
                <tr key={s.slug}>
                  <th scope="row" className="py-3 pr-4 text-left font-medium whitespace-nowrap">
                    {s.ad}
                  </th>
                  {kolonlar.map(([ad, f]) => (
                    <td key={ad} className="px-3 py-3 text-right last:pr-0">
                      {f(s)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
