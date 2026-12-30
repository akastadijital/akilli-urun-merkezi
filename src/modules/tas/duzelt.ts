// Plaka fotoğrafını düzeltir: elle çekilmiş (eğik, perspektifli) fotoğrafta işaretlenen dört köşe tam dikdörtgen olur.
// Saf hesap; tuval ve dosya işi çağırandadır. Mekân çizimi plakanın gerçek en/boy oranına dayandığı için gerekir.
import type { Resim } from "./cizim";

export type Kose = [number, number];
/** Sol üst, sağ üst, sağ alt, sol alt (plakanın duruşuna göre; piksel) */
export type Koseler = [Kose, Kose, Kose, Kose];

/** Birim kareden dört köşeye perspektif (0..1 → fotoğraf noktası). */
export function kareden([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]: Koseler): (u: number, v: number) => Kose {
  const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3;
  const p = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / p, h = (dx1 * sy - sx * dy1) / p;
  const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, d = y1 - y0 + g * y1, e = y3 - y0 + h * y3;
  return (u, v) => {
    const w = g * u + h * v + 1;
    return [(a * u + b * v + x0) / w, (d * u + e * v + y0) / w];
  };
}

/** Köşeler saat yönünde ve dışbükey mi (çapraz ya da üst üste gelmiş köşe görüntüyü bozar). */
export function koselerGecerli(k: Koseler): boolean {
  return k.every((_, i) => {
    const [a, b, c] = [k[i], k[(i + 1) % 4], k[(i + 2) % 4]];
    return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > 100;
  });
}

/** Fotoğraf yan çekilmişse plakayı çeyrek tur döndürür: köşelerin sırası kayar. */
export const dondur = ([a, b, c, d]: Koseler): Koseler => [d, a, b, c];

/** Köşe tam plakanın ucuna konamaz: arkadaki zemin kenarda ince çizgi bırakmasın diye bu kadar içeriden alınır. */
const KENAR_PAYI = 0.004;

/** Köşelerin içini `genislik`×`yukseklik` dikdörtgene açar (çift doğrusal örnekleme). */
export function duzelt(kaynak: Resim, koseler: Koseler, genislik: number, yukseklik: number): Uint8ClampedArray<ArrayBuffer> {
  const yer = kareden(koseler);
  const ic = (t: number) => KENAR_PAYI + t * (1 - 2 * KENAR_PAYI);
  const cikti = new Uint8ClampedArray(genislik * yukseklik * 4);
  const { data, width: G, height: Y } = kaynak;
  let i = 0;
  for (let y = 0; y < yukseklik; y++) {
    for (let x = 0; x < genislik; x++) {
      const [ham, hamY] = yer(ic((x + 0.5) / genislik), ic((y + 0.5) / yukseklik));
      const px = Math.min(G - 1, Math.max(0, ham - 0.5)), py = Math.min(Y - 1, Math.max(0, hamY - 0.5));
      const x0 = Math.floor(px), y0 = Math.floor(py);
      const x1 = Math.min(G - 1, x0 + 1), y1 = Math.min(Y - 1, y0 + 1);
      const fx = px - x0, fy = py - y0;
      const a = (y0 * G + x0) * 4, b = (y0 * G + x1) * 4, c = (y1 * G + x0) * 4, d = (y1 * G + x1) * 4;
      for (let k = 0; k < 3; k++)
        cikti[i + k] = (data[a + k] * (1 - fx) + data[b + k] * fx) * (1 - fy) + (data[c + k] * (1 - fx) + data[d + k] * fx) * fy;
      cikti[i + 3] = 255;
      i += 4;
    }
  }
  return cikti;
}
