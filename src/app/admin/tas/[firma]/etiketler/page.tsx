// Sahip: A. Stoktaki plakaların QR etiketleri: A4'e 8 etiket. Plakaya yapıştırılır, adres hiç değişmez.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { SITE_URL } from "@/app/(site)/site";
import { ortamBilgisi } from "@/modules/gelisim/ortam";
import { qrYol } from "@/modules/qr";
import { plakaYolu } from "@/modules/tas/adres";
import { METIN } from "@/modules/tas/metin";
import { sayi } from "@/modules/tas/teklif";
import { GIRDI } from "../../../kurulum/_bilesen/alanlar";
import { A4Stili, YazdirDugmesi } from "../../../kurulum/_bilesen/YazdirDugmesi";
import { Bos, Uyari, Yok } from "../../../_panel/Parcalar";
import { ACIKLAMA, ANA_DUGME, BAGLANTI, H1, SAYFA, SOLUK, YER_TUTUCU } from "../../../_panel/stil";
import { AZAMI_ETIKET, etiketAdedi, SAYFADA } from "../../etiket";
import { tasFirmasi } from "../../veri";

export const metadata: Metadata = { title: "Panel · Plaka etiketleri", robots: { index: false, follow: false } };

export default function EtiketlerSayfasi({ params, searchParams }: PageProps<"/admin/tas/[firma]/etiketler">) {
  return (
    <div className={`${SAYFA} print:p-0`}>
      <A4Stili />
      <Suspense fallback={<div className={`h-48 ${YER_TUTUCU}`} aria-hidden />}>
        <Icerik params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Icerik({ params, searchParams }: { params: Promise<{ firma: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const { firma } = await params;
  const s = await tasFirmasi(firma);
  if (!s.tamam) return <Yok neden={s.neden} />;
  if (!s.veri) notFound();
  const f = s.veri;
  const plakalar = f.published ? f.stone_slabs.filter((p) => p.status === "published") : [];
  const q = await searchParams;
  const etiketler = plakalar.map((p) => ({ p, adet: etiketAdedi(q, p.code, p.stock) }));
  const toplam = etiketler.reduce((t, x) => t + x.adet, 0);
  const test = ortamBilgisi().ortam !== "CANLI";
  return (
    <>
      <div className="print:hidden">
        <p className="text-sm">
          <Link href={`/admin/tas/${firma}`} className={BAGLANTI}>
            ← {f.name}
          </Link>
        </p>
        <h1 className={`${H1} mt-2`}>Plaka etiketleri</h1>
        <p className={ACIKLAMA}>Her lot için stoktaki plaka sayısı kadar etiket basılır; adedi aşağıdan değiştirebilirsiniz (en çok {AZAMI_ETIKET}). Aynı lotun bütün etiketleri aynı kalıcı QR&apos;ı taşır. A4
          kâğıda {SAYFADA} etiket sığar; su geçirmez etiket kâğıdı kullanın.</p>
        <div className="mt-4 max-w-3xl">
          {!SITE_URL ? (
            <Uyari baslik="Site adresi tanımlı değil">Basılan QR telefonda açılmaz. Kalıcı adres (SITE_URL) tanımlanınca etiketler burada görünür.</Uyari>
          ) : plakalar.length === 0 ? (
            <Bos>Yayında plaka yok.</Bos>
          ) : (
            <>
              <form method="get" className="flex flex-col gap-3">
                <ul className="grid gap-3 sm:grid-cols-2">
                  {etiketler.map(({ p, adet }) => (
                    <li key={p.code}>
                      <label className="flex items-center justify-between gap-3 text-[15px]">
                        <span className="min-w-0 break-words">
                          {p.name_tr} · {p.lot} <span className={`block text-sm ${SOLUK}`}>stok {p.stock}</span>
                        </span>
                        <input type="number" name={`a_${p.code}`} defaultValue={adet} min={0} max={AZAMI_ETIKET} required inputMode="numeric" className={`${GIRDI} max-w-24 shrink-0`} />
                      </label>
                    </li>
                  ))}
                </ul>
                <div>
                  <button type="submit" className={ANA_DUGME}>
                    Etiketleri hazırla
                  </button>
                </div>
              </form>
              <p role="status" className="my-4 text-[15px]">
                {toplam} etiket, {Math.ceil(toplam / SAYFADA)} sayfa.
              </p>
              {toplam > 0 && <YazdirDugmesi etiket="A4 yazdır" />}
            </>
          )}
        </div>
      </div>
      {SITE_URL && (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 print:mt-0 print:grid-cols-2 print:gap-[4mm]">
          {etiketler.flatMap(({ p, adet }) => {
            if (adet === 0) return [];
            const qr = qrYol(`${SITE_URL}${plakaYolu(firma, p.code)}`, 4);
            return Array.from({ length: adet }, (_, i) => (
              <li key={`${p.code}-${i}`} className="flex items-center gap-3 border border-[#1a2430] bg-white p-3 text-[#1a2430] print:h-[62mm] print:break-inside-avoid print:p-[3mm]">
                <svg viewBox={`0 0 ${qr.boyut} ${qr.boyut}`} role="img" aria-label={`${p.lot} QR kodu`} shapeRendering="crispEdges" className="w-36 shrink-0 print:w-[44mm]">
                  {/* Çizim lot başına bir kez gider, öbür etiketler onu gösterir. */}
                  {i === 0 ? <path id={`qr-${p.code}`} d={qr.d} /> : <use href={`#qr-${p.code}`} />}
                </svg>
                <div className="min-w-0">
                  {test && <p className="mb-1 bg-[#b3261e] px-1.5 text-xs font-semibold text-white">TEST — basmayın</p>}
                  <p className="text-xs">{f.name}</p>
                  <p className="text-lg leading-tight font-semibold break-words">{p.name_en ?? p.name_tr}</p>
                  <p className="mt-1 text-xl font-bold break-all">{p.lot}</p>
                  <p className="mt-1 text-xs">
                    {METIN.en.tur[p.kind]}, {METIN.en.yuzey[p.finish]}
                  </p>
                  <p className="text-xs">
                    {sayi(p.width_cm, "en")} × {sayi(p.height_cm, "en")} cm · {sayi(p.thickness_mm, "en")} mm
                  </p>
                </div>
              </li>
            ));
          })}
        </ul>
      )}
    </>
  );
}
