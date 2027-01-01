// Tek plaka: /tas/<firma>/<plaka>. Plakanın üstündeki QR burayı açar; adres kalıcıdır.
// `?gorunum=` ve `?dizilim=` hazır görünüme bağlantı verir; teklif sorgusu varsa hesap dolu açılır.
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { type Gorunum, PlakaEkrani } from "@/modules/tas/bilesen/PlakaEkrani";
import { TeklifYok } from "@/modules/tas/bilesen/TeklifOzeti";
import { MEKAN_ADLARI } from "@/modules/tas/mekan";
import { dilSec } from "@/modules/tas/metin";
import { firmaOku, plakaOku } from "@/modules/tas/depo";
import { dizilimMi, teklifCoz } from "@/modules/tas/teklif";

type Ozellik = PageProps<"/tas/[firma]/[plaka]">;

export async function generateMetadata({ params }: Ozellik): Promise<Metadata> {
  const { firma, plaka } = await params;
  const f = await plakaOku(firma, plaka);
  const p = f?.plakalar[0];
  return f && p ? { title: `${p.ad.en} ${p.lot} · ${f.ad}`, ...(f.ornek || p.arsiv ? { robots: { index: false } } : {}) } : {};
}

export default function PlakaSayfasi(props: Ozellik) {
  return (
    <main className="flex-1">
      <Suspense fallback={null}>
        <Icerik {...props} />
      </Suspense>
    </main>
  );
}

async function Icerik({ params, searchParams }: Ozellik) {
  const [{ firma, plaka }, q, h] = await Promise.all([params, searchParams, headers()]);
  const f = await plakaOku(firma, plaka);
  const p = f?.plakalar[0];
  if (!f || !p) notFound();
  const { dil, elle } = dilSec(q.dil, h.get("accept-language"));
  if (p.arsiv) return <TeklifYok firma={f} dil={dil} elle={elle} satildi />;
  const stok = await firmaOku(firma);
  const secim = teklifCoz({ ...q, plaka: p.id });
  return (
    <PlakaEkrani
      firma={f}
      plaka={p}
      dil={dil}
      elle={elle}
      secim={secim}
      stoktakiler={stok?.plakalar ?? []}
      gorunum={(MEKAN_ADLARI as readonly unknown[]).includes(q.gorunum) ? (q.gorunum as Gorunum) : "plaka"}
      dizilim={p.kelebek && dizilimMi(q.dizilim) ? q.dizilim : "duz"}
    />
  );
}
