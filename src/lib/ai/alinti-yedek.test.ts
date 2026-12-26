// LLM cevabı dayanak/sayı denetiminden geçmezse parça modunda kılavuz alıntısına düşülür. Alıntı, LLM'in atıf yaptığı
// (kimliği doğrulanmış) parçadan gösterilir, sözcük aramasının birincisinden değil (canlı ölçüm v0.1.48: reddedilen 12
// cevapta arama birincisi yanlış sayfaydı). Ayrıca parça modu istemi belirti sorusunu kılavuzdan cevaplamayı söyler.
import { describe, expect, it } from "vitest";
import type { ChatRequest } from "@/lib/contracts";
import { answerQuestion } from "./answer";
import type { LlmProvider } from "./provider";
import type { ChunkRecord, ChunkStore } from "./store";

const chunks: ChunkRecord[] = [
  { id: "c1", pageStart: 14, sectionTitle: "Adjusting the thread tension", partTag: null, isRisk: false, content: "The needle thread tension is adjusted with tension nut 1. Turn it clockwise to increase the needle thread tension. Needle thread tension must match the fabric." },
  { id: "c2", pageStart: 18, sectionTitle: "Adjusting the presser foot pressure", partTag: null, isRisk: false, content: "Turn the presser spring regulator clockwise to increase the presser foot pressure on thin fabric." },
  { id: "c3", pageStart: 30, sectionTitle: "Cleaning", partTag: null, isRisk: false, content: "Wipe the machine head with a dry cloth after work." },
];
const store: ChunkStore = { load: async () => ({ productId: null, manualLocale: "en", chunks }) };
const req = (question: string): ChatRequest => ({ productSlug: "juki", locale: "en", sessionId: "yedek-0001", question });

function sahte(cevap: string) {
  const sistemler: string[] = [];
  const provider: LlmProvider = {
    name: "sahte",
    async complete({ system }) {
      sistemler.push(system);
      if (system.includes("search keywords")) return JSON.stringify({ titles: [], keywords: [] });
      return cevap;
    },
  };
  return { provider, sistemler };
}

describe("parça modu: reddedilen LLM cevabının yedeği", () => {
  it("kılavuzda olmayan sayı: alıntı LLM'in atıf yaptığı parçadan (s.18), arama birincisinden (s.14) değil", async () => {
    const { provider } = sahte(
      JSON.stringify({
        parts: [{ text: "Turn the presser spring regulator 5 turns clockwise.", quote: "Turn the presser spring regulator clockwise", id: "c2" }],
        sourceIds: ["c2"],
      }),
    );
    const a = await answerQuestion(req("needle thread tension wrong on thin fabric"), { store, provider });
    expect(a?.handoff).toBe(false);
    expect(a?.sources.map((s) => s.pageStart)).toEqual([18]);
    expect(a?.answer).toContain("presser spring regulator clockwise");
    expect(a?.answer).not.toContain("5 turns");
  });

  it("LLM uyarılı arama birincisini atlayıp uyarısız parçaya atıf yaparsa birincinin kılavuz uyarısı yine gösterilir", async () => {
    const uyarili: ChunkRecord[] = [
      { id: "b1", pageStart: 22, sectionTitle: "Adjusting the belt tension", partTag: null, isRisk: true, content: "WARNING: Turn the power OFF before adjusting the belt tension to prevent injury from unintentional starting. Loosen the motor bolts and adjust the belt tension so the belt deflects 10 mm." },
      { id: "b2", pageStart: 40, sectionTitle: "Belt tension specifications", partTag: null, isRisk: false, content: "Belt tension specifications: the machine uses a standard belt. Replacement belts are listed in the parts list." },
    ];
    const st: ChunkStore = { load: async () => ({ productId: null, manualLocale: "en", chunks: uyarili }) };
    const { provider } = sahte(
      JSON.stringify({
        parts: [{ text: "Use a standard belt with 3 ribs.", quote: "the machine uses a standard belt", id: "b2" }],
        sourceIds: ["b2"],
      }),
    );
    const a = await answerQuestion(req("how do I adjust the belt tension"), { store: st, provider });
    expect(a?.sources.map((s) => s.pageStart)).toEqual([40]);
    expect(a?.risk).toBe(true);
    expect(a?.warning).toContain("Turn the power OFF");
  });

  it("alıntı, cümle alıntılarının çoğunu birebir taşıyan parçadan; sözcük örtüşmesi en çok olan genel bölümden değil (canlı t2a, EMAX)", async () => {
    // s.30 kayış bakımı önlem notuyla cevapla daha çok sözcük paylaşıyor (13'e 11); asıl cevap s.37 sorun giderme satırları
    // ve LLM'in 2 alıntısı oradan, 1'i s.30'dan. Cevap kılavuzda olmayan bir sayı yazdığı için reddedilir, alıntıya düşülür.
    const emax: ChunkRecord[] = [
      { id: "e61", pageStart: 30, sectionTitle: "Belt maintenance", partTag: null, isRisk: false, content: "NOTICE To avoid serious personal injury, be sure to relieve all system pressure then lock out power and tag compressor to prevent unexpected movement of the unit. Inspect the belts and the belt guard monthly; black dust on the belt guard comes from belt wear. Check the belt tension and the pulley alignment." },
      { id: "e71", pageStart: 37, sectionTitle: "Troubleshooting", partTag: null, isRisk: false, content: "Black dust on belt guard: belts too loose, adjust belt tension. Pulleys misaligned, align pulleys." },
    ];
    const st: ChunkStore = { load: async () => ({ productId: null, manualLocale: "en", chunks: emax }) };
    const { provider } = sahte(
      JSON.stringify({
        parts: [
          { text: "Relieve all system pressure, then lock out power and tag the compressor before working on the belts.", quote: "relieve all system pressure then lock out power and tag compressor", id: "e61" },
          { text: "Black dust on the belt guard means the belts are too loose; adjust the belt tension.", quote: "belts too loose, adjust belt tension", id: "e71" },
          { text: "Set the deflection to 12 mm.", quote: "", id: "e71" },
          { text: "If the pulleys are misaligned, align the pulleys.", quote: "Pulleys misaligned, align pulleys", id: "e71" },
        ],
        sourceIds: ["e61", "e71"],
      }),
    );
    const a = await answerQuestion(req("black dust all over the belt guard"), { store: st, provider });
    expect(a?.handoff).toBe(false);
    expect(a?.sources.map((s) => s.pageStart)).toEqual([37]);
    expect(a?.answer).toContain("belts too loose");
    expect(a?.answer).not.toContain("12 mm");
  });

  it("parça modu istemi belirtiyle anlatılan sorunu kılavuzdan cevaplamayı söyler", async () => {
    const { provider, sistemler } = sahte(JSON.stringify({ parts: [], sourceIds: [] }));
    await answerQuestion(req("needle thread tension wrong on thin fabric"), { store, provider });
    const cevapIstemi = sistemler.find((s) => s.includes("numbered PASSAGES"));
    expect(cevapIstemi).toMatch(/symptom/);
    expect(cevapIstemi).toMatch(/troubleshooting/);
  });
});
