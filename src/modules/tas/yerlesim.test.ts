import { describe, expect, it } from "vitest";
import type { Parca } from "./tip";
import { AZAMI_IS, plakadanCikan, type Kalip, yerlestir } from "./yerlesim";

/** Tohumlu rastgele (mulberry32): her koşuda aynı girdiler. */
function rastgele(tohum: number) {
  return () => {
    tohum = (tohum + 0x6d2b79f5) | 0;
    let t = Math.imul(tohum ^ (tohum >>> 15), 1 | tohum);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Kutu = [number, number, number, number];
/** Her kesim uçtan uca: kutular tek düz çizgiyle ikiye ayrılabiliyorsa ve iki yarı da öyleyse kesilebilir. */
function giyotinle(k: Kutu[]): boolean {
  if (k.length < 2) return true;
  for (const [a, b] of [[0, 2], [1, 3]] as const)
    for (const c of new Set(k.map((x) => x[b]))) {
      const sol = k.filter((x) => x[b] <= c);
      if (sol.length < k.length && k.every((x) => x[b] <= c || x[a] >= c)) return giyotinle(sol) && giyotinle(k.filter((x) => x[a] >= c));
    }
  return false;
}

function denetle(W: number, H: number, parcalar: Parca[], kaliplar: Kalip[]) {
  const sayim = parcalar.map(() => 0);
  for (const { tekrar, bloklar } of kaliplar) {
    expect(tekrar).toBeGreaterThan(0);
    const kutular = bloklar.map((b): Kutu => [b.x, b.y, b.x + b.en * b.sutun, b.y + b.boy * b.sira]);
    kutular.forEach(([x0, y0, x1, y1], i) => {
      expect(x0 >= 0 && y0 >= 0 && x1 <= Math.round(W * 100) && y1 <= Math.round(H * 100), "plakadan taşma").toBe(true);
      for (const [a0, b0, a1, b1] of kutular.slice(i + 1)) expect(x1 <= a0 || a1 <= x0 || y1 <= b0 || b1 <= y0, "çakışma").toBe(true);
      const { satir, en, boy, sutun, sira } = bloklar[i];
      const { enCm, boyCm } = parcalar[satir];
      expect([en, boy].sort()).toEqual([Math.round(enCm * 100), Math.round(boyCm * 100)].sort());
      sayim[satir] += sutun * sira * tekrar;
    });
    expect(giyotinle(kutular), "giyotin").toBe(true);
  }
  expect(sayim).toEqual(parcalar.map((p) => p.adet));
}

describe("yerlestir", () => {
  it("rastgele girdiler: parçalar çakışmaz, plakadan taşmaz, düz testereyle kesilir, adet tam; ayrı ayrı kesmekten çok plaka istemez", () => {
    const r = rastgele(20261231);
    const arasi = (a: number, b: number) => Math.round((a + r() * (b - a)) * 10) / 10;
    let kazanc = 0;
    for (let n = 0; n < 400; n++) {
      const [W, H] = [arasi(120, 340), arasi(80, 210)];
      const parcalar = Array.from({ length: 1 + Math.floor(r() * 6) }, () => ({ enCm: arasi(2, 330), boyCm: arasi(2, 200), adet: 1 + Math.floor(r() ** 4 * (n % 4 ? 60 : 9_999)) })).filter(
        (p) => plakadanCikan({ enCm: W, boyCm: H }, p) > 0,
      );
      if (parcalar.length === 0) continue;
      const y = yerlestir({ enCm: W, boyCm: H }, parcalar);
      denetle(W, H, parcalar, y.kaliplar);
      expect(y.plaka).toBe(y.kaliplar.reduce((t, k) => t + k.tekrar, 0));
      const ust = parcalar.reduce((t, p) => t + Math.ceil(p.adet / plakadanCikan({ enCm: W, boyCm: H }, p)), 0);
      const alt = Math.ceil(parcalar.reduce((t, p) => t + p.enCm * p.boyCm * p.adet, 0) / (W * H) - 1e-6);
      expect(y.plaka).toBeLessThanOrEqual(ust);
      expect(y.plaka).toBeGreaterThanOrEqual(alt);
      kazanc += ust - y.plaka;
      expect(yerlestir({ enCm: W, boyCm: H }, parcalar)).toEqual(y);
    }
    expect(kazanc).toBeGreaterThan(100);
  });

  it("en çok satır ve adette iş sınırlıdır", () => {
    const parcalar = [[61.3, 59.9], [47.1, 33.3], [29.7, 91.1], [101.3, 17.9], [73.7, 41.1], [88.9, 23.3]].map(([enCm, boyCm], i) => ({ enCm, boyCm, adet: 10_000 - i * 7 }));
    const t = performance.now();
    const y = yerlestir({ enCm: 300, boyCm: 190 }, parcalar);
    const ms = performance.now() - t;
    denetle(300, 190, parcalar, y.kaliplar);
    console.info(`yerlestir en kötü: ${ms.toFixed(1)} ms, ${AZAMI_IS} iş`);
    expect(ms).toBeLessThan(1_000); // CI payı; yerelde ölçülen değer çok altında
  });
});
