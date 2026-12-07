// Sahip: B. Satış demosu: /demo/<firma>/<model>. Kalıcı QR adresi DEĞİLDİR; ürünün gerçek sayfası /p/<slug>.
// Şimdilik 3D parça seçiciyi örnek katalogla gösterir; sohbet paneli A export edince buraya eklenir (sözleşme bölüm 5).
import { Suspense } from "react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getCompany, getProduct } from "@/lib/data";
import { pickLocale } from "@/lib/i18n";
import { ModelViewer3D } from "@/modules/viewer3d/ModelViewer3D";
import { ornekModel } from "@/modules/viewer3d/katalog";

export default function DemoPage(props: PageProps<"/demo/[firma]/[model]">) {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-6">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-lg bg-neutral-200 dark:bg-neutral-800" />}>
        <DemoContent params={props.params} />
      </Suspense>
    </main>
  );
}

async function DemoContent({ params }: { params: Promise<{ firma: string; model: string }> }) {
  const { firma, model: slug } = await params;
  const locale = pickLocale((await headers()).get("accept-language"));

  const product = await getProduct(slug);
  if (!product || product.companySlug !== firma) notFound();
  const ornek = ornekModel(product.slug, locale);
  if (!ornek) notFound();
  const company = await getCompany(firma);
  // Ürün adı ve servis kanalı gerçek kayıttan (Supabase bağlıysa oradan) gelir; model ve parçalar örnek katalogdan.
  const model3d = {
    ...ornek,
    urun: { name: product.name, model: product.model },
    iletisim: company ? { whatsapp: company.serviceWhatsapp, email: company.serviceEmail } : null,
  };

  return (
    <div lang={locale} className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        {company && <p className="text-sm text-neutral-500">{company.name}</p>}
        <h1 className="text-2xl font-semibold">{product.name}</h1>
        <p className="text-sm text-neutral-500">{product.model} · demo</p>
      </header>
      <ModelViewer3D model={model3d} productSlug={product.slug} locale={locale} />
    </div>
  );
}
