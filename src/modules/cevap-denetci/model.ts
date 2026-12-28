// Sahip: A. Cevap denetçisi modeli (yalnızca Node): "bu cümle kılavuzun bu bölümünden çıkar mı?" sorusuna 0-1 arası puan.
// Dosyalar depoda değildir (~350 MB): DENETCI_MODEL_YOLU ya da <çalışma klasörü>/model/cevap-denetci/{model.onnx,tokenizer.json}.
// Dosya yoksa özellik sessizce kapalıdır; asistan eskisi gibi çalışır. Ayrıntı: docs/oneriler/2026-12-28-cevap-denetcisi.md
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Worker } from "node:worker_threads";
import { Tokenizer } from "@huggingface/tokenizers";
import type { DenetciCumlesi } from "@/lib/ai/answer";
import { pencere } from "./pencere";

const EN_UZUN = 1024;
const klasor = () => process.env.DENETCI_MODEL_YOLU || join(/* turbopackIgnore: true */ process.cwd(), "model", "cevap-denetci");
export const denetciVar = () =>
  existsSync(/* turbopackIgnore: true */ join(klasor(), "model.onnx")) && existsSync(/* turbopackIgnore: true */ join(klasor(), "tokenizer.json"));

// Model ayrı iş parçacığında koşar: onnxruntime-node hesap sürerken olay döngüsünü tutar (cümle başına ~0,5 sn), sunucu beklerdi.
// Kod metin olarak verilir: paketleyici ayrı bir dosya üretmek zorunda kalmaz, onnxruntime-node çalışma klasöründen bulunur.
const ISCI = `
const { parentPort, workerData } = require("node:worker_threads");
const { InferenceSession, Tensor } = require("onnxruntime-node");
const oturum = InferenceSession.create(workerData, { executionProviders: ["cpu"], intraOpNumThreads: 4 });
parentPort.on("message", async ({ no, ids }) => {
  try {
    const s = await oturum;
    const b = [1, ids.length];
    const c = await s.run({ i: new Tensor("int64", BigInt64Array.from(ids, BigInt), b), a: new Tensor("int64", new BigInt64Array(ids.length).fill(1n), b) });
    parentPort.postMessage({ no, puan: c.p.data[0] });
  } catch (e) {
    parentPort.postMessage({ no, hata: String(e && e.message || e) });
  }
});`;

interface Denetci {
  kodla: (x: DenetciCumlesi) => number[];
  calistir: (ids: number[]) => Promise<number>;
}
let denetci: Promise<Denetci> | null = null;

/** Eğitimdeki girdi: [CLS] başlık + bölüm [SEP] cümle [SEP]; sığmazsa yalnız bölüm kısalır. */
export function girdi(kodla: (s: string) => number[], x: DenetciCumlesi): number[] {
  const [CLS, SEP] = [1, 2];
  const cumle = kodla(x.metin).slice(0, EN_UZUN / 2);
  const bolum = kodla(`${x.baslik}\n${pencere(x.icerik, x.alinti)}`).slice(0, EN_UZUN - 3 - cumle.length);
  return [CLS, ...bolum, SEP, ...cumle, SEP];
}

async function ac(): Promise<Denetci> {
  const [sozluk, ayar] = await Promise.all(["tokenizer.json", "tokenizer_config.json"].map(async (d) => JSON.parse(await readFile(/* turbopackIgnore: true */ join(klasor(), d), "utf8"))));
  const t = new Tokenizer(sozluk, ayar);
  const isci = new Worker(ISCI, { eval: true, workerData: join(klasor(), "model.onnx") });
  isci.unref();
  const bekleyen = new Map<number, { tamam: (p: number) => void; hata: (e: Error) => void }>();
  let no = 0;
  isci.on("message", (m: { no: number; puan?: number; hata?: string }) => {
    const b = bekleyen.get(m.no);
    bekleyen.delete(m.no);
    if (bekleyen.size === 0) isci.unref();
    if (m.puan === undefined || !Number.isFinite(m.puan)) b?.hata(new Error(m.hata ?? "puan yok"));
    else b?.tamam(m.puan);
  });
  const dustu = (e: Error) => {
    denetci = null; // sonraki istek yeniden açar
    for (const b of bekleyen.values()) b.hata(e);
    bekleyen.clear();
  };
  isci.on("error", dustu);
  isci.on("exit", () => dustu(new Error("denetçi kapandı")));
  return {
    kodla: (x) => girdi((s) => t.encode(s, { add_special_tokens: false }).ids, x),
    calistir: (ids) =>
      new Promise((tamam, hata) => {
        bekleyen.set(++no, { tamam, hata });
        isci.ref();
        isci.postMessage({ no, ids });
      }),
  };
}

/**
 * Cümlelerin puanı (0-1; 0,5 ve üstü: bölümden çıkıyor). Model yoksa null;
 * hata çağırana fırlar.
 */
export async function denetciPuani(cumleler: readonly DenetciCumlesi[]): Promise<number[] | null> {
  if (!denetciVar()) return null;
  denetci ??= ac();
  const d = await denetci.catch((e: unknown) => {
    denetci = null;
    throw e;
  });
  return Promise.all(cumleler.map((x) => d.calistir(d.kodla(x))));
}
