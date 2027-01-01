import { Document } from "@gltf-transform/core";
import { describe, expect, it } from "vitest";
import { golgeyiYaz } from "./golge";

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
});
