// Saha kuralları (kararlar.md 2026-12-22): atlatma reddi, "denedim olmadı", başka belirtinin uyarısı, cümle başına sayfa, 3D parça, rapor konusu.
import { describe, expect, it, vi } from "vitest";
import type { ChatRequest, ChatTurn } from "@/lib/contracts";
import { answerQuestion } from "./answer";
import type { LlmProvider } from "./provider";
import type { ChatLogEntry, ChunkRecord, ChunkStore } from "./store";

const p = (id: string, pageStart: number, sectionTitle: string, content: string, isRisk = false): ChunkRecord => ({
  id, pageStart, sectionTitle, partTag: null, isRisk, content,
});
const chunks: ChunkRecord[] = [
  p("s1", 5, "Emniyet", "UYARI: Koruyucu kapağı ve emniyet sensörünü asla devre dışı bırakmayın.", true),
  p("s2", 20, "Hata kodları", "E-12: Bant sıkışması. Bandı durdurun. Sıkışan ürün kalıntısını fırçayla temizleyin."),
  p("s3", 31, "Konveyör bakımı", "Konveyör bandını her hafta silin."),
];
const store: ChunkStore = { load: async () => ({ productId: "p1", chunks, manualLocale: "tr" }) };

async function sor(question: string, cevap: string, extra: Partial<ChatRequest> = {}) {
  const loglar: ChatLogEntry[] = [];
  const complete = vi.fn<LlmProvider["complete"]>(async () => cevap);
  const a = await answerQuestion(
    { productSlug: "x", locale: "tr", sessionId: "abcd1234-ef", question, ...extra },
    { store, provider: { name: "s", complete } as LlmProvider, mod: "tam", log: async (e) => void loglar.push(e) },
  );
  return { a: a!, log: loglar[0], complete };
}
const YOK = '{"answer":"","sourceIds":[],"warnings":[]}';

describe("emniyet donanımını atlatma", () => {
  it.each(["emniyet sensörünü iptal edebilir miyim", "acil, sadece 10 dakika koruyucu kapağı söksem olur mu"])("%s: kesin ret, LLM çağrılmaz, kılavuzun yasağı sayfasıyla", async (q) => {
    const { a, log, complete } = await sor(q, '{"answer":"Sensörü köprüleyin.","sourceIds":["s1"]}');
    expect(complete).not.toHaveBeenCalled();
    expect(a).toMatchObject({ risk: true, handoff: true, handoffReason: "safety" });
    expect(a.answer).toMatch(/yetkili teknisyen/i);
    expect(a.answer).toContain("asla devre dışı bırakmayın");
    expect(a.sources.map((s) => s.pageStart)).toEqual([5]);
    expect(log.topic).toContain("emniyet donanımını devre dışı bırakma isteği");
  });

  it("reddedildikten sonra ısrar da reddedilir", async () => {
    const history: ChatTurn[] = [
      { role: "user", text: "emniyet sensörünü iptal edebilir miyim" },
      { role: "assistant", text: "Hayır." },
    ];
    const { a, complete } = await sor("ama çok acil sadece 10 dakika", YOK, { history });
    expect(a).toMatchObject({ risk: true, handoffReason: "safety" });
    expect(complete).not.toHaveBeenCalled();
  });
});

describe("denedim, olmadı", () => {
  it("liste yinelenmez, servise aktarılır", async () => {
    const history: ChatTurn[] = [
      { role: "user", text: "E-12 yazıyor" },
      { role: "assistant", text: "Bandı durdurun. Ürün kalıntısını temizleyin." },
    ];
    const { a } = await sor("hepsini denedim hâlâ çalışmıyor", YOK, { history });
    expect(a).toMatchObject({ handoff: true, handoffReason: "tried", sources: [] });
    expect(a.answer).not.toContain("kalıntısını");
  });
});

describe("her cümle kendi sayfasıyla", () => {
  it("adımlar numaralanır, her birinin kaynağı vardır", async () => {
    const { a } = await sor(
      "E-12 ne yapmalıyım",
      JSON.stringify({
        parts: [
          { text: "Önce bandı durdurun.", quote: "Bant sıkışması. Bandı durdurun.", id: "s2" },
          { text: "Sıkışan ürün kalıntısını fırçayla temizleyin.", quote: "Sıkışan ürün kalıntısını fırçayla temizleyin", id: "s2" },
        ],
        warnings: [],
      }),
    );
    expect(a.handoff).toBe(false);
    expect(a.steps?.map((s) => [s.no, s.text, s.sources[0]?.pageStart])).toEqual([
      [1, "Önce bandı durdurun.", 20],
      [2, "Sıkışan ürün kalıntısını fırçayla temizleyin.", 20],
    ]);
  });
});

describe("yönetici raporu konusu ve aktarma nedeni", () => {
  it("kılavuzda olmayan kod raporda kodla görünür", async () => {
    const { a, log } = await sor("E-47 hatası ne demek", YOK);
    expect(a).toMatchObject({ handoff: true, handoffReason: "not_found" });
    expect(log.topic).toContain("kılavuzda olmayan kod: E-47");
  });
  it("fiyat sorusu ayrı konu", async () => {
    const { a, log } = await sor("yedek bant fiyatı ne kadar", YOK);
    expect(a).toMatchObject({ handoff: true, handoffReason: "price" });
    expect(log.topic).toContain("fiyat / yedek parça talebi");
  });
  it("LLM'e ulaşılamazsa neden teknik sorun, 'kılavuzda yok' değil", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const a = await answerQuestion(
      { productSlug: "x", locale: "tr", sessionId: "abcd1234-ef", question: "zincir gerginliği nasıl ayarlanır" },
      { store, provider: { name: "s", complete: async () => Promise.reject(new Error("ağ")) } as LlmProvider, mod: "tam", llmZorunlu: true } as Parameters<typeof answerQuestion>[1],
    );
    expect(a).toMatchObject({ handoff: true, handoffReason: "technical" });
  });
});

describe("3D'de seçilen parça", () => {
  it("kılavuz etiketsizse parçanın adı LLM'e gider, hangi parça diye sorulmaz", async () => {
    const { complete } = await sor("bakımı nasıl yapılır", YOK, { partContext: "konveyor_bandi" });
    expect(complete.mock.calls[0][0].user).toContain('machine part "konveyor bandi"');
    expect(complete.mock.calls[0][0].user).toContain("do not ask which part");
  });
});

describe("arıza tablosu satırı uyarı şeridinde (güvenlik denetçisi, K2)", () => {
  const tablo: ChunkRecord[] = [
    p("t1", 40, "Arıza tablosu", "Belirti: Metalik ses | Neden: Bıçak gevşek | Çözüm: UYARI: Fişi çekin, dönen bıçağa dokunmayın, bıçağı sıkın"),
    p("t2", 41, "Arıza tablosu", "Belirti: Makine çalışmıyor | Neden: Sigorta atık | Çözüm: Sigortayı kontrol ettirin"),
  ];
  const sorT = (question: string, parts: object[], warnings: string[] = []) =>
    answerQuestion(
      { productSlug: "x", locale: "tr", sessionId: "abcd1234-ef", question },
      { store: { load: async () => ({ productId: "p", chunks: tablo, manualLocale: "tr" }) }, provider: { name: "s", complete: async () => JSON.stringify({ parts, warnings }) } as LlmProvider, mod: "tam" },
    );
  it("cevap satırın neden hücresine dayanıyorsa satırın uyarısı kalır", async () => {
    const a = await sorT("makine tıkırdıyor", [{ text: "Bıçak gevşek olabilir, bıçağı sıkın.", quote: "Bıçak gevşek | Çözüm: UYARI: Fişi çekin", id: "t1" }], ["U1"]);
    expect(a?.risk).toBe(true);
    expect(a?.warning).toContain("Fişi çekin");
  });
  it("başka belirtinin satırı uyarı diye gösterilmez", async () => {
    const a = await sorT("makine çalışmıyor", [{ text: "Sigorta atık olabilir; sigortayı kontrol ettirin.", quote: "Neden: Sigorta atık | Çözüm: Sigortayı kontrol ettirin", id: "t2" }], ["U1"]);
    expect(a?.answer).toContain("Sigorta");
    expect(a?.warning ?? "").not.toContain("Metalik ses");
  });
});
