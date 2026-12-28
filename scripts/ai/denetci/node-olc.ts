// Uygulamadaki (Node, sıkıştırılmış ONNX) puanı Python'daki puanla karşılaştırır.
// DENETCI_MODEL_YOLU=<klasör> npx tsx scripts/ai/denetci/node-olc.ts <kayıt.jsonl> <puan.json> [adet]
import { readFileSync } from "node:fs";
import type { DenetciCumlesi } from "../../../src/lib/ai/answer";
import { denetciPuani } from "../../../src/modules/cevap-denetci/model";

const [kayit, puan, adet = "60"] = process.argv.slice(2);
const x = readFileSync(kayit, "utf8").split(/\r?\n/).filter(Boolean).map((s) => JSON.parse(s) as DenetciCumlesi);
const p = JSON.parse(readFileSync(puan, "utf8")) as number[];
const adim = Math.max(1, Math.floor(x.length / Number(adet)));
const s = x.map((_, i) => i).filter((i) => i % adim === 0);
async function kos() {
  await denetciPuani([x[0]]);
  const t = Date.now();
  const o = await denetciPuani(s.map((i) => x[i]));
  if (!o) throw new Error("model yok");
  const fark = s.map((i, k) => Math.abs(o[k] - p[i]));
  const farkli = s.filter((i, k) => o[k] >= 0.5 !== p[i] >= 0.5);
  console.log(`${s.length} cümle, cümle başına ${Math.round((Date.now() - t) / s.length)} ms, ortalama fark ${(fark.reduce((a, b) => a + b, 0) / s.length).toFixed(3)}, en çok ${Math.max(...fark).toFixed(2)}, farklı karar ${farkli.length}`);
}
void kos();
