// Örnek modelin açılış karesini üretir: public/3d/ornek-pk-200.webp (saydam zemin). Model yüklenirken aynı yerde durur.
// Önce uygulamayı çalıştırın (örnek veriyle), sonra: node scripts/3d/ornek-poster.mjs http://localhost:3100
import { writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const adres = process.argv[2] ?? "http://localhost:3100";
const CIKTI = "public/3d/ornek-pk-200.webp";
const tarayici = await chromium.launch();
const sayfa = await tarayici.newPage({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2.5, reducedMotion: "reduce" });
await sayfa.goto(`${adres}/demo/ornek-makine/pk-200?sekme=3d&dil=tr`);
await sayfa.waitForFunction(() => document.querySelector("model-viewer")?.loaded === true, null, { timeout: 30_000 });
await sayfa.waitForTimeout(1500);
const veri = await sayfa.evaluate(async () => {
  const b = await document.querySelector("model-viewer").toBlob({ mimeType: "image/webp", qualityArgument: 0.82 });
  return [...new Uint8Array(await b.arrayBuffer())];
});
writeFileSync(CIKTI, Buffer.from(veri));
console.log(`yazıldı: ${CIKTI} (${(veri.length / 1024).toFixed(0)} KB)`);
await tarayici.close();
