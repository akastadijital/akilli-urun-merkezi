import { Document } from "@gltf-transform/core";
import { describe, expect, it } from "vitest";
import { kurallariDenetle, modeliEtiketle } from "./etiketle";
import { modelDenetle, ozetCikar } from "./hazirlik";

/** STEP'ten çevrilmiş montaj gibi: malzemeler renge göre (mat_N), parça adı düğüm ağacında. Bir cıvata mesh'i iki montajda ortak. */
function montaj() {
  const doc = new Document();
  const buf = doc.createBuffer();
  const scene = doc.createScene();
  const ucgen = () =>
    doc
      .createPrimitive()
      .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])).setBuffer(buf));
  const gri = doc.createMaterial("mat_0").setBaseColorFactor([0.2, 0.2, 0.2, 1]);
  const kirmizi = doc.createMaterial("mat_1").setBaseColorFactor([0.9, 0.1, 0.1, 1]);
  const civata = doc.createMesh("M3 Bolt").addPrimitive(ucgen().setMaterial(gri));
  const kok = doc.createNode("Voron");
  scene.addChild(kok);
  const gantry = doc.createNode("Gantry");
  const z = doc.createNode("Z Assembly");
  const pul = doc.createNode("Washer M3").setMesh(doc.createMesh("pul").addPrimitive(ucgen().setMaterial(gri)));
  kok.addChild(gantry).addChild(z).addChild(doc.createNode("Spool Holder").setMesh(doc.createMesh().addPrimitive(ucgen().setMaterial(gri))));
  gantry.addChild(doc.createNode("Toolhead").setMesh(doc.createMesh().addPrimitive(ucgen().setMaterial(kirmizi))));
  gantry.addChild(doc.createNode("M3 Bolt:1").setMesh(civata));
  z.addChild(doc.createNode("M3 Bolt:2").setMesh(civata)).addChild(pul);
  return doc;
}

describe("modeliEtiketle", () => {
  it("en özel addan köke ilk eşleşen kural; ortak mesh kopyalanır; renk korunur; null çıkarır; varsayılan", () => {
    const doc = montaj();
    const s = modeliEtiketle(doc, {
      kurallar: [
        { desen: "toolhead", etiket: "baski_kafasi" },
        { desen: "^washer", etiket: null },
        { desen: "gantry", etiket: "gantry" },
        { desen: "z assembly", etiket: "z_ekseni" },
      ],
      varsayilan: "govde",
    });
    expect(s.hatalar).toEqual([]);
    expect(s.sayilar).toEqual({ baski_kafasi: 1, gantry: 1, z_ekseni: 1, govde: 1 });
    expect(s.cikarilan).toBe(1);
    expect(s.eslesmeyen).toEqual(["Voron / Spool Holder"]);
    const d = modelDenetle(doc, ["baski_kafasi", "gantry", "z_ekseni", "govde"]);
    expect(d.hatalar).toEqual([]);
    expect(d.ozet.parcalar).toEqual(["baski_kafasi", "gantry", "govde", "z_ekseni"]);
    const mats = Object.fromEntries(doc.getRoot().listMaterials().map((m) => [m.getName(), m]));
    expect(Object.keys(mats).sort()).toEqual(["baski_kafasi", "gantry", "govde", "z_ekseni"]);
    expect(mats.baski_kafasi.getBaseColorFactor()).toEqual([0.9, 0.1, 0.1, 1]);
  });

  it("varsayılan yoksa eşleşmeyen parça hata; kural dosyası denetlenir", () => {
    const s = modeliEtiketle(montaj(), { kurallar: [{ desen: "gantry", etiket: "gantry" }] });
    expect(s.hatalar.join(" ")).toMatch(/hiçbir kurala uymuyor ve varsayilan yok/);
    expect(kurallariDenetle({ kurallar: [{ desen: "(", etiket: "a" }] }).join(" ")).toMatch(/düzenli ifade/);
    expect(kurallariDenetle({ kurallar: [{ desen: "a", etiket: "Baskı Kafası" }] }).join(" ")).toMatch(/kurala uymuyor/);
    expect(kurallariDenetle({ kurallar: [] })).toHaveLength(1);
    expect(kurallariDenetle({ kurallar: [{ desen: "a", etiket: "a" }], varsayilan: "Gövde" }).join(" ")).toMatch(/varsayilan/);
  });

  it("çıkarılan parça çizilmez, üçgen sayısı düşer", () => {
    const doc = montaj();
    const once = ozetCikar(doc).ucgen;
    modeliEtiketle(doc, { kurallar: [{ desen: "bolt|washer", etiket: null }], varsayilan: "govde" });
    expect(ozetCikar(doc).ucgen).toBe(once - 3);
  });
});
