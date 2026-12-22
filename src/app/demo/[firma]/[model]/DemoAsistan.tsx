"use client";
// Sahip: B. Demo sayfasında 3D parça seçici (B) ile servis asistanını (A, ChatPanel) bağlar.
// Ürün sayfasındaki ProductAssistant'ın demo karşılığı: parça etiketleri zaten elimizdeki modelden gelir, ayrıca getirilmez.
import { useMemo, useState } from "react";
import type { PartTag } from "@/lib/contracts";
import type { Locale } from "@/lib/types";
import { ChatPanel } from "@/app/p/_components/ChatPanel";
import { ModelViewer3D } from "@/modules/viewer3d/ModelViewer3D";
import type { Model3D } from "@/modules/viewer3d/katalog";

export function DemoAsistan({
  model,
  productSlug,
  locale,
  title,
  serviceHref,
  serviceEmail,
  ornekSorular,
}: {
  /** null: ürünün 3D modeli yok, yalnızca sohbet gösterilir */
  model: Model3D | null;
  productSlug: string;
  locale: Locale;
  title: string;
  serviceHref: string | null;
  serviceEmail?: string | null;
  /** Boş sohbette tek dokunuşla sorulan hazır sorular (tanıtım sitesinin örnek ürünü). */
  ornekSorular?: string[];
}) {
  const [part, setPart] = useState<PartTag | null>(null);
  const labels = useMemo(() => new Map((model?.parts ?? []).map((p) => [p.tag, p.label])), [model]);

  return (
    <>
      {model && <ModelViewer3D model={model} productSlug={productSlug} locale={locale} onPartSelect={setPart} selectedPart={part} />}
      <section aria-labelledby="demo-asistan" className="rounded-lg border border-neutral-200 p-4 dark:border-neutral-800">
        <h2 id="demo-asistan" className="mb-3 text-lg font-semibold">
          {title}
        </h2>
        <ChatPanel
          productSlug={productSlug}
          demo
          locale={locale}
          partContext={part}
          partLabel={part ? (labels.get(part) ?? null) : null}
          onClearPart={() => setPart(null)}
          serviceHref={serviceHref}
          serviceEmail={serviceEmail}
          ornekSorular={ornekSorular}
        />
      </section>
    </>
  );
}
