// Ham dokuları (scripts/tas/doku.py) ve mekân görsellerini (scripts/tas/mekan.py) web boyutuna çevirir.
// Kullanım: node scripts/tas/webp.mjs doku <ham klasör>  |  node scripts/tas/webp.mjs mekan <png klasörü>
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const [tur, klasor] = process.argv.slice(2);
const hedef = path.join(import.meta.dirname, "../../public/tas", tur);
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
  await Promise.all(
    readdirSync(klasor).filter((f) => f.endsWith(".png")).map((f) =>
      sharp(path.join(klasor, f)).webp({ quality: 82, alphaQuality: 95 }).toFile(path.join(hedef, f.replace(".png", ".webp"))),
    ),
  );
}
