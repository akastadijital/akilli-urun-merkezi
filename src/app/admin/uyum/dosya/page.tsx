// Sahip: A. Uyum dosyası: tek ürünün 2023/1230 denetimi, A4 tek belge, imza alanlı. Üreticiye verilir / satışta teslim edilir.
// Hukuki görüş değildir; sistemin karşıladığı şartları ve üreticinin tamamlaması gerekenleri gösterir.
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { getServiceSupabase } from "@/lib/supabase";
import type { UyumGirdisi } from "@/lib/uyum/denetim";
import { ornekUyumGirdileri, supabaseUyumGirdileri } from "@/lib/uyum/store";
import { SITE_URL } from "@/app/(site)/site";
import { firmaKoku } from "@/modules/panel/firma-koku";
import { Yok } from "../../_panel/Parcalar";
import { UyumBelgesi } from "./Belge";
import { Yazdir } from "../../rapor/Yazdir";
import { YER_TUTUCU } from "../../_panel/stil";

export const metadata: Metadata = { title: "Panel · Uyum dosyası", robots: { index: false, follow: false } };

const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;

export default function UyumDosyasi({ searchParams }: { searchParams: Promise<{ urun?: string | string[] }> }) {
  return (
    <div className="mx-auto w-full max-w-3xl flex-1 px-5 pt-10 pb-16 print:max-w-none print:p-0">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <a href="/admin/uyum" className="text-sm underline underline-offset-4">
          ← Uyum ekranı
        </a>
        <Yazdir />
      </div>
      <Suspense fallback={<div className={`h-96 ${YER_TUTUCU}`} aria-hidden />}>
        <Icerik searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Icerik({ searchParams }: { searchParams: Promise<{ urun?: string | string[] }> }) {
  const { urun } = await searchParams;
  const slug = typeof urun === "string" && SLUG.test(urun) ? urun : null;
  if (!slug) return <Yok neden="Ürün seçilmedi. Uyum ekranından bir ürünün “Uyum dosyası” bağlantısını açın." />;
  return <Dosya slug={slug} />;
}

async function girdiBul(slug: string): Promise<UyumGirdisi | null | "anahtar-yok"> {
  const db = getServiceSupabase();
  const hepsi = db
    ? await supabaseUyumGirdileri(db, { slug })
    : process.env.NEXT_PUBLIC_SUPABASE_URL
      ? null
      : ornekUyumGirdileri();
  if (!hepsi) return "anahtar-yok";
  return hepsi.find((g) => g.urun.slug === slug) ?? null;
}

async function Dosya({ slug }: { slug: string }) {
  await connection();
  let g: UyumGirdisi | null | "anahtar-yok";
  try {
    g = await girdiBul(slug);
  } catch (e) {
    console.error("uyum dosyası okunamadı:", e instanceof Error ? e.message : e);
    return <Yok neden="Veri okunamadı; bağlantıyı ve migration'ları denetleyin." />;
  }
  if (g === "anahtar-yok") return <Yok neden="Sunucu anahtarı yok; uyum dosyası hazırlanamaz." />;
  if (!g) return <Yok neden="Ürün bulunamadı." />;

  return <UyumBelgesi g={g} kok={g.firma.slug ? await firmaKoku(g.firma.slug, SITE_URL) : SITE_URL} />;
}
