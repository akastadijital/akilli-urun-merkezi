import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, type Clearcoat } from "@gltf-transform/extensions";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { kurallariDenetle, modeliEtiketle } from "./etiketle";
import { modelDenetle, modeliHazirla } from "./hazirlik";
import { CAM_OPAKLIK, gorunus, VERNIK, yuzeyTahmini } from "./yuzey";

/** Her renk ayrı katı: STEP dönüştürücüsünün yazdığı gibi yüzey bilgisi yok (metallik 1, pürüz 1). */
function cad(parcalar: [ad: string, renk: [number, number, number], alfa?: number][]) {
  const doc = new Document();
  const buf = doc.createBuffer();
  const scene = doc.createScene();
  parcalar.forEach(([ad, renk, alfa], i) => {
    const m = doc.createMaterial(`mat_${i}`).setBaseColorFactor([...renk, alfa ?? 1]);
    if (alfa) m.setAlphaMode("BLEND");
    const p = doc
      .createPrimitive()
      .setMaterial(m)
      .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array([i, 0, 0, i + 1, 0, 0, i, 1, 0])).setBuffer(buf))
      .setAttribute("NORMAL", doc.createAccessor().setType("VEC3").setArray(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1])).setBuffer(buf))
      .setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint16Array([0, 1, 2])).setBuffer(buf));
    scene.addChild(doc.createNode(ad).setMesh(doc.createMesh(ad).addPrimitive(p)));
  });
  return doc;
}

describe("CAD yüzeyi", () => {
  it("renkten tahmin: açık gri metal, canlı ve beyaz boya, koyu plastik", () => {
    expect(yuzeyTahmini([0.45, 0.45, 0.46])).toBe("metal");
    expect(yuzeyTahmini([0.7, 0.03, 0.02])).toBe("boya");
    expect(yuzeyTahmini([0.95, 0.95, 0.95])).toBe("boya");
    expect(yuzeyTahmini([0.05, 0.05, 0.05])).toBe("plastik");
  });

  it("modelde yazılı yüzey değişmez; kural her şeyden önce gelir", () => {
    const m = new Document().createMaterial("x").setMetallicFactor(0.3).setRoughnessFactor(0.7);
    expect(gorunus(m)).toMatchObject({ metal: 0.3, puruz: 0.7, opaklik: 1 });
    expect(gorunus(m, "cam").opaklik).toBe(CAM_OPAKLIK);
  });

  it("yalnız boyada vernik katı olur; çok yüzeyli parçada gücü yüzey dokusunun kırmızı kanalıdır", async () => {
    const doc = cad([["kapak", [0.7, 0.03, 0.02]], ["mil", [0.45, 0.45, 0.45]], ["karma 1", [0.7, 0.03, 0.02]], ["karma 2", [0.45, 0.45, 0.45]]]);
    modeliEtiketle(doc, { kurallar: [{ desen: "kapak", etiket: "kapak" }, { desen: "mil", etiket: "mil" }, { desen: "karma", etiket: "karma" }] });
    const vernik = (ad: string) => doc.getRoot().listMaterials().find((m) => m.getName() === ad)!.getExtension<Clearcoat>("KHR_materials_clearcoat");
    expect(vernik("kapak")?.getClearcoatFactor()).toBe(VERNIK);
    expect(vernik("mil")).toBeNull();
    const ham = await sharp(Buffer.from(vernik("karma")!.getClearcoatTexture()!.getImage()!)).raw().toBuffer();
    expect([ham[0], ham[3]].sort((x, y) => x - y)).toEqual([0, Math.round(VERNIK * 255)]);
  });

  it("bir parçanın bütün CAD renkleri korunur: tek malzeme, renkler palet dokusunda; hazırlamadan sonra da doğru köşede", async () => {
    const renkler: [number, number, number][] = [[0.7, 0.03, 0.02], [0.45, 0.45, 0.45], [0.02, 0.3, 0.05]];
    const doc = cad([...renkler.map((r, i): [string, typeof r] => [`kafa ${i}`, r]), ["ray", [0.45, 0.45, 0.45]]]);
    expect(modeliEtiketle(doc, { kurallar: [{ desen: "kafa", etiket: "kafa" }, { desen: "ray", etiket: "ray" }] }).hatalar).toEqual([]);
    await modeliHazirla(doc);
    const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
    const sonra = await io.readBinary(await io.writeBinary(doc));
    const mats = Object.fromEntries(sonra.getRoot().listMaterials().map((m) => [m.getName(), m]));
    expect(Object.keys(mats).sort()).toEqual(["kafa", "ray"]);
    // Tek renkli parça doku taşımaz.
    expect(mats.ray.getBaseColorTexture()).toBeNull();
    expect(mats.ray.getMetallicFactor()).toBeGreaterThan(0.5);

    const { data, info } = await sharp(Buffer.from(mats.kafa.getBaseColorTexture()!.getImage()!)).raw().toBuffer({ resolveWithObject: true });
    const yuzey = await sharp(Buffer.from(mats.kafa.getMetallicRoughnessTexture()!.getImage()!)).raw().toBuffer();
    const p = sonra.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).find((x) => x.getMaterial() === mats.kafa)!;
    const uv = p.getAttribute("TEXCOORD_0")!;
    const gorulen = new Set<string>();
    for (let i = 0; i < uv.getCount(); i++) {
      const [u, v] = uv.getElement(i, [0, 0]);
      const k = (Math.floor(v * info.height) * info.width + Math.floor(u * info.width)) * info.channels;
      const dogrusal = (x: number) => (x / 255 <= 0.04045 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4);
      const renk = [...data.subarray(k, k + 3)].map(dogrusal);
      const sira = renkler.findIndex((r) => r.every((c, j) => Math.abs(c - renk[j]) < 0.01));
      gorulen.add(`${sira}:${yuzey[k + 2] > 128 ? "metal" : "boya"}`);
    }
    expect([...gorulen].sort()).toEqual(["0:boya", "1:metal", "2:boya"]);
  });

  it("cam kuralı parçayı saydam yapar; aynı etikette opak yüzey varsa parça opak kalır ve söylenir", () => {
    const kurallar = [{ desen: "panel", etiket: "panel", yuzey: "cam" as const }, { desen: "mandal", etiket: "panel" }];
    const cam = cad([["panel", [0.1, 0.1, 0.1]]]);
    expect(modeliEtiketle(cam, { kurallar }).camiOpak).toEqual([]);
    expect(cam.getRoot().listMaterials()[0].getAlphaMode()).toBe("BLEND");
    expect(cam.getRoot().listMaterials()[0].getBaseColorFactor()[3]).toBe(CAM_OPAKLIK);
    const karisik = cad([["panel", [0.1, 0.1, 0.1]], ["mandal", [0.1, 0.1, 0.1]]]);
    expect(modeliEtiketle(karisik, { kurallar }).camiOpak).toEqual(["panel"]);
    expect(karisik.getRoot().listMaterials()[0].getAlphaMode()).toBe("OPAQUE");
    expect(kurallariDenetle({ kurallar: [{ desen: "a", etiket: "a", yuzey: "altın" }] }).join(" ")).toMatch(/yuzey "altın"/);
  });

  it("yüzey bilgisi olmayan model denetimde uyarı alır, etiketlenince almaz", () => {
    const doc = cad([["govde", [0.4, 0.4, 0.4]]]);
    doc.getRoot().listMaterials()[0].setName("govde");
    expect(modelDenetle(doc, ["govde"]).uyarilar.join(" ")).toMatch(/Yüzey bilgisi yok.*govde/);
    modeliEtiketle(doc, { kurallar: [{ desen: "govde", etiket: "govde" }] });
    expect(modelDenetle(doc, ["govde"]).uyarilar.join(" ")).not.toMatch(/Yüzey bilgisi yok/);
  });
});
