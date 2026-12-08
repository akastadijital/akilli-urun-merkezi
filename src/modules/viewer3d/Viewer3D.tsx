"use client";
// Sahip: B. Sözleşme bileşeni (docs/sozlesmeler.md bölüm 1): imza Viewer3DProps, değişmez.
// Modeli ve parçaları kendisi getirir; model yoksa hiçbir şey çizmez.
import { useEffect, useState } from "react";
import type { Viewer3DProps } from "../../lib/contracts";
import { modelGetir, type Model3D } from "./katalog";
import { ModelViewer3D } from "./ModelViewer3D";

export function Viewer3D({ productSlug, locale, onPartSelect, selectedPart }: Viewer3DProps) {
  const [model, setModel] = useState<Model3D | null>(null);

  useEffect(() => {
    let iptal = false;
    modelGetir(productSlug, locale)
      .then((m) => !iptal && setModel(m))
      .catch(() => {});
    return () => {
      iptal = true;
    };
  }, [productSlug, locale]);

  if (!model) return null;
  return <ModelViewer3D model={model} productSlug={productSlug} locale={locale} onPartSelect={onPartSelect} selectedPart={selectedPart} />;
}
