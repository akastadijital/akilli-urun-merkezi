// Arıza kodu tablonun ortasında (canlı ölçüm 2026-12-14, EMAX AL02): kod sorun listesinde bir parçada, nedeni ve çözümü
// aynı bölümün devam parçasında. Kod kesin eşleşince bölüm seçimi atlanır; devam parçası da LLM'e gitmeli.
import { describe, expect, it } from "vitest";
import type { ChatRequest } from "@/lib/contracts";
import { answerQuestion } from "./answer";
import type { LlmIstek, LlmProvider } from "./provider";
import type { ChunkRecord, ChunkStore } from "./store";

const chunks: ChunkRecord[] = [
  { id: "s1", pageStart: 20, sectionTitle: "Resetting Overload Protection", partTag: null, isRisk: true, content: "Disconnect, tag and lock out electrical power to unit before removing the electrical panel. Press the blue reset button." },
  { id: "t2", pageStart: 34, pageEnd: 35, sectionTitle: "Troubleshooting Chart (part 2)", partTag: null, isRisk: false, content: "Problem Compressor will not start Possible Causes 1. No power 2. Blown fuse Resolutions 1. Check power supply 2. Replace fuse" },
  { id: "t3", pageStart: 35, pageEnd: 36, sectionTitle: "Troubleshooting Chart (part 3)", partTag: null, isRisk: false, content: "Problem Excessive oil consumption Pressure relief valve opens repeatedly AL02-Motor Overload Fault Water in air system Possible Causes 4. Oil level too high" },
  { id: "t4", pageStart: 36, pageEnd: 37, sectionTitle: "Troubleshooting Chart (part 4)", partTag: null, isRisk: false, content: "1. Motor overload protection tripped 2. Bad wire connections causing over amperage of motor 1. Allow unit to cool; reset overload protection 2. Turn unit off and check unit for loose or bad connections" },
  { id: "x9", pageStart: 40, sectionTitle: "Warranty", partTag: null, isRisk: false, content: "The warranty covers defects in material and workmanship for one year." },
];
const store: ChunkStore = { load: async () => ({ productId: null, manualLocale: "en", chunks }) };
const req = (question: string): ChatRequest => ({ productSlug: "emax", locale: "en", sessionId: "kod-komsu-01", question });

function sahte() {
  const cevapCagrilari: LlmIstek[] = [];
  const yenidenYazma: LlmIstek[] = [];
  const provider: LlmProvider = {
    name: "sahte",
    async complete(i) {
      if (i.system.includes("search keywords")) {
        yenidenYazma.push(i);
        return JSON.stringify({ titles: [], keywords: [] });
      }
      cevapCagrilari.push(i);
      return JSON.stringify({ mode: "none", kind: "info", parts: [], sourceIds: [], warnings: [], question: "", options: [] });
    },
  };
  return { provider, cevapCagrilari, yenidenYazma };
}
const idler = (i: LlmIstek) => [...`${i.system}\n${i.user}`.matchAll(/\[id=(\w+) \|/g)].map((m) => m[1]);

describe("arıza kodu kesin eşleşmesinde aynı bölümün komşu parçaları", () => {
  it("kodun parçasından hemen sonra devam parçası ve önceki parça gider; bölüm seçimi çağrılmaz", async () => {
    const { provider, cevapCagrilari, yenidenYazma } = sahte();
    await answerQuestion(req("AL02 on the display and the motor stopped"), { store, provider });
    expect(yenidenYazma).toHaveLength(0);
    const sira = idler(cevapCagrilari[0]);
    expect(sira.slice(0, 3)).toEqual(["t3", "t4", "t2"]);
    expect(sira).not.toContain("x9");
  });

  it("başka bölümün parçası komşu sayılmaz; kodsuz soruda eklenmez", async () => {
    const { provider, cevapCagrilari } = sahte();
    await answerQuestion(req("compressor will not start, blown fuse"), { store, provider });
    expect(idler(cevapCagrilari[0])).not.toContain("x9");
    // "Resetting Overload Protection" ayrı bölüm: kodlu soruda komşu olarak eklenmez (aramayla gelirse ayrı).
    const b = sahte();
    await answerQuestion(req("what does AL02 mean"), { store, provider: b.provider });
    const sira = idler(b.cevapCagrilari[0]);
    expect(sira[0]).toBe("t3");
    expect(sira.indexOf("t4")).toBe(1);
  });

  it("sağlayıcısız yol değişmez: kodun parçası alıntılanır", async () => {
    const a = await answerQuestion(req("what does AL02 mean"), { store, provider: null, llmZorunlu: false });
    expect(a?.sources.map((s) => s.chunkId)).toEqual(["t3"]);
  });
});
