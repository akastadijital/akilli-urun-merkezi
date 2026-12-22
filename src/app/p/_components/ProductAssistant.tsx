"use client";
// Sahip: A. Ürün sayfasında 3D (B) ile sohbeti (A) bağlar: 3D'de seçilen parça sohbete partContext olur (sözleşme bölüm 2).
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { PartTag } from "@/lib/contracts";
import type { Locale } from "@/lib/types";
import { ChatPanel } from "./ChatPanel";

// 3D ve model kataloğu (Supabase istemcisi dahil, ~60 KB sıkıştırılmış) yalnızca 3D'li üründe indirilir.
// Sunucu yine çizer: yer tutucu ilk HTML'de durur, sayfa kaymaz.
// Parça yüklenemezse (zayıf ağ) 3D bölümü çizilmez: React.lazy reddi en yakın hata sınırına (src/app/error.tsx)
// çıkıp zaten görünen kılavuz bağlantılarını ve sohbeti siliyordu; "Tekrar dene" de reddedilmiş sonucu yeniden
// kullandığı için kurtarmıyordu. 3D isteğe bağlıdır; kılavuz ve asistan çalışmaya devam eder.
const Viewer3D = dynamic(() =>
  import("@/modules/viewer3d").then(
    (m) => m.Viewer3D,
    () => function Viewer3DYuklenemedi() {
      return null;
    },
  ),
);

export function ProductAssistant({
  productSlug,
  locale,
  title,
  show3d,
  serviceHref,
  serviceEmail,
}: {
  productSlug: string;
  locale: Locale;
  title: string;
  show3d: boolean;
  serviceHref: string | null;
  serviceEmail?: string | null;
}) {
  const [part, setPart] = useState<PartTag | null>(null);
  const [labels, setLabels] = useState<Record<string, string>>({});

  // Parça etiketini (parts.label) göstermek için B'nin katalogundan oku; yoksa etiket kodu gösterilir.
  useEffect(() => {
    if (!show3d) return;
    let iptal = false;
    import("@/modules/viewer3d/katalog")
      .then(({ modelGetir }) => modelGetir(productSlug, locale))
      .then((m) => !iptal && m && setLabels(Object.fromEntries(m.parts.map((x) => [x.tag, x.label]))))
      .catch(() => {});
    return () => {
      iptal = true;
    };
  }, [productSlug, locale, show3d]);
  return (
    <>
      {/* 3D yuvası (sahip: B). 3D modeli olmayan üründe hiçbir şey çizilmez. */}
      {show3d && <Viewer3D productSlug={productSlug} locale={locale} onPartSelect={setPart} selectedPart={part} />}
      <section aria-labelledby="assistant" className="rounded-lg border border-neutral-200 p-4 dark:border-neutral-800">
        <h2 id="assistant" className="mb-3 text-lg font-semibold">
          {title}
        </h2>
        <ChatPanel
          productSlug={productSlug}
          locale={locale}
          partContext={part}
          partLabel={part ? (labels[part] ?? null) : null}
          onClearPart={() => setPart(null)}
          serviceHref={serviceHref}
          serviceEmail={serviceEmail}
        />
      </section>
    </>
  );
}
