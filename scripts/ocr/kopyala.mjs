// Sahip: A. Metin tanıma (OCR) dosyalarını node_modules'tan public/ocr altına koyar (npm run build / dev öncesi).
// Hepsi kendi sunucumuzdan verilir: müşterinin kılavuzu da motor da dışarı çıkmaz, çevrimdışı masaüstünde de çalışır. Depoya girmez.
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const kok = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const nm = join(kok, "node_modules");
const hedef = join(kok, "public", "ocr");
mkdirSync(hedef, { recursive: true });
copyFileSync(join(nm, "tesseract.js/dist/worker.min.js"), join(hedef, "worker.min.js"));
for (const tur of ["-lstm", "-simd-lstm", "-relaxedsimd-lstm"])
  copyFileSync(join(nm, `tesseract.js-core/tesseract-core${tur}.wasm.js`), join(hedef, `tesseract-core${tur}.wasm.js`));
for (const dil of ["tur", "eng", "deu"])
  copyFileSync(join(nm, `@tesseract.js-data/${dil}/4.0.0_best_int/${dil}.traineddata.gz`), join(hedef, `${dil}.traineddata.gz`));
