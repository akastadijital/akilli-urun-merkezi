// Sahip: A. Bir taş firmasının stoku ve ayarları.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { METIN } from "@/modules/tas/metin";
import { para, sayi } from "@/modules/tas/teklif";
import { Bos, Uyari, Yok } from "../../_panel/Parcalar";
import { ANA_DUGME, AYRAC, BAGLANTI, CIZGI, H1, H2, SAYFA, SOLUK, VURGU, YER_TUTUCU } from "../../_panel/stil";
import { FirmaFormu } from "../FirmaFormu";
import { tasFirmasi } from "../veri";

export const metadata: Metadata = { title: "Panel · Taş firması", robots: { index: false, follow: false } };
const DURUM = { draft: "taslak", published: "stokta", archived: "satıldı" } as const;

export default function TasFirmaSayfasi({ params }: PageProps<"/admin/tas/[firma]">) {
  return (
    <div className={SAYFA}>
      <Suspense fallback={<div className={`h-48 ${YER_TUTUCU}`} aria-hidden />}>
        <Icerik params={params} />
      </Suspense>
    </div>
  );
}

async function Icerik({ params }: { params: Promise<{ firma: string }> }) {
  await connection();
  const s = await tasFirmasi((await params).firma);
  if (!s.tamam) return <Yok neden={s.neden} />;
  if (!s.veri) notFound();
  const { stone_slabs: plakalar, ...f } = s.veri;
  const stokta = plakalar.filter((p) => p.status === "published");
  const sirali = [...plakalar].sort((a, b) => Number(a.status === "archived") - Number(b.status === "archived"));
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
      <h2 className={`${H2} mt-10`}>Firma ayarları</h2>
      <FirmaFormu firma={f} />
    </>
  );
}
