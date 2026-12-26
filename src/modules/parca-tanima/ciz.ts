// Sahip: A. Parça görüntüsü çizici (yalnızca Node, ekran kartı gerekmez): parçayı çevresinden eşit dağılmış yönlerden çizer.
// Fotoğraf tanıma bu görüntülerle karşılaştırır; sınav da aynı çizimle yapıldı.

/** Aynı malzemeli yüzey: `konum` ve `normal` her üçgen için 9 sayı (dünya uzayında, sıralı). */
export interface Yuzey {
  konum: Float32Array;
  normal: Float32Array;
  /** 0–1, sRGB */
  renk: [number, number, number];
}

export type V3 = [number, number, number];

const ZEMIN = 0.62;
/** Parçanın uzun kenarının çevresindeki boşluk: modelin eğitildiği kadraj. */
export const KADRAJ = 1.15;
/** Işık yönü: bakış yönüne göre sağ ve yukarı kayması. */
const ISIKLAR = [
  [0.6, 0.7],
  [-0.6, 0.4],
  [0.1, -0.5],
] as const;

const carp = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const birim = (a: V3): V3 => {
  const u = Math.hypot(...a) || 1;
  return [a[0] / u, a[1] / u, a[2] / u];
};
const topla = (a: V3, b: V3, k: number, c: V3 = [0, 0, 0], l = 0): V3 => [a[0] + k * b[0] + l * c[0], a[1] + k * b[1] + l * c[1], a[2] + k * b[2] + l * c[2]];

/** Küre üzerinde eşit dağılmış `n` bakış yönü (Fibonacci). */
export function yonler(n: number): V3[] {
  return Array.from({ length: n }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    const a = i * Math.PI * (3 - Math.sqrt(5));
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  });
}

/** Yüzeylerin `yon`den görünüşü: kare RGB (kenar × kenar × 3 bayt). Parça kadraja sığdırılır. */
export function ciz(yuzeyler: readonly Yuzey[], yon: V3, kenar: number, isikNo = 0): Uint8Array {
  const n = kenar * 2; // iki kat büyük çizilip küçültülür (kenar yumuşatma)
  const ileri = birim(yon);
  const sag = birim(carp(Math.abs(ileri[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0], ileri));
  const yukari = carp(ileri, sag);
  const min: V3 = [Infinity, Infinity, Infinity];
  const max: V3 = [-Infinity, -Infinity, -Infinity];
  for (const { konum } of yuzeyler)
    for (let i = 0; i < konum.length; i++) {
      const k = i % 3;
      if (konum[i] < min[k]) min[k] = konum[i];
      if (konum[i] > max[k]) max[k] = konum[i];
    }
  const orta: V3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  const uzak = (Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) || 1) * 3; // hafif perspektif: yakından çekim

  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  const izdusum = yuzeyler.map(({ konum }) => {
    const p = new Float32Array(konum.length);
    for (let i = 0; i < konum.length; i += 3) {
      const x = konum[i] - orta[0];
      const y = konum[i + 1] - orta[1];
      const z = konum[i + 2] - orta[2];
      const d = uzak - (x * ileri[0] + y * ileri[1] + z * ileri[2]);
      const u = (x * sag[0] + y * sag[1] + z * sag[2]) / d;
      const v = -(x * yukari[0] + y * yukari[1] + z * yukari[2]) / d;
      p[i] = u;
      p[i + 1] = v;
      p[i + 2] = uzak / d;
      if (u < x0) x0 = u;
      if (u > x1) x1 = u;
      if (v < y0) y0 = v;
      if (v > y1) y1 = v;
    }
    return p;
  });
  const olcek = n / (Math.max(x1 - x0, y1 - y0, 1e-9) * KADRAJ);
  const ox = n / 2 - ((x0 + x1) / 2) * olcek;
  const oy = n / 2 - ((y0 + y1) / 2) * olcek;

  const [ks, ky] = ISIKLAR[isikNo % ISIKLAR.length];
  const isik = birim(topla(ileri, sag, ks, yukari, ky));
  const yari = birim(topla(isik, ileri, 1));
  const derinlik = new Float32Array(n * n);
  const tuval = new Float32Array(n * n * 3).fill(ZEMIN);
  yuzeyler.forEach(({ konum, normal, renk }, s) => {
    const p = izdusum[s];
    for (let t = 0; t + 8 < konum.length; t += 9) {
      const ax = p[t] * olcek + ox;
      const ay = p[t + 1] * olcek + oy;
      const bx = p[t + 3] * olcek + ox;
      const by = p[t + 4] * olcek + oy;
      const cx = p[t + 6] * olcek + ox;
      const cy = p[t + 7] * olcek + oy;
      const alan = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
      if (!(Math.abs(alan) > 1e-9)) continue;
      const u0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5));
      const u1 = Math.min(n - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
      const v0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5));
      const v1 = Math.min(n - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
      for (let v = v0; v <= v1; v++)
        for (let u = u0; u <= u1; u++) {
          const px = u + 0.5 - ax;
          const py = v + 0.5 - ay;
          const b = (px * (cy - ay) - (cx - ax) * py) / alan;
          const c = ((bx - ax) * py - px * (by - ay)) / alan;
          const a = 1 - b - c;
          if (a < -1e-6 || b < -1e-6 || c < -1e-6) continue;
          const z = a * p[t + 2] + b * p[t + 5] + c * p[t + 8];
          const yer = v * n + u;
          if (z <= derinlik[yer]) continue;
          derinlik[yer] = z;
          let nx = a * normal[t] + b * normal[t + 3] + c * normal[t + 6];
          let ny = a * normal[t + 1] + b * normal[t + 4] + c * normal[t + 7];
          let nz = a * normal[t + 2] + b * normal[t + 5] + c * normal[t + 8];
          const boy = Math.hypot(nx, ny, nz) || 1;
          const on = nx * ileri[0] + ny * ileri[1] + nz * ileri[2] < 0 ? -1 / boy : 1 / boy; // iki yüz de aydınlanır
          nx *= on;
          ny *= on;
          nz *= on;
          const yayik = Math.max(0, nx * isik[0] + ny * isik[1] + nz * isik[2]);
          const dolgu = Math.max(0, nx * ileri[0] + ny * ileri[1] + nz * ileri[2]);
          const parlak = Math.max(0, nx * yari[0] + ny * yari[1] + nz * yari[2]) ** 24 * 0.18;
          const g = 0.22 + 0.55 * yayik + 0.25 * dolgu;
          for (let k = 0; k < 3; k++) tuval[yer * 3 + k] = Math.min(1, renk[k] * g + parlak);
        }
    }
  });
  const cikti = new Uint8Array(kenar * kenar * 3);
  for (let v = 0; v < kenar; v++)
    for (let u = 0; u < kenar; u++)
      for (let k = 0; k < 3; k++) {
        const i = (v * 2 * n + u * 2) * 3 + k;
        cikti[(v * kenar + u) * 3 + k] = Math.round(((tuval[i] + tuval[i + 3] + tuval[i + n * 3] + tuval[i + n * 3 + 3]) / 4) * 255);
      }
  return cikti;
}
