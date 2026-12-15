// Teşhis turu (kararlar.md 2026-12-14): kılavuzda doğrudan cevap yoksa servise aktarmadan önce bir kez, LLM'in seçtiği
// kılavuz bölümleri seçenek olarak sorulur; "Hiçbiri" servise aktarır. Sorular kılavuzun kendi başlıkları, kaynak gösterilmez.
import { describe, expect, it } from "vitest";
import type { ChatRequest } from "@/lib/contracts";
import { answerQuestion } from "./answer";
import { messages } from "./messages";
import type { LlmProvider } from "./provider";
import type { ChunkRecord, ChunkStore } from "./store";

const chunks: ChunkRecord[] = [
  { id: "c1", pageStart: 14, sectionTitle: "Adjusting the thread tension", partTag: null, isRisk: false, content: "The needle thread tension is adjusted with tension nut 1. Turn it clockwise to increase the tension of the needle thread." },
  { id: "c2", pageStart: 18, sectionTitle: "Adjusting the presser foot pressure", partTag: null, isRisk: false, content: "Turn the presser spring regulator clockwise to increase the presser foot pressure on thin fabric." },
  { id: "c3", pageStart: 30, sectionTitle: "Cleaning", partTag: null, isRisk: false, content: "Wipe the machine head with a dry cloth after work." },
];
const store: ChunkStore = { load: async () => ({ productId: null, manualLocale: "en", chunks }) };
const req = (question: string, history?: ChatRequest["history"]): ChatRequest => ({
  productSlug: "juki",
  locale: "en",
  sessionId: "teshis-0001",
  question,
  ...(history ? { history } : {}),
});

/** Bölüm seçimi yapan ama cevap çağrısında "kılavuzda yok" diyen (boş) sahte LLM; çağrıları sayar. */
function sahte(basliklar: string[], cevap: (user: string) => string = () => JSON.stringify({ parts: [], sourceIds: [] })) {
  const cagrilar: string[] = [];
  const provider: LlmProvider = {
    name: "sahte",
    async complete({ system, user }) {
      cagrilar.push(user);
      if (system.includes("search keywords")) return JSON.stringify({ titles: basliklar, keywords: ["tension"] });
      return cevap(user);
    },
  };
  return { provider, cagrilar };
}

describe("teşhis turu", () => {
  it("kılavuzda doğrudan cevap yok, LLM ilgili bölümleri seçti: kılavuzun başlıkları + Hiçbiri sorulur, kaynak yok", async () => {
    const { provider } = sahte(["Adjusting the thread tension", "Adjusting the presser foot pressure"]);
    const a = await answerQuestion(req("the fabric puckers along the seam, what tension is wrong"), { store, provider });
    expect(a?.handoff).toBe(false);
    expect(a?.followUp).toBe(messages.en.teshis);
    expect(a?.answer).toBe(messages.en.teshis);
    expect(a?.choices).toEqual(["Adjusting the thread tension", "Adjusting the presser foot pressure", messages.en.teshisHicbiri]);
    expect(a?.sources).toEqual([]);
    expect(a?.serviceSummary).toBeUndefined();
  });

  it("seçilen bölüm sonraki turda soru olur, ilk soru geçmişte LLM'e gider ve cevap kılavuzdan verilir", async () => {
    const { provider, cagrilar } = sahte(["Adjusting the thread tension"], (user) =>
      user.includes("id=c1")
        ? JSON.stringify({
            parts: [{ text: "Turn tension nut 1 clockwise to increase the needle thread tension.", quote: "Turn it clockwise to increase the tension of the needle thread", id: "c1" }],
            sourceIds: ["c1"],
          })
        : JSON.stringify({ parts: [], sourceIds: [] }),
    );
    const a = await answerQuestion(
      req("Adjusting the thread tension", [
        { role: "user", text: "the fabric puckers along the seam, what tension is wrong" },
        { role: "assistant", text: messages.en.teshis },
      ]),
      { store, provider },
    );
    expect(a?.handoff).toBe(false);
    expect(a?.followUp).toBeUndefined();
    expect(a?.sources.map((s) => s.pageStart)).toEqual([14]);
    expect(cagrilar.at(-1)).toContain("puckers");
  });

  it("'Hiçbiri' servise aktarır: LLM çağrılmaz", async () => {
    const { provider, cagrilar } = sahte(["Adjusting the thread tension"]);
    const a = await answerQuestion(
      req(messages.en.teshisHicbiri, [
        { role: "user", text: "the fabric puckers along the seam, what tension is wrong" },
        { role: "assistant", text: messages.en.teshis },
      ]),
      { store, provider },
    );
    expect(cagrilar).toHaveLength(0);
    expect(a?.handoff).toBe(true);
    expect(a?.answer).toBe(messages.en.handoff);
  });

  it("teşhis konuşmada bir kez: seçilen bölümden de cevap çıkmazsa servise aktarılır (döngü yok)", async () => {
    const { provider } = sahte(["Adjusting the thread tension", "Adjusting the presser foot pressure"]);
    const a = await answerQuestion(
      req("Adjusting the presser foot pressure", [
        { role: "user", text: "the fabric puckers along the seam, what tension is wrong" },
        { role: "assistant", text: messages.en.teshis },
      ]),
      { store, provider },
    );
    expect(a?.handoff).toBe(true);
    expect(a?.choices).toBeUndefined();
  });

  it("riskli soruda teşhis yok: uyarı + doğrudan servis (servis bağlantısı gizlenmez)", async () => {
    const { provider } = sahte(["Adjusting the thread tension", "Adjusting the presser foot pressure"]);
    const a = await answerQuestion(req("the needle broke and my finger got caught, the thread tension is wrong"), { store, provider });
    expect(a?.risk).toBe(true);
    expect(a?.answer.startsWith(a!.warning!)).toBe(true);
    expect(a?.handoff).toBe(true);
    expect(a?.choices).toBeUndefined();
  });

  it("konu dışı soruda LLM'in anahtar sözcükleri seçilen bölümde yoksa teşhis yok", async () => {
    const cagri: LlmProvider = {
      name: "sahte",
      async complete({ system }) {
        if (system.includes("search keywords")) return JSON.stringify({ titles: ["Cleaning"], keywords: ["price", "discount"] });
        return JSON.stringify({ parts: [], sourceIds: [] });
      },
    };
    const a = await answerQuestion(req("how much does a new machine cost"), { store, provider: cagri });
    expect(a?.handoff).toBe(true);
    expect(a?.choices).toBeUndefined();
  });

  it("LLM bölüm seçmezse ya da sağlayıcı yoksa teşhis yok: doğrudan servise", async () => {
    const yok = await answerQuestion(req("the fabric puckers along the seam, what tension is wrong"), { store, provider: sahte([]).provider });
    expect(yok?.handoff).toBe(true);
    expect(yok?.choices).toBeUndefined();
    const saglayicisiz = await answerQuestion(req("what is the price of a new machine"), { store });
    expect(saglayicisiz?.followUp).toBeUndefined();
  });

  it("geçmiş mesajı 500 karakterde kesilse de teşhis izi tanınır (uyarı önde)", async () => {
    const { provider } = sahte(["Adjusting the thread tension", "Adjusting the presser foot pressure"]);
    const uyari = "⚠ SAFETY WARNING: ".padEnd(400, "x");
    const a = await answerQuestion(
      req("Adjusting the presser foot pressure", [
        { role: "user", text: "the fabric puckers along the seam, what tension is wrong" },
        { role: "assistant", text: `${uyari}\n\n${messages.en.teshis}`.slice(0, 500) },
      ]),
      { store, provider },
    );
    expect(a?.choices).toBeUndefined();
  });
});

describe("teşhis seçimi: asıl soru LLM'e gider (canlı t4b, EMAX 'squealing noise coming from the belts')", () => {
  const tablo: ChunkRecord[] = [
    { id: "t1", pageStart: 35, sectionTitle: "Troubleshooting Chart", partTag: null, isRisk: false, content: "Compressor will not start. No power at the motor: check the fuse and the supply voltage." },
    { id: "t2", pageStart: 36, sectionTitle: "Troubleshooting Chart (part 2)", partTag: null, isRisk: false, content: "Belts squeal. Belt tension too loose: adjust the belt tension. Belts worn: replace the belts." },
    { id: "t3", pageStart: 40, sectionTitle: "Lubrication", partTag: null, isRisk: false, content: "Check the oil level daily at the sight glass." },
  ];
  const tabloStore: ChunkStore = { load: async () => ({ productId: null, manualLocale: "en", chunks: tablo }) };
  const ilk = "there's a squealing noise coming from the belts";
  const secimIstegi = (oncekiAsistan: string): ChatRequest => ({
    ...req("Troubleshooting Chart", [
      { role: "user", text: ilk },
      { role: "assistant", text: oncekiAsistan },
    ]),
    choiceChunkId: "t1",
  });
  const sorulan = (user: string) => user.slice(user.indexOf("<<<QUESTION"));

  it("soru olarak asıl soru, ayrı satırda seçilen bölüm gider; bölümün asıl soruya uyan parçası öne alınır", async () => {
    const { provider, cagrilar } = sahte(["Troubleshooting Chart"], (user) =>
      JSON.stringify({ parts: [{ text: "Adjust the belt tension.", quote: "Belt tension too loose: adjust the belt tension", id: "t2" }], sourceIds: ["t2"] }),
    );
    const a = await answerQuestion(secimIstegi(messages.en.teshis), { store: tabloStore, provider });
    const user = cagrilar.at(-1)!;
    expect(sorulan(user)).toContain("squealing noise");
    expect(sorulan(user)).not.toContain("Troubleshooting Chart");
    expect(user).toContain('SELECTED SECTION: the user said the problem in the QUESTION matches the manual section "Troubleshooting Chart"');
    expect(user).not.toContain("EARLIER USER MESSAGES");
    expect(user.indexOf("[id=t2 |")).toBeGreaterThan(-1);
    expect(user.indexOf("[id=t2 |")).toBeLessThan(user.indexOf("[id=t1 |"));
    expect(a?.sources.map((s) => s.pageStart)).toEqual([36]);
  });

  it("önceki asistan turu teşhis sorusu değilse (LLM'in netleştirici sorusu) seçenek satırı eskisi gibidir", async () => {
    const { provider, cagrilar } = sahte(["Troubleshooting Chart"]);
    await answerQuestion(secimIstegi(`${messages.en.soruOnek} Which noise?`), { store: tabloStore, provider });
    const user = cagrilar.at(-1)!;
    expect(user).toContain("SELECTED OPTION: the user picked the option based on passage id=t1");
    expect(user).not.toContain("SELECTED SECTION");
    expect(sorulan(user)).toContain("Troubleshooting Chart");
  });
});
