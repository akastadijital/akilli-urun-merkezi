import { readFileSync } from "node:fs";
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { describe, expect, it } from "vitest";
import { modelDenetle, modeliHazirla, ozetCikar } from "./hazirlik";
import { ornekModel } from "./katalog";

const io = () => new NodeIO().registerExtensions(ALL_EXTENSIONS);

/** n×n bölünmüş düz ızgara (sadeleştirilebilir geometri) */
function izgara(doc: Document, buf: ReturnType<Document["createBuffer"]>, n: number, z: number) {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) pos.push(x / n, y / n, z);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const a = y * (n + 1) + x;
      idx.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1);
    }
  }
  const p = doc
    .createPrimitive()
    .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(pos)).setBuffer(buf))
    .setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(idx)).setBuffer(buf));
  return p;
}

/** Aynı renk ve aynı geometride iki ayrı parça + kullanılmayan bir malzeme */
function ornekBelge(adlar: (string | null)[] = ["govde", "kapak"], n = 4) {
  const doc = new Document();
  const buf = doc.createBuffer();
  const scene = doc.createScene();
  adlar.forEach((ad, i) => {
    const prim = izgara(doc, buf, n, i);
    if (ad !== null) prim.setMaterial(doc.createMaterial(ad).setBaseColorFactor([0.5, 0.5, 0.5, 1]));
    scene.addChild(doc.createNode(ad ?? `adsiz${i}`).setMesh(doc.createMesh().addPrimitive(prim)));
  });
  doc.createMaterial("kullanilmayan");
  return doc;
}

describe("modelDenetle", () => {
  it("geçerli modeli kabul eder; parçalar yalnızca kullanılan malzemeler", () => {
    const d = modelDenetle(ornekBelge());
    expect(d.hatalar).toEqual([]);
    expect(d.ozet.parcalar).toEqual(["govde", "kapak"]);
    expect(d.ozet.ucgen).toBe(2 * 4 * 4 * 2);
  });

  it("etiket kuralına uymayan, tekrar eden ve eksik malzemeyi yakalar", () => {
    expect(modelDenetle(ornekBelge(["Basınç Sensörü"])).hatalar.join(" ")).toMatch(/etiket kuralına uymuyor/);
    expect(modelDenetle(ornekBelge(["govde", "govde"])).hatalar.join(" ")).toMatch(/Aynı adlı.*govde/);
    expect(modelDenetle(ornekBelge(["govde", null])).hatalar.join(" ")).toMatch(/1 yüzey grubunun malzemesi yok/);
  });

  it("veritabanı etiketleriyle karşılaştırır: eksik hata, fazla uyarı", () => {
    const d = modelDenetle(ornekBelge(), ["govde", "acil_stop"]);
    expect(d.hatalar.join(" ")).toMatch(/Modelde olmayan parça etiketi: acil_stop/);
    expect(d.uyarilar.join(" ")).toMatch(/Veritabanında olmayan malzeme: kapak/);
  });
});

describe("modeliHazirla", () => {
  it("aynı görünen parçaları birleştirmez; GLB gidiş-dönüşte parçalar ve quantize korunur", async () => {
    const doc = ornekBelge();
    await modeliHazirla(doc);
    expect(ozetCikar(doc).parcalar).toEqual(["govde", "kapak"]);
    expect(doc.getRoot().listMaterials().map((m) => m.getName())).not.toContain("kullanilmayan");

    const glb = await io().writeBinary(doc);
    const json = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + new DataView(glb.buffer, glb.byteOffset).getUint32(12, true))));
    expect(json.extensionsUsed).toContain("KHR_mesh_quantization");
    expect(json.extensionsUsed ?? []).not.toContain("EXT_meshopt_compression");
    const geri = await io().readBinary(glb);
    expect(modelDenetle(geri).hatalar).toEqual([]);
    expect(ozetCikar(geri).parcalar).toEqual(["govde", "kapak"]);
  });

  it("sadeleştirme üçgen sayısını düşürür; geçersiz oranı reddeder", async () => {
    const doc = ornekBelge(["govde"], 40);
    const once = ozetCikar(doc).ucgen;
    await modeliHazirla(doc, { sadelestir: 0.1, hata: 0.01 });
    expect(ozetCikar(doc).ucgen).toBeLessThan(once / 2);
    await expect(modeliHazirla(ornekBelge(), { sadelestir: 0 })).rejects.toThrow(/0 ile 1/);
  });

  it("örnek PK-200 modeli katalogla uyumlu ve hazırlamadan geçer", async () => {
    const doc = await io().read("public/3d/ornek-pk-200.glb");
    const etiketler = ornekModel("pk-200", "tr")!.parts.map((p) => p.tag);
    expect(modelDenetle(doc, etiketler)).toMatchObject({ hatalar: [], uyarilar: [] });
    await modeliHazirla(doc);
    const glb = await io().writeBinary(doc);
    expect(glb.byteLength).toBeLessThan(readFileSync("public/3d/ornek-pk-200.glb").byteLength);
  });
});
