// Sahip: A. Panel "3D model": ürünün GLB'sini yükle/değiştir/kaldır, önizle, modeldeki parçaları listeye ekle.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { urun3d } from "@/modules/panel/model3d";
import { Yok } from "../../../../_panel/Parcalar";
import { ACIKLAMA, BAGLANTI, H1, H2, SAYFA, SOLUK, YER_TUTUCU, YUZEY } from "../../../../_panel/stil";
import { Onizleme, Yalniz3dFormu, ParcaBilgiFormu, ParcaFormu, TanimaFormu, YuklemeFormu } from "./Formlar";

export const metadata: Metadata = { title: "Panel · 3D model", robots: { index: false, follow: false } };

const DURUM: Record<string, string> = { published: "yayında", draft: "taslak", archived: "arşiv" };

type Params = Promise<{ slug: string; urun: string }>;

export default function Model3DSayfasi({ params }: { params: Params }) {
  return (
    <div className={SAYFA}>
      <Suspense fallback={<div className={`mt-8 h-96 ${YER_TUTUCU}`} aria-hidden />}>
        <Icerik params={params} />
      </Suspense>
    </div>
  );
}

async function Icerik({ params }: { params: Params }) {
  await connection();
  const { slug, urun } = await params;
  const s = await urun3d(slug, urun);
  if (!s) notFound();
  const geri = (
    <Link href={`/admin/firmalar/${slug}`} className={`${BAGLANTI} text-sm ${SOLUK}`}>
      ← Firma
    </Link>
  );
  if (s.durum === "yok")
    return (
      <>
        {geri}
        <h1 className={`mt-6 ${H1}`}>3D model</h1>
        <Yok neden={s.neden} />
      </>
    );
  const v = s.veri;
  return (
    <>
      {geri}
      <header className="mt-6">
        <h1 className={`${H1} break-words`}>3D model · {v.urun.ad}</h1>
        <p className={ACIKLAMA}>
          {v.urun.firmaAd} · {v.urun.model} · {DURUM[v.urun.durum] ?? v.urun.durum}
        </p>
      </header>
      <section className={`mt-6 grid gap-6 rounded-xl p-6 lg:grid-cols-2 ${YUZEY}`}>
        <div className="min-w-0">
          <h2 className={H2}>Önizleme</h2>
          {v.model ? (
            <>
              <p className={`mt-1 text-sm ${SOLUK}`}>
                {v.model.boyut ? `${(v.model.boyut / 1048576).toFixed(2)} MB · ` : ""}
                {new Date(v.model.tarih).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" })}
              </p>
              <div className="mt-3">
                <Onizleme
                  urun={v.urun.slug}
                  model={{
                    glbUrl: v.model.adres,
                    boyut: v.model.boyut,
                    parts: v.parcalar.map((p) => ({ tag: p.tag, label: p.label, no: p.sku })),
                    urun: { name: v.urun.ad, model: v.urun.model },
                    iletisim: null,
                  }}
                />
              </div>
            </>
          ) : (
            <p className={`mt-2 text-sm ${SOLUK}`}>Bu ürünün 3D modeli yok.</p>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <YuklemeFormu firma={v.urun.firma} urun={v.urun.slug} modelVar={Boolean(v.model)} />
          {v.model && v.urun.durum === "draft" && <Yalniz3dFormu firma={v.urun.firma} urun={v.urun.slug} />}
          <div>
            <h2 className={H2}>Parçalar ({v.parcalar.length})</h2>
            {v.parcalar.length === 0 ? (
              <p className={`mt-1 text-sm ${SOLUK}`}>Parça listesi boş: modeldeki parçalar dokunulunca seçilmez.</p>
            ) : (
              <>
                {!v.parcaBilgisiVar && (
                  <p className={`mt-1 text-sm ${SOLUK}`}>Parça no ve stok için 20261222090000_core_parca_bilgisi migration&apos;ı uygulanmalı.</p>
                )}
                <div className="mt-2 border-t">
                  {v.parcalar.map((p) => (
                    <ParcaBilgiFormu key={p.tag} firma={v.urun.firma} urun={v.urun.slug} parca={p} />
                  ))}
                </div>
              </>
            )}
            {v.model && v.modeldeFazla === null && (
              <p className={`mt-2 text-xs ${SOLUK}`}>Modelin parça adları okunamadı (bu sistemin deposunda değil).</p>
            )}
            <div className="mt-4">
              <ParcaFormu firma={v.urun.firma} urun={v.urun.slug} etiketler={v.modeldeFazla ?? []} />
            </div>
            {v.model && v.modeldeFazla !== null && v.parcalar.length > 0 && (
              <TanimaFormu key={v.model.adres} firma={v.urun.firma} urun={v.urun.slug} etiketler={v.parcalar.map((p) => p.tag)} hazir={v.tanimaHazir ?? []} />
            )}
          </div>
        </div>
      </section>
    </>
  );
}
