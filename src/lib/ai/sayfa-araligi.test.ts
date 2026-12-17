// Birden çok sayfaya yayılan kılavuz parçası (canlı ölçüm 2026-12-14): kaynak yalnızca ilk sayfayı gösteriyordu, bilgi
// ikinci sayfadaydı (JUKI E811 s.59–60, bilgi s.60; Prusa Wi-Fi s.25–26, bilgi s.26). Parçanın içinde sayfa sınırı
// işaretli olmadığı için kaynak aralık olarak gösterilir: "sayfa 59–60". Sahte LLM'lerle: anahtar ve para gerekmez.
import { describe, expect, it } from "vitest";
import type { ChatRequest } from "@/lib/contracts";
import { answerQuestion, dayanaksizSayilar } from "./answer";
import { parcaUyarilari } from "./kilavuz-uyarisi";
import { messages } from "./messages";
import type { LlmIstek, LlmProvider } from "./provider";
import { sayfaSonu, type ChunkRecord, type ChunkStore } from "./store";

const iki: ChunkRecord = {
  id: "e5",
  pageStart: 59,
  pageEnd: 60,
  sectionTitle: "4. Error codes (part 5)",
  partTag: null,
  isRisk: true,
  content:
    "E810 Short circuit of solenoid: Turn OFF the power switch and check the solenoid cable. WARNING: To avoid electric shock, turn OFF the power before opening the control box. E811 Overvoltage: The power supply voltage is higher than the specified value. Check the power supply voltage.",
};
const tek: ChunkRecord = {
  id: "w1",
  pageStart: 26,
  sectionTitle: "Network",
  partTag: null,
  isRisk: false,
  content: "Wi-Fi: The printer can be connected to the local network with the optional Wi-Fi module. Prints can be sent over the network.",
};
const chunks = [iki, tek];
const store: ChunkStore = { load: async () => ({ productId: null, manualLocale: "en", chunks }) };
const req = (question: string, locale: ChatRequest["locale"] = "en"): ChatRequest => ({
  productSlug: "juki",
  locale,
  sessionId: "aralik-0001",
  question,
});

function sahte(yanit: string, basliklar: string[]) {
  const cevapCagrilari: LlmIstek[] = [];
  const provider: LlmProvider = {
    name: "sahte",
    async complete(i) {
      if (i.system.includes("search keywords")) return JSON.stringify({ titles: basliklar, keywords: ["overvoltage"] });
      cevapCagrilari.push(i);
      return yanit;
    },
  };
  return { provider, cevapCagrilari };
}
const cevap = (parts: { text: string; quote: string; id: string }[]) =>
  JSON.stringify({
    mode: "answer",
    kind: "info",
    parts: parts.map((p) => ({ check: 0, ...p })),
    sourceIds: [...new Set(parts.map((p) => p.id))],
    warnings: [],
    question: "",
    options: [],
  });

describe("birden çok sayfaya yayılan parça: kaynak sayfa aralığı", () => {
  it("LLM cevabı: kaynak aralığı taşır, LLM'e giden parça başlığı aralığı söyler", async () => {
    const { provider, cevapCagrilari } = sahte(
      cevap([
        {
          text: "E811 means overvoltage: the power supply voltage is higher than the specified value. Check the power supply voltage.",
          quote: "E811 Overvoltage: The power supply voltage is higher than the specified value. Check the power supply voltage.",
          id: "e5",
        },
      ]),
      ["4. Error codes (part 5)"],
    );
    const a = await answerQuestion(req("the display shows E811, what does it mean"), { store, provider });
    expect(a?.sources).toEqual([{ chunkId: "e5", pageStart: 59, pageEnd: 60, sectionTitle: "4. Error codes (part 5)" }]);
    expect(cevapCagrilari[0].system + cevapCagrilari[0].user).toContain("[id=e5 | page 59-60 | 4. Error codes (part 5)]");
  });

  it("düz alıntı (sağlayıcı yok): başlık 'pages 59–60', kaynak aralığı taşır", async () => {
    const a = await answerQuestion(req("what does E811 mean"), { store, provider: null, llmZorunlu: false });
    expect(a?.sources).toEqual([{ chunkId: "e5", pageStart: 59, pageEnd: 60, sectionTitle: "4. Error codes (part 5)" }]);
    expect(a?.answer).toContain(`${messages.en.quote(59, 60)}\nE810`);
    expect(messages.en.quote(59, 60)).toBe("From the manual (pages 59–60):");
  });

  it("parçadaki kılavuz uyarısı da aralıkla gösterilir", async () => {
    const a = await answerQuestion(req("what does E811 mean"), { store, provider: null, llmZorunlu: false });
    expect(a?.risk).toBe(true);
    expect(a?.warning).toContain("The manual warns (pages 59–60): “WARNING: To avoid electric shock");
    expect(parcaUyarilari(iki, chunks).map((u) => [u.sayfa, u.sayfaBitis])).toEqual([[59, 60]]);
    expect(parcaUyarilari(tek, chunks)).toEqual([]);
  });

  it("tek sayfalık parça: pageEnd alanı yok, metin 'page 26'", async () => {
    const a = await answerQuestion(req("can i send prints over wifi"), { store, provider: null, llmZorunlu: false });
    expect(a?.sources).toEqual([{ chunkId: "w1", pageStart: 26, sectionTitle: "Network" }]);
    expect(a?.answer.startsWith(messages.en.quote(26))).toBe(true);
    expect(messages.en.quote(26)).toBe("From the manual (page 26):");
  });

  it("tr/de alıntı başlığı", () => {
    expect(messages.tr.quote(59, 60)).toBe("Kılavuzdan (sayfa 59–60):");
    expect(messages.tr.quote(59)).toBe("Kılavuzdan (sayfa 59):");
    expect(messages.de.quote(59, 60)).toBe("Aus der Betriebsanleitung (Seiten 59–60):");
    expect(messages.de.quote(59)).toBe("Aus der Betriebsanleitung (Seite 59):");
    // Aralık bozuksa (son sayfa ilk sayfadan küçük/eşit) tek sayfa yazılır.
    expect(messages.en.quote(59, 59)).toBe("From the manual (page 59):");
  });

  it("sayı denetimi: aralıktaki her sayfaya atıf değer sayılmaz, aralık dışı sayfa denetlenir", () => {
    expect(dayanaksizSayilar("See page 60 of the manual.", [iki])).toEqual([]);
    expect(dayanaksizSayilar("See page 59 of the manual.", [iki])).toEqual([]);
    expect(dayanaksizSayilar("See page 61 of the manual.", [iki])).toEqual(["61"]);
    expect(dayanaksizSayilar("See page 27 of the manual.", [tek])).toEqual(["27"]);
  });

  it("depo: son sayfa yalnızca ilk sayfadan büyükse taşınır", () => {
    expect(sayfaSonu(59, 60)).toEqual({ pageEnd: 60 });
    expect(sayfaSonu(59, 59)).toEqual({});
    expect(sayfaSonu(59, null)).toEqual({});
    expect(sayfaSonu(60, 59)).toEqual({});
  });
});
