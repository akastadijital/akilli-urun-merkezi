// Tek plaka: /tas/<firma>/<plaka>. Plakanın üstündeki QR burayı açar; adres kalıcıdır.
// `?gorunum=` ve `?dizilim=` hazır görünüme bağlantı verir; teklif sorgusu varsa hesap dolu açılır.
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { type Gorunum, PlakaEkrani } from "@/modules/tas/bilesen/PlakaEkrani";
import { MEKAN_ADLARI } from "@/modules/tas/mekan";
import { dilSec } from "@/modules/tas/metin";
import { firmaBul, plakaBul } from "@/modules/tas/ornek";
import { dizilimMi, teklifCoz } from "@/modules/tas/teklif";

type Ozellik = PageProps<"/tas/[firma]/[plaka]">;

export async function generateMetadata({ params }: Ozellik): Promise<Metadata> {
  const { firma, plaka } = await params;
  const f = firmaBul(firma);
  const p = f && plakaBul(f, plaka);
  return f && p ? { title: `${p.ad.en} ${p.lot} · ${f.ad}`, ...(f.ornek ? { robots: { index: false } } : {}) } : {};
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
  const f = firmaBul(firma);
  const p = f && plakaBul(f, plaka);
  if (!f || !p) notFound();
  const { dil, elle } = dilSec(q.dil, h.get("accept-language"));
  const secim = teklifCoz({ ...q, plaka: p.id });
  return (
    <PlakaEkrani
      firma={{ ...f, plakalar: [p] }} // istemciye bütün stok gitmez
      plaka={p}
      dil={dil}
      elle={elle}
      secim={secim}
      gorunum={(MEKAN_ADLARI as readonly unknown[]).includes(q.gorunum) ? (q.gorunum as Gorunum) : "plaka"}
      dizilim={p.kelebek && dizilimMi(q.dizilim) ? q.dizilim : "duz"}
    />
  );
}
