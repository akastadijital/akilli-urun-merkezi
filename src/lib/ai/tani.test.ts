// Ölçüm aracının tanı kaydı (`ai-test --ayrinti`, AnswerDeps.tani): yalnızca gözlem. Aynı soru tanılı ve tanısız aynı cevabı
// vermeli; kayıtlar canlı ölçümde yanlış cevabın nedenini görmeye yeter (arama, bölüm seçimi, adaylar, ham LLM, ret, alıntı).
import { describe, expect, it } from "vitest";
import type { ChatRequest } from "@/lib/contracts";
import { answerQuestion, type TaniAdi } from "./answer";
import type { LlmProvider } from "./provider";
import type { ChunkRecord, ChunkStore } from "./store";

const chunks: ChunkRecord[] = [
  { id: "t1", pageStart: 40, sectionTitle: "Troubleshooting", partTag: null, isRisk: false, content: "Thread breakage: The needle thread tension is too high. Reduce the needle thread tension." },
  { id: "t2", pageStart: 12, pageEnd: 13, sectionTitle: "Thread tension", partTag: null, isRisk: false, content: "Adjust the needle thread tension with the tension nut. Turn it clockwise to increase the tension." },
];
const store: ChunkStore = { load: async () => ({ productId: null, manualLocale: "en", chunks }) };
const req: ChatRequest = { productSlug: "juki", locale: "en", sessionId: "tani-0001", question: "the thread keeps snapping, why" };

const sahte = (cevap: string): LlmProvider => ({
  name: "sahte",
  async complete(i) {
    if (i.system.includes("search keywords")) return JSON.stringify({ titles: ["Thread tension"], keywords: ["tension"] });
    return cevap;
  },
});
const json = (parts: { text: string; quote: string; id: string }[]) =>
  JSON.stringify({
    mode: "answer",
    kind: "info",
    parts: parts.map((p) => ({ check: 0, ...p })),
    sourceIds: [...new Set(parts.map((p) => p.id))],
    warnings: [],
    question: "",
    options: [],
  });
// Kılavuzda olmayan sayı: cevap reddedilir (düzeltme turu da aynı cevabı verir), LLM'in atfı alıntılanır.
const sayiUyduran = json([{ text: "Reduce the needle thread tension to 35 g.", quote: "Reduce the needle thread tension.", id: "t1" }]);
const dogru = json([{ text: "The needle thread tension is too high. Reduce the needle thread tension.", quote: "The needle thread tension is too high. Reduce the needle thread tension.", id: "t1" }]);

describe("tanı kaydı (AnswerDeps.tani)", () => {
  it("cevabı değiştirmez; reddedilen cevapta arama, bölüm seçimi, adaylar, ham cevap, ret nedeni ve alıntı kaydedilir", async () => {
    const tanisiz = await answerQuestion(req, { store, provider: sahte(sayiUyduran) });
    const kayit: [TaniAdi, string][] = [];
    const tanili = await answerQuestion(req, { store, provider: sahte(sayiUyduran), tani: (ad, veri) => void kayit.push([ad, veri]) });
    expect(tanili).toEqual(tanisiz);
    const adlar = kayit.map(([ad]) => ad);
    expect(adlar).toEqual(expect.arrayContaining(["arama", "bolum_secimi", "llm_adaylari", "llm_cevabi", "red", "alinti"]));
    expect(kayit.find(([ad]) => ad === "red")?.[1]).toContain("kaynakta olmayan sayı: 35");
    expect(kayit.find(([ad]) => ad === "llm_adaylari")?.[1]).toContain("t2 s.12-13 Thread tension");
    expect(kayit.find(([ad]) => ad === "alinti")?.[1]).toBe("t1 s.40 Troubleshooting");
    expect(kayit.find(([ad]) => ad === "bolum_secimi")?.[1]).toContain('"titles":["Thread tension"]');
  });

  it("kabul edilen cevapta ret ve alıntı kaydı yok; cevap aynı", async () => {
    const tanisiz = await answerQuestion(req, { store, provider: sahte(dogru) });
    const kayit: TaniAdi[] = [];
    const tanili = await answerQuestion(req, { store, provider: sahte(dogru), tani: (ad) => void kayit.push(ad) });
    expect(tanili).toEqual(tanisiz);
    expect(tanili?.sources.map((s) => s.pageStart)).toEqual([40]);
    expect(kayit).not.toContain("red");
    expect(kayit).not.toContain("alinti");
    expect(kayit.filter((a) => a === "llm_cevabi")).toHaveLength(1);
  });

  it("LLM hatası kaydedilir, cevap yine teknik sorun", async () => {
    const bozuk: LlmProvider = {
      name: "bozuk",
      async complete() {
        throw new Error("zaman aşımı");
      },
    };
    // Arama bir şey bulamadı: yalnızca bölüm seçimi çağrısı denenir.
    const kayit: [TaniAdi, string][] = [];
    const a = await answerQuestion(req, { store, provider: bozuk, tani: (ad, veri) => void kayit.push([ad, veri]) });
    expect(a?.handoff).toBe(true);
    expect(kayit).toContainEqual(["llm_hatasi", "bölüm seçimi çağrısı düştü"]);
    // Arama buldu: cevap çağrısı da düşer, hata metni kaydedilir.
    const kayit2: [TaniAdi, string][] = [];
    const b = await answerQuestion(
      { ...req, question: "how do I adjust the needle thread tension nut" },
      { store, provider: bozuk, tani: (ad, veri) => void kayit2.push([ad, veri]) },
    );
    expect(b?.handoff).toBe(true);
    expect(kayit2.some(([ad, veri]) => ad === "llm_hatasi" && veri.includes("zaman aşımı"))).toBe(true);
  });
});
