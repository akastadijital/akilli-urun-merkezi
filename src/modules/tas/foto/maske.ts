// Yüzey maskesi: modelin 256×256 kaba sonucunu fotoğrafın kenarlarına oturtur ve yüzeyin dört köşesini önerir. Saf hesap.
import { koselerGecerli, type Kose, type Koseler } from "../duzelt";

/** Kutu ortalaması (r yarıçap), kayan toplamla: süre yarıçaptan bağımsızdır. */
export function bulanik(k: Float32Array, g: number, y: number, r: number): Float32Array {
  const ara = new Float32Array(k.length), c = new Float32Array(k.length);
  for (let j = 0; j < y; j++) {
    let t = 0, n = 0;
    const s = j * g;
    for (let i = 0; i < Math.min(r, g); i++) { t += k[s + i]; n++; }
    for (let i = 0; i < g; i++) {
      if (i + r < g) { t += k[s + i + r]; n++; }
      if (i - r - 1 >= 0) { t -= k[s + i - r - 1]; n--; }
      ara[s + i] = t / n;
    }
  }
  for (let i = 0; i < g; i++) {
    let t = 0, n = 0;
    for (let j = 0; j < Math.min(r, y); j++) { t += ara[j * g + i]; n++; }
    for (let j = 0; j < y; j++) {
      if (j + r < y) { t += ara[(j + r) * g + i]; n++; }
      if (j - r - 1 >= 0) { t -= ara[(j - r - 1) * g + i]; n--; }
      c[j * g + i] = t / n;
    }
  }
  return c;
}

/** Kare maskeyi fotoğraf boyuna çift doğrusal büyütür (0..1). */
export function buyut(m: ArrayLike<number>, kenar: number, g: number, y: number): Float32Array {
  const c = new Float32Array(g * y);
  for (let j = 0; j < y; j++) {
    const fy = Math.min(kenar - 1, Math.max(0, ((j + 0.5) / y) * kenar - 0.5)), y0 = fy | 0, y1 = Math.min(kenar - 1, y0 + 1), b = fy - y0;
    for (let i = 0; i < g; i++) {
      const fx = Math.min(kenar - 1, Math.max(0, ((i + 0.5) / g) * kenar - 0.5)), x0 = fx | 0, x1 = Math.min(kenar - 1, x0 + 1), a = fx - x0;
      c[j * g + i] =
        ((m[y0 * kenar + x0] * (1 - a) + m[y0 * kenar + x1] * a) * (1 - b) + (m[y1 * kenar + x0] * (1 - a) + m[y1 * kenar + x1] * a) * b) / 255;
    }
  }
  return c;
}

/** Yönlendirilmiş süzgeç: maske kenarı fotoğraftaki kenara (musluk, evye, tezgâh ucu) yapışır. `isik`: 0..1 parlaklık. */
export function kenaraOturt(maske: Float32Array, isik: Float32Array, g: number, y: number): Float32Array {
  const r = Math.max(2, Math.round(Math.max(g, y) / 110)), eps = 4e-4;
  const carp = (a: Float32Array, b: Float32Array) => a.map((x, i) => x * b[i]);
  const mI = bulanik(isik, g, y, r), mP = bulanik(maske, g, y, r);
  const II = bulanik(carp(isik, isik), g, y, r), IP = bulanik(carp(isik, maske), g, y, r);
  const a = new Float32Array(g * y), b = new Float32Array(g * y);
  for (let i = 0; i < a.length; i++) {
    a[i] = (IP[i] - mI[i] * mP[i]) / (II[i] - mI[i] * mI[i] + eps);
    b[i] = mP[i] - a[i] * mI[i];
  }
  const mA = bulanik(a, g, y, r), mB = bulanik(b, g, y, r);
  const c = new Float32Array(g * y);
  for (let i = 0; i < c.length; i++) {
    const x = Math.min(1, Math.max(0, (mA[i] * isik[i] + mB[i] - 0.3) / 0.4));
    c[i] = x * x * (3 - 2 * x);
  }
  return c;
}

const kesisim = (a: Kose, b: Kose, c: Kose, d: Kose): Kose | null => {
  const x1 = b[0] - a[0], y1 = b[1] - a[1], x2 = d[0] - c[0], y2 = d[1] - c[1];
  const p = x1 * y2 - y1 * x2;
  if (Math.abs(p) < 1e-6) return null;
  const t = ((c[0] - a[0]) * y2 - (c[1] - a[1]) * x2) / p;
  return [a[0] + t * x1, a[1] + t * y1];
};
const alan = (a: Kose, b: Kose, c: Kose) => Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;

/** Her kenarı, yakınındaki bütün sınır noktalarına en iyi uyan doğruya çevirir: tek pikselin basamağı yönü bozmasın. */
function dogrult(z: Kose[], sinir: Kose[], yakin: number): Kose[] {
  for (let tur = 0; tur < 3; tur++) {
    const dogru = z.map((a, i): [Kose, Kose] => {
      const b = z[(i + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / l, dy = (b[1] - a[1]) / l;
      const p = sinir.filter(([x, y]) => {
        const t = (x - a[0]) * dx + (y - a[1]) * dy;
        return t > l * 0.03 && t < l * 0.97 && Math.abs((x - a[0]) * dy - (y - a[1]) * dx) < yakin;
      });
      if (p.length < 6) return [a, b];
      const mx = p.reduce((s, q) => s + q[0], 0) / p.length, my = p.reduce((s, q) => s + q[1], 0) / p.length;
      let xx = 0, xy = 0, yy = 0;
      for (const [x, y] of p) {
        xx += (x - mx) ** 2;
        xy += (x - mx) * (y - my);
        yy += (y - my) ** 2;
      }
      const aci = Math.atan2(2 * xy, xx - yy) / 2;
      return [[mx, my], [mx + Math.cos(aci), my + Math.sin(aci)]];
    });
    const yeni = dogru.map((d, i) => kesisim(...dogru[(i + 3) % 4], ...d));
    if (yeni.some((k, i) => !k || Math.hypot(k[0] - z[i][0], k[1] - z[i][1]) > yakin * 12)) return z;
    z = yeni as Kose[];
  }
  return z;
}

/**
 * Maskeyi saran dörtgen: dışbükey zarfın kenarları, en az alan ekleyenden başlanarak dörde iner. Önündeki eşya yüzünden
 * eksik kalan köşe böylece uzatılarak bulunur. Sıra: sol arka, sağ arka, sağ ön, sol ön (arka = fotoğrafta üstteki kenar).
 */
export function koseOner(maske: Float32Array, g: number, y: number): Koseler | null {
  const n: Kose[] = [];
  const adim = Math.max(1, Math.round(y / 300));
  for (let j = 0; j < y; j += adim) {
    let ilk = -1, son = -1;
    for (let i = 0; i < g; i++) if (maske[j * g + i] > 0.5) {
      if (ilk < 0) ilk = i;
      son = i;
    }
    if (ilk >= 0) n.push([ilk, j], [son, j]);
  }
  if (n.length < 8) return null;
  const sinirNoktalari = [...n];
  n.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const yarim = (s: Kose[]) => {
    const h: Kose[] = [];
    for (const p of s) {
      while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (p[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (p[0] - h[h.length - 2][0]) <= 0) h.pop();
      h.push(p);
    }
    return h.slice(0, -1);
  };
  let z = [...yarim(n), ...yarim([...n].reverse())];
  while (z.length > 4) {
    let en: { i: number; yer: Kose; ek: number } | null = null;
    for (let i = 0; i < z.length; i++) {
      const a = z[(i + z.length - 1) % z.length], b = z[i], c = z[(i + 1) % z.length], d = z[(i + 2) % z.length];
      const k = kesisim(a, b, d, c);
      if (!k) continue;
      // Kesişim kenarın dış tarafında olmalı
      if ((c[0] - b[0]) * (k[1] - b[1]) - (c[1] - b[1]) * (k[0] - b[0]) > 0) continue;
      const ek = alan(b, c, k);
      if (!en || ek < en.ek) en = { i, yer: k, ek };
    }
    if (!en) return null;
    const { i, yer } = en, j = (i + 1) % z.length;
    z = z.map((p, s) => (s === i ? yer : p)).filter((_, s) => s !== j);
  }
  if (z.length < 4) return null;
  z = dogrult(z, sinirNoktalari, Math.max(3, g / 100));
  const sinir = ([a, b]: Kose): Kose => [Math.min(1.4 * g, Math.max(-0.4 * g, a)), Math.min(1.4 * y, Math.max(-0.4 * y, b))];
  const s = z.map(sinir);
  // Saat yönü (y aşağı) ve üstteki kenar başta
  let bas = 0;
  for (let i = 1; i < 4; i++) if (s[i][1] + s[(i + 1) % 4][1] < s[bas][1] + s[(bas + 1) % 4][1]) bas = i;
  const k = [0, 1, 2, 3].map((i) => s[(bas + i) % 4]) as Koseler;
  return koselerGecerli(k) ? k : null;
}
