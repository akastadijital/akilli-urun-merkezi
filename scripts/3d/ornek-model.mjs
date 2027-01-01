// Sahip: B. Örnek (sahte) paketleme makinesi GLB'si üretir: public/3d/ornek-pk-200.glb
// Gerçek müşteri modeli değildir. Her parça tek mesh + tek malzemedir; malzeme ve düğüm adı = parts.tag
// (sözleşme: docs/sozlesmeler.md bölüm 2). Viewer3D tıklanan noktadaki malzeme adından parçayı bulur.
// Bir parçanın içindeki farklı yüzeyler (çelik, boya, kauçuk, ekran) küçük bir renk paletinden gelir: her köşe
// paletteki kareyi UV ile gösterir. Böylece parça başına tek malzeme kuralı bozulmadan gerçekçi görünür.
// Çalıştır: node scripts/3d/ornek-model.mjs && npm run 3d -- golge public/3d/ornek-pk-200.glb public/3d/ornek-pk-200.glb (dosya boyutu değişirse katalog.ts ve seed.sql'deki sayıyı güncelle)
import { mkdirSync, statSync } from "node:fs";
import { dirname } from "node:path";
import { Document, NodeIO, PropertyType } from "@gltf-transform/core";
import { KHRMaterialsClearcoat, KHRMeshQuantization } from "@gltf-transform/extensions";
import { dedup, quantize, weld } from "@gltf-transform/functions";
import sharp from "sharp";

const CIKTI = "public/3d/ornek-pk-200.glb";

// ad: [sRGB renk, metallik, pürüz, vernik (boya ve ekran camı üstündeki parlak kat)]
const PALET = {
  boya: ["#cdd2d7", 0, 0.36, 0.45],
  boyaKoyu: ["#39424d", 0, 0.45, 0.3],
  mavi: ["#1f5fbf", 0, 0.35, 0.5],
  celik: ["#c9cdd1", 1, 0.3],
  celikMat: ["#a9afb5", 1, 0.48],
  siyah: ["#17191c", 0, 0.55],
  bant: ["#24282c", 0, 0.8],
  karton: ["#b98a5a", 0, 0.9],
  koliBandi: ["#d8c08c", 0, 0.3],
  ekran: ["#0b1a2c", 0, 0.08, 0.6],
  ekranMavi: ["#38a0ff", 0, 0.25],
  ekranYesil: ["#35c77b", 0, 0.25],
  beyaz: ["#f3f5f6", 0, 0.35],
  sari: ["#f5b800", 0, 0.38, 0.5],
  kirmizi: ["#cf1b1b", 0, 0.3, 0.5],
  pirinc: ["#c79a4b", 1, 0.32],
};
const ADLAR = Object.keys(PALET);
const KARE = 8;

const parcalar = new Map();
const parca = (tag) => {
  if (!parcalar.has(tag)) parcalar.set(tag, { pos: [], nor: [], uv: [], idx: [] });
  return parcalar.get(tag);
};

const cikar = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const capraz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const birim = (v) => {
  const u = Math.hypot(...v) || 1;
  return v.map((x) => x / u);
};
/** Dönüş (derece; x, sonra y, sonra z). */
const dondur = ([x, y, z], [rx, ry, rz]) => {
  const [a, b, c] = [rx, ry, rz].map((v) => (v * Math.PI) / 180);
  [y, z] = [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
  [x, z] = [x * Math.cos(b) + z * Math.sin(b), -x * Math.sin(b) + z * Math.cos(b)];
  [x, y] = [x * Math.cos(c) - y * Math.sin(c), x * Math.sin(c) + y * Math.cos(c)];
  return [x, y, z];
};

/** Yerel köşeleri parçaya ekler. `grup`: taşınan alt takım ({ merkez, don }); parça önce kendi, sonra grubun yerine oturur. */
function ekle(tag, renk, koseler, normaller, ucgenler, merkez, don = [0, 0, 0], grup) {
  const p = parca(tag);
  const taban = p.pos.length / 3;
  const u = (ADLAR.indexOf(renk) + 0.5) / ADLAR.length;
  const yer = (v) => {
    let q = dondur(v, don).map((x, i) => x + merkez[i]);
    if (grup) q = dondur(q, grup.don).map((x, i) => x + grup.merkez[i]);
    return q;
  };
  const yon = (v) => (grup ? dondur(dondur(v, don), grup.don) : dondur(v, don));
  for (const k of koseler) p.pos.push(...yer(k));
  for (const n of normaller) {
    p.nor.push(...birim(yon(n)));
    p.uv.push(u, 0.5);
  }
  for (const i of ucgenler) p.idx.push(taban + i);
}

/**
 * Pahlı kutu: kenardaki dar yüzeyler ışığı yakalar, düz kutunun oyuncak görünüşü gider. Köşe başına üç nokta, her biri
 * kendi yüzünün yönünü taşır; pah iki yüz arasında yumuşak geçer (yuvarlak kenar görünür, ek köşe gerekmez).
 */
function kutu(tag, renk, [sx, sy, sz], merkez, { pah = 0.006, don, grup } = {}) {
  const h = [sx / 2, sy / 2, sz / 2];
  // Milimetrik ayrıntıda (çizgi, etiket) pah görünmez: düz kutu yeter, dosya küçülür.
  const p = Math.min(...h) < 0.0035 ? 0 : Math.min(pah, ...h.map((v) => v * 0.45));
  const K = [];
  const N = [];
  const U = [];
  // no(köşe işaretleri, eksen): o köşenin `eksen` yüzündeki noktası
  const no = (is, e) => is.reduce((t, s, i) => t + (s > 0 ? 1 << i : 0), 0) * 3 + e;
  for (let k = 0; k < 8; k++) {
    const is = [0, 1, 2].map((i) => (k & (1 << i) ? 1 : -1));
    for (let e = 0; e < 3; e++) {
      K.push(is.map((s, i) => s * (i === e ? h[i] : h[i] - p)));
      N.push([0, 1, 2].map((i) => (i === e ? is[i] : 0)));
    }
  }
  const cokgen = (ks) => {
    const n = capraz(cikar(K[ks[1]], K[ks[0]]), cikar(K[ks[2]], K[ks[0]]));
    const orta = ks.reduce((t, k) => t.map((v, i) => v + K[k][i]), [0, 0, 0]);
    if (n[0] * orta[0] + n[1] * orta[1] + n[2] * orta[2] < 0) ks = [...ks].reverse();
    for (let i = 1; i < ks.length - 1; i++) U.push(ks[0], ks[i], ks[i + 1]);
  };
  const isaret = (e, se, a, sa, b, sb) => {
    const v = [0, 0, 0];
    [v[e], v[a], v[b]] = [se, sa, sb];
    return v;
  };
  for (let e = 0; e < 3; e++) {
    const [a, b] = [(e + 1) % 3, (e + 2) % 3];
    for (const s of [-1, 1]) cokgen([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => no(isaret(e, s, a, x, b, y), e)));
    if (p === 0) continue;
    for (const sa of [-1, 1])
      for (const sb of [-1, 1]) {
        const [eksi, arti] = [-1, 1].map((se) => isaret(e, se, a, sa, b, sb));
        cokgen([no(eksi, a), no(arti, a), no(arti, b), no(eksi, b)]);
      }
  }
  if (p > 0) for (let k = 0; k < 8; k++) cokgen([k * 3, k * 3 + 1, k * 3 + 2]);
  ekle(tag, renk, K, N, U, merkez, don, grup);
}

/** Döner gövde: [yarıçap, y] profili y ekseni etrafında çevrilir; profil kenarları keskin, çevre pürüzsüz. */
function torna(tag, renk, profil, merkez, { dilim = 18, don, grup } = {}) {
  const K = [];
  const N = [];
  const U = [];
  for (let i = 0; i < profil.length - 1; i++) {
    const [r0, y0] = profil[i];
    const [r1, y1] = profil[i + 1];
    const [nr, ny] = [y1 - y0, r0 - r1];
    const t = K.length;
    // Kapak (yarıçapı 0'dan başlayan ya da 0'da biten düz halka): tek merkezli yelpaze, yarı köşe.
    if (y0 === y1 && (r0 === 0 || r1 === 0)) {
      const r = Math.max(r0, r1);
      K.push([0, y0, 0]);
      N.push([0, ny, 0]);
      for (let s = 0; s < dilim; s++) {
        const a = (s / dilim) * 2 * Math.PI;
        K.push([r * Math.cos(a), y0, r * Math.sin(a)]);
        N.push([0, ny, 0]);
        const [b, c] = [t + 1 + s, t + 1 + ((s + 1) % dilim)];
        U.push(...(r0 === 0 ? [t, b, c] : [t, c, b]));
      }
      continue;
    }
    for (let s = 0; s < dilim; s++) {
      const a = (s / dilim) * 2 * Math.PI;
      const [c, d] = [Math.cos(a), Math.sin(a)];
      K.push([r0 * c, y0, r0 * d], [r1 * c, y1, r1 * d]);
      N.push([nr * c, ny, nr * d], [nr * c, ny, nr * d]);
    }
    for (let s = 0; s < dilim; s++) {
      const [q, w] = [t + s * 2, t + ((s + 1) % dilim) * 2];
      if (r0 > 0) U.push(q, q + 1, w);
      if (r1 > 0) U.push(w, q + 1, w + 1);
    }
  }
  ekle(tag, renk, K, N, U, merkez, don, grup);
}
const silindir = (tag, renk, r, boy, merkez, o = {}) => {
  const p = Math.min(o.pah ?? 0.003, r * 0.4, boy * 0.4);
  const h = boy / 2;
  torna(tag, renk, [[0, -h], [r - p, -h], [r, -h + p], [r, h - p], [r - p, h], [0, h]], merkez, o);
};
const X = [0, 0, 90]; // y eksenini x'e yatırır
const Z = [90, 0, 0]; // y eksenini z'ye yatırır

// --- Gövde: kabin, kapılar, ayaklar, koruyucu çerçeve, kapama kafası, ikaz kulesi ---
const G = "govde";
kutu(G, "boya", [1.2, 0.68, 0.6], [0, 0.48, 0], { pah: 0.012 });
kutu(G, "boyaKoyu", [1.14, 0.05, 0.54], [0, 0.125, 0]);
kutu(G, "celikMat", [1.22, 0.022, 0.62], [0, 0.831, 0], { pah: 0.004 });
kutu(G, "mavi", [1.204, 0.034, 0.604], [0, 0.775, 0], { pah: 0.003 });
for (const x of [-0.5, 0.5])
  for (const z of [-0.23, 0.23]) {
    torna(G, "siyah", [[0, 0], [0.042, 0], [0.045, 0.004], [0.04, 0.016], [0.016, 0.026], [0, 0.026]], [x, 0, z], { dilim: 20 });
    silindir(G, "celik", 0.011, 0.09, [x, 0.062, z], { dilim: 12 });
    silindir(G, "celikMat", 0.02, 0.014, [x, 0.092, z], { dilim: 6 });
  }
for (const s of [-1, 1]) {
  kutu(G, "boya", [0.56, 0.56, 0.016], [s * 0.292, 0.46, 0.304], { pah: 0.005 });
  silindir(G, "celik", 0.008, 0.16, [s * 0.05, 0.5, 0.336], { dilim: 12 });
  for (const y of [0.43, 0.57]) silindir(G, "celik", 0.006, 0.026, [s * 0.05, y, 0.323], { don: Z, dilim: 10 });
  for (const y of [0.26, 0.66]) kutu(G, "siyah", [0.012, 0.05, 0.014], [s * 0.566, y, 0.314], { pah: 0.003 });
}
for (let i = 0; i < 7; i++) kutu(G, "siyah", [0.24, 0.009, 0.005], [0.36, 0.25 + i * 0.022, 0.312], { pah: 0.002 });
kutu(G, "beyaz", [0.12, 0.05, 0.003], [-0.44, 0.67, 0.3125], { pah: 0.001 });
kutu(G, "mavi", [0.1, 0.012, 0.002], [-0.44, 0.682, 0.3145], { pah: 0.0005 });
for (const x of [-0.31, 0.31])
  for (const z of [-0.27, 0.27]) {
    kutu(G, "celikMat", [0.036, 0.52, 0.036], [x, 1.1, z], { pah: 0.004 });
    kutu(G, "boyaKoyu", [0.06, 0.012, 0.06], [x, 0.848, z], { pah: 0.002 });
  }
for (const z of [-0.27, 0.27]) kutu(G, "celikMat", [0.6, 0.026, 0.026], [0, 1.2, z], { pah: 0.004 });
kutu(G, "boya", [0.7, 0.2, 0.62], [0, 1.46, 0], { pah: 0.014 });
kutu(G, "mavi", [0.704, 0.026, 0.624], [0, 1.39, 0], { pah: 0.003 });
for (let i = 0; i < 5; i++) kutu(G, "siyah", [0.2, 0.008, 0.005], [-0.18, 1.44 + i * 0.02, 0.311], { pah: 0.002 });
silindir(G, "celik", 0.028, 0.22, [0, 1.27, 0], { dilim: 24 });
silindir(G, "siyah", 0.045, 0.05, [0, 1.345, 0], { dilim: 24 });
kutu(G, "celikMat", [0.09, 0.035, 0.3], [0, 1.155, 0], { pah: 0.005 });
kutu(G, "pirinc", [0.05, 0.02, 0.28], [0, 1.128, 0], { pah: 0.004 });
silindir(G, "celik", 0.009, 0.06, [0.24, 1.59, -0.18], { dilim: 12 });
["ekranYesil", "sari", "kirmizi"].forEach((r, i) => silindir(G, r, 0.027, 0.036, [0.24, 1.638 + i * 0.04, -0.18], { dilim: 20 }));
silindir(G, "siyah", 0.028, 0.012, [0.24, 1.746, -0.18], { dilim: 20 });

// --- Konveyör: bant, tamburlar, yan profiller, kılavuz çubukları, motor, koliler ---
const C = "konveyor";
kutu(C, "bant", [1.72, 0.012, 0.33], [0, 0.986, 0], { pah: 0.003 });
kutu(C, "bant", [1.72, 0.01, 0.33], [0, 0.912, 0], { pah: 0.003 });
kutu(C, "celikMat", [1.62, 0.05, 0.31], [0, 0.95, 0], { pah: 0.003 });
for (const x of [-0.86, 0.86]) silindir(C, "bant", 0.043, 0.33, [x, 0.949, 0], { don: Z, dilim: 24 });
for (const z of [-0.182, 0.182]) {
  kutu(C, "celik", [1.8, 0.08, 0.02], [0, 0.95, z], { pah: 0.005 });
  kutu(C, "siyah", [1.66, 0.012, 0.004], [0, 0.95, z + Math.sign(z) * 0.0105], { pah: 0.001 });
  silindir(C, "celik", 0.008, 1.64, [0, 1.045, z * 0.92], { don: X, dilim: 12 });
  for (const x of [-0.72, -0.42, 0.42, 0.72]) {
    silindir(C, "celikMat", 0.006, 0.07, [x, 1.015, z], { dilim: 10 });
    silindir(C, "siyah", 0.012, 0.02, [x, 1.045, z * 0.95], { dilim: 12 });
  }
  for (const x of [-0.86, 0.86]) silindir(C, "celikMat", 0.018, 0.012, [x, 0.949, z + Math.sign(z) * 0.014], { don: Z, dilim: 6 });
  for (const x of [-0.45, 0.45]) kutu(C, "boyaKoyu", [0.05, 0.075, 0.022], [x, 0.878, z], { pah: 0.003 });
}
kutu(C, "boyaKoyu", [0.1, 0.1, 0.11], [0.76, 0.865, 0.1]);
silindir(C, "mavi", 0.045, 0.2, [0.76, 0.865, -0.05], { don: Z, dilim: 24 });
for (let i = 0; i < 6; i++) silindir(C, "mavi", 0.049, 0.006, [0.76, 0.865, -0.115 + i * 0.024], { don: Z, dilim: 24 });
silindir(C, "siyah", 0.047, 0.03, [0.76, 0.865, -0.16], { don: Z, dilim: 24 });
for (const x of [-0.66, -0.03, 0.6]) {
  kutu(C, "karton", [0.2, 0.13, 0.2], [x, 1.057, 0], { pah: 0.003 });
  if (x > -0.5) {
    kutu(C, "koliBandi", [0.203, 0.0015, 0.042], [x, 1.1225, 0], { pah: 0.0004 });
    for (const s of [-1, 1]) kutu(C, "koliBandi", [0.0015, 0.045, 0.042], [x + s * 0.1005, 1.1, 0], { pah: 0.0004 });
  }
  kutu(C, "beyaz", [0.07, 0.045, 0.0015], [x + 0.03, 1.06, 0.1005], { pah: 0.0004 });
}

// --- Kontrol paneli: kol, kasa, ekran, düğmeler ---
const P = "kontrol_paneli";
const PG = { merkez: [0.62, 1.25, 0.42], don: [-10, 12, 0] };
silindir(P, "celik", 0.016, 0.3, [0.455, 1.25, 0.32], { don: [0, 28, 90], dilim: 16 });
silindir(P, "siyah", 0.028, 0.06, [0.325, 1.25, 0.25], { dilim: 18 });
silindir(P, "siyah", 0.026, 0.05, [0.585, 1.25, 0.385], { dilim: 18 });
kutu(P, "boyaKoyu", [0.36, 0.28, 0.045], [0, 0, 0], { pah: 0.01, grup: PG });
kutu(P, "celikMat", [0.33, 0.25, 0.006], [0, 0, 0.0235], { pah: 0.003, grup: PG });
kutu(P, "ekran", [0.3, 0.17, 0.006], [0, 0.027, 0.0265], { pah: 0.002, grup: PG });
const cizgi = (renk, g, y, x, dy) => kutu(P, renk, [g, y, 0.0016], [x, dy, 0.0302], { pah: 0.0004, grup: PG });
cizgi("ekranMavi", 0.28, 0.018, 0, 0.096);
cizgi("beyaz", 0.07, 0.006, -0.095, 0.096);
[0.03, 0.052, 0.04, 0.066, 0.058, 0.075].forEach((y, i) => cizgi(i === 5 ? "ekranYesil" : "ekranMavi", 0.014, y, -0.125 + i * 0.022, -0.04 + y / 2));
[0.062, 0.03, -0.002].forEach((y, i) => {
  cizgi("boyaKoyu", 0.115, 0.025, 0.077, y);
  cizgi(i === 0 ? "ekranYesil" : "ekranMavi", 0.01, 0.01, 0.031, y);
  cizgi("beyaz", 0.06, 0.005, 0.077, y);
});
["ekranYesil", "beyaz", "beyaz", "sari"].forEach((r, i) => {
  silindir(P, "celik", 0.015, 0.008, [-0.105 + i * 0.07, -0.09, 0.029], { don: Z, dilim: 20, grup: PG });
  silindir(P, r, 0.011, 0.01, [-0.105 + i * 0.07, -0.09, 0.033], { don: Z, dilim: 20, grup: PG });
});

// --- Acil stop: sarı kutu, kırmızı mantar buton ---
const A = "acil_stop";
kutu(A, "sari", [0.11, 0.13, 0.07], [0.46, 0.907, 0.262], { pah: 0.008 });
kutu(A, "siyah", [0.112, 0.01, 0.072], [0.46, 0.852, 0.262], { pah: 0.003 });
silindir(A, "celik", 0.03, 0.01, [0.46, 0.912, 0.3], { don: Z, dilim: 24 });
silindir(A, "siyah", 0.018, 0.02, [0.46, 0.912, 0.312], { don: Z, dilim: 20 });
torna(A, "kirmizi", [[0, 0], [0.036, 0], [0.04, 0.005], [0.04, 0.012], [0.036, 0.019], [0.026, 0.024], [0.012, 0.0265], [0, 0.027]], [0.46, 0.912, 0.32], { don: Z, dilim: 24 });

// --- Basınç sensörü: manifold, gösterge, altıgen gövde, soket ve hat ---
const S = "basinc_sensoru";
const SX = -0.42;
kutu(S, "celikMat", [0.13, 0.09, 0.1], [SX, 1.46, 0.12], { pah: 0.006 });
silindir(S, "pirinc", 0.024, 0.025, [SX, 1.517, 0.12], { dilim: 6 });
silindir(S, "celik", 0.03, 0.08, [SX, 1.568, 0.12], { dilim: 24 });
silindir(S, "sari", 0.0305, 0.02, [SX, 1.572, 0.12], { dilim: 24, pah: 0.001 });
silindir(S, "siyah", 0.019, 0.05, [SX, 1.632, 0.12], { dilim: 20 });
torna(S, "siyah", [[0.013, 0], [0.013, 0.02], [0.008, 0.035], [0, 0.035]], [SX, 1.655, 0.12], { dilim: 16 });
silindir(S, "siyah", 0.058, 0.03, [SX, 1.46, 0.184], { don: Z, dilim: 24 });
silindir(S, "celik", 0.06, 0.008, [SX, 1.46, 0.197], { don: Z, dilim: 24 });
silindir(S, "beyaz", 0.051, 0.004, [SX, 1.46, 0.2005], { don: Z, dilim: 24, pah: 0.0005 });
for (let i = 0; i < 9; i++) {
  const a = ((-120 + i * 30) * Math.PI) / 180;
  kutu(S, i > 6 ? "kirmizi" : "siyah", [0.003, 0.009, 0.001], [SX + Math.sin(a) * 0.043, 1.46 + Math.cos(a) * 0.043, 0.2032], { pah: 0.0002, don: [0, 0, 120 - i * 30] });
}
kutu(S, "kirmizi", [0.004, 0.04, 0.0015], [SX + 0.008, 1.476, 0.2042], { pah: 0.0004, don: [0, 0, -28] });
silindir(S, "siyah", 0.007, 0.004, [SX, 1.46, 0.205], { don: Z, dilim: 14 });
silindir(S, "pirinc", 0.015, 0.03, [SX, 1.402, 0.12], { dilim: 6 });
silindir(S, "celik", 0.009, 0.56, [SX, 1.12, 0.12], { dilim: 14 });
silindir(S, "pirinc", 0.015, 0.03, [SX, 0.857, 0.12], { dilim: 6 });

// --- Dosya ---
const kareDoku = (piksel) =>
  sharp(Buffer.from(ADLAR.flatMap((a) => Array(KARE).fill(piksel(PALET[a])).flat())), { raw: { width: ADLAR.length * KARE, height: 1, channels: 3 } })
    .resize(ADLAR.length * KARE, KARE, { kernel: "nearest", fit: "fill" })
    .png({ compressionLevel: 9 })
    .toBuffer();
const renkDoku = await kareDoku(([h]) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
const yuzeyDoku = await kareDoku(([, m, r, v = 0]) => [Math.round(v * 255), Math.round(r * 255), Math.round(m * 255)]);

const doc = new Document();
const buffer = doc.createBuffer();
const sahne = doc.createScene("pk-200");
const kok = doc.createNode("pk-200");
sahne.addChild(kok);
const renkler = doc.createTexture("palet-renk").setImage(renkDoku).setMimeType("image/png");
const yuzeyler = doc.createTexture("palet-yuzey").setImage(yuzeyDoku).setMimeType("image/png");
const vernik = doc.createExtension(KHRMaterialsClearcoat);
let ucgen = 0;
for (const [tag, { pos, nor, uv, idx }] of parcalar) {
  ucgen += idx.length / 3;
  const dizi = (tur, a) => doc.createAccessor().setType(tur).setArray(a).setBuffer(buffer);
  const malzeme = doc.createMaterial(tag).setBaseColorTexture(renkler).setMetallicRoughnessTexture(yuzeyler).setMetallicFactor(1).setRoughnessFactor(1);
  // Mipmap yok: küçülünce komşu karelerin rengi birbirine karışmasın.
  for (const bilgi of [malzeme.getBaseColorTextureInfo(), malzeme.getMetallicRoughnessTextureInfo()]) bilgi.setMinFilter(9729).setMagFilter(9729).setWrapS(33071).setWrapT(33071);
  const kat = vernik.createClearcoat().setClearcoatFactor(1).setClearcoatRoughnessFactor(0.12).setClearcoatTexture(yuzeyler);
  kat.getClearcoatTextureInfo().setMinFilter(9729).setMagFilter(9729).setWrapS(33071).setWrapT(33071);
  malzeme.setExtension("KHR_materials_clearcoat", kat);
  const prim = doc
    .createPrimitive()
    .setAttribute("POSITION", dizi("VEC3", new Float32Array(pos)))
    .setAttribute("NORMAL", dizi("VEC3", new Float32Array(nor)))
    .setAttribute("TEXCOORD_0", dizi("VEC2", new Float32Array(uv)))
    .setIndices(dizi("SCALAR", new Uint16Array(idx)))
    .setMaterial(malzeme);
  kok.addChild(doc.createNode(tag).setMesh(doc.createMesh(tag).addPrimitive(prim)));
}

mkdirSync(dirname(CIKTI), { recursive: true });
// Malzemeler birleştirilmez: malzeme adı parçanın etiketidir. Yüzey yönü ve palet konumu tam duyarlık istemez; köşe konumu tam kalır (npm run 3d -- hazirla onu da küçültür).
await doc.transform(weld(), dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.TEXTURE] }), quantize({ pattern: /^(NORMAL|TEXCOORD_0)$/, quantizeNormal: 8, quantizeTexcoord: 12 }));
doc.createExtension(KHRMeshQuantization).setRequired(true);
await new NodeIO().registerExtensions([KHRMeshQuantization, KHRMaterialsClearcoat]).write(CIKTI, doc);
console.log(`yazıldı: ${CIKTI} (${statSync(CIKTI).size} bayt, ${ucgen} üçgen)`);
