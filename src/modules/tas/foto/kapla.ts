// Plakayı alıcının kendi fotoğrafındaki yüzeye işler. Saf piksel hesabı: telefonda, sunucuya gitmeden çalışır.
// Eski yüzeyin rengi ve deseni atılır, üstündeki ışık (gölge, aydınlık geçişi) tutulur; cilalı taşta arka duvar yansır.
import { dogrusal, dokuKatlari, kodla, plakadakiYer, type Resim } from "../cizim";
import type { Dizilim, Yuzey } from "../tip";
import { bulanik } from "./maske";
import type { Poz } from "./poz";

export type YuzeyTuru = "tezgah" | "duvar" | "zemin";

export interface FotoIsigi {
  /** Yüzeye düşen ışık; `kucuk` kenarlı ızgarada */
  golge: Float32Array;
  g: number;
  y: number;
  /** Tam beyaz bir yüzeyin bu ışıkta vereceği renk (doğrusal) */
  beyaz: [number, number, number];
  /** Fotoğrafın küçültülmüş kopyaları: bulanık yansıma için */
  katlar: Resim[];
}

const ORAN = 4;
const parlaklik = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const yuzde = (d: number[], p: number) => (d.length ? d.sort((a, b) => a - b)[Math.min(d.length - 1, Math.floor(p * d.length))] : 0);
const yumusak = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Fotoğraf ve maske değişince bir kez. */
export function isikOlc(foto: Resim, maske: Float32Array): FotoIsigi {
  const { width: G, height: Y, data } = foto;
  const g = Math.ceil(G / ORAN), y = Math.ceil(Y / ORAN);
  const L = new Float32Array(g * y), M = new Float32Array(g * y), R = new Float32Array(g * y * 3);
  let x0 = g, x1 = 0, y0 = y, y1 = 0;
  for (let j = 0; j < y; j++)
    for (let i = 0; i < g; i++) {
      let r = 0, ye = 0, b = 0, m = 1, n = 0;
      for (let q = j * ORAN; q < Math.min(Y, (j + 1) * ORAN); q++)
        for (let p = i * ORAN; p < Math.min(G, (i + 1) * ORAN); p++) {
          const k = (q * G + p) * 4;
          r += dogrusal[data[k]];
          ye += dogrusal[data[k + 1]];
          b += dogrusal[data[k + 2]];
          m = Math.min(m, maske[q * G + p]);
          n++;
        }
      const o = j * g + i;
      R.set([r / n, ye / n, b / n], o * 3);
      L[o] = parlaklik(r / n, ye / n, b / n);
      if (m > 0.9) {
        M[o] = 1;
        [x0, x1, y0, y1] = [Math.min(x0, i), Math.max(x1, i), Math.min(y0, j), Math.max(y1, j)];
      }
    }
  // Maskeyle ağırlıklı ortalama: öndeki eşyanın rengi yüzeye bulaşmaz.
  const agirlikli = (r: number, yedek?: Float32Array) => {
    let p: Float32Array = L.map((v, i) => v * M[i]), a: Float32Array = M;
    for (let t = 0; t < 2; t++) [p, a] = [bulanik(p, g, y, r), bulanik(a, g, y, r)];
    return p.map((v, i) => {
      const w = Math.min(1, a[i] * 8); // ağırlık azsa (kenar, eşya altı) geniş ortalamaya yumuşak geçer
      return yedek ? (w > 0 ? (v / a[i]) * w : 0) + yedek[i] * (1 - w) : a[i] > 1e-5 ? v / a[i] : 0;
    });
  };
  const uzun = Math.max(g, y);
  let ortalama = 0, adet = 0;
  for (let i = 0; i < M.length; i++) if (M[i]) {
    ortalama += L[i];
    adet++;
  }
  const cok = agirlikli(Math.round(uzun * 0.2), new Float32Array(g * y).fill(adet ? ortalama / adet : 0.2));
  const genis = agirlikli(Math.max(4, Math.round(uzun * 0.05)), cok);
  const dar = agirlikli(Math.max(2, Math.round(uzun * 0.008)), genis);
  const ic: number[] = [];
  let sapma = 0;
  for (let i = 0; i < M.length; i++)
    if (M[i]) {
      ic.push(genis[i]);
      sapma += Math.abs(L[i] - dar[i]) / (dar[i] + 0.01);
    }
  const orta = Math.max(0.004, yuzde(ic, 0.5));
  // Desenli eski yüzeyde damar gölge sanılmasın diye geniş ortalama, düz yüzeyde eşya gölgesi kalsın diye dar ortalama.
  const desen = yumusak(0.05, 0.16, ic.length ? sapma / ic.length : 0);

  // Ortamın beyazı: yüzeyin çevresindeki açık, patlamamış noktalar.
  const pg = Math.round((x1 - x0) * 0.6) + 8, py = Math.round((y1 - y0) * 1.2) + 8;
  const cevre: number[] = [];
  for (let j = Math.max(0, y0 - py); j < Math.min(y, y1 + py); j++)
    for (let i = Math.max(0, x0 - pg); i < Math.min(g, x1 + pg); i++) if (!M[j * g + i] && L[j * g + i] < 0.93) cevre.push(L[j * g + i]);
  const acik = yuzde(cevre, 0.9);
  const E = Math.min(1.15, Math.max(0.12, orta / 0.82, Math.min(acik / 0.8, orta * 24)));
  const renk = [0, 0, 0];
  let n = 0;
  for (let j = Math.max(0, y0 - py); j < Math.min(y, y1 + py); j++)
    for (let i = Math.max(0, x0 - pg); i < Math.min(g, x1 + pg); i++) {
      const k = j * g + i, l = L[k];
      if (l < 0.45 * E || l > 0.93) continue;
      const [a, b, c] = [R[k * 3] / l, R[k * 3 + 1] / l, R[k * 3 + 2] / l];
      if (Math.max(a, b, c) - Math.min(a, b, c) > 0.75) continue;
      renk[0] += a;
      renk[1] += b;
      renk[2] += c;
      n++;
    }
  // Işığın rengi yarı yarıya alınır: telefon beyaz dengesini zaten kısmen düzeltir.
  const ton = (k: number) => (n > 20 ? 1 + (renk[k] / n - 1) * 0.55 : 1);

  // Koyu parlak yüzeyde aydınlık farkının çoğu yansımadır, ışık değil: kısılır.
  const us = Math.min(1, Math.max(0.4, 0.4 + (orta / E) * 1.3));
  const golge = new Float32Array(g * y);
  for (let i = 0; i < golge.length; i++) {
    const s = (dar[i] * (1 - desen) + genis[i] * desen) / orta;
    golge[i] = s > 0 ? Math.min(1.7, Math.max(0.25, s ** us)) : 1;
  }
  const katlar = dokuKatlari(foto, 8);
  return { golge, g, y, beyaz: [E * ton(0), E * ton(1), E * ton(2)], katlar };
}

/** Çift doğrusal örnek; sonuç `c`'ye yazılır (doğrusal ışık). */
function ornekle(r: Resim, x: number, y: number, c: Float32Array): void {
  const { width: g, height: h, data: D } = r;
  const fx = Math.min(g - 1.001, Math.max(0, x - 0.5)), fy = Math.min(h - 1.001, Math.max(0, y - 0.5));
  const x0 = fx | 0, y0 = fy | 0, a = fx - x0, b = fy - y0, p = (y0 * g + x0) * 4, q = p + g * 4;
  for (let k = 0; k < 3; k++)
    c[k] = (dogrusal[D[p + k]] * (1 - a) + dogrusal[D[p + 4 + k]] * a) * (1 - b) + (dogrusal[D[q + k]] * (1 - a) + dogrusal[D[q + 4 + k]] * a) * b;
}

export interface KaplamaSecimi {
  plaka: { enCm: number; boyCm: number; yuzey: Yuzey };
  katlar: Resim[];
  dizilim: Dizilim;
  enCm: number;
  boyCm: number;
  tur: YuzeyTuru;
  /** Damar yüzeyde çeyrek tur döner */
  cevrik: boolean;
  /** Alıcının açıklık ayarı (1 = ölçülen) */
  aciklik: number;
}

/** `cikti` fotoğrafın boyunda RGBA. Maske dışı fotoğraf bayt bayt aynı kalır. */
export function kapla(cikti: Uint8ClampedArray, foto: Resim, maske: Float32Array, poz: Poz, isik: FotoIsigi, s: KaplamaSecimi): void {
  const { width: G, height: Y, data: S } = foto;
  cikti.set(S);
  const yuzey = { enCm: s.enCm, boyCm: s.boyCm, dik: s.cevrik };
  const cmBasina = s.katlar[0].width / s.plaka.enCm;
  const cilali = s.plaka.yuzey === "cilali";
  const tas = new Float32Array(3), yan = new Float32Array(3), yan2 = new Float32Array(3);
  const YK = isik.katlar;
  for (let py = 0; py < Y; py++)
    for (let px = 0; px < G; px++) {
      const i = py * G + px, al = maske[i];
      if (al < 0.004) continue;
      const [u, v] = poz.yuzeyde(px + 0.5, py + 0.5), [u1, v1] = poz.yuzeyde(px + 1.5, py + 0.5), [u2, v2] = poz.yuzeyde(px + 0.5, py + 1.5);
      const e1 = Math.hypot((u1 - u) * s.enCm, (v1 - v) * s.boyCm), e2 = Math.hypot((u2 - u) * s.enCm, (v2 - v) * s.boyCm);
      const iz = Math.min(50, Math.max(Math.sqrt(e1 * e2) * 0.8, Math.max(e1, e2) * 0.5));
      const yer = plakadakiYer(u * s.enCm, v * s.boyCm, yuzey, s.plaka, s.dizilim);
      const kat = s.katlar[Math.min(s.katlar.length - 1, Math.max(0, Math.round(Math.log2(Math.max(iz * cmBasina, 1)))))];
      ornekle(kat, yer.u * kat.width, yer.v * kat.height, tas);
      const derz = yer.ek < Math.max(0.1, iz / 2) ? 1 - 0.55 * Math.min(1, 0.2 / iz) : 1;
      const gx = Math.min(isik.g - 1.001, Math.max(0, px / ORAN - 0.5)), gy = Math.min(isik.y - 1.001, Math.max(0, py / ORAN - 0.5));
      const a = gx - (gx | 0), b = gy - (gy | 0), q = (gy | 0) * isik.g + (gx | 0), W = isik.golge;
      const golge = (W[q] * (1 - a) + W[q + 1] * a) * (1 - b) + (W[q + isik.g] * (1 - a) + W[q + isik.g + 1] * a) * b;

      // Yansıma payı: taşın 0,04'lük tabanı, yatık bakışta artar (Schlick). Honlu yüzeyde dağınık ve zayıf.
      let pay = 0;
      if (s.tur !== "duvar") {
        const { yer: ny, diklik } = poz.yansima(u, v);
        pay = (0.045 + 0.955 * (1 - diklik) ** 5) * (cilali ? 1 : 0.35);
        if (ny) {
          // Yansıma gerilen yerde (yatık köşe) çizgilenir: gerilme kadar bulanık kattan okunur.
          const alt = poz.yansima(u2, v2).yer, sag = poz.yansima(u1, v1).yer;
          const gerilme = Math.max(1, alt ? Math.hypot(alt[0] - ny[0], alt[1] - ny[1]) : 1, sag ? Math.hypot(sag[0] - ny[0], sag[1] - ny[1]) : 1);
          const uzak = Math.max(0, v) * (cilali ? 1.2 : 2) + Math.log2(gerilme);
          const kt = Math.min(YK.length - 1.001, (cilali ? 1.6 : 4) + uzak), k0 = kt | 0, kf = kt - k0;
          ornekle(YK[k0], (ny[0] / G) * YK[k0].width, (ny[1] / Y) * YK[k0].height, yan);
          ornekle(YK[k0 + 1], (ny[0] / G) * YK[k0 + 1].width, (ny[1] / Y) * YK[k0 + 1].height, yan2);
          for (let k = 0; k < 3; k++) yan[k] = yan[k] * (1 - kf) + yan2[k] * kf;
        } else for (let k = 0; k < 3; k++) yan[k] = isik.beyaz[k] * 0.45;
      }
      const o = i * 4;
      for (let k = 0; k < 3; k++) {
        const c = kodla(tas[k] * derz * isik.beyaz[k] * golge * s.aciklik * (1 - pay) + yan[k] * pay);
        cikti[o + k] = al > 0.996 ? c : S[o + k] * (1 - al) + c * al;
      }
      cikti[o + 3] = 255;
    }
}
