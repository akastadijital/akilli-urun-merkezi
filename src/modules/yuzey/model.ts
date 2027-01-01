// Sahip: A. Fotoğrafta dokunulan yüzeyi ayırır (yalnızca Node): EdgeTAM, Apache-2.0. Dosyalar depoda değildir (~41 MB):
// YUZEY_MODEL_YOLU ya da <çalışma klasörü>/model/yuzey (`npm run parca-model`). Dosya yoksa alıcı yüzeyi elle çizer.
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { InferenceSession } from "onnxruntime-node";

/** Modelin girdi kenarı ve maskenin kenarı (piksel) */
export const GIRDI = 1024;
export const MASKE = 256;
const ORTALAMA = [0.485, 0.456, 0.406];
const SAPMA = [0.229, 0.224, 0.225];

const yol = (ad: string) => join(/* turbopackIgnore: true */ process.env.YUZEY_MODEL_YOLU || join(process.cwd(), "model", "yuzey"), ad);
const GOZ = "vision_encoder.onnx", MASKECI = "prompt_encoder_mask_decoder.onnx";

export const yuzeyModeliVar = () => [GOZ, `${GOZ}_data`, MASKECI, `${MASKECI}_data`].every((a) => existsSync(/* turbopackIgnore: true */ yol(a)));

let oturum: Promise<[InferenceSession, InferenceSession]> | null = null;
async function ac(): Promise<[InferenceSession, InferenceSession]> {
  const { InferenceSession } = await import("onnxruntime-node");
  const secenek = { executionProviders: ["cpu"], intraOpNumThreads: 4 };
  return [await InferenceSession.create(yol(GOZ), secenek), await InferenceSession.create(yol(MASKECI), secenek)];
}

/** `rgb`: GIRDI × GIRDI × 3 bayt (fotoğraf kareye sıkıştırılmış). `x`, `y`: 0..1. Sonuç MASKE × MASKE, 0..255. */
export async function yuzeyAyir(rgb: Uint8Array, x: number, y: number): Promise<Uint8Array<ArrayBuffer>> {
  oturum ??= ac();
  const [goz, maskeci] = await oturum.catch((e: unknown) => {
    oturum = null; // dosya sonradan gelirse yeniden denenir
    throw e;
  });
  const { Tensor } = await import("onnxruntime-node");
  const n = GIRDI * GIRDI;
  const girdi = new Float32Array(3 * n);
  for (let k = 0; k < 3; k++) for (let p = 0; p < n; p++) girdi[k * n + p] = (rgb[p * 3 + k] / 255 - ORTALAMA[k]) / SAPMA[k];
  const gomme = await goz.run({ pixel_values: new Tensor("float32", girdi, [1, 3, GIRDI, GIRDI]) });
  const c = await maskeci.run({
    ...gomme,
    input_points: new Tensor("float32", Float32Array.of(x * GIRDI, y * GIRDI), [1, 1, 1, 2]),
    input_labels: new Tensor("int64", BigInt64Array.of(BigInt(1)), [1, 1, 1]),
    input_boxes: new Tensor("float32", new Float32Array(0), [1, 0, 4]),
  });
  // Model üç aday verir (parça, bütün, büyük bütün) ve her birine güven yazar.
  const guven = [...(c.iou_scores.data as Float32Array)];
  const s = guven.indexOf(Math.max(...guven)), boy = MASKE * MASKE;
  return Uint8Array.from((c.pred_masks.data as Float32Array).subarray(s * boy, (s + 1) * boy), (v) => 255 / (1 + Math.exp(-v)));
}
