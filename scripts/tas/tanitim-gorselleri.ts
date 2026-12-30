// Tanıtım sayfasındaki hazır mekân görselleri: showroom'un kendi çizim koduyla üretilir, elle düzenlenmez.
// Kullanım: npx tsx scripts/tas/tanitim-gorselleri.ts
import path from "node:path";
import sharp from "sharp";
import { boya, dokuKatlari, haritaCikar } from "../../src/modules/tas/cizim";
import { MEKANLAR, type MekanAdi } from "../../src/modules/tas/mekan";
import { ORNEK_FIRMA } from "../../src/modules/tas/ornek";
import type { Dizilim } from "../../src/modules/tas/tip";

const KOK = path.join(__dirname, "../../public");
const SAHNELER: [MekanAdi, string, Dizilim][] = [["banyo", "al-1187", "ikili"], ["lobi", "gs-0932", "dortlu"], ["mutfak", "oz-0778", "duz"]];

async function oku(yol: string, genislik?: number) {
  const { data, info } = await sharp(path.join(KOK, yol)).resize(genislik).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

async function main() {
  await Promise.all(
    SAHNELER.map(async ([m, id, dizilim]) => {
      const p = ORNEK_FIRMA.plakalar.find((x) => x.id === id)!;
      const [sahne, isik, parlak, doku] = await Promise.all([oku(`tas/mekan/${m}-sahne.webp`), oku(`tas/mekan/${m}-isik.webp`), oku(`tas/mekan/${m}-parlak.webp`), oku(p.doku.buyuk, 1200)]);
      const kare = new Uint8ClampedArray(sahne.width * sahne.height * 4);
      boya(kare, { sahne, isik, parlak }, haritaCikar(sahne, MEKANLAR[m]), MEKANLAR[m], dokuKatlari(doku), p, dizilim, 1);
      await sharp(Buffer.from(kare.buffer), { raw: { width: sahne.width, height: sahne.height, channels: 4 } })
        .removeAlpha().resize(800).webp({ quality: 80 }).toFile(path.join(KOK, `tas/mekan/tanitim-${m}.webp`));
    }),
  );
}
void main();
