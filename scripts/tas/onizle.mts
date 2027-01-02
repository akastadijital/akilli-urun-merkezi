// Mekân görsellerini tarayıcıdaki çizimle (cizim.ts) aynen boyayıp JPEG yazar: sahneyi sayfayı açmadan denetlemek için.
// Kullanım: npx tsx scripts/tas/onizle.ts <mekân görselleri klasörü> <köşe JSON klasörü ya da -> <çıktı.jpg> [mekân:doku:cilali|honlu[:dizilim] ...]
import { readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { boya, dokuKatlari, haritaCikar, type Resim, type TasYuzeyi } from "../../src/modules/tas/cizim";
import { MEKANLAR, type MekanAdi } from "../../src/modules/tas/mekan";
import type { Dizilim } from "../../src/modules/tas/tip";

const [klasor, kose, cikti, ...secim] = process.argv.slice(2);
const oku = async (d: string): Promise<Resim> => {
  const { data, info } = await sharp(d).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
};
const isler = secim.length ? secim : ["banyo:altin:cilali", "lobi:beyaz:cilali", "mutfak:yesil:cilali", "mutfak:granit:honlu"];
const kareler = await Promise.all(
  isler.map(async (is) => {
    const [ad, doku, yuzey, dizilim = "ikili"] = is.split(":") as [MekanAdi, string, "cilali" | "honlu", Dizilim?];
    const dosya = path.join(klasor, `${ad}-${yuzey === "honlu" ? "honlu" : "parlak"}.webp`);
    const [sahne, isik, parlak, d] = await Promise.all([path.join(klasor, `${ad}-sahne.webp`), path.join(klasor, `${ad}-isik.webp`), dosya, `public/tas/doku/${doku}.webp`].map(oku));
    const yuzeyler: TasYuzeyi[] = kose === "-" ? MEKANLAR[ad] : JSON.parse(readFileSync(path.join(kose, `${ad}.json`), "utf8")).yuzeyler;
    const c = new Uint8ClampedArray(sahne.width * sahne.height * 4);
    const t = performance.now();
    boya(c, { sahne, isik, parlak }, haritaCikar(sahne, yuzeyler), yuzeyler, dokuKatlari(d), { enCm: 300, boyCm: 190 }, dizilim);
    console.log(is, sahne.width, sahne.height, Math.round(performance.now() - t), "ms");
    return sharp(c, { raw: { width: sahne.width, height: sahne.height, channels: 4 } }).removeAlpha().resize(960).png().toBuffer();
  }),
);
const sutun = Math.min(kareler.length, 2);
await sharp({ create: { width: 960 * sutun, height: 1200 * Math.ceil(kareler.length / sutun), channels: 3, background: "#000" } })
  .composite(kareler.map((input, i) => ({ input, left: 960 * (i % sutun), top: 1200 * Math.floor(i / sutun) })))
  .jpeg({ quality: 88 })
  .toFile(cikti);
