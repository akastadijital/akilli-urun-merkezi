import { describe, expect, it } from "vitest";
import { boya, dokuKatlari, haritaCikar, perspektif, plakadakiYer, type Resim, type TasYuzeyi } from "./cizim";
import { MEKANLAR } from "./mekan";

const plaka = { enCm: 300, boyCm: 200 };
const duvar = { enCm: 800, boyCm: 400, dik: false };
const yer = (x: number, y: number, d: "duz" | "ikili" | "dortlu", yz = duvar) => plakadakiYer(x, y, yz, plaka, d);

describe("perspektif", () => {
  it("bütün mekânlarda köşeler birim karenin köşelerine gider", () => {
    for (const yuzey of Object.values(MEKANLAR).flat()) {
      const f = perspektif(yuzey.kose);
      yuzey.kose.forEach(([x, y], i) => {
        const [u, v] = f(x, y);
        expect(u).toBeCloseTo([0, 1, 1, 0][i], 6);
        expect(v).toBeCloseTo([0, 0, 1, 1][i], 6);
      });
    }
  });
});

describe("plakadakiYer", () => {
  it("düz: ortada tek plaka, 1:1 ölçek, duvarda yerden başlar", () => {
    expect(yer(250, 200, "duz")).toMatchObject({ u: 0, v: 0 });
    expect(yer(400, 300, "duz")).toMatchObject({ u: 0.5, v: 0.5 });
    // Bir plaka yandaki nokta aynı desendir (aynalanmaz).
    expect(yer(300, 300, "duz").u).toBeCloseTo(yer(600, 300, "duz").u);
  });
  it("2'li kelebek: ek yeri ortada, iki yan aynalı, düşeyde aynalanmaz", () => {
    for (const d of [10, 120, 290]) expect(yer(400 - d, 300, "ikili").u).toBeCloseTo(yer(400 + d, 300, "ikili").u);
    expect(yer(400.05, 300, "ikili").ek).toBeCloseTo(0.05);
    expect(yer(410, 150, "ikili").v).toBeCloseTo(yer(410, 350, "ikili").v);
  });
  it("4'lü kelebek: iki yönde aynalı", () => {
    const a = yer(400 + 70, 200 + 30, "dortlu");
    for (const [x, y] of [[-70, 30], [70, -30], [-70, -30]]) {
      const b = yer(400 + x, 200 + y, "dortlu");
      expect([b.u, b.v]).toEqual([expect.closeTo(a.u), expect.closeTo(a.v)]);
    }
  });
  it("dik plaka: en 200, boy 300 olarak yerleşir ve aynalanır", () => {
    const dik = { enCm: 800, boyCm: 300, dik: true };
    expect(plakadakiYer(400, 150, dik, plaka, "duz")).toMatchObject({ u: 0.5, v: 0.5 });
    const a = plakadakiYer(400 - 50, 75, dik, plaka, "ikili"), b = plakadakiYer(400 + 50, 75, dik, plaka, "ikili");
    expect([a.u, a.v]).toEqual([expect.closeTo(b.u), expect.closeTo(b.v)]);
    expect(b.u).toBeCloseTo(0.25);
    expect(b.v).toBeCloseTo(0.75);
  });
});

describe("boya", () => {
  const G = 80, Y = 40;
  const dolu = (r: number, g: number, b: number, a: (i: number) => number = () => 255): Resim => {
    const data = new Uint8ClampedArray(G * Y * 4);
    for (let i = 0; i < G * Y; i++) data.set([r, g, b, a(i)], i * 4);
    return { data, width: G, height: Y };
  };
  // Ortadaki dikdörtgen taş, dışı sahne. Işık 1.0 = 255 * sqrt(1/4)
  const tasMi = (i: number) => i % G >= 20 && i % G < 60 && i / G >= 10 && i / G < 30;
  const tamYuzey: TasYuzeyi = { enCm: 600, boyCm: 200, dik: false, kose: [[0.25, 0.25], [0.75, 0.25], [0.75, 0.75], [0.25, 0.75]] };
  const doku: Resim = { width: 300, height: 200, data: Uint8ClampedArray.from({ length: 300 * 200 * 4 }, (_, i) => (i % 4 === 3 ? 255 : i % 4 === 0 && (i >> 2) % 300 < 150 ? 120 : 40)) };
  const ciz = (dizilim: "duz" | "ikili", isik = 127.5, y: Partial<TasYuzeyi> = {}) => {
    const yuzey = { ...tamYuzey, ...y };
    const sahne = dolu(60, 60, 60, (i) => (tasMi(i) ? 0 : 255));
    const c = new Uint8ClampedArray(G * Y * 4);
    boya(c, { sahne, isik: dolu(isik, isik, isik), parlak: dolu(0, 0, 0) }, haritaCikar(sahne, [yuzey]), [yuzey], dokuKatlari(doku), plaka, dizilim);
    return (x: number, y = 20) => [...c.slice((y * G + x) * 4, (y * G + x) * 4 + 4)];
  };
  it("tam ışıkta taşın rengi değişmez, sahne taşın altında kalmaz", () => {
    const p = ciz("ikili");
    // Ek yeri x=40: soldaki plakanın (aynalı) ve sağdakinin iç yarısı aynı renk.
    for (const x of [44, 35]) {
      expect(Math.abs(p(x)[0] - 120)).toBeLessThanOrEqual(2);
      expect(Math.abs(p(x)[1] - 40)).toBeLessThanOrEqual(2);
      expect(p(x)[3]).toBe(255);
    }
    expect(p(5)[0]).toBe(p(5)[1]);
  });
  it("kelebek aynalı, düz aynasız", () => {
    const k = ciz("ikili");
    for (let d = 2; d < 18; d++) expect(k(40 + d)).toEqual(k(39 - d));
    const d = ciz("duz");
    expect(d(44)).not.toEqual(d(35));
  });
  it("tablanın kalınlığında desen üst yüzeyin kaldığı yerden sürer", () => {
    // 600 cm'lik yüzeyin sağ yarısı tek başına çizilince bütünün sağ yarısıyla aynı olmalı (ölçek 1/2).
    const butun = ciz("ikili"), yarim = ciz("ikili", 127.5, { enCm: 300, devam: { x: 300, y: 0, enCm: 600, boyCm: 200 } });
    for (const x of [24, 30, 50, 56]) expect(Math.abs(yarim(x)[0] - butun(40 + (x - 20) / 2)[0])).toBeLessThanOrEqual(3);
    expect(ciz("ikili", 127.5, { enCm: 300 })(50)).not.toEqual(yarim(50));
  });
  it("az ışık taşı koyulaştırır", () => {
    expect(ciz("ikili", 60)(44)[0]).toBeLessThan(ciz("ikili")(44)[0] - 30);
  });
});
