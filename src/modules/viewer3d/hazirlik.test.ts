import { readFileSync } from "node:fs";
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import sharp from "sharp";
import { getBounds } from "@gltf-transform/functions";
import { describe, expect, it } from "vitest";
import { EXTMeshoptCompression } from "@gltf-transform/extensions";
import { AZAMI_BAYT, ciktiDenetle, modelDenetle, modeliHazirla, modeliOlcekle, ozetCikar } from "./hazirlik";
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

  it("tabanı zemine, ortayı başlangıç noktasına getirir; ölçü değişmez", async () => {
    const doc = ornekBelge();
    const olcu = ozetCikar(doc).boyut!;
    for (const n of doc.getRoot().listScenes()[0].listChildren()) n.setTranslation([3, -0.4, 1]);
    await modeliHazirla(doc);
    const { min, max } = getBounds(doc.getRoot().listScenes()[0]);
    expect(min[1]).toBeCloseTo(0, 3);
    expect((min[0] + max[0]) / 2).toBeCloseTo(0, 3);
    expect((min[2] + max[2]) / 2).toBeCloseTo(0, 3);
    ozetCikar(doc).boyut!.forEach((v, i) => expect(v).toBeCloseTo(olcu[i], 3));
  });

  it("sadeleştirme üçgen sayısını düşürür; geçersiz oranı reddeder", async () => {
    const doc = ornekBelge(["govde"], 40);
    const once = ozetCikar(doc).ucgen;
    await modeliHazirla(doc, { sadelestir: 0.1, hata: 0.01 });
    expect(ozetCikar(doc).ucgen).toBeLessThan(once / 2);
    await expect(modeliHazirla(ornekBelge(), { sadelestir: 0 })).rejects.toThrow(/0 ile 1/);
  });

  it("keskin kenarlı CAD ağı da sadeleşir; iki rengin sınırı yerinde kalır", async () => {
    // Her dilimi ayrı yönlü (köşeleri paylaşılmayan) boru: alt yarısı bir renk, üst yarısı başka renk.
    const doc = new Document();
    const buf = doc.createBuffer();
    const [konum, yon, renk, idx]: number[][] = [[], [], [], []];
    const N = 240;
    for (let d = 0; d < N; d++) {
      const [a, b] = [(d / N) * 2 * Math.PI, ((d + 1) / N) * 2 * Math.PI];
      const o = (a + b) / 2;
      for (let kat = 0; kat < 8; kat++) {
        const ilk = konum.length / 3;
        for (const [t, y] of [[a, kat], [b, kat], [b, kat + 1], [a, kat + 1]]) {
          konum.push(Math.cos(t), y, Math.sin(t));
          yon.push(Math.cos(o), 0, Math.sin(o));
          renk.push(kat < 4 ? 0.25 : 0.75, 0.5);
        }
        idx.push(ilk, ilk + 2, ilk + 1, ilk, ilk + 3, ilk + 2);
      }
    }
    const ekle = (tur: "VEC2" | "VEC3", d: number[]) => doc.createAccessor().setType(tur).setArray(new Float32Array(d)).setBuffer(buf);
    const p = doc
      .createPrimitive()
      .setAttribute("POSITION", ekle("VEC3", konum))
      .setAttribute("NORMAL", ekle("VEC3", yon))
      .setAttribute("TEXCOORD_0", ekle("VEC2", renk))
      .setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(idx)).setBuffer(buf));
    const png = await sharp(Buffer.from([200, 0, 0, 0, 0, 200]), { raw: { width: 2, height: 1, channels: 3 } }).png().toBuffer();
    const doku = doc.createTexture("palet").setMimeType("image/png").setImage(new Uint8Array(png));
    p.setMaterial(doc.createMaterial("govde").setBaseColorTexture(doku));
    doc.createScene().addChild(doc.createNode().setMesh(doc.createMesh().addPrimitive(p)));

    await modeliHazirla(doc, { sadelestir: 0.2, hata: 0.01 });
    expect(ozetCikar(doc).ucgen).toBeLessThan(860); // yalnız düz kenarlarda sadeleşen yöntem 956'da durur
    const s = doc.getRoot().listMeshes()[0].listPrimitives()[0];
    const [K, U, I] = [s.getAttribute("POSITION")!, s.getAttribute("TEXCOORD_0")!, s.getIndices()!];
    const dugum = doc.getRoot().listNodes().find((n) => n.getMesh())!;
    const [, ty] = dugum.getTranslation();
    const sy = dugum.getScale()[1];
    for (let t = 0; t < I.getCount(); t += 3) {
      const k = [0, 1, 2].map((j) => I.getScalar(t + j));
      const u = k.map((i) => U.getElement(i, [0, 0])[0]);
      expect(Math.max(...u) - Math.min(...u)).toBeLessThan(0.01); // üçgen iki rengi karıştırmaz
      const y = k.reduce((x, i) => x + K.getElement(i, [0, 0, 0])[1] * sy + ty, 0) / 3;
      expect(y > 4).toBe(u[0] > 0.5); // renk kendi yarısında
    }
  });

  it("makinenin ölçüsünü bozan sadeleştirme reddedilir", async () => {
    // Gövdenin üstünde ince çıkıntı: kaba sadeleştirme siler ve yükseklik yanlış görünür.
    const doc = ornekBelge(["govde"], 40);
    const konum = doc.getRoot().listMeshes()[0].listPrimitives()[0].getAttribute("POSITION")!;
    const orta = Math.floor(konum.getCount() / 2);
    const [x, y, z] = konum.getElement(orta, [0, 0, 0]);
    konum.setElement(orta, [x, y, z + 0.08]);
    await expect(modeliHazirla(doc, { sadelestir: 0.0005, hata: 1 })).rejects.toThrow(/ölçüsünü değiştirdi/);
  });

  it("örnek PK-200 modeli katalogla uyumlu ve hazırlamadan geçer", async () => {
    const doc = await io().read("public/3d/ornek-pk-200.glb");
    const etiketler = ornekModel("pk-200", "tr")!.parts.map((p) => p.tag);
    expect(modelDenetle(doc, etiketler)).toMatchObject({ hatalar: [], uyarilar: [] });
    await modeliHazirla(doc);
    const glb = await io().writeBinary(doc);
    expect(glb.byteLength).toBeLessThanOrEqual(readFileSync("public/3d/ornek-pk-200.glb").byteLength);
  });
});

// Sahip: A. CAD'den gelen modelin tipik hataları (pazar öncesi 3D denetimi, 2026-12-16).
describe("CAD modeli denetimi", () => {
  /** Tek malzemeyi paylaşan n ayrı katı (CAD'de bir parça çoğu zaman yüzlerce gövdedir). */
  function cokGovdeli(n: number) {
    const doc = new Document();
    const buf = doc.createBuffer();
    const scene = doc.createScene();
    const govde = doc.createMaterial("govde");
    const kapak = doc.createMaterial("kapak").setBaseColorFactor([1, 1, 1, 1]);
    for (let i = 0; i < n; i++) {
      const prim = izgara(doc, buf, 2, i / n).setMaterial(i === 0 ? kapak : govde);
      scene.addChild(doc.createNode(`katı${i}`).setMesh(doc.createMesh(`katı${i}`).addPrimitive(prim)).setTranslation([i / n, 0, 0]));
    }
    return doc;
  }

  it("milimetre birimini yakalar; --olcek 0.001 düzeltir; çok küçük modeli de yakalar", () => {
    const doc = ornekBelge();
    expect(ozetCikar(doc).boyut).toEqual([1, 1, 1]);
    modeliOlcekle(doc, 1000);
    expect(modelDenetle(doc).hatalar.join(" ")).toMatch(/milimetre/);
    modeliOlcekle(doc, 0.001);
    expect(modelDenetle(doc).hatalar).toEqual([]);
    expect(ozetCikar(doc).boyut!.map((v) => Math.round(v * 1000) / 1000)).toEqual([1, 1, 1]);
    modeliOlcekle(doc, 0.001);
    expect(modelDenetle(doc).hatalar.join(" ")).toMatch(/çok küçük/);
    expect(() => modeliOlcekle(doc, 0)).toThrow(/pozitif/);
  });

  it("binlerce yüzey grubunu uyarır; hazırlama aynı parçanın gruplarını birleştirir, parçaları birleştirmez", async () => {
    const doc = cokGovdeli(300);
    const d = modelDenetle(doc);
    expect(d.ozet.cizim).toBe(300);
    expect(d.uyarilar.join(" ")).toMatch(/300 ayrı yüzey grubu/);
    await modeliHazirla(doc);
    const o = ozetCikar(doc);
    expect(o.parcalar).toEqual(["govde", "kapak"]);
    expect(o.cizim).toBe(2);
    expect(ciktiDenetle(doc, 1000)).toEqual({ hatalar: [], uyarilar: [] });
  });

  it("parça başına üçgen sayılır (ağır parçayı göstermek için)", () => {
    const o = ozetCikar(ornekBelge(["govde", "kapak"], 4));
    expect(o.parcaUcgen).toEqual({ govde: 32, kapak: 32 });
  });

  it("hazırlama normalleri 8 bite sıkıştırır (KHR_mesh_quantization)", async () => {
    const doc = ornekBelge();
    for (const m of doc.getRoot().listMeshes())
      for (const p of m.listPrimitives()) {
        const n = p.getAttribute("POSITION")!.getCount();
        p.setAttribute("NORMAL", doc.createAccessor().setType("VEC3").setArray(new Float32Array(n * 3).map((_, i) => (i % 3 === 2 ? 1 : 0))).setBuffer(doc.getRoot().listBuffers()[0]));
      }
    await modeliHazirla(doc);
    const normal = doc.getRoot().listMeshes()[0].listPrimitives()[0].getAttribute("NORMAL")!;
    expect(normal.getArray()).toBeInstanceOf(Int8Array);
    expect(normal.getNormalized()).toBe(true);
  });

  it("sahneye bağlı olmayan mesh parça sayılmaz, uyarılır ve hazırlamayı durdurmaz", async () => {
    const doc = ornekBelge();
    const buf = doc.getRoot().listBuffers()[0];
    doc.createMesh("hayalet").addPrimitive(izgara(doc, buf, 2, 5).setMaterial(doc.createMaterial("hayalet")));
    const d = modelDenetle(doc);
    expect(d.ozet.parcalar).toEqual(["govde", "kapak"]);
    expect(d.uyarilar.join(" ")).toMatch(/1 mesh sahneye bağlı değil/);
    await modeliHazirla(doc);
    expect(ozetCikar(doc).parcalar).toEqual(["govde", "kapak"]);
  });

  it("çizgi geometrisi, saydam ve kendi ışığı olan malzeme, büyük doku uyarılır", () => {
    const doc = ornekBelge(["govde", "kapak", "kenar"]);
    const mats = Object.fromEntries(doc.getRoot().listMaterials().map((x) => [x.getName(), x]));
    mats.kapak.setAlphaMode("BLEND");
    mats.govde.setEmissiveFactor([0.2, 0.2, 0.2]);
    const kenar = doc.getRoot().listMeshes()[2].listPrimitives()[0];
    kenar.setMode(1);
    // Yalnızca PNG başlığı: 4096×4096
    const png = new Uint8Array(33);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
    new DataView(png.buffer).setUint32(16, 4096);
    new DataView(png.buffer).setUint32(20, 4096);
    mats.govde.setBaseColorTexture(doc.createTexture("doku").setImage(png).setMimeType("image/png"));
    const u = modelDenetle(doc).uyarilar.join("\n");
    expect(u).toMatch(/1 yüzey grubu çizgi ya da nokta/);
    expect(u).toMatch(/Saydam malzeme: kapak/);
    expect(u).toMatch(/Kendi ışığı olan malzeme: govde/);
    expect(u).toMatch(/4096 piksellik doku/);
  });

  it("yayınlanacak modelde 5 MB, üçgen tavanı ve dış çözücülü uzantı hata; hazırlama meshopt'u kaldırır", async () => {
    expect(ciktiDenetle(ornekBelge(), AZAMI_BAYT + 1).hatalar.join(" ")).toMatch(/sınır 5 MB/);
    expect(ciktiDenetle(ornekBelge(["govde"], 520), 1000).hatalar.join(" ")).toMatch(/üçgen, sınır/);

    const doc = ornekBelge();
    doc.createExtension(EXTMeshoptCompression).setRequired(true);
    expect(ciktiDenetle(doc, 1000).hatalar.join(" ")).toMatch(/EXT_meshopt_compression/);
    await modeliHazirla(doc);
    expect(ciktiDenetle(doc, 1000).hatalar).toEqual([]);
  });
});
