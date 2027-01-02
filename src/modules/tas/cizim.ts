// Plakayı mekân görselindeki taş yüzeylere gerçek ölçüsüyle yerleştirir. Saf piksel hesabı: WebGL gerekmez, her
// telefonda aynı sonucu verir, Node'da sınanır. Görseller scripts/tas/mekan.py çıktısıdır: doğrusal ışığın karekökü / TAVAN.
import type { Dizilim } from "./tip";

export const TAVAN = 4; // mekan.py ile aynı

export type Nokta = [number, number];
export interface TasYuzeyi {
  enCm: number;
  boyCm: number;
  /** Plaka dik durur (duvar kaplaması) */
  dik: boolean;
  /** Görsele göre 0..1: sol üst, sağ üst, sağ alt, sol alt */
  kose: [Nokta, Nokta, Nokta, Nokta];
  /** Komşu yüzeyin deseni burada sürer (tablanın kalınlığı): komşunun ölçüsü ve bu yüzeyin onun içindeki başlangıcı (cm) */
  devam?: { x: number; y: number; enCm: number; boyCm: number };
}
export interface Resim {
  data: Uint8ClampedArray | Uint8Array;
  width: number;
  height: number;
}
export interface MekanResimleri {
  sahne: Resim;
  isik: Resim;
  /** Yüzeyin yansıması: cilalıda net, honluda bulanık */
  parlak: Resim;
}

/** Dört köşeden birim kareye perspektif dönüşümü (görsel noktası → yüzeyde 0..1). */
export function perspektif(k: TasYuzeyi["kose"]): (x: number, y: number) => Nokta {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = k;
  const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3;
  const p = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / p, h = (dx1 * sy - sx * dy1) / p;
  const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, d = y1 - y0 + g * y1, e = y3 - y0 + h * y3;
  // Ters matris (ek matris; ortak çarpan sadeleşir)
  const A = e - y0 * h, B = x0 * h - b, C = b * y0 - x0 * e;
  const D = y0 * g - d, E = a - x0 * g, F = x0 * d - a * y0;
  const G = d * h - e * g, H = b * g - a * h, I = a * e - b * d;
  return (x, y) => {
    const w = G * x + H * y + I;
    return [(A * x + B * y + C) / w, (D * x + E * y + F) / w];
  };
}

/**
 * Yüzeydeki noktanın plakanın neresine geldiği (0..1). Kelebekte ek yeri tam ortadadır ve iki yanı aynalıdır.
 * `ek`: en yakın ek yerine uzaklık (cm).
 */
export function plakadakiYer(
  x: number, y: number,
  yuzey: Pick<TasYuzeyi, "enCm" | "boyCm" | "dik">,
  plaka: { enCm: number; boyCm: number },
  dizilim: Dizilim,
): { u: number; v: number; ek: number } {
  const en = yuzey.dik ? plaka.boyCm : plaka.enCm;
  const boy = yuzey.dik ? plaka.enCm : plaka.boyCm;
  const sutun = (x - yuzey.enCm / 2) / en + (dizilim === "duz" ? 0.5 : 0);
  // Düşey: 4'lüde ek yeri ortada; değilse yüksek duvarda plaka yerden başlar, alçak yüzeyde ortalanır.
  const satir =
    dizilim === "dortlu" ? (y - yuzey.boyCm / 2) / boy : yuzey.boyCm > boy ? (y - yuzey.boyCm) / boy : (y - yuzey.boyCm / 2) / boy + 0.5;
  const i = Math.floor(sutun), j = Math.floor(satir);
  let a = sutun - i, b = satir - j;
  const ek = Math.min(a, 1 - a) * en;
  const ekY = Math.min(b, 1 - b) * boy;
  if (dizilim !== "duz" && i & 1) a = 1 - a;
  if (dizilim === "dortlu" && j & 1) b = 1 - b;
  return yuzey.dik ? { u: b, v: 1 - a, ek: Math.min(ek, ekY) } : { u: a, v: b, ek: Math.min(ek, ekY) };
}

const yuzeydekiYer = (x: number, y: number, s: TasYuzeyi, plaka: { enCm: number; boyCm: number }, dizilim: Dizilim) =>
  s.devam ? plakadakiYer(x + s.devam.x, y + s.devam.y, { ...s.devam, dik: s.dik }, plaka, dizilim) : plakadakiYer(x, y, s, plaka, dizilim);

export interface Harita {
  /** Taş görünen pikseller */
  piksel: Uint32Array;
  yuzey: Uint8Array;
  x: Float32Array;
  y: Float32Array;
  /** Pikselin yüzeyde kapladığı kenar (cm) */
  iz: Float32Array;
}

/** Mekân başına bir kez: hangi piksel hangi yüzeyin neresi. */
export function haritaCikar(sahne: Resim, yuzeyler: TasYuzeyi[]): Harita {
  const { width: G, height: Y, data } = sahne;
  let n = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] < 255) n++;
  const h: Harita = { piksel: new Uint32Array(n), yuzey: new Uint8Array(n), x: new Float32Array(n), y: new Float32Array(n), iz: new Float32Array(n) };
  const ters = yuzeyler.map((s) => perspektif(s.kose));
  let k = 0;
  for (let py = 0; py < Y; py++) {
    for (let px = 0; px < G; px++) {
      const i = py * G + px;
      if (data[i * 4 + 3] === 255) continue;
      const fx = (px + 0.5) / G, fy = (py + 0.5) / Y;
      let sec = 0, enAz = Infinity, u = 0, v = 0;
      for (let s = 0; s < ters.length; s++) {
        const [a, b] = ters[s](fx, fy);
        const disari = Math.max(0, -a, a - 1, -b, b - 1);
        if (disari < enAz) [sec, enAz, u, v] = [s, disari, a, b];
        if (disari === 0) break;
      }
      const s = yuzeyler[sec];
      const [a1, b1] = ters[sec](fx + 1 / G, fy);
      const [a2, b2] = ters[sec](fx, fy + 1 / Y);
      const alan = Math.abs((a1 - u) * (b2 - v) - (a2 - u) * (b1 - v)) * s.enCm * s.boyCm;
      const uzun = Math.max(Math.hypot((a1 - u) * s.enCm, (b1 - v) * s.boyCm), Math.hypot((a2 - u) * s.enCm, (b2 - v) * s.boyCm));
      h.piksel[k] = i;
      h.yuzey[k] = sec;
      h.x[k] = Math.min(1, Math.max(0, u)) * s.enCm;
      h.y[k] = Math.min(1, Math.max(0, v)) * s.boyCm;
      // Çok yatık yüzeyde (adanın yanı) uzun kenar belirler; yoksa damar çizgilenir.
      h.iz[k++] = Math.max(Math.sqrt(alan), uzun * 0.6);
    }
  }
  return h;
}

/** Dokunun yarıya indirilmiş kopyaları: uzak yüzeyde damar titremesin. */
export function dokuKatlari(doku: Resim, adet = 5): Resim[] {
  const katlar = [doku];
  while (katlar.length < adet) {
    const o = katlar[katlar.length - 1];
    const g = o.width >> 1, y = o.height >> 1;
    if (g < 8 || y < 8) break;
    const d = new Uint8ClampedArray(g * y * 4);
    for (let j = 0; j < y; j++)
      for (let i = 0; i < g; i++) {
        const a = (j * 2 * o.width + i * 2) * 4, b = a + o.width * 4, c = (j * g + i) * 4;
        for (let k = 0; k < 4; k++) d[c + k] = (o.data[a + k] + o.data[a + 4 + k] + o.data[b + k] + o.data[b + 4 + k] + 2) >> 2;
      }
    katlar.push({ data: d, width: g, height: y });
  }
  return katlar;
}

export const dogrusal = Float32Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
const isiktan = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2 * TAVAN);
const ADIM = 1024;
// Ton eğrisi: orta tonlar değişmez (taşın rengi kaymaz), parlak yerler yumuşak doyar.
const ton = Uint8Array.from({ length: TAVAN * 2 * ADIM + 1 }, (_, i) => {
  const x = i / ADIM;
  const t = x <= 0.6 ? x : 0.6 + 0.4 * Math.tanh((x - 0.6) / 0.4);
  return Math.round(255 * (t <= 0.0031308 ? 12.92 * t : 1.055 * t ** (1 / 2.4) - 0.055));
});
export const kodla = (x: number) => ton[Math.min(ton.length - 1, (x * ADIM + 0.5) | 0)];

export function boya(
  cikti: Uint8ClampedArray,
  r: MekanResimleri,
  harita: Harita,
  yuzeyler: TasYuzeyi[],
  katlar: Resim[],
  plaka: { enCm: number; boyCm: number },
  dizilim: Dizilim,
): void {
  const { data: S } = r.sahne;
  for (let i = 0; i < S.length; i += 4) {
    if (S[i + 3] !== 255) continue;
    cikti[i] = kodla(isiktan[S[i]]);
    cikti[i + 1] = kodla(isiktan[S[i + 1]]);
    cikti[i + 2] = kodla(isiktan[S[i + 2]]);
    cikti[i + 3] = 255;
  }
  const cmBasina = katlar[0].width / plaka.enCm;
  const L = r.isik.data, P = r.parlak.data;
  for (let n = 0; n < harita.piksel.length; n++) {
    const y = yuzeydekiYer(harita.x[n], harita.y[n], yuzeyler[harita.yuzey[n]], plaka, dizilim);
    const iz = harita.iz[n];
    const kat = katlar[Math.min(katlar.length - 1, Math.max(0, Math.round(Math.log2(Math.max(iz * cmBasina, 1)))))];
    const { width: g, height: h, data: D } = kat;
    const fx = Math.min(g - 1.001, Math.max(0, y.u * g - 0.5)), fy = Math.min(h - 1.001, Math.max(0, y.v * h - 0.5));
    const x0 = fx | 0, y0 = fy | 0, ax = fx - x0, ay = fy - y0;
    const a = (y0 * g + x0) * 4, b = a + g * 4;
    // 2 mm derz: piksel daha büyükse payı kadar koyulaşır.
    const derz = y.ek < Math.max(0.1, iz / 2) ? 1 - 0.55 * Math.min(1, 0.2 / iz) : 1;
    const i = harita.piksel[n] * 4;
    const al = S[i + 3] / 255;
    for (let c = 0; c < 3; c++) {
      const t = (D[a + c] * (1 - ax) + D[a + 4 + c] * ax) * (1 - ay) + (D[b + c] * (1 - ax) + D[b + 4 + c] * ax) * ay;
      const tas = dogrusal[(t + 0.5) | 0] * derz * isiktan[L[i + c]] + isiktan[P[i + c]];
      cikti[i + c] = kodla(tas * (1 - al) + isiktan[S[i + c]] * al);
    }
    cikti[i + 3] = 255;
  }
}
