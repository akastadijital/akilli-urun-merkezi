// Sahip: B. Satış demosu: /demo/<firma>/<model>. Kalıcı QR adresi DEĞİLDİR; ürünün gerçek sayfası /p/<slug>.
// 3D parça seçici örnek katalogdan; seçilen parça servis asistanına (A'nın ChatPanel'i) bağlam olur.
import { Suspense } from "react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getDemoPage } from "@/lib/data";
import { dict, pickLocale } from "@/lib/i18n";
import { ORNEK_SLUG } from "@/lib/ornek-demo";
import type { Locale } from "@/lib/types";
import { ornekModel } from "@/modules/viewer3d/katalog";
import { DemoAsistan } from "./DemoAsistan";

// Skill kuralı: demo, firmanın resmi kılavuzu değildir; sayfada açıkça yazar.
const DEMO_NOTU: Record<Locale, string> = {
  tr: "Bu bir tanıtım demosudur, firmanın resmi kılavuzu değildir.",
  en: "This is a demonstration, not the manufacturer's official manual.",
  de: "Dies ist eine Demo, nicht die offizielle Betriebsanleitung des Herstellers.",
};

// Örnek kılavuzda (musteriler/ornek-makine/pk-200) cevabı olan sorular.
const ORNEK_SORULAR: Record<Locale, string[]> = {
  tr: ["E-12 hatası ne demek?", "Basınç sensörünü nasıl değiştiririm?", "Makineyi her gün nasıl temizlemeliyim?"],
  en: ["What does error E-12 mean?", "How do I replace the pressure sensor?", "How do I clean the machine every day?"],
  de: ["Was bedeutet Fehler E-12?", "Wie wechsle ich den Drucksensor?", "Wie reinige ich die Maschine täglich?"],
};

export const metadata = { robots: { index: false, follow: false } };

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

  const sayfa = await getDemoPage(slug);
  if (!sayfa || sayfa.product.companySlug !== firma) notFound();
  const { product, company } = sayfa;
  // 3D isteğe bağlı (skill: 3D model yoksa gizle). Ürün adı ve servis kanalı gerçek kayıttan, model ve parçalar örnek katalogdan.
  const ornek = ornekModel(product.slug, locale);
  const model3d = ornek && {
    ...ornek,
    urun: { name: product.name, model: product.model },
    iletisim: company ? { whatsapp: company.serviceWhatsapp, email: company.serviceEmail } : null,
  };
  const t = dict[locale];
  // Ürün sayfasıyla aynı servis kanalı: AI bilmediğinde (aktarma) bu bağlantı gösterilir.
  const serviceHref = company?.serviceWhatsapp
    ? `https://wa.me/${company.serviceWhatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(t.serviceMessage(product.name, product.model))}`
    : null;

  return (
    <div lang={locale} className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        {company && <p className="text-sm text-neutral-500">{company.name}</p>}
        <h1 className="text-2xl font-semibold">{product.name}</h1>
        <p className="text-sm text-neutral-500">{product.model} · demo</p>
      </header>
      <p
        role="note"
        data-testid="demo-notu"
        className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
      >
        {DEMO_NOTU[locale]}
      </p>
      <DemoAsistan
        model={model3d}
        productSlug={product.slug}
        locale={locale}
        title={t.assistantTitle}
        serviceHref={serviceHref}
        serviceEmail={company?.serviceEmail || null}
        ornekSorular={product.slug === ORNEK_SLUG ? ORNEK_SORULAR[locale] : undefined}
      />
    </div>
  );
}
