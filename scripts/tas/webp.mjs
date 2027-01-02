// Ham dokuları (scripts/tas/doku.py) ve mekân görsellerini (scripts/tas/mekan.py) web boyutuna çevirir.
// Kullanım: node scripts/tas/webp.mjs doku <ham klasör>  |  node scripts/tas/webp.mjs mekan <ham klasör> [hedef klasör]
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const [tur, klasor, baska] = process.argv.slice(2);
const hedef = baska ?? path.join(import.meta.dirname, "../../public/tas", tur);
if (tur === "doku") {
  await Promise.all(
    readdirSync(klasor).filter((f) => f.endsWith(".rgb")).map(async (f) => {
      const ad = f.slice(0, -4);
      const g = () => sharp(readFileSync(path.join(klasor, f)), { raw: { width: 2000, height: 1267, channels: 3 } });
      await g().webp({ quality: 80 }).toFile(path.join(hedef, `${ad}.webp`));
      await g().resize(720).webp({ quality: 74 }).toFile(path.join(hedef, `${ad}-kucuk.webp`));
    }),
  );
} else {
  // Sahnede saydam bölgenin rengi önemsiz; ışık haritasında bantlaşma görünür, o yüzden kalite yüksek.
  await Promise.all(
    readdirSync(klasor).filter((f) => f.endsWith(".rgba")).map((f) => {
      const { en, boy } = JSON.parse(readFileSync(path.join(klasor, `${f.split("-")[0]}.json`), "utf8"));
      const g = sharp(readFileSync(path.join(klasor, f)), { raw: { width: en, height: boy, channels: 4 } });
      const alfa = f.includes("-sahne");
      return (alfa ? g : g.removeAlpha()).webp({ quality: alfa ? 84 : 82, alphaQuality: 100, smartSubsample: true, effort: 6 }).toFile(path.join(hedef, f.replace(".rgba", ".webp")));
    }),
  );
}
