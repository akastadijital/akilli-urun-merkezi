// Cevap çağrısının aday parçaları (answer.ts birleşim): LLM'in seçtiği bölümler öne alınır ama özgün sözcük aramasının ilk iki
// isabeti de korunur. Canlı t4b: LLM üç bölüm seçince aramada birinci olan doğru parça listenin sonunda kalıp düşüyordu (EMAX
// "at what exhaust temperature does the compressor power off" s.39; JUKI "açtım ama panel karanlık" s.32).
import { describe, expect, it } from "vitest";
import { answerQuestion } from "./answer";
import type { LlmProvider } from "./provider";
import type { ChunkRecord, ChunkStore } from "./store";

const parca = (id: string, sayfa: number, baslik: string, metin: string): ChunkRecord => ({
  id,
  pageStart: sayfa,
  sectionTitle: baslik,
  partTag: null,
  isRisk: false,
  content: metin,
});
const chunks: ChunkRecord[] = [
  parca("b1", 20, "Belt maintenance", "Check the belt condition every week and look for cracks on the belt surface."),
  parca("b2", 21, "Belt maintenance (part 2)", "Replace worn belts as a matched set and align the sheaves afterwards."),
  parca("o1", 22, "Changing oil", "Drain the oil while the compressor is warm and refill to the sight glass level."),
  parca("o2", 23, "Changing oil (part 2)", "Use only the recommended rotary screw oil grade for the ambient conditions."),
  parca("f1", 24, "Air filter", "Inspect the air filter element and blow it out from the inside with low pressure air."),
  parca("f2", 25, "Air filter (part 2)", "Replace the air filter element when the indicator shows red."),
  parca("x1", 39, "Controller settings", "The compressor will power off when the exhaust temperature reaches 110 degrees."),
];
const store: ChunkStore = { load: async () => ({ productId: null, manualLocale: "en", chunks }) };

describe("aday birleşimi", () => {
  it("LLM üç bölüm seçse de aramanın birincisi cevap çağrısına gider", async () => {
    const cagrilar: string[] = [];
    const provider: LlmProvider = {
      name: "sahte",
      async complete({ system, user }) {
        if (system.includes("search keywords"))
          return JSON.stringify({ titles: ["Belt maintenance", "Changing oil", "Air filter"], keywords: [] });
        cagrilar.push(user);
        return JSON.stringify({
          parts: [{ text: "The compressor powers off at an exhaust temperature of 110 degrees.", quote: "The compressor will power off when the exhaust temperature reaches 110 degrees", id: "x1" }],
          sourceIds: ["x1"],
        });
      },
    };
    const a = await answerQuestion(
      { productSlug: "emax", locale: "en", sessionId: "aday-0001", question: "at what exhaust temperature does the compressor power off" },
      { store, provider },
    );
    expect(cagrilar[0]).toContain("[id=x1 |");
    expect(a?.sources.map((s) => s.pageStart)).toEqual([39]);
    expect(a?.handoff).toBe(false);
  });
});
