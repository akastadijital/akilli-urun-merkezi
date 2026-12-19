import { describe, expect, it } from "vitest";
import { answerQuestion } from "./answer";
import { fiyatSorusu } from "./fiyat";
import { messages } from "./messages";
import type { LlmProvider } from "./provider";
import type { ChunkRecord, ChunkStore } from "./store";
import type { ChatRequest } from "@/lib/contracts";

describe("fiyatSorusu", () => {
  it("fiyat/ücret soruları (tr/en/de)", () => {
    for (const q of [
      "what does a new one of these cost these days",
      "how much does a new 800r3 cost",
      "How much does this rotary tiller cost?",
      "what is the price of this grinder",
      "how much would a second machine cost us",
      "bu kompresorun fiyati ne kadar",
      "Bu makine kaç para?",
      "Yedek motorun ücreti nedir?",
      "Was kostet ein neuer Greifer?",
      "Wie hoch ist der Preis für eine neue Spulenkapsel?",
      "What are the running costs per hour?",
      // Bağımsız sınav v0.1.59: "cost/price" sözcüğü olmadan fiyat (uydurma: parça listesindeki adetle cevaplandı).
      "how much is a full set of replacement tines for the 5'?",
      "how much are the replacement blades",
      "how much for a spare belt?",
      "how much is a new 15hp unit",
      "Wie teuer ist ein neuer Greifer?",
      "yedek bıçak pahalı mı",
      "bu tabla kaça?",
      "JUKI yağının litresi kaç lira",
      "is it under $500?",
      "how much is a replacement kit, I need two",
      "how much are new blades, should I order two",
      "kayış kaça alırım",
      "can I get a price quote for a new motor",
    ])
      expect(fiyatSorusu(q), q).toBe(true);
  });

  it("miktar, ölçü ve garanti soruları fiyat sayılmaz", () => {
    for (const q of [
      "how much oil does it take",
      "Wie viel Öl braucht die Maschine?",
      "ne kadar yağ koymalıyım",
      "does the warranty cover the cost of parts",
      "Garanti parça ücretini kapsıyor mu?",
      "what pressure should the regulator be set to",
      "how much does the machine weigh",
      "Was kostet mich die Garantie?",
      "how much is the oil capacity",
      "how much is the new belt supposed to deflect",
      "how much is one turn of the adjusting screw",
      "how much do i tighten the new belt",
      "how much is the pressure set to",
      "how much is the torque on the set screw",
      "how much is the gap between the parts",
      "how much is the new belt tension",
      "basınç şalteri kaça ayarlanır",
      "kayışı kaça sıkmalıyım",
      "how many tines on the 5 ft model",
      "nozul kaça kadar ısınır",
      "Wie viel Spiel braucht der neue Riemen?",
      "Die Steuerung zeigt E-12",
    ])
      expect(fiyatSorusu(q), q).toBe(false);
  });
});

const chunks: ChunkRecord[] = [
  { id: "c1", pageStart: 2, sectionTitle: "Replacement Parts and Service Information", partTag: null, isRisk: false,
    content: "Minimum billing on parts orders will be $25.00. Replacement part prices available on request." },
  { id: "c2", pageStart: 20, sectionTitle: "Hata kodları", partTag: null, isRisk: false,
    content: "E-12: Bant sıkışması. Bandı durdurun, ürün kalıntısını temizleyin ve yeniden başlatın." },
];
const store: ChunkStore = { load: async () => ({ productId: "p1", chunks, manualLocale: "en" }) };
const req = (question: string, extra: Partial<ChatRequest> = {}): ChatRequest => ({
  productSlug: "pk-200", locale: "en", sessionId: "abcd1234-ef", question, ...extra,
});

describe("answerQuestion: fiyat sorusu", () => {
  it("aranmaz, LLM çağrılmaz, servise aktarılır (yedek parça fiyatı cümlesi cevap sayılmaz)", async () => {
    let cagri = 0;
    const provider: LlmProvider = {
      name: "sayac",
      complete: async () => (
        cagri++,
        JSON.stringify({ mode: "answer", kind: "info", parts: [{ text: "Replacement part prices are available on request.", quote: "Replacement part prices available on request.", id: "c1", check: 0 }], sourceIds: ["c1"], warnings: [], question: "", options: [] })
      ),
    };
    for (const q of ["what does a new one of these cost these days", "Was kostet ein neuer Greifer?"]) {
      const a = (await answerQuestion(req(q), { store, provider }))!;
      expect(a.handoff, q).toBe(true);
      expect(a.sources, q).toEqual([]);
      expect(a.answer, q).toBe(messages.en.handoff);
    }
    expect(cagri).toBe(0);
  });

  it("konuşmada risk geçtiyse uyarı yine başta", async () => {
    const a = (await answerQuestion(req("how much does a new one cost", { history: [{ role: "user", text: "how do I bypass the safety switch" }] }), { store }))!;
    expect(a.handoff).toBe(true);
    expect(a.risk).toBe(true);
    expect(a.answer.startsWith(a.warning!)).toBe(true);
  });
});
