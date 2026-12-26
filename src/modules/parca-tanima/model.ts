// Sahip: A. Parça tanıma modeli (yalnızca Node): görüntüden 512 sayılık parmak izi. Dosya depoda değildir (~90 MB):
// PARCA_MODEL_YOLU ya da <çalışma klasörü>/model/parca-tanima.onnx. Dosya yoksa özellik sessizce kapalıdır, fotoğraf eskisi gibi okunur.
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { InferenceSession } from "onnxruntime-node";

/** Model değişince artır: eski modelle hazırlanmış parmak izleri yenisiyle karşılaştırılamaz. */
export const MODEL_SURUMU = 1;
export const BOY = 512;
/** Modelin girdi kenarı (piksel) */
export const KENAR = 224;
const ORTALAMA = [0.485, 0.456, 0.406];
const SAPMA = [0.229, 0.224, 0.225];

const yol = () => process.env.PARCA_MODEL_YOLU || join(/* turbopackIgnore: true */ process.cwd(), "model", "parca-tanima.onnx");

export const modelVar = () => existsSync(/* turbopackIgnore: true */ yol());

let oturum: Promise<InferenceSession> | null = null;

async function ac(): Promise<InferenceSession> {
  const { InferenceSession } = await import("onnxruntime-node");
  return InferenceSession.create(yol(), { executionProviders: ["cpu"], intraOpNumThreads: 4 });
}

/** Kare RGB görüntülerin (KENAR × KENAR × 3 bayt) parmak izleri; her biri birim uzunlukta. */
export async function parmakIzi(goruntuler: readonly Uint8Array[]): Promise<Float32Array[]> {
  oturum ??= ac();
  const s = await oturum.catch((e: unknown) => {
    oturum = null; // dosya sonradan gelirse yeniden denenir
    throw e;
  });
  const { Tensor } = await import("onnxruntime-node");
  const n = KENAR * KENAR;
  const izler: Float32Array[] = [];
  // Teker teker: onnxruntime-node çalışırken olay döngüsünü tutar (~0,2 sn); arada sunucu öbür isteklere bakar.
  for (const g of goruntuler) {
    const girdi = new Float32Array(3 * n);
    for (let k = 0; k < 3; k++) for (let p = 0; p < n; p++) girdi[k * n + p] = (g[p * 3 + k] / 255 - ORTALAMA[k]) / SAPMA[k];
    const c = await s.run({ [s.inputNames[0]]: new Tensor("float32", girdi, [1, 3, KENAR, KENAR]) });
    izler.push((c[s.outputNames[0]].data as Float32Array).slice(0, BOY));
    await new Promise((r) => setImmediate(r));
  }
  return izler;
}
