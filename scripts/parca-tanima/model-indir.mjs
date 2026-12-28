// Parça tanıma modelini (~100 MB, depoya girmez) GitHub sürüm ekinden model/ klasörüne indirir ve özetini denetler.
// Ek henüz yayınlanmadıysa uyarıp geçer: özellik kapalı kalır, uygulama eskisi gibi çalışır. Özet tutmazsa durur.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const ADRES = process.env.PARCA_MODEL_ADRESI || "https://github.com/akastadijital/akilli-urun-merkezi/releases/download/parca-modeli-1/parca-tanima.onnx";
const OZET = "6996df9a1158ff882d2375aa8e10989b0cca5e9dcae8a7be51074042a74e42d3";
const dosya = new URL("../../model/parca-tanima.onnx", import.meta.url);
const ozet = (b) => createHash("sha256").update(b).digest("hex");

mkdirSync(new URL(".", dosya), { recursive: true });
if (existsSync(dosya) && ozet(readFileSync(dosya)) === OZET) {
  console.log("Parça tanıma modeli hazır.");
  process.exit(0);
}
const r = await fetch(ADRES);
if (r.status === 404) {
  console.warn("::warning::Parça tanıma modeli yayınlanmamış; fotoğraftan benzer parça önerisi kapalı.");
  process.exit(0);
}
if (!r.ok) throw new Error(`Model indirilemedi: ${r.status}`);
const b = Buffer.from(await r.arrayBuffer());
if (ozet(b) !== OZET) throw new Error("Model özeti tutmuyor; dosya kullanılmadı.");
writeFileSync(dosya, b);
console.log(`Parça tanıma modeli indirildi (${Math.round(b.length / 1e6)} MB).`);
