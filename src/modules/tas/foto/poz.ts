// Fotoğraftaki dört köşeden yüzeyin duruşu: perspektif, en/boy oranı ve yansıyan noktanın fotoğraftaki yeri. Saf hesap.
// Tek fotoğraftan gerçek ölçü çıkmaz; oran çıkar. Alıcı bir kenarı girer, öbürü orandan bulunur.
import { koselerGecerli, type Koseler } from "../duzelt";

type V3 = [number, number, number];
const nokta = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const boyu = (a: V3) => Math.hypot(...a);
const birim = (a: V3): V3 => {
  const n = boyu(a) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
};
const capraz = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Telefonun ana kamerası: odak uzaklığı uzun kenarın yaklaşık 0,75 katı (26–28 mm eşdeğeri). */
const ODAK = 0.75;

export interface Poz {
  /** En / boy (gerçek ölçüde) */
  oran: number;
  /** Fotoğraf noktası → yüzeyde 0..1 (dışarıda da sürer) */
  yuzeyde: (x: number, y: number) => [number, number];
  /** Yüzeydeki noktadan yansıyan ışının arka duvarda çarptığı yerin fotoğraftaki noktası ve bakışın dikliği (0 yatık .. 1 dik) */
  yansima: (u: number, v: number) => { yer: [number, number] | null; diklik: number };
}

/** Köşeler: sol arka, sağ arka, sağ ön, sol ön (piksel). Kullanılamaz köşede null. */
export function pozBul(k: Koseler, genislik: number, yukseklik: number): Poz | null {
  if (!koselerGecerli(k)) return null;
  const cx = genislik / 2, cy = yukseklik / 2;
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = k.map(([x, y]) => [x - cx, y - cy]);
  const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3;
  const p = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / p, h = (dx1 * sy - sx * dy1) / p;
  const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, d = y1 - y0 + g * y1, e = y3 - y0 + h * y3;
  if (![a, b, d, e, g, h].every(Number.isFinite)) return null;
  // Kenarların dik olması odak uzaklığını verir; iki yönde de belirgin perspektif yoksa güvenilmez, telefon varsayılır.
  const uzun = Math.max(genislik, yukseklik);
  const f2 = -(a * b + d * e) / (g * h);
  const f = Math.abs(g) > 0.12 && Math.abs(h) > 0.12 && f2 > (0.55 * uzun) ** 2 && f2 < (1.5 * uzun) ** 2 ? Math.sqrt(f2) : ODAK * uzun;
  const X: V3 = [a / f, d / f, g], Y: V3 = [b / f, e / f, h], T: V3 = [x0 / f, y0 / f, 1];
  const arka = birim(Y);
  let n = birim(capraz(X, Y));
  if (nokta(n, T) > 0) n = [-n[0], -n[1], -n[2]];

  const A = e - y0 * h, B = x0 * h - b, C = b * y0 - x0 * e;
  const D = y0 * g - d, E = a - x0 * g, F = x0 * d - a * y0;
  const G = d * h - e * g, H = b * g - a * h, I = a * e - b * d;
  return {
    oran: Math.min(20, Math.max(0.05, boyu(X) / boyu(Y))),
    yuzeyde: (px, py) => {
      const x = px - cx, y = py - cy, w = G * x + H * y + I;
      return [(A * x + B * y + C) / w, (D * x + E * y + F) / w];
    },
    yansima: (u, v) => {
      const P: V3 = [T[0] + u * X[0] + v * Y[0], T[1] + u * X[1] + v * Y[1], T[2] + u * X[2] + v * Y[2]];
      const bakis = birim(P);
      const c = nokta(bakis, n);
      const r: V3 = [bakis[0] - 2 * c * n[0], bakis[1] - 2 * c * n[1], bakis[2] - 2 * c * n[2]];
      const diklik = Math.min(1, Math.abs(c));
      const hiz = nokta(r, arka);
      if (hiz > -0.02) return { yer: null, diklik };
      const t = nokta([T[0] - P[0], T[1] - P[1], T[2] - P[2]], arka) / hiz;
      const z = P[2] + t * r[2];
      if (!(t >= 0) || z < 0.05) return { yer: null, diklik };
      return { yer: [((P[0] + t * r[0]) / z) * f + cx, ((P[1] + t * r[1]) / z) * f + cy], diklik };
    },
  };
}
