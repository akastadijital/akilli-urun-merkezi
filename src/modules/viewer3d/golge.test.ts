import { Document } from "@gltf-transform/core";
import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { golgeyiYaz, koseGolgesiniYaz } from "./golge";

function model(saydam: boolean, atlas: boolean) {
  const doc = new Document();
  const p = doc.createPrimitive().setMaterial(doc.createMaterial("govde").setAlphaMode(saydam ? "BLEND" : "OPAQUE"));
  for (const ad of ["TEXCOORD_0", ...(atlas ? ["TEXCOORD_1"] : [])]) p.setAttribute(ad, doc.createAccessor().setType("VEC2").setArray(new Float32Array(6)));
  doc.createMesh().addPrimitive(p);
  return doc;
}

describe("kendi gölgesi", () => {
  it("gölgeyi atlasın UV kümesine bağlar", () => {
    const doc = model(false, true);
    expect(golgeyiYaz(doc, new Uint8Array([1]), "image/jpeg")).toBe(1);
    const [m] = doc.getRoot().listMaterials();
    expect(m.getOcclusionTexture()?.getName()).toBe("golge");
    expect(m.getOcclusionTextureInfo()?.getTexCoord()).toBe(1);
  });
  it.each([[true, true], [false, false]])("cama ve atlası olmayan yüzeye yazmaz (saydam %s, atlas %s)", (saydam, atlas) => {
    const doc = model(saydam, atlas);
    expect(golgeyiYaz(doc, new Uint8Array([1]), "image/jpeg")).toBe(0);
    expect(doc.getRoot().listTextures()).toHaveLength(0);
  });

  it.each([0, 1])("yoğun CAD'de köşe rengi gölge dokusuna döner (palet UV'si %s)", async (palet) => {
    const doc = new Document();
    doc.createBuffer();
    const koseler = [0, 0.5, 1];
    const vec = (boy: 2 | 3, v: number[]) => doc.createAccessor().setType(boy === 2 ? "VEC2" : "VEC3").setArray(new Float32Array(v));
    const yuzey = (ad: string, saydam: boolean) => {
      const p = doc.createPrimitive().setMaterial(doc.createMaterial(ad).setAlphaMode(saydam ? "BLEND" : "OPAQUE"));
      p.setAttribute("COLOR_0", vec(3, koseler.flatMap((k) => [k, k, k])));
      if (palet) p.setAttribute("TEXCOORD_0", vec(2, [0, 0, 0, 0, 0, 0]));
      doc.createMesh().addPrimitive(p);
      return p;
    };
    const [govde, cam] = [yuzey("govde", false), yuzey("cam", true)];
    expect(koseGolgesiniYaz(doc)).toBe(1);
    expect(govde.getAttribute("COLOR_0")).toBeNull();
    expect(cam.getAttribute("COLOR_0")).toBeNull();
    expect(cam.getMaterial()!.getOcclusionTexture()).toBeNull();
    const m = govde.getMaterial()!;
    expect(m.getOcclusionTextureInfo()!.getTexCoord()).toBe(palet);
    const { data, info } = await sharp(Buffer.from(m.getOcclusionTexture()!.getImage()!)).raw().toBuffer({ resolveWithObject: true });
    const okunan = koseler.map((_, i) => data[Math.floor(govde.getAttribute(`TEXCOORD_${palet}`)!.getElement(i, [])[0] * info.width) * info.channels] / 255);
    okunan.forEach((v, i) => expect(v).toBeCloseTo(koseler[i], 1));
  });
});
