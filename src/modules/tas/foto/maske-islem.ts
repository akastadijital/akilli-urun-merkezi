// Maskeyi elle düzeltme: dokunuşun sonucunu ekleme/çıkarma, fırça ve dörtgen. Her işlem yeni maske döndürür (geri alınabilir).
import type { Koseler, Kose } from "../duzelt";

export const birlestir = (eski: Float32Array | null, yeni: Float32Array, ekle: boolean): Float32Array =>
  !eski ? (ekle ? yeni : new Float32Array(yeni.length)) : eski.map((v, i) => (ekle ? Math.max(v, yeni[i]) : Math.min(v, 1 - yeni[i])));

/** Kalın çizgi; kenarı yumuşaktır. */
export function firca(eski: Float32Array | null, g: number, y: number, iz: Kose[], r: number, ekle: boolean): Float32Array {
  const c = eski ? eski.slice() : new Float32Array(g * y);
  const nokta = iz.length === 1 ? [iz[0], iz[0]] : iz;
  for (let s = 1; s < nokta.length; s++) {
    const [[ax, ay], [bx, by]] = [nokta[s - 1], nokta[s]];
    const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy || 1;
    for (let j = Math.max(0, Math.floor(Math.min(ay, by) - r)); j < Math.min(y, Math.max(ay, by) + r + 1); j++)
      for (let i = Math.max(0, Math.floor(Math.min(ax, bx) - r)); i < Math.min(g, Math.max(ax, bx) + r + 1); i++) {
        const t = Math.min(1, Math.max(0, ((i - ax) * dx + (j - ay) * dy) / l));
        const pay = Math.min(1, Math.max(0, (r - Math.hypot(i - ax - t * dx, j - ay - t * dy)) / 2 + 0.5));
        const k = j * g + i;
        c[k] = ekle ? Math.max(c[k], pay) : Math.min(c[k], 1 - pay);
      }
  }
  return c;
}

/** Dört köşenin içi (dışbükey, saat yönünde). */
export function dortgen(k: Koseler, g: number, y: number): Float32Array {
  const c = new Float32Array(g * y);
  const kenar = k.map((a, i) => {
    const b = k[(i + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l, a[0], a[1]];
  });
  for (let j = 0; j < y; j++)
    for (let i = 0; i < g; i++) {
      let d = 1;
      for (const [nx, ny, ax, ay] of kenar) d = Math.min(d, (i + 0.5 - ax) * nx + (j + 0.5 - ay) * ny + 0.5);
      if (d > 0) c[j * g + i] = d;
    }
  return c;
}
