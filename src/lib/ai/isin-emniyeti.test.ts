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
describe("bakım kuralı ve bölümün el uyarısı", () => {
  const kilavuz = [
    parca("g", "General", "The device must be disconnected from the power supply before performing any kind of service."),
    parca("b", "Hook oil", "Adjust the oil amount with the screw. Take care not to bring your fingers into contact with the hook."),
    ...Array.from({ length: 10 }, (_, i) => parca(`x${i}`, "Misc", "Tabular data about colours and labels.")),
  ];
  const sor = (soru: string, talimatlar: string[], ek: { gosterilen?: string[] } = {}) =>
    isinEmniyetCumleleri({ soru, cevap: talimatlar.join(" "), talimatlar, alinti: [], used: [kilavuz[1]], tum: kilavuz, isVar: true, ...ek }).map((x) => x.uyari.metin).join(" ");
  it("parça söktüren cevapta enerji kesme yoksa genel bakım kuralı gelir", () => expect(sor("leveling fails", ["Loosen the three screws."])).toContain("disconnected from the power supply"));
  it("enerji kesme zaten yazıyorsa yinelenmez", () => {
    expect(sor("leveling fails", ["Turn off the power.", "Loosen the three screws."])).not.toContain("disconnected");
    expect(sor("leveling fails", ["Loosen the three screws."], { gosterilen: ["Unplug the machine before service."] })).not.toContain("disconnected");
  });
  it("menü adımı bakım sayılmaz", () => expect(sor("how do i set the speed", ["Press the M key."])).toBe(""));
  it("dayanılan bölümün parmak uyarısı", () => expect(sor("the hook gets hot", ["Adjust the oil amount with the screw."])).toContain("fingers"));
});
