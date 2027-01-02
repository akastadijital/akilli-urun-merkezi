import { describe, expect, it } from "vitest";
import { isinEmniyetCumleleri } from "./isin-emniyeti";
import type { ChunkRecord } from "./store";

const parca = (id: string, baslik: string, content: string): ChunkRecord => ({ id, pageStart: 1, sectionTitle: baslik, partTag: null, isRisk: true, content });
const EMNIYET = parca(
  "e",
  "Safety",
  "ALWAYS disconnect the grinder from the power source before any disassembly for cleaning. NEVER reach into the grinder inlet with your fingers. Never place hands or feet under the tiller. Under no circumstances should children operate this equipment. Do not use this tool while you are tired.",
);
const AYAR = parca("a", "Depth", "Raise and support the tiller with blocks. Adjust the skids.");
const tum = [EMNIYET, AYAR, ...Array.from({ length: 10 }, (_, i) => parca(`x${i}`, "Misc", "Tabular data about colours and labels."))];
const sec = (soru: string, talimatlar: string[] = [], isVar = true) => isinEmniyetCumleleri({ soru, cevap: talimatlar.join(" "), talimatlar, alinti: [], used: [AYAR], tum, isVar }).map((x) => x.uyari.metin);

describe("emniyet cümlesi sorulan işe bağlanır", () => {
  it("temizlik sorusu: fişi çekin", () => expect(sec("are the parts dishwasher safe", [], false)[0]).toContain("disconnect the grinder"));
  it("sıkışma: elinizi sokmayın", () => expect(sec("meat is stuck in there")[0]).toContain("reach into"));
  it("kaldırılan makine: altına girmeyin", () => expect(sec("how do i set the skids", ["Raise and support the tiller with blocks."])[0]).toContain("under the tiller"));
  it("yardım eden çocuk", () => expect(sec("my son will help me hook it up")[0]).toContain("children"));
});
describe("ilgisiz soruda hiçbir şey eklenmez", () => {
  it.each(["what kind of oil goes in", "how fast can i run it before it jams", "i need the part number, blade is damaged"])("%s", (q) => expect(sec(q)).toEqual([]));
  it("genel öğüt hiç çıkmaz", () => expect(sec("can i use this tool at night").join(" ")).not.toContain("tired"));
});
