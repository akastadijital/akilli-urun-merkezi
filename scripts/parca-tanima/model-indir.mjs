// Depoya girmeyen modelleri model/ klasörüne indirir ve özetlerini denetler. Özet tutmazsa durur.
// 1) Parça tanıma (~100 MB, GitHub sürüm eki): yayınlanmadıysa uyarıp geçer, özellik kapalı kalır.
// 2) Yüzey ayırma (EdgeTAM, Apache-2.0, ~41 MB): taş showroom'unda "kendi mekânında gör". Sabit sürümden gelir.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const EDGETAM = "https://huggingface.co/onnx-community/EdgeTAM-ONNX/resolve/9c77c7bff7fd0f3079585fa17af7f730ddc531ed/onnx/";
const DOSYALAR = [
  {
    ad: "parca-tanima.onnx",
    adres: process.env.PARCA_MODEL_ADRESI || "https://github.com/akastadijital/akilli-urun-merkezi/releases/download/parca-modeli-1/parca-tanima.onnx",
    ozet: "6996df9a1158ff882d2375aa8e10989b0cca5e9dcae8a7be51074042a74e42d3",
    yoksaGec: true,
  },
  // .onnx dosyası verisini yanındaki .onnx_data dosyasından adıyla okur: adlar değişmez.
  { ad: "yuzey/vision_encoder.onnx", adres: `${EDGETAM}vision_encoder.onnx`, ozet: "ed068218eba96760fe02d04ce899c449660ac813a088d80ed7f42c8bb01e7cec" },
  { ad: "yuzey/vision_encoder.onnx_data", adres: `${EDGETAM}vision_encoder.onnx_data`, ozet: "21e75dba7077dfcb53e8c9a6e99977156f2240ff3f1f9cddc43d66aa1ecb528e" },
  { ad: "yuzey/prompt_encoder_mask_decoder.onnx", adres: `${EDGETAM}prompt_encoder_mask_decoder.onnx`, ozet: "d3668299ec3edf70fbb139ec642b54bf3d4be453fd1b688a6b5938e0856fe546" },
  { ad: "yuzey/prompt_encoder_mask_decoder.onnx_data", adres: `${EDGETAM}prompt_encoder_mask_decoder.onnx_data`, ozet: "dfa2125e30d08d388732f20c18fb63ab0f0f590cd270eb307f0c2b65919d1be8" },
];
const kok = new URL("../../model/", import.meta.url);
const ozet = (b) => createHash("sha256").update(b).digest("hex");

mkdirSync(new URL("yuzey/", kok), { recursive: true });
for (const d of DOSYALAR) {
  const dosya = new URL(d.ad, kok);
  if (existsSync(dosya) && ozet(readFileSync(dosya)) === d.ozet) {
    console.log(`${d.ad}: hazır.`);
    continue;
  }
  const r = await fetch(d.adres);
  if (r.status === 404 && d.yoksaGec) {
    console.warn(`::warning::${d.ad} yayınlanmamış; fotoğraftan benzer parça önerisi kapalı.`);
    continue;
  }
  if (!r.ok) throw new Error(`${d.ad} indirilemedi: ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer());
  if (ozet(b) !== d.ozet) throw new Error(`${d.ad}: özet tutmuyor; dosya kullanılmadı.`);
  writeFileSync(dosya, b);
  console.log(`${d.ad}: indirildi (${(b.length / 1e6).toFixed(1)} MB).`);
}
