// Firmanın stok showroom'u: /tas/<firma>. Kalıcı adres.
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StokListesi } from "@/modules/tas/bilesen/StokListesi";
import { dilSec, METIN } from "@/modules/tas/metin";
import { firmaOku } from "@/modules/tas/depo";
import type { TasTuru } from "@/modules/tas/tip";

type Ozellik = PageProps<"/tas/[firma]">;

export async function generateMetadata({ params }: Ozellik): Promise<Metadata> {
  const f = await firmaOku((await params).firma);
  return f ? { title: `${f.ad} · Stone showroom`, ...(f.ornek ? { robots: { index: false } } : {}) } : {};
}

export default function FirmaSayfasi(props: Ozellik) {
  return (
    <main className="flex-1">
      <Suspense fallback={null}>
        <Icerik {...props} />
      </Suspense>
    </main>
  );
}

async function Icerik({ params, searchParams }: Ozellik) {
  const [{ firma }, q, h] = await Promise.all([params, searchParams, headers()]);
  const f = await firmaOku(firma);
  if (!f) notFound();
  const { dil, elle } = dilSec(q.dil, h.get("accept-language"));
  const tur = typeof q.tur === "string" && q.tur in METIN[dil].tur ? (q.tur as TasTuru) : null;
  return <StokListesi firma={f} dil={dil} elle={elle} tur={tur} />;
}
