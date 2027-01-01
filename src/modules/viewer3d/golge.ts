// Sahip: A. Blender'da hesaplanan kendi gölgesini (scripts/3d/golge-pisir.py) modele yazar (yalnızca Node).
// glTF occlusionTexture yalnızca ortam ışığını karartır: tarayıcı, Scene Viewer ve Quick Look aynı gölgeyi gösterir.
import type { Document } from "@gltf-transform/core";

/** `uv`: gölge atlasının UV kümesi. Saydam parçaya ve atlası olmayan yüzeye dokunulmaz. Gölge alan parça sayısını döndürür. */
export function golgeyiYaz(doc: Document, resim: Uint8Array<ArrayBuffer>, mime: string, uv = 1): number {
  const doku = doc.createTexture("golge").setMimeType(mime).setImage(resim);
  let n = 0;
  for (const m of doc.getRoot().listMaterials()) {
    const yuzeyler = doc.getRoot().listMeshes().flatMap((x) => x.listPrimitives()).filter((p) => p.getMaterial() === m);
    if (m.getAlphaMode() !== "OPAQUE" || yuzeyler.length === 0 || yuzeyler.some((p) => !p.getAttribute(`TEXCOORD_${uv}`))) continue;
    m.setOcclusionTexture(doku).setOcclusionStrength(1);
    m.getOcclusionTextureInfo()!.setTexCoord(uv);
    n++;
  }
  if (n === 0) doku.dispose();
  return n;
}
