// Sahip: A. Fotoğrafın parmak izini parçaların parmak izleriyle karşılaştırır (saf; test edilir).
import { BOY } from "./model";

/** Birim vektörleri 8 bite indirip art arda base64 yazar (veritabanı satırı ~29 KB). */
export function izleriYaz(izler: readonly Float32Array[]): string {
  const b = new Int8Array(izler.length * BOY);
  izler.forEach((v, i) => {
    let enb = 1e-9;
    for (const x of v) enb = Math.max(enb, Math.abs(x));
    for (let k = 0; k < BOY; k++) b[i * BOY + k] = Math.round((v[k] / enb) * 127);
  });
  return Buffer.from(b.buffer).toString("base64");
}

/** Bozuk ya da boş kayıt: boş liste. */
export function izleriOku(metin: string): Float32Array[] {
  const h = Buffer.from(metin, "base64");
  if (h.length === 0 || h.length % BOY !== 0) return [];
  return Array.from({ length: h.length / BOY }, (_, i) => {
    const v = Float32Array.from({ length: BOY }, (_, k) => h.readInt8(i * BOY + k));
    const u = Math.hypot(...v) || 1;
    return v.map((x) => x / u);
  });
}

const carpim = (a: Float32Array, b: Float32Array) => {
  let t = 0;
  for (let k = 0; k < BOY; k++) t += a[k] * b[k];
  return t;
};

/** Parçanın puanı: fotoğrafın herhangi bir karesinin en çok benzediği görünüş. */
export function puan(foto: readonly Float32Array[], izler: readonly Float32Array[]): number {
  let enIyi = -1;
  for (const g of izler) for (const f of foto) enIyi = Math.max(enIyi, carpim(f, g));
  return enIyi;
}

/** En çok benzeyen `n` parça, benzerlik sırasıyla. */
export function sirala<T extends { izler: readonly Float32Array[] }>(foto: readonly Float32Array[], parcalar: readonly T[], n: number): (T & { puan: number })[] {
  return parcalar
    .map((p) => ({ ...p, puan: puan(foto, p.izler) }))
    .sort((a, b) => b.puan - a.puan)
    .slice(0, n);
}
