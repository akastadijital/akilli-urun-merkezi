// Sahip: B. Panel "Gelişim" ekranı: ne geliştirildi, ne açık, ne bekliyor, ne karar verildi; sayılar ve migration durumu.
// Kod bilmeyen iki ortak her gün açar. Veri: GitHub (PR'lar, docs/durum.md, docs/kararlar.md) + Supabase (servis rolü).
// Her bölüm kendi "yok" nedenini gösterir; biri düşerse diğerleri çalışır. Uygulama migration uygulamaz, yalnızca gösterir.
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { istekAcikMi, temizle } from "@/modules/gelisim/durum";
import { gelisimVerisi, ortamBilgisi, type Bolum, type GelisimVerisi } from "@/modules/gelisim/veri";
import { BASLIK_YAZISI } from "../_panel/stil";
import { BirlesenListe } from "./BirlesenListe";
import { CiEtiketi, KulvarEtiketi } from "./Etiketler";

export const metadata: Metadata = {
  title: "Panel · Gelişim",
  robots: { index: false, follow: false },
};

const SOLUK = "text-[#5c6b79] dark:text-[#93a1ae]";
const sayi = new Intl.NumberFormat("tr-TR");
const tarihMetni = (iso: string) => {
  const t = Date.parse(iso);
  return Number.isNaN(t)
    ? iso
    : new Date(t).toLocaleDateString("tr-TR", { day: "numeric", month: "short", timeZone: "Europe/Istanbul" });
};

export default function GelisimSayfasi() {
  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 lg:py-8">
      <header>
        <h1 className={`${BASLIK_YAZISI} text-3xl font-semibold tracking-wide text-[#18222c] dark:text-[#e6ebf0]`}>
          Gelişim
        </h1>
        <p className={`mt-1 max-w-prose text-sm ${SOLUK}`}>
          Ne bitti, ne açık, kim neyi bekliyor. GitHub ve veritabanından, sayfa her açıldığında okunur.
        </p>
      </header>
      <Suspense
        fallback={<div className="mt-6 h-96 animate-pulse rounded-md bg-[#eef1f4] dark:bg-[#151d25]" aria-hidden />}
      >
        <GelisimIcerik />
      </Suspense>
    </div>
  );
}

async function GelisimIcerik() {
  await connection(); // her açılışta taze veri ve ortam değişkenleri; ön-render edilmez
  const [veri, ortam] = await Promise.all([gelisimVerisi(), Promise.resolve(ortamBilgisi())]);
  const eksik = veri.migration.durum === "tamam" ? veri.migration.veri.eksik : [];

  return (
    <div className="mt-6 flex flex-col gap-8">
      {/* Eksik migration en üstte: gözden kaçmamalı. */}
      {eksik.length > 0 && <Veritabani migration={veri.migration} />}
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-10">
          <BuSurumde github={veri.github} surum={ortam.surum} />
          <AcikIsler github={veri.github} />
          <BekleyenIstekler github={veri.github} />
        </div>
        <aside
          aria-label="Özet bilgiler"
          className="flex min-w-0 flex-col divide-y divide-[#d3dae1] self-start rounded-md bg-[#eef1f4] px-4 dark:divide-[#2a3540] dark:bg-[#151d25]"
        >
          <Sayilar sayilar={veri.sayilar} />
          <Engeller github={veri.github} />
          <SonKararlar github={veri.github} />
          {eksik.length === 0 && <Veritabani migration={veri.migration} />}
        </aside>
      </div>
    </div>
  );
}

function Kesit({
  id,
  baslik,
  ek,
  children,
  sinif = "",
}: {
  id: string;
  baslik: string;
  ek?: React.ReactNode;
  children: React.ReactNode;
  sinif?: string;
}) {
  return (
    <section aria-labelledby={id} className={sinif}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 id={id} className={`${BASLIK_YAZISI} text-xl font-semibold tracking-wide text-[#18222c] dark:text-[#e6ebf0]`}>
          {baslik}
        </h2>
        {ek && <span className={`text-sm ${SOLUK}`}>{ek}</span>}
      </div>
      {children}
    </section>
  );
}

function Yok({ neden }: { neden: string }) {
  return (
    <p className={`mt-2 border-l-2 border-dashed border-[#b5c0ca] pl-3 text-sm dark:border-[#4a5866] ${SOLUK}`}>
      {neden}
    </p>
  );
}

const Bos = ({ children }: { children: React.ReactNode }) => <p className={`mt-2 text-sm ${SOLUK}`}>{children}</p>;

function BuSurumde({ github, surum }: { github: GelisimVerisi["github"]; surum: string | null }) {
  return (
    <Kesit id="bu-surumde" baslik="Bu sürümde" ek={surum ? `Uygulama sürümü ${surum}` : undefined}>
      {github.durum === "yok" ? (
        <Yok neden={github.neden} />
      ) : github.veri.birlesen.length === 0 ? (
        <Bos>Henüz birleşen iş yok.</Bos>
      ) : (
        <BirlesenListe
          prler={github.veri.birlesen.slice(0, 10).map((p) => ({ ...p, tarihMetni: tarihMetni(p.tarih) }))}
        />
      )}
    </Kesit>
  );
}

function AcikIsler({ github }: { github: GelisimVerisi["github"] }) {
  const acik = github.durum === "tamam" ? github.veri.acik : [];
  return (
    <Kesit id="acik-isler" baslik="Açık işler" ek={github.durum === "tamam" ? `${acik.length} açık` : undefined}>
      {github.durum === "yok" ? (
        <Yok neden={github.neden} />
      ) : acik.length === 0 ? (
        <Bos>Açık iş yok; her şey birleşmiş.</Bos>
      ) : (
        <ul className="mt-3 divide-y divide-[#e3e8ec] border-y border-[#e3e8ec] dark:divide-[#222c36] dark:border-[#222c36]">
          {acik.map((p) => (
            <li key={p.numara} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
              <a
                href={p.url}
                target="_blank"
                rel="noreferrer"
                className="min-w-0 font-medium text-[#18222c] underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2f5d8a] dark:text-[#e6ebf0]"
              >
                {p.baslik}
              </a>
              <span className={`flex shrink-0 flex-wrap items-center gap-2 text-xs ${SOLUK}`}>
                <CiEtiketi ci={p.ci} />
                <KulvarEtiketi kulvar={p.kulvar} />
                <span>#{p.numara}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Kesit>
  );
}

function BekleyenIstekler({ github }: { github: GelisimVerisi["github"] }) {
  const istekler = github.durum === "tamam" ? github.veri.ozet.istekler : null;
  const acik = istekler?.filter(istekAcikMi) ?? [];
  return (
    <Kesit
      id="bekleyen-istekler"
      baslik="Bekleyen istekler"
      ek={istekler ? `${acik.length} açık istek` : undefined}
    >
      {github.durum === "yok" ? (
        <Yok neden={github.neden} />
      ) : istekler === null ? (
        <Yok neden="docs/durum.md'de İstekler bölümü bulunamadı" />
      ) : acik.length === 0 ? (
        <Bos>Bekleyen istek yok.</Bos>
      ) : (
        <ul className="mt-3 flex flex-col gap-4">
          {acik.map((i, n) => (
            <li key={`${i.tarih}-${n}`} className="border-l-[3px] border-[#2f5d8a] pl-3 dark:border-[#7fa7cf]">
              <p className={`${BASLIK_YAZISI} text-sm ${SOLUK}`}>
                <span className="font-semibold text-[#18222c] dark:text-[#e6ebf0]">{temizle(i.yon)}</span>{" "}
                <span className="tabular-nums">{i.tarih}</span>
              </p>
              <p className="mt-1 max-w-prose text-sm leading-relaxed text-[#18222c] dark:text-[#d5dde4]">{temizle(i.istek)}</p>
            </li>
          ))}
        </ul>
      )}
    </Kesit>
  );
}

function Sayilar({ sayilar }: { sayilar: GelisimVerisi["sayilar"] }) {
  const kutular: [string, number][] =
    sayilar.durum === "tamam"
      ? [
          ["Firma", sayilar.veri.firma],
          ["Ürün", sayilar.veri.urun],
          ["Yayındaki kılavuz", sayilar.veri.yayindakiKilavuz],
        ]
      : [];
  return (
    <Kesit id="sayilar" baslik="Sayılar" sinif="py-4">
      {sayilar.durum === "yok" ? (
        <Yok neden={sayilar.neden} />
      ) : (
        <dl className="mt-3 grid grid-cols-3 gap-2">
          {kutular.map(([ad, deger]) => (
            <div key={ad} className="flex flex-col-reverse">
              <dt className={`text-xs leading-tight ${SOLUK}`}>{ad}</dt>
              <dd className={`${BASLIK_YAZISI} text-3xl font-semibold text-[#18222c] tabular-nums dark:text-[#e6ebf0]`}>
                {sayi.format(deger)}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </Kesit>
  );
}

function Engeller({ github }: { github: GelisimVerisi["github"] }) {
  const engeller = github.durum === "tamam" ? github.veri.ozet.engeller : null;
  return (
    <Kesit id="engeller" baslik="Engeller" sinif="py-4">
      {github.durum === "yok" ? (
        <Yok neden={github.neden} />
      ) : engeller === null ? (
        <Yok neden="docs/durum.md'de Engeller bölümü bulunamadı" />
      ) : engeller.length === 0 ? (
        <Bos>Engel yok.</Bos>
      ) : (
        <ul className="mt-2 flex list-disc flex-col gap-2 pl-4 text-sm leading-snug text-[#18222c] marker:text-[#b3261e] dark:text-[#d5dde4]">
          {engeller.map((e, n) => (
            <li key={n}>{e}</li>
          ))}
        </ul>
      )}
    </Kesit>
  );
}

function SonKararlar({ github }: { github: GelisimVerisi["github"] }) {
  const kararlar = github.durum === "tamam" ? github.veri.ozet.kararlar : null;
  return (
    <Kesit id="son-kararlar" baslik="Son kararlar" sinif="py-4">
      {github.durum === "yok" ? (
        <Yok neden={github.neden} />
      ) : kararlar === null ? (
        <Yok neden="docs/kararlar.md'de karar tablosu bulunamadı" />
      ) : kararlar.length === 0 ? (
        <Bos>Kayıtlı karar yok.</Bos>
      ) : (
        <ul className="mt-2 flex flex-col gap-3 text-sm">
          {kararlar.map((k, n) => (
            <li key={n} className="flex flex-col">
              <span className={`${BASLIK_YAZISI} text-xs tabular-nums ${SOLUK}`}>{temizle(k.tarih)}</span>
              <span className="leading-snug text-[#18222c] dark:text-[#d5dde4]">{temizle(k.baslik)}</span>
            </li>
          ))}
        </ul>
      )}
    </Kesit>
  );
}

const sahibi = (ad: string) => (ad.startsWith("core_") ? "A" : ad.startsWith("ext_") ? "B" : null);

function Veritabani({ migration }: { migration: Bolum<{ eksik: string[] }> }) {
  if (migration.durum === "yok")
    return (
      <Kesit id="veritabani" baslik="Veritabanı" sinif="py-4">
        <Yok neden={migration.neden} />
      </Kesit>
    );
  const { eksik } = migration.veri;
  if (eksik.length === 0)
    return (
      <Kesit id="veritabani" baslik="Veritabanı" sinif="py-4">
        <p className="mt-2 flex items-center gap-2 text-sm text-[#18222c] dark:text-[#d5dde4]">
          <span aria-hidden className="size-2.5 rounded-[2px] bg-[#2e7d32]" />
          Depodaki tüm migration&apos;lar veritabanına uygulanmış.
        </p>
      </Kesit>
    );
  return (
    <Kesit
      id="veritabani"
      baslik="Veritabanı"
      sinif="rounded-md border-l-4 border-[#f0b429] bg-[#fff6d9] p-4 text-[#3d2f00] dark:bg-[#2a2208] dark:text-[#f3dc9a]"
    >
      <div role="alert" className="mt-1">
        <p className="font-semibold">{eksik.length} migration veritabanına uygulanmamış</p>
        <p className="mt-1 max-w-prose text-sm">
          Bu uygulama migration uygulamaz. Sahibi Supabase&apos;e uygular: <code>core_*</code> dosyalarını Ortak A,{" "}
          <code>ext_*</code> dosyalarını Ortak B.
        </p>
        <ul className="mt-3 flex flex-col gap-1 text-sm">
          {eksik.map((ad) => {
            const kim = sahibi(ad);
            return (
              <li key={ad} className="flex flex-wrap items-baseline gap-x-2">
                <code className="break-all">{ad}</code>
                <span className="text-xs opacity-80">{kim ? `Ortak ${kim} uygular` : "sahibi belirsiz"}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </Kesit>
  );
}
