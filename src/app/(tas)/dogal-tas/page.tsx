// Mermer ve doğal taş ihracatçılarına tanıtım: /dogal-tas (tr/en/ar).
import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { TANITIM_YOLU } from "@/modules/tas/adres";
import { Tanitim } from "@/modules/tas/bilesen/Tanitim";
import { dilSec } from "@/modules/tas/metin";
import { TANITIM } from "@/modules/tas/tanitim-metni";

type Ozellik = PageProps<"/dogal-tas">;

export async function generateMetadata({ searchParams }: Ozellik): Promise<Metadata> {
  const t = TANITIM[dilSec((await searchParams).dil, (await headers()).get("accept-language")).dil];
  const site = process.env.SITE_URL?.replace(/\/+$/, "");
  return {
    ...(site ? { metadataBase: new URL(site), alternates: { canonical: TANITIM_YOLU, languages: { tr: `${TANITIM_YOLU}?dil=tr`, en: `${TANITIM_YOLU}?dil=en`, ar: `${TANITIM_YOLU}?dil=ar` } } } : {}),
    title: t.baslik,
    description: t.aciklama,
    openGraph: { type: "website", title: t.baslik, description: t.aciklama, ...(site ? { images: ["/tas/mekan/tanitim-lobi.webp"] } : {}) },
  };
}

export default function TanitimSayfasi({ searchParams }: Ozellik) {
  return (
    <Suspense fallback={null}>
      <Icerik searchParams={searchParams} />
    </Suspense>
  );
}

async function Icerik({ searchParams }: Pick<Ozellik, "searchParams">) {
  const [q, h] = await Promise.all([searchParams, headers()]);
  const { dil, elle } = dilSec(q.dil, h.get("accept-language"));
  return <Tanitim dil={dil} elle={elle} basliklar={h} />;
}
