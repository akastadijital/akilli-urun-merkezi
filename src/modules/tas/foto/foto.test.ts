// Kendi fotoğrafında taş: duruş, maske ve kaplama hesapları; kurgusal bir oda karesiyle sınanır.
import { describe, expect, it } from "vitest";
import { dokuKatlari, type Resim } from "../cizim";
import { kareden, type Koseler } from "../duzelt";
import { isikOlc, kapla, type KaplamaSecimi } from "./kapla";
import { fotoUyarisi, parlaklikCikar } from "./kalite";
import { buyut, kenaraOturt, koseOner } from "./maske";
import { birlestir, dortgen, firca } from "./maske-islem";
import { pozBul } from "./poz";

const G = 400, Y = 300;
const resim = (f: (x: number, y: number) => [number, number, number], g = G, y = Y): Resim => {
  const data = new Uint8ClampedArray(g * y * 4);
  for (let j = 0; j < y; j++) for (let i = 0; i < g; i++) data.set([...f(i, j), 255], (j * g + i) * 4);
  return { data, width: g, height: y };
};
/** 1,8 × 0,6 m tezgâh, 1,6 m yüksekten bakan telefon kamerası (odak = uzun kenarın 0,75'i). */
function tezgah(donus = 0): Koseler {
  const f = 0.75 * G, e = 0.6;
  return ([[-0.9, 2.1], [0.9, 2.1], [0.9, 1.5], [-0.9, 1.5]] as const).map(([x0, z0]) => {
    const x = x0 * Math.cos(donus) + (z0 - 1.8) * Math.sin(donus), z = 1.8 - x0 * Math.sin(donus) + (z0 - 1.8) * Math.cos(donus);
    const h = 0.7, yc = h * Math.cos(e) - z * Math.sin(e), zc = h * Math.sin(e) + z * Math.cos(e);
    return [G / 2 + (f * x) / zc, Y / 2 + (f * yc) / zc];
  }) as Koseler;
}

describe("duruş", () => {
  it.each([0, 0.25, 0.5])("gerçek en/boy oranı köşelerden çıkar (dönüş %s)", (d) => {
    expect(pozBul(tezgah(d), G, Y)!.oran).toBeGreaterThan(3 * 0.93);
    expect(pozBul(tezgah(d), G, Y)!.oran).toBeLessThan(3 * 1.07);
  });
  it("fotoğraf noktası yüzeydeki yerine döner", () => {
    const k = tezgah(0.3), p = pozBul(k, G, Y)!;
    const [u, v] = p.yuzeyde(...kareden(k)(0.3, 0.8));
    expect(u).toBeCloseTo(0.3, 4);
    expect(v).toBeCloseTo(0.8, 4);
  });
  it("arka kenarın yansıması kendisidir, öndeki nokta tezgâhın arkasındaki duvarı yansıtır", () => {
    const k = tezgah(), p = pozBul(k, G, Y)!;
    const arka = p.yansima(0.5, 0).yer!, on = p.yansima(0.5, 1).yer!;
    expect(arka[1]).toBeCloseTo((k[0][1] + k[1][1]) / 2, 0);
    expect(on[1]).toBeLessThan(arka[1] - 10);
    expect(p.yansima(0.5, 0).diklik).toBeLessThan(p.yansima(0.5, 1).diklik);
  });
  it("çapraz köşede sonuç yok", () => {
    const [a, b, c, d] = tezgah();
    expect(pozBul([a, c, b, d], G, Y)).toBeNull();
  });
});

describe("maske", () => {
  it("önündeki eşya yüzünden eksik köşe uzatılarak bulunur", () => {
    const k = tezgah(0.2), m = dortgen(k, G, Y);
    // Sağ ön köşenin önünde 16 piksellik eşya
    for (let j = 0; j < Y; j++) for (let i = 0; i < G; i++) if (Math.hypot(i - k[2][0], j - k[2][1]) < 16) m[j * G + i] = 0;
    koseOner(m, G, Y)!.forEach((p, i) => expect(Math.hypot(p[0] - k[i][0], p[1] - k[i][1])).toBeLessThan(14));
  });
  it("boş maskede köşe önerilmez", () => expect(koseOner(new Float32Array(G * Y), G, Y)).toBeNull());
  it("kaba maske fotoğraftaki kenara oturur", () => {
    // Gerçek kenar x=456; kaba maske 5 piksel hücreli, kenarı 460'ta.
    const g = 900, y = 60, foto = resim((x) => (x < 456 ? [210, 210, 210] : [60, 60, 60]), g, y);
    const kaba = Uint8Array.from({ length: 180 * 180 }, (_, i) => (i % 180 < 92 ? 255 : 0));
    const m = kenaraOturt(buyut(kaba, 180, g, y), parlaklikCikar(foto), g, y);
    const s = 30 * g;
    expect(m[s + 440]).toBeGreaterThan(0.95);
    expect(m[s + 458]).toBeLessThan(0.3);
    expect(m[s + 480]).toBe(0);
  });
  it("ekleme, çıkarma ve fırça eski maskeyi değiştirmez", () => {
    const k = tezgah(), a = dortgen(k, G, Y), eski = a.slice();
    const [ox, oy] = kareden(k)(0.5, 0.5).map(Math.round), orta = oy * G + ox;
    const silik = firca(a, G, Y, [[ox, oy], [ox + 20, oy]], 8, false);
    expect(silik[orta]).toBe(0);
    expect(firca(silik, G, Y, [[ox, oy]], 8, true)[orta]).toBe(1);
    expect(birlestir(a, a, false)[orta]).toBe(0);
    expect(birlestir(silik, a, true)[orta]).toBe(1);
    expect(birlestir(null, a, false).every((v) => v === 0)).toBe(true);
    expect(a).toEqual(eski);
  });
});

const plaka = { enCm: 300, boyCm: 190 };
function calistir(foto: Resim, doku: Resim, o: Partial<KaplamaSecimi> & { yuzey?: "cilali" | "honlu" } = {}) {
  const k = tezgah(), maske = dortgen(k, G, Y), poz = pozBul(k, G, Y)!;
  const c = new Uint8ClampedArray(G * Y * 4);
  const { yuzey = "honlu", ...ek } = o;
  kapla(c, foto, maske, poz, isikOlc(foto, maske), { plaka: { ...plaka, yuzey }, katlar: dokuKatlari(doku, 7), dizilim: "duz", enCm: 180, boyCm: 60, tur: "tezgah", cevrik: false, aciklik: 1, ...ek });
  const al = (u: number, v: number) => {
    const [x, y] = kareden(k)(u, v);
    const i = (Math.round(y) * G + Math.round(x)) * 4;
    return [...c.subarray(i, i + 3)];
  };
  return { c, al, maske };
}
const oda = (tez: (x: number) => number) => resim((x, y) => (dortgenIci(x, y) ? [tez(x), tez(x), tez(x)] : [200, 200, 200]));
const ic = dortgen(tezgah(), G, Y);
const dortgenIci = (x: number, y: number) => ic[y * G + x] > 0.5;
const duz = (r: number, g: number, b: number) => resim(() => [r, g, b], 600, 380);

describe("kaplama", () => {
  it("maske dışında fotoğraf bayt bayt aynı kalır", () => {
    const f = oda(() => 120), { c, maske } = calistir(f, duz(250, 10, 10));
    for (let i = 0; i < maske.length; i++) if (maske[i] === 0) expect([...c.subarray(i * 4, i * 4 + 3)]).toEqual([...f.data.subarray(i * 4, i * 4 + 3)]);
  });
  it("taşın rengi eski tezgâhın renginden bağımsız: koyu ve açık tezgâhta aynı taş yakın çıkar", () => {
    const [a, b] = [60, 180].map((t) => calistir(oda(() => t), duz(230, 228, 224)).al(0.5, 0.5)[0]);
    expect(Math.abs(a - b)).toBeLessThan(30);
  });
  it("yüzeye düşen gölge taşın üstünde de durur", () => {
    const { al } = calistir(oda((x) => (x < G / 2 ? 70 : 150)), duz(230, 228, 224));
    expect(al(0.15, 0.5)[0]).toBeLessThan(al(0.85, 0.5)[0] * 0.75);
  });
  it("damar gerçek ölçüde: 30 cm'lik kare desen 180 cm tezgâhta 6 kez görünür", () => {
    // 600 piksel = 300 cm: 30 cm = 60 piksel
    const { al } = calistir(oda(() => 150), resim((x) => (Math.floor(x / 60) % 2 ? [240, 240, 240] : [20, 20, 20]), 600, 380));
    let gecis = 0;
    for (let i = 1, o = al(0.02, 0.6)[0] > 120; i < 97; i++) {
      const s = al(0.02 + i * 0.01, 0.6)[0] > 120;
      if (s !== o) gecis++;
      o = s;
    }
    expect(gecis).toBeGreaterThanOrEqual(5);
    expect(gecis).toBeLessThanOrEqual(7);
  });
  it("cilalı koyu taş arka duvarı yansıtır, honlu belirgin daha az", () => {
    const f = oda(() => 100), siyah = duz(8, 8, 8);
    const [c, h] = (["cilali", "honlu"] as const).map((yuzey) => calistir(f, siyah, { yuzey }).al(0.5, 0.3)[0]);
    expect(c).toBeGreaterThan(h * 1.25);
    expect(calistir(f, siyah, { yuzey: "cilali", tur: "duvar" }).al(0.5, 0.3)[0]).toBeLessThan(h);
  });
  it("kelebekte ek yeri ortadadır ve iki yan aynalıdır", () => {
    const { al } = calistir(oda(() => 150), resim((x) => [40 + (x / 600) * 200, 120, 120], 600, 380), { dizilim: "ikili", plaka: { enCm: 90, boyCm: 60, yuzey: "honlu" } });
    for (const d of [0.1, 0.25, 0.4]) expect(Math.abs(al(0.5 - d, 0.5)[0] - al(0.5 + d, 0.5)[0])).toBeLessThan(8);
  });
});

describe("fotoğraf uyarısı", () => {
  const desen = (a: number, b: number) => resim((x, y) => ((x >> 2) + (y >> 2)) % 2 ? [a, a, a] : [b, b, b]);
  it.each([["net", desen(90, 200), null], ["karanlık", desen(5, 40), "karanlik"], ["bulanık", resim((x) => [100 + (x / G) * 60, 120, 120]), "bulanik"]] as const)("%s", (_a, r, beklenen) =>
    expect(fotoUyarisi(parlaklikCikar(r), G, Y)).toBe(beklenen),
  );
});
