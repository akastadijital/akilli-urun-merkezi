// Stüdyo ışık haritası üretir: public/3d/studyo.hdr (Radiance RGBE, 256×128, eşdikdörtgen).
// Kendi üretimimizdir (telif yok). Metal ve boyalı yüzey, yansıtacak ışık paneli bulunca gerçekçi görünür: üstte geniş
// yumuşak panel, solda ana panel (içi kenara doğru söner), sağda ve arkada ince şerit, aralarda koyu duvar, altta açık zemin.
// Çalıştır: node scripts/3d/studyo-isik.mjs
import { writeFileSync } from "node:fs";

const EN = 256;
const BOY = 128;
const CIKTI = "public/3d/studyo.hdr";
const D = Math.PI / 180;

const yumusak = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Kenarı yumuşak dikdörtgen panel; açılar derece, `kenar` geçiş genişliği. */
const panel = (az, el, { a, e, gen, yuk, kenar }) => {
  const da = Math.abs(((az - a + 540) % 360) - 180);
  return (1 - yumusak(gen / 2 - kenar, gen / 2 + kenar, da)) * (1 - yumusak(yuk / 2 - kenar, yuk / 2 + kenar, Math.abs(el - e)));
};

/** Bir yöndeki ışık (doğrusal RGB). az: 0 = +z (ön), 90 = +x (sağ); el: -90 alt, 90 üst. */
function isik(az, el) {
  // Koyu stüdyo duvarı: panellerle arasındaki fark yüzeylere hacim verir. Açık zemin alttan hafif doldurur.
  const taban = el < 0 ? 0.22 + 0.11 * yumusak(4, 55, -el) : 0.13 + 0.11 * yumusak(5, 80, el);
  const ufuk = 0.1 * Math.exp(-((el / 6) ** 2)); // ufukta koyu bant: metalde keskin kenar çizgisi
  let [r, g, b] = [taban - ufuk, taban - ufuk, taban - ufuk];
  const ekle = (k, c) => ((r += k * c[0]), (g += k * c[1]), (b += k * c[2]));
  // Panelin içi düz değildir: bir kenardan öbürüne söner, yansıması gerçek softbox gibi akar.
  const ic = (p, yon) => 0.55 + 0.45 * yumusak(-0.5, 0.5, yon * (((az - p.a + 540) % 360) - 180) / p.gen);
  ekle(2.8 * yumusak(54, 70, el) * (0.7 + 0.3 * Math.cos((az + 50) * D)), [1, 0.99, 0.97]);
  const ana = { a: -82, e: 30, gen: 56, yuk: 50, kenar: 4 };
  ekle(8 * panel(az, el, ana) * ic(ana, -1), [1, 0.985, 0.955]);
  const serit = { a: 84, e: 28, gen: 16, yuk: 72, kenar: 3 };
  ekle(4.4 * panel(az, el, serit), [0.93, 0.965, 1]);
  const on = { a: 30, e: 18, gen: 34, yuk: 20, kenar: 9 };
  ekle(0.9 * panel(az, el, on), [1, 1, 1]);
  const arka = { a: 172, e: 34, gen: 110, yuk: 18, kenar: 4 };
  ekle(5.5 * panel(az, el, arka) * ic(arka, 1), [0.95, 0.98, 1]);
  return [r, g, b];
}

function rgbe([r, g, b]) {
  const m = Math.max(r, g, b);
  if (m < 1e-32) return [0, 0, 0, 0];
  const e = Math.ceil(Math.log2(m) + 1e-9);
  const k = 256 / 2 ** e;
  return [r, g, b].map((v) => Math.min(255, Math.floor(v * k))).concat(e + 128);
}

/** Radiance satır sıkıştırması (yeni RLE): kanal kanal; tekrar ≥ 3 ise tekrar bloğu. */
function satirYaz(cikti, satir) {
  cikti.push(2, 2, EN >> 8, EN & 255);
  for (let k = 0; k < 4; k++) {
    const v = satir.map((p) => p[k]);
    const tekrar = (i) => {
      let n = 1;
      while (i + n < EN && n < 127 && v[i + n] === v[i]) n++;
      return n;
    };
    for (let i = 0; i < EN; ) {
      const n = tekrar(i);
      if (n >= 3) {
        cikti.push(128 + n, v[i]);
        i += n;
        continue;
      }
      const bas = i;
      while (i < EN && i - bas < 128 && tekrar(i) < 3) i++;
      cikti.push(i - bas, ...v.slice(bas, i));
    }
  }
}

const govde = [];
for (let y = 0; y < BOY; y++) {
  const el = 90 - ((y + 0.5) / BOY) * 180;
  const satir = [];
  for (let x = 0; x < EN; x++) {
    // three.js eşdikdörtgen: u = atan2(z, x) / 2π + 0.5
    const t = ((x + 0.5) / EN - 0.5) * 2 * Math.PI;
    satir.push(rgbe(isik(Math.atan2(Math.cos(t), Math.sin(t)) / D, el)));
  }
  satirYaz(govde, satir);
}
const bas = Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${BOY} +X ${EN}\n`, "latin1");
const dosya = Buffer.concat([bas, Buffer.from(govde)]);
writeFileSync(CIKTI, dosya);
console.log(`yazıldı: ${CIKTI} (${(dosya.length / 1024).toFixed(1)} KB)`);
