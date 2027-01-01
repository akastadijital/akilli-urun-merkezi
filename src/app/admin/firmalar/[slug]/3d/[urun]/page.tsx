// Sahip: A. Panel "3D model": ürünün GLB'sini yükle/değiştir/kaldır, önizle, modeldeki parçaları listeye ekle.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { urun3d } from "@/modules/panel/model3d";
import { Yok } from "../../../../_panel/Parcalar";
import { ACIKLAMA, BAGLANTI, H1, H2, SAYFA, SOLUK, YER_TUTUCU, YUZEY } from "../../../../_panel/stil";
import { OnayBolumu, Onizleme, ParcaBilgiFormu, ParcaFormu, TanimaFormu, YuklemeFormu } from "./Formlar";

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
  // Taslak model varsa o, yoksa yayındaki gösterilir.
  const gosterilen = v.taslak?.model ? (v.taslak.adres ? { adres: v.taslak.adres, boyut: v.taslak.boyut } : null) : v.model;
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
          <h2 className={H2}>{v.taslak ? "Önizleme: onay bekleyen taslak" : "Önizleme"}</h2>
          <p className="mt-1 text-sm" data-testid="3d-onay-durumu">
            {v.taslak && v.model ? "Ürün sayfası, onay kaydedilene kadar önceki sürümü gösterir. " : ""}
            {v.model &&
              v.ozet !== null &&
              (v.onay ? (
                `Yayındaki sürümü onaylayan: ${v.onay.onaylayan}, ${new Date(v.onay.tarih).toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" })}. ${v.onay.kanit}`
              ) : (
                <strong>Onay kaydı yok: yayındaki 3D model, onay kuralından önce yayınlandı.</strong>
              ))}
          </p>
          {gosterilen ? (
            <>
              <p className={`mt-1 text-sm ${SOLUK}`}>
                {gosterilen.boyut ? `${(gosterilen.boyut / 1048576).toFixed(2)} MB` : ""}
                {!v.taslak && v.model ? ` · ${new Date(v.model.tarih).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" })}` : ""}
              </p>
              <div className="mt-3">
                <Onizleme
                  urun={v.urun.slug}
                  model={{
                    glbUrl: gosterilen.adres,
                    boyut: gosterilen.boyut,
                    parts: v.parcalar.map((p) => ({ tag: p.tag, label: p.label, no: p.sku })),
                    urun: { name: v.urun.ad, model: v.urun.model },
                    iletisim: null,
                  }}
                />
              </div>
            </>
          ) : (
            <p className={`mt-2 text-sm ${SOLUK}`}>{v.taslak?.model ? "Taslak model okunamadı; yeniden yükleyin." : "Bu ürünün 3D modeli yok."}</p>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          {v.dosyaDegismis && (
            <p role="alert" className="text-sm font-semibold">
              Yayındaki 3D dosyası onaylanan dosya değil: depoda değiştirilmiş. Modeli kaldırın, yeniden yükleyip onaylatın.
            </p>
          )}
          {v.ozet === null && <p className="text-sm font-medium">3D değiştirmek için 20270109090000_core_3d_onay migration&apos;ı uygulanmalı.</p>}
          <YuklemeFormu firma={v.urun.firma} urun={v.urun.slug} modelVar={Boolean(v.model)} taslakVar={v.taslak !== null} />
          <OnayBolumu
            firma={v.urun.firma}
            urun={v.urun.slug}
            icerik={
              v.ozet && gosterilen && v.urun.durum !== "archived" && (v.taslak || !v.onay || v.urun.durum === "draft")
                ? { ozet: v.ozet, adres: gosterilen.adres, parcalar: v.parcalar }
                : null
            }
            taslakUrun={v.urun.durum === "draft"}
            taslakVar={v.taslak !== null}
          />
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
            {gosterilen && v.modeldeFazla === null && (
              <p className={`mt-2 text-xs ${SOLUK}`}>Modelin parça adları okunamadı (bu sistemin deposunda değil).</p>
            )}
            <div className="mt-4">
              <ParcaFormu firma={v.urun.firma} urun={v.urun.slug} etiketler={v.modeldeFazla ?? []} />
            </div>
            {v.model && !v.taslak && v.modeldeFazla !== null && v.parcalar.length > 0 && (
              <TanimaFormu key={v.model.adres} firma={v.urun.firma} urun={v.urun.slug} etiketler={v.parcalar.map((p) => p.tag)} hazir={v.tanimaHazir ?? []} />
            )}
          </div>
        </div>
      </section>
    </>
  );
}
