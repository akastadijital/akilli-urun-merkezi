// Sahip: B. Panel "Gelişim" ekranı: ne geliştirildi, ne açık, ne bekliyor, ne karar verildi; sayılar ve migration durumu.
// Kod bilmeyen iki ortak her gün açar. Veri: GitHub (PR'lar, docs/durum.md, docs/kararlar.md) + Supabase (servis rolü).
// Her bölüm kendi "yok" nedenini gösterir; biri düşerse diğerleri çalışır. Uygulama migration uygulamaz, yalnızca gösterir.
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { istekAcikMi, temizle } from "@/modules/gelisim/durum";
import { gelisimVerisi, type Bolum, type GelisimVerisi } from "@/modules/gelisim/veri";
import { Bos, Kisalt, Uyari, Yok } from "../_panel/Parcalar";
import { ACIKLAMA, AYRAC, BAGLANTI, BASLIK_YAZISI, H1, H2, MUREKKEP, SAYFA, SOLUK, YER_TUTUCU, YUZEY } from "../_panel/stil";
import { BirlesenListe } from "./BirlesenListe";
import { CiEtiketi, KulvarEtiketi } from "./Etiketler";

export const metadata: Metadata = {
  title: "Panel · Gelişim",
  robots: { index: false, follow: false },
};

const sayi = new Intl.NumberFormat("tr-TR");
const tarihMetni = (iso: string) => {
  const t = Date.parse(iso);
  return Number.isNaN(t)
    ? iso
    : new Date(t).toLocaleDateString("tr-TR", { day: "numeric", month: "short", timeZone: "Europe/Istanbul" });
};

export default function GelisimSayfasi() {
  return (
    <div className={SAYFA}>
      <header>
        <h1 className={H1}>Gelişim</h1>
        <p className={ACIKLAMA}>Ne bitti, ne açık, kim neyi bekliyor. Sayfa her açıldığında GitHub ve veritabanından okunur.</p>
      </header>
      <Suspense fallback={<div className={`mt-10 h-96 ${YER_TUTUCU}`} aria-hidden />}>
        <GelisimIcerik />
      </Suspense>
    </div>
  );
}

async function GelisimIcerik() {
  await connection(); // her açılışta taze veri ve ortam değişkenleri; ön-render edilmez
  const veri = await gelisimVerisi();
  const eksik = veri.migration.durum === "tamam" ? veri.migration.veri.eksik : [];

  return (
    <div className="mt-10 flex flex-col gap-12">
      {/* Eksik migration en üstte: gözden kaçmamalı. */}
      {eksik.length > 0 && <Veritabani migration={veri.migration} />}
      <div className="grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-16">
        <div className="flex min-w-0 flex-col gap-12">
          <BuSurumde github={veri.github} />
          <AcikIsler github={veri.github} />
          <BekleyenIstekler github={veri.github} />
        </div>
        <aside aria-label="Özet bilgiler" className={`flex min-w-0 flex-col gap-9 self-start rounded-xl px-6 py-7 ${YUZEY}`}>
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
}: {
  id: string;
  baslik: string;
  ek?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 id={id} className={H2}>
          {baslik}
        </h2>
        {ek && <span className={`text-sm ${SOLUK}`}>{ek}</span>}
      </div>
      {children}
    </section>
  );
}

function BuSurumde({ github }: { github: GelisimVerisi["github"] }) {
  return (
    <Kesit id="bu-surumde" baslik="Bu sürümde">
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
        <ul className={`mt-3 divide-y ${AYRAC}`}>
          {acik.map((p) => (
            <li key={p.numara} className="flex flex-col gap-1.5 py-3.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
              <a href={p.url} target="_blank" rel="noreferrer" className={`${BAGLANTI} min-w-0 text-[15px] leading-snug`}>
                {p.baslik}
              </a>
              <span className={`flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs ${SOLUK}`}>
                <CiEtiketi ci={p.ci} />
                <KulvarEtiketi kulvar={p.kulvar} />
                <span className="tabular-nums">#{p.numara}</span>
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
    <Kesit id="bekleyen-istekler" baslik="Bekleyen istekler" ek={istekler ? `${acik.length} açık istek` : undefined}>
      {github.durum === "yok" ? (
        <Yok neden={github.neden} />
      ) : istekler === null ? (
        <Yok neden="docs/durum.md'de İstekler bölümü bulunamadı" />
      ) : acik.length === 0 ? (
        <Bos>Bekleyen istek yok.</Bos>
      ) : (
        <ul className={`mt-3 divide-y ${AYRAC}`}>
          {acik.map((i, n) => (
            <li key={`${i.tarih}-${n}`} className="py-3.5">
              <p className={`flex flex-wrap items-baseline gap-x-3 text-sm ${SOLUK}`}>
                <span className={`font-medium ${MUREKKEP}`}>{temizle(i.yon)}</span>
                <span className={`${BASLIK_YAZISI} tabular-nums`}>{i.tarih}</span>
              </p>
              <Kisalt
                metin={temizle(i.istek)}
                sinir={210}
                sinif={`mt-1 max-w-prose text-[15px] leading-relaxed ${MUREKKEP}`}
              />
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
    <Kesit id="sayilar" baslik="Sayılar">
      {sayilar.durum === "yok" ? (
        <Yok neden={sayilar.neden} />
      ) : (
        <dl className="mt-4 grid grid-cols-3 gap-3">
          {kutular.map(([ad, deger]) => (
            <div key={ad} className="flex flex-col-reverse justify-end gap-1.5">
              <dt className={`text-xs leading-tight ${SOLUK}`}>{ad}</dt>
              <dd className={`${BASLIK_YAZISI} text-[2rem] leading-none font-semibold tabular-nums ${MUREKKEP}`}>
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
    <Kesit id="engeller" baslik="Engeller">
      {github.durum === "yok" ? (
        <Yok neden={github.neden} />
      ) : engeller === null ? (
        <Yok neden="docs/durum.md'de Engeller bölümü bulunamadı" />
      ) : engeller.length === 0 ? (
        <Bos>Engel yok.</Bos>
      ) : (
        <ul className={`mt-3 flex flex-col gap-3 text-sm leading-relaxed ${MUREKKEP}`}>
          {engeller.map((e, n) => (
            <li key={n}>
              <Kisalt metin={e} sinir={120} />
            </li>
          ))}
        </ul>
      )}
    </Kesit>
  );
}

function SonKararlar({ github }: { github: GelisimVerisi["github"] }) {
  const kararlar = github.durum === "tamam" ? github.veri.ozet.kararlar : null;
  return (
    <Kesit id="son-kararlar" baslik="Son kararlar">
      {github.durum === "yok" ? (
        <Yok neden={github.neden} />
      ) : kararlar === null ? (
        <Yok neden="docs/kararlar.md'de karar tablosu bulunamadı" />
      ) : kararlar.length === 0 ? (
        <Bos>Kayıtlı karar yok.</Bos>
      ) : (
        <ul className="mt-3 flex flex-col gap-3.5 text-sm">
          {kararlar.map((k, n) => (
            <li key={n} className="flex flex-col gap-0.5">
              <span className={`${BASLIK_YAZISI} text-xs tabular-nums ${SOLUK}`}>{temizle(k.tarih)}</span>
              <span className={`leading-snug ${MUREKKEP}`}>{temizle(k.baslik)}</span>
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
      <Kesit id="veritabani" baslik="Veritabanı">
        <Yok neden={migration.neden} />
      </Kesit>
    );
  const { eksik } = migration.veri;
  if (eksik.length === 0)
    return (
      <Kesit id="veritabani" baslik="Veritabanı">
        <p className={`mt-3 flex items-baseline gap-2 text-sm ${MUREKKEP}`}>
          <span aria-hidden className="size-1.5 shrink-0 -translate-y-px rounded-full bg-[#2e7d32] dark:bg-[#6fbf73]" />
          Depodaki tüm migration&apos;lar veritabanına uygulanmış.
        </p>
      </Kesit>
    );
  return (
    <Kesit id="veritabani" baslik="Veritabanı">
      <div className="mt-3">
        <Uyari rol="alert" baslik={`${eksik.length} migration veritabanına uygulanmamış`}>
          <p>
            Bu uygulama migration uygulamaz. Sahibi Supabase&apos;e uygular: <code>core_*</code> dosyalarını Ortak A,{" "}
            <code>ext_*</code> dosyalarını Ortak B.
          </p>
          <ul className="mt-3 flex flex-col gap-1.5">
            {eksik.map((ad) => {
              const kim = sahibi(ad);
              return (
                <li key={ad} className="flex flex-wrap items-baseline gap-x-3">
                  <code className="text-[13px] break-all">{ad}</code>
                  <span className="text-xs">{kim ? `Ortak ${kim} uygular` : "sahibi belirsiz"}</span>
                </li>
              );
            })}
          </ul>
        </Uyari>
      </div>
    </Kesit>
  );
}
