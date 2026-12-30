import { expect, it } from "vitest";
import { perspektif } from "./cizim";
import { dondur, duzelt, kareden, koselerGecerli, type Koseler } from "./duzelt";

const EGIK: Koseler = [[40, 30], [190, 10], [180, 120], [20, 90]];

it("köşeler köşelere gider; çizimdeki ters dönüşümle birbirini götürür", () => {
  const ileri = kareden(EGIK), geri = perspektif(EGIK);
  ([[0, 0], [1, 0], [1, 1], [0, 1]] as const).forEach(([u, v], i) => ileri(u, v).forEach((n, k) => expect(n).toBeCloseTo(EGIK[i][k], 6)));
  const [u, v] = geri(...ileri(0.3, 0.7));
  expect(u).toBeCloseTo(0.3, 6);
  expect(v).toBeCloseTo(0.7, 6);
});

it("eğik fotoğraftaki plaka düz çıkar, çevresi girmez; döndürünce çeyrek tur döner", () => {
  // Dışı kırmızı; plakanın sol yarısı 50, sağ yarısı 200 gri.
  const [W, H] = [200, 130];
  const data = new Uint8ClampedArray(W * H * 4);
  const geri = perspektif(EGIK);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const [u, v] = geri(x + 0.5, y + 0.5);
      const ic = u >= -0.02 && u <= 1.02 && v >= -0.02 && v <= 1.02;
      const g = u < 0.5 ? 50 : 200;
      data.set(ic ? [g, g, g, 255] : [255, 0, 0, 255], (y * W + x) * 4);
    }
  const kaynak = { data, width: W, height: H };
  const nokta = (r: Uint8ClampedArray, w: number, x: number, y: number) => [...r.slice((y * w + x) * 4, (y * w + x) * 4 + 3)];
  const r = duzelt(kaynak, EGIK, 60, 40);
  for (const y of [2, 20, 37]) {
    expect(nokta(r, 60, 5, y)).toEqual([50, 50, 50]);
    expect(nokta(r, 60, 54, y)).toEqual([200, 200, 200]);
  }
  const d = duzelt(kaynak, dondur(EGIK), 40, 60);
  expect(nokta(d, 40, 20, 5)).toEqual([50, 50, 50]);
  expect(nokta(d, 40, 20, 54)).toEqual([200, 200, 200]);
});

it("çapraz, ters ya da üst üste köşeler geçersiz", () => {
  expect(koselerGecerli(EGIK)).toBe(true);
  expect(koselerGecerli(dondur(EGIK))).toBe(true);
  expect(koselerGecerli([EGIK[1], EGIK[0], EGIK[2], EGIK[3]])).toBe(false);
  expect(koselerGecerli([...EGIK].reverse() as Koseler)).toBe(false);
  expect(koselerGecerli([EGIK[0], EGIK[0], EGIK[2], EGIK[3]])).toBe(false);
});
