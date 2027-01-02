// Sahip: A. Blender'da hesaplanan kendi gölgesini (scripts/3d/golge-pisir.py) modele yazar (yalnızca Node).
// glTF occlusionTexture yalnızca ortam ışığını karartır: tarayıcı, Scene Viewer ve Quick Look aynı gölgeyi gösterir.
import { type Document, TextureInfo } from "@gltf-transform/core";
import { png } from "./yuzey";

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

const BASAMAK = 256;

/**
 * Köşe rengindeki gölgeyi (yoğun CAD) gölge dokusuna çevirir: siyahtan beyaza tek bir şerit, her köşe kendi koyuluğunu
 * UV ile gösterir. Dosya büyümez. Köşe rengi olarak kalsaydı iPhone'un AR dosyasında kaybolurdu (dışa aktarıcı onu
 * malzemeye bağlamaz). Saydam parçanın köşe rengi atılır. Gölge alan parça sayısını döndürür.
 */
export function koseGolgesiniYaz(doc: Document): number {
  const serit = new Uint8Array(BASAMAK * 4 * 3);
  for (let i = 0; i < serit.length; i++) serit[i] = Math.floor(i / 3) % BASAMAK;
  const doku = doc.createTexture("golge").setMimeType("image/png").setImage(png(BASAMAK, serit, 4));
  const buf = doc.getRoot().listBuffers()[0] ?? doc.createBuffer();
  const tumu = doc.getRoot().listMeshes().flatMap((x) => x.listPrimitives());
  let n = 0;
  for (const m of doc.getRoot().listMaterials()) {
    const yuzeyler = tumu.filter((p) => p.getMaterial() === m);
    if (m.getAlphaMode() === "OPAQUE" && yuzeyler.length > 0 && yuzeyler.every((p) => p.getAttribute("COLOR_0"))) {
      // Aynı malzemenin bütün yüzeylerinde aynı UV kümesi kullanılır; renk paleti varsa o 0'da kalır.
      const uv = yuzeyler.some((p) => p.getAttribute("TEXCOORD_0")) ? 1 : 0;
      for (const p of yuzeyler) {
        const renk = p.getAttribute("COLOR_0")!;
        const dizi = new Float32Array(renk.getCount() * 2).fill(0.5);
        for (let i = 0, e: number[] = []; i < renk.getCount(); i++) dizi[i * 2] = (Math.min(1, Math.max(0, renk.getElement(i, e)[0])) * (BASAMAK - 1) + 0.5) / BASAMAK;
        if (uv === 1 && !p.getAttribute("TEXCOORD_0")) p.setAttribute("TEXCOORD_0", doc.createAccessor().setType("VEC2").setArray(new Float32Array(dizi.length)).setBuffer(buf));
        p.setAttribute(`TEXCOORD_${uv}`, doc.createAccessor().setType("VEC2").setArray(dizi).setBuffer(buf));
      }
      m.setOcclusionTexture(doku).setOcclusionStrength(1);
      m.getOcclusionTextureInfo()!
        .setTexCoord(uv)
        .setMinFilter(TextureInfo.MinFilter.LINEAR)
        .setMagFilter(TextureInfo.MagFilter.LINEAR)
        .setWrapS(TextureInfo.WrapMode.CLAMP_TO_EDGE)
        .setWrapT(TextureInfo.WrapMode.CLAMP_TO_EDGE);
      n++;
    }
  }
  for (const p of tumu) p.setAttribute("COLOR_0", null);
  if (n === 0) doku.dispose();
  return n;
}
