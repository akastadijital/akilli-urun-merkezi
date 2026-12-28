// Depoya girmeyen modelleri GitHub sürüm eklerinden model/ klasörüne indirir ve özetlerini denetler:
// parça tanıma (~100 MB) ve cevap denetçisi (~350 MB). Ek henüz yayınlanmadıysa uyarıp geçer: özellik kapalı kalır,
// uygulama eskisi gibi çalışır. Özet tutmazsa durur.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const SURUMLER = "https://github.com/akastadijital/akilli-urun-merkezi/releases/download";
const DOSYALAR = [
  {
    ad: "Parça tanıma modeli",
    adres: process.env.PARCA_MODEL_ADRESI || `${SURUMLER}/parca-modeli-1/parca-tanima.onnx`,
    yol: "parca-tanima.onnx",
    ozet: "6996df9a1158ff882d2375aa8e10989b0cca5e9dcae8a7be51074042a74e42d3",
  },
  ...[
    ["model.onnx", "OZET_MODEL"],
    ["tokenizer.json", "OZET_SOZLUK"],
    ["tokenizer_config.json", "OZET_AYAR"],
  ].map(([d, ozet]) => ({ ad: `Cevap denetçisi (${d})`, adres: `${SURUMLER}/cevap-denetcisi-1/${d}`, yol: `cevap-denetci/${d}`, ozet })),
];
const ozetle = (b) => createHash("sha256").update(b).digest("hex");

async function indir({ ad, adres, yol, ozet }) {
  const dosya = new URL(`../../model/${yol}`, import.meta.url);
  mkdirSync(new URL(".", dosya), { recursive: true });
  if (existsSync(dosya) && ozetle(readFileSync(dosya)) === ozet) return console.log(`${ad} hazır.`);
  const r = await fetch(adres);
  if (r.status === 404) return console.warn(`::warning::${ad} yayınlanmamış; bu özellik kapalı kalır.`);
  if (!r.ok) throw new Error(`${ad} indirilemedi: ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer());
  if (ozetle(b) !== ozet) throw new Error(`${ad}: özet tutmuyor; dosya kullanılmadı.`);
  writeFileSync(dosya, b);
  console.log(`${ad} indirildi (${Math.round(b.length / 1e6)} MB).`);
}
await Promise.all(DOSYALAR.map(indir));
