// Devam parçasına önceki parçanın yarım kalan son satırı (tablo satırının adı) eklenir: EMAX sorun giderme tablosunda
// "Air pressure is too low" önceki parçanın sonunda, satırları ("Clean or replace air filter") sonraki parçadaydı (canlı t2a).
import { describe, expect, it } from "vitest";
import type { ChatRequest } from "@/lib/contracts";
import { answerQuestion, kuyrukluParca } from "./answer";
import type { LlmProvider } from "./provider";
import type { ChunkRecord, ChunkStore } from "./store";

const tablo: ChunkRecord[] = [
  { id: "t1", pageStart: 33, pageEnd: 34, sectionTitle: "Troubleshooting Chart", partTag: null, isRisk: false, content: "Problem Compressor will not start. 1. Power supply problem. Contact local power company. Air pressure is too low" },
  { id: "t2", pageStart: 34, pageEnd: 35, sectionTitle: "Troubleshooting Chart (part 2)", partTag: null, isRisk: false, content: "1. Air demand too high\n1. Decrease air consumption\n2. Blocked air filter\n2. Clean or replace air filter" },
  { id: "t3", pageStart: 36, sectionTitle: "Troubleshooting Chart (part 3)", partTag: null, isRisk: false, content: "Low minimum pressure in separator tank. Check all pipes, connections and components. Repair as needed." },
];
const store: ChunkStore = { load: async () => ({ productId: null, manualLocale: "en", chunks: tablo }) };
const req = (question: string): ChatRequest => ({ productSlug: "emax", locale: "en", sessionId: "kuyruk-0001", question });

describe("kuyrukluParca", () => {
  it("aynı bölümün önceki parçası yarım satırla bitiyorsa satır devam parçasının başına eklenir; kayıt değişmez", () => {
    const k = kuyrukluParca(tablo[1], tablo);
    expect(k.content.startsWith("Air pressure is too low\n1. Air demand too high")).toBe(true);
    expect(k.id).toBe("t2");
    expect(tablo[1].content.startsWith("1. Air demand")).toBe(true);
  });

  it("önceki parça noktayla bitiyorsa, başka bölümdeyse, yalnızca sayı/sinyal sözcüğü ya da şekil yazısıysa eklenmez", () => {
    expect(kuyrukluParca(tablo[2], tablo)).toBe(tablo[2]);
    expect(kuyrukluParca(tablo[0], tablo)).toBe(tablo[0]);
    const baska = [{ ...tablo[0], sectionTitle: "Maintenance" }, tablo[1]];
    expect(kuyrukluParca(tablo[1], baska)).toBe(tablo[1]);
    for (const son of ["1 1 1", "Level 1 = 22 Level 2 = 4444", "WARNING", "Figure 1-5 – Safety Instructions Label"]) {
      const t = [{ ...tablo[0], content: `Contact local power company. ${son}` }, tablo[1]];
      expect(kuyrukluParca(tablo[1], t), son).toBe(tablo[1]);
    }
  });

  it("LLM devam parçasını satırın adıyla görür; adı alıntılayan cümle dayanak denetiminden geçer, kaynak devam parçasının sayfası", async () => {
    const istemler: string[] = [];
    const provider: LlmProvider = {
      name: "sahte",
      async complete({ system, user }) {
        istemler.push(user);
        if (system.includes("search keywords")) return JSON.stringify({ titles: ["Troubleshooting Chart (part 2)"], keywords: ["air demand", "blocked air filter"] });
        return JSON.stringify({
          mode: "answer",
          kind: "steps",
          parts: [
            { text: "If the air pressure is too low, clean or replace the air filter.", quote: "Air pressure is too low", id: "t2" },
            { text: "Clean or replace the air filter.", quote: "Clean or replace air filter", id: "t2" },
          ],
          sourceIds: ["t2"],
        });
      },
    };
    const a = await answerQuestion(req("air pressure is low"), { store, provider });
    const cevapIstemi = istemler.find((u) => u.includes("PASSAGES"));
    expect(cevapIstemi).toContain("Troubleshooting Chart (part 2)]\nAir pressure is too low\n1. Air demand too high");
    expect(a?.handoff).toBe(false);
    expect(a?.sources.map((s) => s.pageStart)).toEqual([34]);
    expect(a?.answer).toContain("air filter");
  });

  it("küçük harfle başlayan satır (sayfa düzeninde kaymış cümle parçası) eklenmez (güvenlik incelemesi 2026-12-15, madde 5)", () => {
    const t = [{ ...tablo[0], content: "Contact local power company. Never reach into the hopper while\nthe conveyor belt is" }, tablo[1]];
    expect(kuyrukluParca(tablo[1], t)).toBe(tablo[1]);
  });

  it("LLM cevabı reddedilip alıntıya düşülürse parçanın özgün metni gösterilir (önek önceki sayfada olabilir)", async () => {
    const provider: LlmProvider = {
      name: "sahte",
      async complete({ system }) {
        if (system.includes("search keywords")) return JSON.stringify({ titles: ["Troubleshooting Chart (part 2)"], keywords: ["air demand", "blocked air filter"] });
        // Kılavuzda olmayan adım: dayanak denetimi reddeder, düzeltme turunda da aynı cevap.
        return JSON.stringify({
          mode: "answer",
          kind: "steps",
          parts: [{ text: "Replace the compressor motor with a larger one.", quote: "Replace the compressor motor with a larger one", id: "t2" }],
          sourceIds: ["t2"],
        });
      },
    };
    const a = await answerQuestion(req("air pressure is low"), { store, provider });
    expect(a?.handoff).toBe(false);
    expect(a?.answer).toContain("Air demand too high");
    expect(a?.answer).not.toContain("Air pressure is too low");
    expect(a?.answer).not.toContain("compressor motor");
    expect(a?.sources.map((s) => s.pageStart)).toEqual([34]);
  });
});
