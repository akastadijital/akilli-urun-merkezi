// Sahip: A. Parçanın referansı (yalnızca Node): 3D modelden çizilen görünüşlerin parmak izleri ve seçim kartındaki küçük resim.
import sharp from "sharp";
import { izleriYaz } from "./benzerlik";
import { ciz, yonler, type Yuzey } from "./ciz";
import { KENAR, parmakIzi } from "./model";

/** 42 görünüş ve lekeli zemin gerçek fotoğraf sınavında seçildi (docs/oneriler/2026-12-26-parca-tanima.md). */
export const GORUNUS = 42;
const RESIM_KENARI = 192;
const ZEMIN = 158; // ciz.ts zemin rengi

/** Zemini yumuşak renk lekeleriyle doldurur: fotoğrafta parçanın arkası hiçbir zaman düz gri değildir. */
async function lekeliZemin(g: Uint8Array, tohum: number): Promise<Uint8Array> {
  let t = tohum + 1;
  const rasgele = () => (t = (t * 48271) % 2147483647) % 256;
  const leke = await sharp(Uint8Array.from({ length: 7 * 7 * 3 }, rasgele), { raw: { width: 7, height: 7, channels: 3 } })
    .resize(KENAR, KENAR, { kernel: "cubic" })
    .raw()
    .toBuffer();
  const s = Uint8Array.from(g);
  for (let i = 0; i < s.length; i += 3) if (s[i] === ZEMIN && s[i + 1] === ZEMIN && s[i + 2] === ZEMIN) s.set(leke.subarray(i, i + 3), i);
  return s;
}

export interface Gorunus {
  /** base64, 8 bit (benzerlik.ts) */
  izler: string;
  /** Küçük resim: WebP, base64 */
  resim: string;
}

export async function gorunusHazirla(yuzeyler: readonly Yuzey[]): Promise<Gorunus> {
  const izler: Float32Array[] = [];
  const yon = yonler(GORUNUS);
  for (let i = 0; i < GORUNUS; i += 6) {
    const grup = await Promise.all(yon.slice(i, i + 6).map((y, j) => lekeliZemin(ciz(yuzeyler, y, KENAR, i + j), i + j)));
    izler.push(...(await parmakIzi(grup)));
  }
  const ham = ciz(yuzeyler, [0.8, 0.6, 1], RESIM_KENARI);
  const resim = await sharp(ham, { raw: { width: RESIM_KENARI, height: RESIM_KENARI, channels: 3 } }).webp({ quality: 80 }).toBuffer();
  return { izler: izleriYaz(izler), resim: resim.toString("base64") };
}
