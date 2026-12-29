// Sahip: B. Panel "Firma ayrıntısı": firmanın ürünleri ve kılavuz durumları; servis iletişimi düzenlenebilir (A, IletisimFormu).
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { firmaDetay, type UrunSatiri } from "@/modules/panel/firma-detay";
import { Bos, Yok } from "../../_panel/Parcalar";
import { SITE_URL } from "@/app/(site)/site";
import { AlanAdiFormu } from "./AlanAdiFormu";
import { getServiceSupabase } from "@/lib/supabase";
import { firmaBayileri } from "@/modules/bayi/panel";
import { Bayiler } from "./Bayiler";
import { IletisimFormu } from "./IletisimFormu";
import { MusteriBaglantisi } from "./MusteriBaglantisi";
import { acikBaglanti } from "@/modules/musteri/veri";
import {
  AYRAC,
  BAGLANTI,
  BASLIK_YAZISI,
  CIP,
  CIZGI,
  H1,
  MUREKKEP,
  ODAK,
  SAYFA,
  SOLUK,
  VURGU,
  YER_TUTUCU,
  YUZEY,
} from "../../_panel/stil";

export const metadata: Metadata = {
  title: "Panel · Firma",
  robots: { index: false, follow: false },
};

const NOKTA: Record<UrunSatiri["durum"], string> = {
  yayında: "bg-[#2e7d32] dark:bg-[#6fbf73]",
  taslak: "bg-[#d99a00] dark:bg-[#f0c04a]",
  demo: "bg-[#5b7fa6] dark:bg-[#8fb0d4]",
  arşiv: "bg-[#c3cbd3] dark:bg-[#4a5866]",
};

export default function FirmaSayfasi({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <div className={SAYFA}>
      <Link href="/admin/firmalar" className={`${BAGLANTI} text-sm ${SOLUK}`}>
        ← Tüm firmalar
      </Link>
      <Suspense
        fallback={<div className={`mt-8 h-48 ${YER_TUTUCU}`} aria-hidden />}
      >
        <Icerik params={params} />
      </Suspense>
    </div>
  );
}

async function Icerik({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug } = await params;
  const sonuc = await firmaDetay(slug);
  if (!sonuc) notFound();
  if (sonuc.durum === "yok")
    return (
      <>
        <h1 className={`mt-6 ${H1}`}>Firma</h1>
        <Yok neden={sonuc.neden} />
      </>
    );
  const f = sonuc.veri;
  const sb = getServiceSupabase();
  const [bayi, musteri] = await Promise.all([sb && firmaBayileri(sb, slug), acikBaglanti(slug)]);
  const yayinda = f.urunler.filter((u) => u.durum === "yayında").length;
  return (
    <>
      <header className="mt-6">
        <h1 className={`${H1} break-words`}>{f.ad}</h1>
        <p className={`mt-2 text-[15px] ${SOLUK}`}>
          {f.urunler.length} ürün, {yayinda} yayında
        </p>
        {/* Firma kur sihirbazının ürün ekleme kipi: taslak yoksa "Ürün eklemeye başla", varsa kaldığı yer. */}
        <Link
          href={`/admin/kurulum/${encodeURIComponent(slug)}`}
          className={`mt-3 inline-block rounded-[2px] text-sm underline-offset-4 hover:underline ${VURGU} ${ODAK}`}
        >
          Ürün ekle
        </Link>
        {yayinda > 0 && (
          <a href={`/admin/firmalar/${encodeURIComponent(slug)}/teslim`} className={`mt-3 ml-5 inline-block rounded-[2px] text-sm underline-offset-4 hover:underline ${VURGU} ${ODAK}`}>
            Teslim paketini indir
          </a>
        )}
        <Link href={`/admin/degisiklikler?firma=${encodeURIComponent(slug)}`} className={`mt-3 ml-5 inline-block rounded-[2px] text-sm underline-offset-4 hover:underline ${VURGU} ${ODAK}`}>
          Değişiklik geçmişi
        </Link>
      </header>
      <section className={`mt-6 rounded-xl px-6 pb-6 ${YUZEY}`}>
        <IletisimFormu firma={f.slug} whatsapp={f.whatsapp} eposta={f.eposta} />
        <AlanAdiFormu firma={f.slug} alan={f.alanAdi} dogrulandi={f.alanDogrulandi} siteAlani={SITE_URL ? new URL(SITE_URL).host : null} />
        {bayi && <Bayiler firma={f.slug} kok={f.alanAdi && f.alanDogrulandi ? `https://${f.alanAdi}` : SITE_URL} bayiler={bayi.bayiler} satisEposta={bayi.satisEposta} />}
        {musteri !== "eksik" && <MusteriBaglantisi firma={f.slug} acik={musteri} siteVar={SITE_URL !== null} />}
      </section>
      {f.urunler.length === 0 ? (
        <Bos>Bu firmaya henüz ürün eklenmemiş.</Bos>
      ) : (
        <ul className={`mt-8 divide-y rounded-xl px-6 ${AYRAC} ${YUZEY}`}>
          {f.urunler.map((u) => (
            <li key={u.slug} className="flex min-w-0 flex-col gap-3 py-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2
                    className={`${BASLIK_YAZISI} text-lg leading-snug font-semibold break-words ${MUREKKEP}`}
                  >
                    {u.ad}
                  </h2>
                  {u.model && (
                    <p className={`text-sm break-words ${SOLUK}`}>{u.model}</p>
                  )}
                </div>
                <span className={`${CIP} shrink-0 pt-1.5 ${SOLUK}`}>
                  <span
                    aria-hidden
                    className={`size-1.5 rounded-full ${NOKTA[u.durum]}`}
                  />
                  {u.durum === "demo" && u.demoBitis ? `satış demosu · ${u.demoBitis} bitiş` : u.durum}
                </span>
              </div>
              <ul className="flex flex-wrap gap-2" aria-label="Kılavuzlar">
                {u.kilavuzlar.length === 0 ? (
                  <li className={`text-xs ${SOLUK}`}>Kılavuz yok</li>
                ) : (
                  u.kilavuzlar.map((k) => (
                    <li
                      key={`${k.dil}-${k.revizyon}`}
                      className={`rounded-md border px-2 py-1 text-xs ${MUREKKEP} ${CIZGI}`}
                    >
                      {k.dil.toUpperCase()} · rev {k.revizyon} · {k.durum} ·{" "}
                      {k.onayli ? "onaylı" : "onay bekliyor"}
                    </li>
                  ))
                )}
              </ul>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
                {u.uc3d && <span className={SOLUK}>3D var</span>}
                {u.durum === "yayında" && (
                  <a
                    href={`/admin/kurulum/${encodeURIComponent(slug)}/qr/${encodeURIComponent(u.slug)}`}
                    download={`${u.slug}-qr.png`}
                    className={`rounded-[2px] underline-offset-4 hover:underline ${VURGU} ${ODAK}`}
                  >
                    QR indir
                  </a>
                )}
                <Link
                  href={`/admin/firmalar/${encodeURIComponent(slug)}/3d/${encodeURIComponent(u.slug)}`}
                  className={`rounded-[2px] underline-offset-4 hover:underline ${VURGU} ${ODAK}`}
                >
                  {u.uc3d ? "3D modeli yönet" : "3D model ekle"}
                </Link>
                {u.kilavuzlar.some((k) => k.durum !== "taslak") && (
                  <Link
                    href={`/admin/firmalar/${encodeURIComponent(slug)}/seri/${encodeURIComponent(u.slug)}`}
                    className={`rounded-[2px] underline-offset-4 hover:underline ${VURGU} ${ODAK}`}
                  >
                    Seri numaraları
                  </Link>
                )}
                {u.kilavuzlar.some((k) => k.durum === "yayında") && (
                  <Link
                    href={`/admin/firmalar/${encodeURIComponent(slug)}/ceviri/${encodeURIComponent(u.slug)}`}
                    className={`rounded-[2px] underline-offset-4 hover:underline ${VURGU} ${ODAK}`}
                  >
                    Kılavuzu çevir
                  </Link>
                )}
                {u.durum === "yayında" && (
                  <Link
                    href={`/p/${u.slug}`}
                    className={`rounded-[2px] underline-offset-4 hover:underline ${VURGU} ${ODAK}`}
                  >
                    Ürün sayfasını aç
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
