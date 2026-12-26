import { readFileSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { izleriOku, izleriYaz, puan, sirala } from "./benzerlik";
import { ciz, yonler } from "./ciz";
import { gorunusHazirla } from "./galeri";
import { glbYuzeyleri } from "./glb";
import { BOY, KENAR, modelVar } from "./model";
import { benzerParcalar, ceyrekTur, kareler } from "./tani";

const iz = (f: (k: number) => number) => {
  const v = Float32Array.from({ length: BOY }, (_, k) => f(k));
  const u = Math.hypot(...v);
  return v.map((x) => x / u);
};
const ornek = () => glbYuzeyleri(new Uint8Array(readFileSync("public/3d/ornek-pk-200.glb")));

describe("parmak izi kaydı ve karşılaştırma", () => {
  it("8 bit kayıt yönü korur; bozuk kayıt boş döner", () => {
    const a = iz((k) => Math.sin(k * 1.7));
    const [b] = izleriOku(izleriYaz([a, iz((k) => k)]));
    expect(puan([a], [b])).toBeGreaterThan(0.999);
    expect(izleriOku("")).toEqual([]);
    expect(izleriOku("AAAA")).toEqual([]);
  });
  it("en çok benzeyen önce gelir, en çok n aday", () => {
    const a = iz((k) => Math.sin(k));
    const parcalar = [
      { tag: "uzak", izler: [iz((k) => Math.cos(k * 3))] },
      { tag: "ayni", izler: [iz((k) => Math.cos(k * 5)), a] },
      { tag: "yakin", izler: [iz((k) => Math.sin(k) + 0.5 * Math.cos(k * 3))] },
    ];
    expect(sirala([a], parcalar, 2).map((p) => p.tag)).toEqual(["ayni", "yakin"]);
  });
});

describe("3D modelden çizim", () => {
  it("örnek GLB'nin her parçası çizilir ve kadraja sığar", async () => {
    const parcalar = await ornek();
    expect([...parcalar.keys()].sort()).toEqual(["acil_stop", "basinc_sensoru", "govde", "kontrol_paneli", "konveyor"]);
    for (const [ad, y] of parcalar)
      for (const yon of yonler(6)) {
        const g = ciz(y, yon, 64);
        const dolu = (x: number, v: number) => [0, 1, 2].some((k) => g[(v * 64 + x) * 3 + k] !== 158);
        let [icerde, kenarda] = [0, 0];
        for (let v = 0; v < 64; v++) for (let x = 0; x < 64; x++) {
          if (!dolu(x, v)) continue;
          if (x < 2 || v < 2 || x > 61 || v > 61) kenarda++;
          else icerde++;
        }
        expect(icerde, ad).toBeGreaterThan(50);
        expect(kenarda, ad).toBe(0);
      }
  });
  it("öndeki yüzey arkadakini örter", () => {
    const kare = (z: number, renk: [number, number, number]) => ({
      konum: Float32Array.from([-1, -1, z, 1, -1, z, 1, 1, z, -1, -1, z, 1, 1, z, -1, 1, z]),
      normal: Float32Array.from({ length: 18 }, (_, i) => (i % 3 === 2 ? 1 : 0)),
      renk,
    });
    const orta = (g: Uint8Array) => [...g.subarray((32 * 64 + 32) * 3, (32 * 64 + 32) * 3 + 3)];
    for (const y of [[kare(0.1, [1, 0, 0]), kare(0, [0, 0, 1])], [kare(0, [0, 0, 1]), kare(0.1, [1, 0, 0])]]) {
      const [r, , b] = orta(ciz(y, [0, 0, 1], 64));
      expect(r).toBeGreaterThan(b);
    }
  });
});

describe("fotoğraf kareleri", () => {
  it("ortadan 5 büyüklük × 4 dönüş; dikey ve yatay fotoğraf", async () => {
    for (const [width, height] of [[300, 400], [400, 300], [40, 30]]) {
      const foto = await sharp({ create: { width, height, channels: 3, background: "#c03020" } }).jpeg().toBuffer();
      const k = await kareler(foto);
      expect(k).toHaveLength(20);
      expect(k.every((x) => x.length === KENAR * KENAR * 3 && Math.abs(x[0] - 0xc0) < 6)).toBe(true);
    }
  });
  it("dört çeyrek tur başa döner", () => {
    const g = Uint8Array.from({ length: 27 }, (_, i) => i);
    const bir = ceyrekTur(g, 3);
    expect([...bir.subarray(0, 3)]).toEqual([18, 19, 20]); // sol alt köşe sol üste gelir
    expect([...ceyrekTur(ceyrekTur(ceyrekTur(bir, 3), 3), 3)]).toEqual([...g]);
  });
});

// Model dosyası depoda değildir: CI'da atlanır, model/parca-tanima.onnx olan bilgisayarda koşar.
it.skipIf(!modelVar())("model: parçanın farklı açıdan görüntüsü kendi adıyla bulunur", { timeout: 120_000 }, async () => {
  const parcalar = await ornek();
  const secilen = ["basinc_sensoru", "acil_stop", "konveyor"];
  const gorunusler = [];
  for (const tag of secilen) {
    const g = await gorunusHazirla(parcalar.get(tag)!);
    expect(Buffer.from(g.resim, "base64").subarray(8, 12).toString()).toBe("WEBP");
    gorunusler.push({ tag, izler: izleriOku(g.izler), resim: g.resim });
  }
  for (const tag of secilen) {
    const g = ciz(parcalar.get(tag)!, [0.5, 0.45, 0.9], 320, 1);
    const foto = await sharp(g, { raw: { width: 320, height: 320, channels: 3 } }).extend({ top: 120, bottom: 120, background: "#8a7f70" }).jpeg().toBuffer();
    expect((await benzerParcalar(foto, gorunusler, 1))[0].tag).toBe(tag);
  }
});
