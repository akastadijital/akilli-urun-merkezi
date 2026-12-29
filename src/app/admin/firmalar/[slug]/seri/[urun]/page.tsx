// Sahip: A. Panel "Seri numaraları": hangi makineyle hangi kılavuz revizyonu verildi; yeni revizyonu almayan makineler.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { dilAdi, sayfaDiliMi } from "@/lib/i18n";
import { bugunTr } from "@/lib/tarih";
import { eksikListesi } from "@/modules/seri/seri";
import { urunSerileri } from "@/modules/seri/veri";
import { Yok } from "../../../../_panel/Parcalar";
import { ACIKLAMA, BAGLANTI, H1, H2, ODAK, SAYFA, SOLUK, VURGU, YER_TUTUCU, YUZEY } from "../../../../_panel/stil";
import { MakineListesi, SeriFormu } from "./Formlar";

export const metadata: Metadata = { title: "Panel · Seri numaraları", robots: { index: false, follow: false } };

type Params = Promise<{ slug: string; urun: string }>;

export default function SeriSayfasi({ params }: { params: Params }) {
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
  const s = await urunSerileri(slug, urun);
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
        <h1 className={`mt-6 ${H1}`}>Seri numaraları</h1>
        <Yok neden={s.neden} />
      </>
    );
  const v = s.veri;
  const ad = (dil: string) => (sayfaDiliMi(dil) ? dilAdi(dil, "tr") : dil.toUpperCase());
  const kilavuzlar = v.kilavuzlar.map((k) => ({ id: k.id, ad: `${ad(k.dil)} · ${k.revizyon}${k.yayinda ? "" : " (önceki revizyon)"}` }));
  const eksik = v.kilavuzlar
    .filter((k) => k.yayinda)
    .map((k) => ({ kilavuz: k.id, ad: `${ad(k.dil)} · ${k.revizyon}`, liste: eksikListesi(v.makineler, k.dil) }))
    .filter((e) => e.liste);
  const eksikMakine = v.makineler.filter((m) => m.eksikDiller.length > 0).length;
  return (
    <>
      {geri}
      <header className="mt-6">
        <h1 className={`${H1} break-words`}>Seri numaraları · {v.urun.ad}</h1>
        <p className={ACIKLAMA}>
          {v.urun.firmaAd} · {v.urun.model}
          {v.urun.seriAraligi && ` · seri aralığı ${v.urun.seriAraligi}`}
        </p>
        <p className={ACIKLAMA}>
          Hangi makineyle hangi kılavuz revizyonunun verildiği burada durur. Kılavuz değişince yeni revizyonu almayan makineler listelenir. Bu bilgi ürün
          sayfasında görünmez.
        </p>
      </header>
      {v.kilavuzlar.length === 0 ? (
        <Yok neden="Bu ürünün yayınlanmış kılavuzu yok; teslim kaydı yayından sonra açılır." />
      ) : (
        <>
          <section className={`mt-6 rounded-xl p-6 ${YUZEY}`}>
            <h2 className={H2}>Teslim kaydı ekle</h2>
            <SeriFormu firma={v.urun.firma} urun={v.urun.slug} kilavuzlar={kilavuzlar} bugun={bugunTr()} />
          </section>
          {eksik.length > 0 && (
            <section className={`mt-6 rounded-xl p-6 ${YUZEY}`} data-testid="eksik-revizyon">
              <h2 className={H2}>Güncel revizyonu almayan makineler ({eksikMakine})</h2>
              <p className={`mt-1 max-w-prose text-sm ${SOLUK}`}>
                Yeni revizyonu müşterilere siz iletirsiniz; bu ekran kimseye mesaj göndermez. İletince listeyi kontrol edip kaydedin.
              </p>
              {eksik.map((e) => (
                <details key={e.kilavuz} className="mt-2">
                  <summary className={`flex min-h-11 cursor-pointer items-center text-sm font-medium ${ODAK}`}>{e.ad} iletildi olarak kaydet</summary>
                  <SeriFormu
                    key={e.liste}
                    firma={v.urun.firma}
                    urun={v.urun.slug}
                    kilavuzlar={kilavuzlar.filter((k) => k.id === e.kilavuz)}
                    bugun={bugunTr()}
                    liste={e.liste}
                  />
                </details>
              ))}
            </section>
          )}
          <section className="mt-8">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 className={H2}>Makineler ({v.makineler.length.toLocaleString("tr-TR")})</h2>
              {v.makineler.length > 0 && (
                <a href={`/admin/firmalar/${v.urun.firma}/seri/${v.urun.slug}/csv`} className={`inline-flex min-h-11 items-center rounded-[2px] text-sm underline-offset-4 hover:underline ${VURGU} ${ODAK}`}>
                  Excel için indir (CSV)
                </a>
              )}
            </div>
            <MakineListesi firma={v.urun.firma} urun={v.urun.slug} makineler={v.makineler} />
          </section>
        </>
      )}
    </>
  );
}
