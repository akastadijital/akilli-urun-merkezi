// Sahip: A. Bir taş firmasının stoku ve ayarları.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { METIN } from "@/modules/tas/metin";
import { TAZE_GUN } from "@/modules/tas/tazelik";
import { para, sayi, tarihYaz } from "@/modules/tas/teklif";
import { Bos, Uyari, Yok } from "../../_panel/Parcalar";
import { ANA_DUGME, AYRAC, BAGLANTI, CIZGI, H1, H2, SAYFA, SOLUK, VURGU, YER_TUTUCU } from "../../_panel/stil";
import { FirmaFormu } from "../FirmaFormu";
import { DogrulamaFormu } from "../DogrulamaFormu";
import { dogrulamaDegeri } from "../kanit";
import { eskiyenler, tasFirmasi, tasSayimi } from "../veri";

export const metadata: Metadata = { title: "Panel · Taş firması", robots: { index: false, follow: false } };
const DURUM = { draft: "taslak", published: "stokta", archived: "satıldı" } as const;

export default function TasFirmaSayfasi({ params, searchParams }: PageProps<"/admin/tas/[firma]">) {
  return (
    <div className={SAYFA}>
      <Suspense fallback={<div className={`h-48 ${YER_TUTUCU}`} aria-hidden />}>
        <Icerik params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const DONEMLER = [7, 30, 90, 365];

async function Icerik({ params, searchParams }: { params: Promise<{ firma: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const s = await tasFirmasi((await params).firma);
  if (!s.tamam) return <Yok neden={s.neden} />;
  if (!s.veri) notFound();
  const { stone_slabs: plakalar, ...f } = s.veri;
  const stokta = plakalar.filter((p) => p.status === "published");
  const sirali = [...plakalar].sort((a, b) => Number(a.status === "archived") - Number(b.status === "archived"));
  const istenen = Number((await searchParams).gun);
  const gun = DONEMLER.includes(istenen) ? istenen : 30;
  const sayim = await tasSayimi(f.id, gun);
  const adlar = new Map(plakalar.map((p) => [p.code, `${p.name_tr} · ${p.lot}`]));
  const eski = eskiyenler(plakalar);
  const tarih = (t: string | null | undefined) => (t ? tarihYaz(t) : "tarihi bilinmiyor");
  const bag = `rounded-[2px] text-sm underline-offset-4 hover:underline ${VURGU}`;
  return (
    <>
      <p className="text-sm">
        <Link href="/admin/tas" className={BAGLANTI}>
          ← Taş showroom
        </Link>
      </p>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
        <h1 className={H1}>{f.name}</h1>
        <Link href={`/admin/tas/${f.slug}/yeni`} className={`${ANA_DUGME} inline-flex items-center`}>
          Yeni plaka
        </Link>
      </div>
      <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
        {f.published && (
          <a href={`/tas/${f.slug}`} className={bag}>
            Showroom&apos;u aç
          </a>
        )}
        {f.published && stokta.length > 0 && (
          <Link href={`/admin/tas/${f.slug}/etiketler`} className={bag}>
            QR etiketlerini yazdır
          </Link>
        )}
      </p>
      {!f.published && (
        <div className="mt-4 max-w-3xl">
          <Uyari baslik="Showroom kapalı">Plakaların sayfası açılmaz. Hazır olunca aşağıdaki ayarlardan yayına alın.</Uyari>
        </div>
      )}
      {eski.length > 0 && (
        <section aria-labelledby="eskiyen">
          <h2 id="eskiyen" className={`${H2} mt-8`}>
            Doğrulama bekleyen plakalar ({eski.length})
          </h2>
          <p className={`mt-1 max-w-prose text-sm ${SOLUK}`}>
            {TAZE_GUN} günden eski ya da tarihi bilinmeyen stok sayısı ve fiyat alıcıya gösterilmez; yerine &quot;sorun&quot; yazar. İhracatçıya sorun, değişmediyse işaretleyin; değiştiyse plakayı düzenleyin.
          </p>
          <DogrulamaFormu
            // Doğrulananlar listeden çıkınca işaretler sıfırlanır.
            key={eski.map((x) => x.plaka.code).join()}
            firma={f.slug}
            satirlar={eski.map(({ plaka: p, stok, fiyat }) => ({
              deger: dogrulamaDegeri(p),
              ad: adlar.get(p.code)!,
              bilgi: `${METIN.tr.plakaAdet(p.stock)} · ${p.m2_cents === null ? "fiyat sorulur" : `${para(p.m2_cents, f.currency, "tr")}/m²`}`,
              eski: [stok && `Stok: ${tarih(p.stock_verified_on)}`, fiyat && `Fiyat: ${tarih(p.price_verified_on)}`].filter(Boolean).join(" · "),
            }))}
          />
        </section>
      )}
      <h2 className={`${H2} mt-8`}>Plakalar</h2>
      {plakalar.length === 0 ? (
        <Bos>Henüz plaka yok. &quot;Yeni plaka&quot; ile ilkini ekleyin: fotoğraf, ölçü, lot ve stok yeter.</Bos>
      ) : (
        <ul className={`mt-3 divide-y border-y ${AYRAC} ${CIZGI}`}>
          {sirali.map((p) => (
            <li key={p.code} className="flex items-center gap-4 py-3">
              {p.photo_small_url ? (
                // eslint-disable-next-line @next/next/no-img-element -- hazır küçük WebP
                <img src={p.photo_small_url} alt="" loading="lazy" className="h-14 w-20 shrink-0 object-cover" />
              ) : (
                <span className={`grid h-14 w-20 shrink-0 place-items-center border text-xs ${CIZGI} ${SOLUK}`}>foto yok</span>
              )}
              <div className="min-w-0 flex-1">
                <Link href={`/admin/tas/${f.slug}/${p.code}`} className={`text-[15px] font-medium break-words ${BAGLANTI}`}>
                  {p.name_tr} · {p.lot}
                </Link>
                <p className={`text-sm ${SOLUK}`}>
                  {METIN.tr.tur[p.kind]} · {sayi(p.width_cm, "tr")} × {sayi(p.height_cm, "tr")} cm · {METIN.tr.plakaAdet(p.stock)} ·{" "}
                  {p.m2_cents === null ? "fiyat sorulur" : `${para(p.m2_cents, f.currency, "tr")}/m²`}
                </p>
              </div>
              <span className={`shrink-0 text-sm ${SOLUK}`}>{DURUM[p.status]}</span>
            </li>
          ))}
        </ul>
      )}
      <section aria-labelledby="sayim">
        <h2 id="sayim" className={`${H2} mt-10`}>
          Sayım: son {gun} gün
        </h2>
        <p className={`mt-1 max-w-prose text-sm ${SOLUK}`}>Düğmeye dokunma sayılır; mesajın gönderilip gönderilmediği bilinmez. Kayıtlar 13 ay tutulur.</p>
        <nav aria-label="Dönem" className="mt-1 flex flex-wrap gap-x-4">
          {DONEMLER.map((g) => (
            <Link key={g} href={`/admin/tas/${f.slug}?gun=${g}#sayim`} aria-current={g === gun ? "true" : undefined} className={`inline-flex min-h-11 items-center ${bag} ${g === gun ? "font-semibold underline" : ""}`}>
              {g} gün
            </Link>
          ))}
        </nav>
        {!sayim.tamam ? (
          <Yok neden={sayim.neden} />
        ) : (
          <div className="relative overflow-x-auto" role="region" aria-label="Sayım tablosu" tabIndex={0}>
            <table className="w-full max-w-4xl min-w-[40rem] text-left text-[15px]">
              <thead className={`border-b text-xs ${CIZGI} ${SOLUK}`}>
                <tr>
                  {["Plaka", "Sayfa açılışı", "Ziyaret", "Teklif özeti açılışı", "WhatsApp dokunuşu", "E-posta dokunuşu"].map((b, i) => (
                    <th key={b} scope="col" className={`py-2 pr-4 font-medium ${i ? "text-right" : ""}`}>
                      {b}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className={`divide-y ${AYRAC}`}>
                {sayim.veri.map((x) => (
                  <tr key={x.code ?? ""} className={x.code ? "" : "font-semibold"}>
                    <th scope="row" className="py-2 pr-4 font-[inherit]">
                      {x.code ? (adlar.get(x.code) ?? x.code) : "Bütün plakalar"}
                    </th>
                    {[x.open, x.ziyaret, x.summary, x.whatsapp, x.email].map((n, i) => (
                      <td key={i} className="py-2 pr-4 text-right tabular-nums">
                        {n}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <h2 className={`${H2} mt-10`}>Firma ayarları</h2>
      <FirmaFormu firma={f} />
    </>
  );
}
