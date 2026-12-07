// Sahip: B. İç panel "Ölçüm" ekranı: ölçüm hunisi (taslak). Üst çubuk/gezinme ve <main> admin/layout.tsx'te. Basic Auth ile korunur (src/proxy.ts); parola yoksa 404.
// Veri yalnızca sayıdır (oturum sayısı); kişisel veri yok. Grafikler tek renk (büyüklük), tablo görünümü her zaman var.
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ARALIKLAR, huniVerisi, type Aralik, type HuniSatiri, type Toplam } from "@/modules/olcum/huni";

export const metadata: Metadata = {
  title: "Panel · Ölçüm hunisi",
  robots: { index: false, follow: false },
};

export default function AdminPage(props: PageProps<"/admin">) {
  return (
    <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Ölçüm</h1>
        <p className="text-sm text-neutral-500">QR açılışından teklife huni, son 7/30/90 gün.</p>
        <Link href="/admin/rapor" className="text-sm underline">
          Firma raporu (aylık / pilot)
        </Link>
      </header>
      <Suspense fallback={<div className="mt-6 h-64 animate-pulse rounded-lg bg-neutral-100 dark:bg-neutral-900" />}>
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
    <div className="mt-4 flex flex-col gap-8">
      <nav aria-label="Tarih aralığı" className="flex gap-2">
        {ARALIKLAR.map((g) => (
          <Link
            key={g}
            href={`/admin?gun=${g}`}
            aria-current={g === aralik ? "page" : undefined}
            className="flex min-h-11 items-center rounded-full border border-neutral-300 px-4 text-sm aria-[current=page]:border-neutral-900 aria-[current=page]:bg-neutral-900 aria-[current=page]:text-white dark:border-neutral-700 dark:aria-[current=page]:border-neutral-100 dark:aria-[current=page]:bg-neutral-100 dark:aria-[current=page]:text-neutral-900"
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
          <section aria-labelledby="huni" className="flex flex-col gap-4">
            <div>
              <h2 id="huni" className="text-lg font-semibold">
                Huni: QR açılışından teklife
              </h2>
              <p className="mt-1 text-sm text-neutral-500">
                Oturum sayısı. Her adım bir öncekinin içindedir: açılış → aynı oturumda 3D → aynı oturumda teklif.
              </p>
            </div>
            <Huni ad="Tüm ürünler" s={veri.toplam} />
            {veri.satirlar.length > 1 && veri.satirlar.map((s) => <Huni key={s.slug} ad={s.ad} s={s} />)}
          </section>
          <GunlukAcilis gunluk={veri.gunluk} />
          <Tablo satirlar={veri.satirlar} />
          <p className="text-xs text-neutral-500">
            Demo sayfası (<code>/demo/…</code>) açılış göndermez: oradaki 3D ve teklif oturumları KPI&apos;larda sayılır,
            huniye girmez. &quot;Tüm ürünler&quot; ürün başına oturumların toplamıdır. Saatler İstanbul saatidir; bugün henüz bitmediği için son gün eksik görünebilir.
          </p>
        </>
      )}
    </div>
  );
}

function Uyari({ baslik, children }: { baslik: string; children: React.ReactNode }) {
  return (
    <div role="status" className="rounded-lg border border-neutral-300 p-4 text-sm dark:border-neutral-700">
      <p className="font-medium">{baslik}</p>
      <p className="mt-1 text-neutral-600 dark:text-neutral-400">{children}</p>
    </div>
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
    <section aria-label="Özet" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {kutular.map(([ad, deger]) => (
        <div key={ad} className="rounded-lg border border-neutral-200 p-3 dark:border-neutral-800">
          <p className="text-xs text-neutral-500">{ad}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{sayi.format(deger)}</p>
          <p className="text-xs text-neutral-500">oturum</p>
        </div>
      ))}
    </section>
  );
}

// Tek seri, büyüklük: tek renk (mavi). Çubuk ≤ 24px, uç 4px yuvarlak, taban düz; değer uçta, renk değil metin rengi.
const CUBUK = "bg-[#257de0] dark:bg-[#338ced]";

function Huni({ ad, s }: { ad: string; s: Toplam }) {
  const adimlar: { ad: string; deger: number; oran: string | null }[] = [
    { ad: "QR açılışı", deger: s.acilis, oran: null },
    { ad: "3D açtı", deger: s.acilis_3d, oran: `açılışın ${yuzde(s.oran3d)}` },
    { ad: "Teklif istedi", deger: s.acilis_3d_teklif, oran: `3D'nin ${yuzde(s.oranTeklif)}` },
  ];
  const tepe = Math.max(s.acilis, 1);
  return (
    <figure className="rounded-lg border border-neutral-200 p-4 dark:border-neutral-800">
      <figcaption className="text-sm font-medium">{ad}</figcaption>
      <ol className="mt-3 flex flex-col gap-2">
        {adimlar.map((a) => {
          const etiket = `${a.ad}: ${sayi.format(a.deger)} oturum${a.oran ? ` (${a.oran})` : ""}`;
          return (
            <li key={a.ad} className="grid grid-cols-[6.5rem_1fr] items-center gap-3" title={etiket}>
              <span className="text-xs text-neutral-600 dark:text-neutral-400">{a.ad}</span>
              <span className="flex items-center gap-2" aria-label={etiket}>
                <span
                  className={`h-5 rounded-r ${CUBUK}`}
                  style={{ width: a.deger > 0 ? `max(2px, ${(a.deger / tepe) * 75}%)` : 0 }}
                  aria-hidden
                />
                <span className="text-xs whitespace-nowrap tabular-nums" aria-hidden>
                  <span className="font-medium">{sayi.format(a.deger)}</span>
                  {a.oran && <span className="text-neutral-500"> · {a.oran}</span>}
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
    <section aria-labelledby="gunluk" className="flex flex-col gap-3">
      <h2 id="gunluk" className="text-lg font-semibold">
        Günlük QR açılışı
      </h2>
      {tepe === 0 ? (
        <p className="text-sm text-neutral-500">Bu aralıkta açılış yok.</p>
      ) : (
        <figure>
          <div className="relative border-b border-neutral-200 dark:border-neutral-800">
            <span className="absolute top-0 left-0 text-xs text-neutral-500 tabular-nums">{sayi.format(tepe)}</span>
            <div className="flex h-32 items-end gap-[2px] pt-5">
              {gunluk.map((g) => {
                const etiket = `${kisa(g.gun)}: ${sayi.format(g.acilis)} açılış`;
                return (
                  <div key={g.gun} className="flex h-full flex-1 items-end" title={etiket} aria-label={etiket} role="img">
                    <div
                      className={`w-full max-w-6 rounded-t ${CUBUK}`}
                      style={{ height: g.acilis > 0 ? `max(2px, ${(g.acilis / tepe) * 100}%)` : 0 }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
          <figcaption className="mt-1 flex justify-between text-xs text-neutral-500">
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
    <section aria-labelledby="tablo" className="flex flex-col gap-3">
      <h2 id="tablo" className="text-lg font-semibold">
        Ürün tablosu
      </h2>
      {satirlar.length === 0 ? (
        <p className="text-sm text-neutral-500">Bu aralıkta olay yok.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <caption className="sr-only">Ürün başına oturum sayıları ve dönüşüm oranları</caption>
            <thead>
              <tr className="border-b border-neutral-200 text-left text-xs text-neutral-500 dark:border-neutral-800">
                <th scope="col" className="py-2 pr-3 font-normal">
                  Ürün
                </th>
                {kolonlar.map(([ad]) => (
                  <th key={ad} scope="col" className="px-2 py-2 text-right font-normal whitespace-nowrap">
                    {ad}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {satirlar.map((s) => (
                <tr key={s.slug} className="border-b border-neutral-100 dark:border-neutral-900">
                  <th scope="row" className="py-2 pr-3 text-left font-medium whitespace-nowrap">
                    {s.ad}
                  </th>
                  {kolonlar.map(([ad, f]) => (
                    <td key={ad} className="px-2 py-2 text-right">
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
