"use client";
// Sahip: B. Sözleşme bileşeni (docs/sozlesmeler.md bölüm 1): imza Viewer3DProps, değişmez.
// Modeli ve parçaları kendisi getirir; model yoksa hiçbir şey çizmez. Getirilirken aynı boyutta yer tutucu çizer
// (sayfa 3D'li ürünü sunucuda bildiği için çağırır; bölüm sonradan eklenince alttaki sohbet kaymasın).
import { useEffect, useState } from "react";
import type { Viewer3DProps } from "../../lib/contracts";
import { modelGetir, type Model3D } from "./katalog";
import { ModelViewer3D, Viewer3DIskelet } from "./ModelViewer3D";

export function Viewer3D({ productSlug, locale, onPartSelect, selectedPart }: Viewer3DProps) {
  // undefined = getiriliyor, null = model yok (ya da okunamadı).
  const [model, setModel] = useState<Model3D | null | undefined>(undefined);

  useEffect(() => {
    let iptal = false;
    modelGetir(productSlug, locale)
      .then((m) => !iptal && setModel(m))
      .catch(() => !iptal && setModel(null));
    return () => {
      iptal = true;
    };
  }, [productSlug, locale]);

  if (model === undefined) return <Viewer3DIskelet locale={locale} />;
  if (!model) return null;
  return <ModelViewer3D model={model} productSlug={productSlug} locale={locale} onPartSelect={onPartSelect} selectedPart={selectedPart} />;
}
