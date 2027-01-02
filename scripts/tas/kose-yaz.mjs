// scripts/tas/mekan.py'nin yazdığı taş köşelerini src/modules/tas/mekan.ts'e geçirir. Kullanım: node scripts/tas/kose-yaz.mjs <klasör>
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const dosya = path.join(import.meta.dirname, "../../src/modules/tas/mekan.ts");
const satirlar = ["banyo", "lobi", "mutfak"].map((ad) => {
  const { yuzeyler } = JSON.parse(readFileSync(path.join(process.argv[2], `${ad}.json`), "utf8"));
  const biri = (y) =>
    `    { enCm: ${y.enCm}, boyCm: ${y.boyCm}, dik: ${y.dik}, kose: ${JSON.stringify(y.kose).replaceAll(",", ", ")}` +
    (y.devam ? `, devam: { x: ${y.devam.x}, y: ${y.devam.y}, enCm: ${y.devam.enCm}, boyCm: ${y.devam.boyCm} }` : "") + " },";
  return `  ${ad}: [\n${yuzeyler.map(biri).join("\n")}\n  ],`;
});
const eski = readFileSync(dosya, "utf8").replaceAll("\r\n", "\n");
const bas = eski.indexOf("export const MEKANLAR");
writeFileSync(dosya, `${eski.slice(0, bas)}export const MEKANLAR: Record<MekanAdi, TasYuzeyi[]> = {\n${satirlar.join("\n")}\n};\n`);
