// Arama kalitesi çıtası: gerçek kılavuz (Prusa MINI+, 117 parça) üzerinde, kılavuzun sözcükleriyle DEĞİL günlük/başka sözcüklerle
// sorulan sorular. Sağlayıcısız yolda cevap en üstteki parçadır; bu yüzden hem ilk 3'e girme (tam) hem ilk sıra (çıta) sınanır.
// Arama değişince bu sayı düşerse test kırılır; yükselirse çıta yükseltilir.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { retrieve } from "./retrieve";
import type { ChunkRecord } from "./store";

const paket = JSON.parse(readFileSync(join(process.cwd(), "musteriler/prusa/mini/islenmis/paket.en.json"), "utf8")) as {
  parcalar: { sayfaBaslangic: number; baslik: string; parcaEtiketi?: string; risk: boolean; metin: string }[];
};
const chunks: ChunkRecord[] = paket.parcalar.map((c, i) => ({
  id: `c${i}`,
  pageStart: c.sayfaBaslangic,
  sectionTitle: c.baslik,
  partTag: c.parcaEtiketi ?? null,
  isRisk: c.risk,
  content: c.metin,
}));

// [soru, kabul edilen sayfalar]
const SORULAR: [string, number[]][] = [
  ["my printer is not recognizing the flash drive", [53]],
  ["how to change the nozzle", [48, 50]],
  ["nozzle is clogged what do I do", [46, 47, 48]],
  ["belts are loose", [53]],
  ["how to update to the newest firmware version", [16]],
  ["print does not stick to the bed", [43, 41, 40, 42]],
  ["how to clean the print sheet", [40, 41, 42, 43]],
  ["which materials can I print with", [36, 37, 38, 39, 40]],
  ["how to connect to wifi", [25, 26]],
  ["how do I calibrate the first layer", [19, 20, 21]],
  ["what is the warranty period", [7]],
  ["how do I print with supports", [30]],
  ["how to set infill", [32]],
  ["can I print flexible TPU", [39, 40]],
  ["how to safely unplug the printer", [13]],
  ["how to unload filament", [18, 19]],
  ["thermal runaway heater failed", [53]],
  ["where can I download models to print", [27, 28]],
  ["printer is making a loud fan noise", [44, 54]],
  ["how often should I lubricate the rods", [44, 40]],
  ["the first layer is too squished", [19, 20, 21]],
  ["what temperature for PETG", [37]],
  ["how to export gcode from slicer", [35, 28]],
  ["can children use the printer", [9]],
];

describe("arama kalitesi: günlük/parafraz sorular (Prusa MINI+)", () => {
  const sonuc = SORULAR.map(([soru, sayfalar]) => {
    const sayfa = retrieve(soru, chunks, { limit: 3 }).map((r) => r.chunk.pageStart);
    return { soru, sayfalar, ilk3: sayfa.some((p) => sayfalar.includes(p)), ilk: sayfalar.includes(sayfa[0]) };
  });

  it("her soru ilk 3 parçada doğru sayfayı bulur", () => {
    expect(sonuc.filter((s) => !s.ilk3).map((s) => s.soru)).toEqual([]);
  });

  it("ilk sıradaki parça en az 21/24 soruda doğru (BM25 öncesi 17)", () => {
    const ilkSira = sonuc.filter((s) => s.ilk).length;
    expect(ilkSira, `ilk sırada yanlış: ${sonuc.filter((s) => !s.ilk).map((s) => s.soru).join(" | ")}`).toBeGreaterThanOrEqual(21);
  });
});
