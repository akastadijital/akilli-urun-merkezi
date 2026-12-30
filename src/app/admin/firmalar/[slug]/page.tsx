// Sahip: A. Firmanın iş dosyası: sıradaki işler, ürün tablosu, teslim; ayarlar (servis, alan adı, bayiler, müşteri sayfası) altta kapalı.
// Kurulumu süren firma da burada açılır (src/modules/isler/dosya.ts).
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { SITE_URL } from "@/app/(site)/site";
import { getServiceSupabase } from "@/lib/supabase";
import { firmaBayileri } from "@/modules/bayi/panel";
import { firmaDosyasi, type DosyaUrunu, type FirmaDosyasi } from "@/modules/isler/dosya";
import { teslimdenSonra } from "@/modules/isler/liste";
import type { TeslimMaddesi } from "@/modules/isler/teslim-listesi";
import { acikBaglanti } from "@/modules/musteri/veri";
import type { FirmaDetay } from "@/modules/panel/firma-detay";
import { CapayaGit } from "../../_panel/CapayaGit";
import { IsSatirlari } from "../../_panel/IsSatirlari";
import { Bos, Yok } from "../../_panel/Parcalar";
import { AYRAC, CIP, CIZGI, H1, H2, MUREKKEP, ODAK, SAYFA, SOLUK, VURGU, YER_TUTUCU, YUZEY } from "../../_panel/stil";
import { YeniSurumDugmesi } from "../../kurulum/_bilesen/YeniSurum";
import { AlanAdiFormu } from "./AlanAdiFormu";
import { Bayiler } from "./Bayiler";
import { IletisimFormu } from "./IletisimFormu";
import { MusteriBaglantisi } from "./MusteriBaglantisi";
import { Teslim } from "./Teslim";

export const metadata: Metadata = {
  title: "Panel · Firma",
  robots: { index: false, follow: false },
};

const YESIL = "bg-[#2e7d32] dark:bg-[#6fbf73]";
const SARI = "bg-[#d99a00] dark:bg-[#f0c04a]";
const KIRMIZI = "bg-[#b3261e] dark:bg-[#f2b8b5]";
const GRI = "bg-[#c3cbd3] dark:bg-[#4a5866]";
const NOKTA: Record<DosyaUrunu["durum"], string> = { yayında: YESIL, taslak: SARI, kurulumda: SARI, demo: "bg-[#5b7fa6] dark:bg-[#8fb0d4]", arşiv: GRI };
const UYUM = { tamam: ["tamam", YESIL], uyari: ["gözden geçir", SARI], eksik: ["eksik", KIRMIZI] } as const;
const MADDE: Record<TeslimMaddesi["durum"], [string, string]> = { tamam: ["Tamam", YESIL], bak: ["Gözden geçir", SARI], eksik: ["Eksik", KIRMIZI], "istege-bagli": ["İsteğe bağlı", GRI] };
const LINK = `rounded-[2px] underline-offset-4 hover:underline ${VURGU} ${ODAK}`;

export default function FirmaSayfasi({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <div className={SAYFA}>
      <Suspense fallback={<div className={`h-96 ${YER_TUTUCU}`} aria-hidden />}>
        <Icerik params={params} />
      </Suspense>
    </div>
  );
}

const gun = (iso: string) => new Date(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Istanbul" });
const Isaret = ({ nokta, children }: { nokta: string; children: React.ReactNode }) => (
  <span className={`${CIP} ${SOLUK}`}>
    <span aria-hidden className={`size-1.5 rounded-full ${nokta}`} />
    {children}
  </span>
);

async function Icerik({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug } = await params;
  const sonuc = await firmaDosyasi(slug);
  if (!sonuc) notFound();
  if (sonuc.durum === "yok")
    return (
      <>
        <h1 className={H1}>Firma</h1>
        <Yok neden={sonuc.neden} />
      </>
    );
  const f = sonuc.veri;
  const yayinda = f.urunler.filter((u) => u.durum === "yayında").length;
  // Teslim işi aşağıda kendi bölümünde.
  const isler = f.isler.filter((i) => !i.href.endsWith("#teslim"));
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div className="min-w-0">
          <h1 className={`${H1} break-words`}>{f.ad}</h1>
          <p className={`mt-1 text-sm ${SOLUK}`}>
            /c/{f.slug} · {f.urunler.length} ürün, {yayinda} yayında
            {f.teslim.son && ` · son teslim ${gun(f.teslim.son.zaman)}`}
          </p>
        </div>
        <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <Link href={`/admin/kurulum/${f.slug}`} className={LINK}>
            {f.detay ? "Ürün ekle" : "Kurulumu aç"}
          </Link>
          {yayinda > 0 && (
            <>
              <Link href={`/c/${f.slug}`} className={LINK}>
                Firma sayfasını gör
              </Link>
              <Link href={`/admin/rapor?firma=${f.slug}`} className={LINK}>
                Rapor
              </Link>
            </>
          )}
          <Link href={`/admin/degisiklikler?firma=${f.slug}`} className={LINK}>
            Değişiklik geçmişi
          </Link>
        </p>
      </header>

      <section aria-labelledby="sirada" className="mt-6">
        <h2 id="sirada" className={H2}>
          Sırada
        </h2>
        {isler.length > 0 ? <IsSatirlari isler={isler} firmaGoster={false} /> : <Bos>Bu firmada bekleyen iş yok.</Bos>}
      </section>

      <section aria-labelledby="urunler" className="mt-8">
        <h2 id="urunler" className={H2}>
          Ürünler
        </h2>
        {f.urunler.length === 0 ? <Bos>Henüz ürün eklenmemiş.</Bos> : <Urunler firma={f.slug} urunler={f.urunler} qrVar={!!SITE_URL || !!f.detay?.alanDogrulandi} />}
      </section>

      <TeslimBolumu f={f} />
      {f.detay && <Ayarlar f={f.detay} />}
      <CapayaGit />
    </>
  );
}

function Urunler({ firma, urunler, qrVar }: { firma: string; urunler: DosyaUrunu[]; qrVar: boolean }) {
  const alt = (u: DosyaUrunu, yol: string) => `/admin/firmalar/${firma}/${yol}/${u.slug}`;
  return (
    <ul className={`mt-3 divide-y rounded-xl px-5 ${AYRAC} ${YUZEY}`}>
      {urunler.map((u) => (
        <li key={u.slug} id={u.slug} className="grid min-w-0 gap-x-6 gap-y-2 py-3.5 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_9rem_minmax(0,18rem)]" data-testid="urun">
          <div className="min-w-0">
            <h3 className={`text-[15px] font-medium break-words ${MUREKKEP}`}>
              {u.ad} {u.model}
            </h3>
            <Isaret nokta={NOKTA[u.durum]}>{u.durum === "demo" && u.demoBitis ? `satış demosu · ${u.demoBitis} bitiş` : u.durum}</Isaret>
          </div>
          <ul className="flex min-w-0 flex-wrap content-start gap-1.5" aria-label="Kılavuzlar">
            {u.kilavuzlar.length === 0 ? (
              <li className={`text-xs ${SOLUK}`}>Kılavuz yok</li>
            ) : (
              u.kilavuzlar.map((k) => (
                <li key={`${k.dil}-${k.revizyon}`} className={`rounded-md border px-2 py-0.5 text-xs break-words ${MUREKKEP} ${CIZGI}`}>
                  {k.dil.toUpperCase()} · {k.revizyon} · {k.onayli ? k.durum : "onay bekliyor"}
                </li>
              ))
            )}
          </ul>
          <div className="flex flex-wrap gap-x-4 gap-y-1 lg:flex-col">
            <Isaret nokta={u.uc3d ? YESIL : GRI}>{u.uc3d ? "3D var" : "3D yok"}</Isaret>
            {u.uyum && (
              <Link href={`/admin/uyum?firma=${firma}`} className={`rounded-[2px] hover:underline ${ODAK}`}>
                <Isaret nokta={UYUM[u.uyum][1]}>Uyum: {UYUM[u.uyum][0]}</Isaret>
              </Link>
            )}
          </div>
          <div className="flex min-w-0 flex-wrap content-start gap-x-4 gap-y-1 text-sm">
            {u.durum === "kurulumda" && (
              <Link href={`/admin/kurulum/${firma}?urun=${u.slug}`} className={LINK}>
                Kurulumu sürdür
              </Link>
            )}
            {u.durum === "yayında" && (
              <>
                <Link href={`/p/${u.slug}`} className={LINK}>
                  Ürün sayfası
                </Link>
                {qrVar ? (
                  <a href={`/admin/kurulum/${firma}/qr/${u.slug}`} className={LINK}>
                    QR indir
                  </a>
                ) : (
                  <span className={SOLUK} title="SITE_URL tanımlı değil: telefonda açılacak QR üretilemez">
                    QR: site adresi yok
                  </span>
                )}
              </>
            )}
            {u.yeniSurum && <YeniSurumDugmesi firma={firma} urun={u.slug} etiket={u.kilavuzlar.length > 0 ? "Yeni kılavuz sürümü" : "Kılavuz ekle"} />}
            {u.kilavuzlar.some((k) => k.durum === "yayında") && (
              <Link href={alt(u, "ceviri")} className={LINK}>
                Çeviri
              </Link>
            )}
            {(u.kilavuzlar.length > 0 || u.durum !== "kurulumda") && (
              <Link href={alt(u, "3d")} className={LINK}>
                3D model
              </Link>
            )}
            {u.kilavuzlar.some((k) => k.durum !== "taslak") && (
              <Link href={alt(u, "seri")} className={LINK}>
                Seri numaraları
              </Link>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

function TeslimBolumu({ f }: { f: FirmaDosyasi }) {
  const { liste, son, icerik, tabloVar } = f.teslim;
  const fark = son ? teslimdenSonra(son.icerik, icerik) : [];
  return (
    <section aria-labelledby="teslim" className="mt-8">
      <h2 id="teslim" className={`scroll-mt-4 ${H2}`}>
        Teslim
      </h2>
      <div className={`mt-3 rounded-xl px-5 pt-2 pb-5 ${YUZEY}`}>
        <ul className={`divide-y ${AYRAC}`} aria-label="Teslim listesi">
          {liste.map((m) => (
            <li key={m.ad} className="grid min-w-0 items-baseline gap-x-6 gap-y-0.5 py-2 text-sm sm:grid-cols-[7rem_minmax(0,12rem)_minmax(0,1fr)_auto]">
              <Isaret nokta={MADDE[m.durum][1]}>{MADDE[m.durum][0]}</Isaret>
              <span className={`font-medium ${MUREKKEP}`}>{m.ad}</span>
              <span className={`min-w-0 break-words ${SOLUK}`}>{m.aciklama}</span>
              {m.href && (
                // Aynı sayfadaki bölüm düz bağlantıyla: tarayıcı kapalı Ayarlar'ı kendisi açar.
                <a href={m.href} className={LINK}>
                  {m.duzelt}
                </a>
              )}
            </li>
          ))}
        </ul>
        {son && (
          <p className={`mt-3 text-sm break-words ${MUREKKEP}`}>
            Son teslim: {gun(son.zaman)}.{" "}
            {fark.length === 0 ? "O günden beri değişen bir şey yok." : `Sonra değişen: ${fark.join(", ")}.`}
          </p>
        )}
        {icerik.length > 0 && <Teslim firma={f.slug} son={son && { id: son.id, zaman: son.zaman }} eksikVar={liste.some((m) => m.durum === "eksik")} kayitVar={tabloVar} />}
      </div>
    </section>
  );
}

async function Ayarlar({ f }: { f: FirmaDetay }) {
  const sb = getServiceSupabase();
  const [bayi, musteri] = await Promise.all([sb && firmaBayileri(sb, f.slug), acikBaglanti(f.slug)]);
  return (
    <details className={`group mt-8 rounded-xl px-5 ${YUZEY}`}>
      <summary className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-[2px] ${ODAK}`}>
        <span aria-hidden className={`text-xs transition-transform group-open:rotate-90 ${SOLUK}`}>
          ▶
        </span>
        <span className={H2}>Ayarlar</span>
        <span className={`text-sm ${SOLUK}`}>servis iletişimi, alan adı, bayiler, müşteri sayfası</span>
      </summary>
      <div id="ayarlar" className="grid scroll-mt-16 gap-x-10 pb-5 xl:grid-cols-2">
        <IletisimFormu firma={f.slug} whatsapp={f.whatsapp} eposta={f.eposta} />
        <AlanAdiFormu firma={f.slug} alan={f.alanAdi} dogrulandi={f.alanDogrulandi} siteAlani={SITE_URL ? new URL(SITE_URL).host : null} />
        {bayi && <Bayiler firma={f.slug} kok={f.alanAdi && f.alanDogrulandi ? `https://${f.alanAdi}` : SITE_URL} bayiler={bayi.bayiler} satisEposta={bayi.satisEposta} />}
        {musteri !== "eksik" && <MusteriBaglantisi firma={f.slug} acik={musteri} siteVar={SITE_URL !== null} />}
      </div>
    </details>
  );
}
