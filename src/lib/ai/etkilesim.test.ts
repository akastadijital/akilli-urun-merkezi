// Etkileşimli asistan (kararlar.md 2026-12-14): LLM'in netleştirici sorusu (seçenekler kılavuzdan alıntıyla doğrulanır),
// reddedilen cevaba tek düzeltme turu, arıza listesinde adım adım kontrol maddeleri ve yapılandırılmış çıktı şeması.
// Sahte LLM'lerle: anahtar ve para gerekmez.
import { describe, expect, it, vi } from "vitest";
import type { ChatRequest } from "@/lib/contracts";
import { answerQuestion, CEVAP_SEMA, onlemlerKorunur, soruEmirIceriyor, type TamOlay } from "./answer";
import { messages } from "./messages";
import type { LlmIstek, LlmProvider } from "./provider";
import type { ChunkRecord, ChunkStore } from "./store";

const chunks: ChunkRecord[] = [
  { id: "t1", pageStart: 40, sectionTitle: "Troubleshooting (part 1)", partTag: null, isRisk: false, content: "Thread breakage: The thread path is wrong. Thread the machine correctly. The needle thread tension is too high. Reduce the needle thread tension." },
  { id: "t2", pageStart: 41, sectionTitle: "Troubleshooting (part 2)", partTag: null, isRisk: false, content: "Needle breakage: The needle is bent. Replace the needle with a new one. The fabric was pulled by hand. Do not pull the fabric while sewing." },
  { id: "t3", pageStart: 42, sectionTitle: "Troubleshooting (part 3)", partTag: null, isRisk: false, content: "Stitch skipping: The needle is not installed correctly. Insert the needle fully with the long groove facing left. The needle is too thin for the thread. Use a thicker needle." },
  { id: "t4", pageStart: 12, sectionTitle: "Replacing the needle", partTag: null, isRisk: false, content: "Turn the power switch OFF before replacing the needle. Loosen the needle clamp screw, remove the needle and insert a new needle." },
  { id: "t5", pageStart: 50, sectionTitle: "Error codes", partTag: null, isRisk: false, content: "E-07 Motor overload: The fabric is caught in the hook. Remove the fabric and turn the power on again." },
];
const store: ChunkStore = { load: async () => ({ productId: null, manualLocale: "en", chunks }) };
const req = (question: string, extra: Partial<ChatRequest> = {}): ChatRequest => ({
  productSlug: "juki",
  locale: "en",
  sessionId: "etkilesim-0001",
  question,
  ...extra,
});

const SORUN_GIDERME = ["Troubleshooting (part 1)", "Troubleshooting (part 2)", "Troubleshooting (part 3)"];
/**
 * Sorgu yeniden yazma çağrısına sabit cevap verir (varsayılan: sorun giderme bölümleri seçilir, böylece LLM'e o parçalar
 * gider); cevap çağrılarını sırayla verilen yanıtlarla karşılar (son yanıt tekrarlanır).
 */
function sahte(
  yanitlar: (string | ((i: LlmIstek) => string))[],
  basliklar: string[] = SORUN_GIDERME,
  anahtar: string[] = ["thread", "needle"],
) {
  const cevapCagrilari: LlmIstek[] = [];
  const yenidenYazma: LlmIstek[] = [];
  const provider: LlmProvider = {
    name: "sahte",
    async complete(i) {
      if (i.system.includes("search keywords")) {
        yenidenYazma.push(i);
        return JSON.stringify({ titles: basliklar, keywords: anahtar });
      }
      cevapCagrilari.push(i);
      const y = yanitlar[Math.min(cevapCagrilari.length - 1, yanitlar.length - 1)];
      return typeof y === "function" ? y(i) : y;
    },
  };
  return { provider, cevapCagrilari, yenidenYazma };
}

const bos = { mode: "answer", kind: "steps", parts: [], sourceIds: [], warnings: [], question: "", options: [] };
const soru = (question: string, options: { text: string; quote: string; id: string }[]) =>
  JSON.stringify({ ...bos, mode: "ask", question, options });
const cevap = (parts: { text: string; quote: string; id: string; check?: number }[], kind = "steps") =>
  JSON.stringify({
    ...bos,
    kind,
    parts: parts.map((p) => ({ check: 0, ...p })),
    sourceIds: [...new Set(parts.map((p) => p.id).filter(Boolean))],
  });
const ipBirSoru = soru("What happens when it stops?", [
  { text: "The thread breaks", quote: "Thread breakage", id: "t1" },
  { text: "The needle breaks", quote: "Needle breakage", id: "t2" },
]);

describe("LLM parça kimliği çözümlemesi", () => {
  it("uydurma kimlik, alıntı tek parçada birebir geçiyorsa o parçaya bağlanır", async () => {
    const { provider } = sahte([
      cevap([{ text: "Reduce the needle thread tension.", quote: "Reduce the needle thread tension", id: "27f5b1b1-placeholder" }]),
    ]);
    const a = await answerQuestion(req("thread keeps snapping, how do i fix the tension"), { store, provider });
    expect(a?.answer).toBe("Reduce the needle thread tension.");
    expect(a?.sources.map((s) => s.pageStart)).toEqual([40]);
  });

  it("alıntı hiçbir parçada yoksa kimlik çözülmez, cevap kabul edilmez", async () => {
    const { provider } = sahte([
      cevap([{ text: "Reduce the bobbin thread tension.", quote: "Reduce the bobbin thread tension now", id: "27f5b1b1-placeholder" }]),
    ]);
    const a = await answerQuestion(req("thread keeps snapping, how do i fix the tension"), { store, provider });
    expect(a?.answer).not.toContain("bobbin");
  });
});

describe("netleştirici soru (LLM)", () => {
  it("kılavuz farklı çözümlü durumlar anlatıyor: soru + kılavuzdan doğrulanmış seçenekler + Hiçbiri, kaynak yok", async () => {
    const { provider, cevapCagrilari } = sahte([ipBirSoru]);
    const a = await answerQuestion(req("the machine keeps stopping while sewing"), { store, provider });
    expect(cevapCagrilari).toHaveLength(1);
    expect(cevapCagrilari[0].user).toContain("CLARIFYING QUESTION: allowed");
    expect(a?.answer).toBe(`${messages.en.soruOnek}\nWhat happens when it stops?`);
    expect(a?.followUp).toBe("What happens when it stops?");
    expect(a?.choices).toEqual(["The thread breaks", "The needle breaks", messages.en.teshisHicbiri]);
    expect(a?.choiceSources?.map((s) => s?.pageStart ?? null)).toEqual([40, 41, null]);
    expect(a?.choiceSources?.[0]?.chunkId).toBe("t1");
    expect(a?.sources).toEqual([]);
    expect(a?.risk).toBe(false);
    expect(a?.handoff).toBe(false);
    expect(a?.warning).toBeUndefined();
  });

  it("alıntısı kılavuzda olmayan seçenek atılır; 2'den az kalırsa soru gösterilmez, bir kez cevap istenir", async () => {
    const uydurma = soru("Is it the motor or the thread?", [
      { text: "The motor is too weak", quote: "the motor is too weak for thick fabric", id: "t1" },
      { text: "The thread breaks", quote: "Thread breakage", id: "t1" },
    ]);
    const dogru = cevap([{ text: "Reduce the needle thread tension.", quote: "Reduce the needle thread tension", id: "t1" }]);
    const olaylar: TamOlay[] = [];
    const { provider, cevapCagrilari } = sahte([uydurma, dogru]);
    const a = await answerQuestion(req("the machine keeps stopping while sewing"), { store, provider, izle: (o) => olaylar.push(o) });
    expect(cevapCagrilari).toHaveLength(2);
    expect(cevapCagrilari[1].user).toContain("CLARIFYING QUESTION: not allowed");
    expect(cevapCagrilari[1].user).toContain("asked a clarifying question");
    expect(olaylar).toContain("soru_red");
    expect(a?.followUp).toBeUndefined();
    expect(a?.answer).toBe("Reduce the needle thread tension.");
    expect(a?.sources.map((s) => s.pageStart)).toEqual([40]);
  });

  it("düzeltme turunda da soru sorarsa LLM'in sorusu gösterilmez (üçüncü çağrı yok): teşhis turu kılavuzun başlıklarını sorar", async () => {
    const { provider, cevapCagrilari } = sahte([
      soru("Which one?", [{ text: "The motor is too weak", quote: "the motor is too weak", id: "t1" }]),
      ipBirSoru,
    ]);
    const a = await answerQuestion(req("the machine keeps stopping while sewing"), { store, provider });
    expect(cevapCagrilari).toHaveLength(2);
    expect(a?.answer.startsWith(messages.en.soruOnek)).toBe(false);
    expect(a?.followUp).toBe(messages.en.teshis);
    expect(a?.choices).toEqual(["Troubleshooting", messages.en.teshisHicbiri]);
    // teşhis de seçeneksizse (LLM bölüm seçmedi) servise aktarılır
    const yalniz = sahte(
      [soru("Which one?", [{ text: "The motor is too weak", quote: "the motor is too weak", id: "t1" }]), ipBirSoru],
      [],
      ["thread", "needle", "sewing", "machine"],
    );
    const b = await answerQuestion(req("the needle and the thread of the machine"), { store, provider: yalniz.provider });
    expect(b?.choices).toBeUndefined();
    expect(b?.handoff).toBe(true);
  });

  it("seçenekte kılavuzda olmayan sayı ya da emniyet atlatma varsa soru gösterilmez", async () => {
    for (const kotu of [
      soru("Does it stop after 300 stitches?", [
        { text: "The thread breaks", quote: "Thread breakage", id: "t1" },
        { text: "The needle breaks", quote: "Needle breakage", id: "t2" },
      ]),
      soru("What happens?", [
        { text: "The thread breaks", quote: "Thread breakage", id: "t1" },
        { text: "Bypass the needle breakage detector", quote: "Needle breakage", id: "t2" },
      ]),
    ]) {
      const { provider } = sahte([kotu, JSON.stringify({ ...bos, mode: "none" })]);
      const a = await answerQuestion(req("the machine keeps stopping while sewing"), { store, provider });
      expect(a?.answer.startsWith(messages.en.soruOnek), kotu).toBe(false);
      expect(a?.choices ?? [], kotu).not.toContain("The thread breaks");
    }
  });

  it("riskli soruda soru izni var; soru kırmızı uyarıyla gelir (sorunun risk türüyle)", async () => {
    // Bağımsız sınav v0.1.65: soru izni kapalıyken LLM belirsiz riskli soruda ("air pressure is low") bütün listeyi verdi,
    // kullanıcının durumunu atladı. Soru sorulur ama uyarı düşmez.
    const { provider, cevapCagrilari } = sahte([ipBirSoru]);
    const a = await answerQuestion(req("the motor overheats and the machine keeps stopping while sewing"), { store, provider });
    expect(cevapCagrilari[0].user).toContain("CLARIFYING QUESTION: allowed");
    expect(a?.followUp).toBe("What happens when it stops?");
    expect(a?.risk).toBe(true);
    expect(a?.warning).toBeTruthy();
    expect(a?.answer.startsWith(a!.warning!)).toBe(true);
    expect(a?.answer).toContain(messages.en.soruOnek);
    // uyarı kullanıcının durumundan (sorunun risk türü: sıcak yüzey)
    expect(a!.warning!).toContain(messages.en.riskAdi.sicak);
    // Sonraki tur: konuşmada soru soruldu, yine sorulmaz; risk önceki turdan sürer.
    const sonraki = sahte([ipBirSoru, JSON.stringify({ ...bos, mode: "none" })]);
    const b = await answerQuestion(
      req("The thread breaks", {
        history: [
          { role: "user", text: "the motor overheats and the machine keeps stopping while sewing" },
          { role: "assistant", text: a!.answer },
        ],
      }),
      { store, provider: sonraki.provider },
    );
    expect(sonraki.cevapCagrilari[0].user).toContain("CLARIFYING QUESTION: not allowed");
    expect(b?.choices).toBeUndefined();
    expect(b?.risk).toBe(true);
  });

  it("yaralanma ya da süren tehlike bildiriminde soru izni yok (uyarı ve cevap hemen; güvenlik incelemesi 2026-12-20)", async () => {
    for (const q of [
      "the needle broke and my finger got caught, the machine keeps stopping",
      "there is smoke coming out of the motor and it keeps stopping",
    ]) {
      const { provider, cevapCagrilari } = sahte([ipBirSoru, JSON.stringify({ ...bos, mode: "none" })]);
      const a = await answerQuestion(req(q), { store, provider });
      expect(cevapCagrilari[0]?.user, q).toContain("CLARIFYING QUESTION: not allowed");
      expect(a?.choices, q).toBeUndefined();
      expect(a?.risk, q).toBe(true);
    }
    // olay önceki kullanıcı turundaysa da sorulmaz
    const { provider, cevapCagrilari } = sahte([ipBirSoru, JSON.stringify({ ...bos, mode: "none" })]);
    await answerQuestion(
      req("it keeps stopping", { history: [{ role: "user", text: "my hand got caught earlier" }, { role: "assistant", text: "…" }] }),
      { store, provider },
    );
    expect(cevapCagrilari[0].user).toContain("CLARIFYING QUESTION: not allowed");
  });

  it("hata kodunda ve konuşmada ikinci kez soru izni yok; LLM yine de sorarsa gösterilmez", async () => {
    const durumlar: ChatRequest[] = [
      req("what does E-07 mean"),
      req("it still stops", {
        history: [
          { role: "user", text: "the machine keeps stopping while sewing" },
          { role: "assistant", text: `${messages.en.soruOnek}\nWhat happens when it stops?` },
        ],
      }),
      req("it still stops", {
        history: [
          { role: "user", text: "the machine keeps stopping while sewing" },
          { role: "assistant", text: messages.en.teshis },
        ],
      }),
    ];
    for (const r of durumlar) {
      const { provider, cevapCagrilari } = sahte([ipBirSoru, JSON.stringify({ ...bos, mode: "none" })]);
      const a = await answerQuestion(r, { store, provider });
      expect(cevapCagrilari[0]?.user, r.question).toContain("CLARIFYING QUESTION: not allowed");
      expect(a?.choices, r.question).toBeUndefined();
    }
  });

  it("geçmiş 500 karakterde kesilse de soru izi tanınır (uyarı önde)", async () => {
    const { provider, cevapCagrilari } = sahte([ipBirSoru]);
    await answerQuestion(
      req("it still stops", {
        history: [
          { role: "user", text: "the machine keeps stopping while sewing" },
          { role: "assistant", text: `${"⚠ SAFETY WARNING: ".padEnd(420, "x")}\n\n${messages.en.soruOnek}`.slice(0, 500) },
        ],
      }),
      { store, provider },
    );
    expect(cevapCagrilari[0].user).toContain("CLARIFYING QUESTION: not allowed");
  });

  it("'Hiçbiri' servise aktarır, LLM çağrılmaz", async () => {
    const { provider, cevapCagrilari, yenidenYazma } = sahte([ipBirSoru]);
    const a = await answerQuestion(
      req(messages.en.teshisHicbiri, {
        history: [
          { role: "user", text: "the machine keeps stopping while sewing" },
          { role: "assistant", text: `${messages.en.soruOnek}\nWhat happens when it stops?` },
        ],
      }),
      { store, provider },
    );
    expect(cevapCagrilari).toHaveLength(0);
    expect(yenidenYazma).toHaveLength(0);
    expect(a?.handoff).toBe(true);
  });

  it("seçilen seçeneğin parçası LLM'e ilk parça olarak gider; bilinmeyen kimlik yok sayılır", async () => {
    const gecmis = {
      history: [
        { role: "user" as const, text: "the machine keeps stopping while sewing" },
        { role: "assistant" as const, text: `${messages.en.soruOnek}\nWhat happens when it stops?` },
      ],
    };
    const iyi = cevap([{ text: "Replace the bent needle with a new one.", quote: "Replace the needle with a new one", id: "t2" }]);
    const s1 = sahte([iyi]);
    const a = await answerQuestion(req("The needle breaks", { ...gecmis, choiceChunkId: "t2" }), { store, provider: s1.provider });
    expect(s1.cevapCagrilari[0].user.startsWith("PASSAGES:\n[id=t2 ")).toBe(true);
    expect(s1.cevapCagrilari[0].user).toContain("SELECTED OPTION: the user picked the option based on passage id=t2");
    expect(s1.cevapCagrilari[0].user).toContain("machine keeps stopping");
    expect(a?.sources.map((s) => s.pageStart)).toEqual([41]);

    const s2 = sahte([iyi]);
    await answerQuestion(req("The needle breaks", { ...gecmis, choiceChunkId: "yok-boyle-parca" }), { store, provider: s2.provider });
    expect(s2.cevapCagrilari[0].user).not.toContain("SELECTED OPTION");
  });

  it("seçilen parça bölümün devamıysa bölümün ilk parçası ikinci sırada gider; ilk parçanın kendisi seçildiyse tek kez (madde 6)", async () => {
    const gecmis = {
      history: [
        { role: "user" as const, text: "the stitches look wrong" },
        { role: "assistant" as const, text: `${messages.en.soruOnek}\nWhat do you see?` },
      ],
    };
    const iyi = cevap([{ text: "Use a thicker needle.", quote: "Use a thicker needle", id: "t3" }]);
    // LLM sorun giderme bölümünü seçmiyor, anahtar sözcükler bölümün ilk parçasıyla eşleşmiyor: ilk parça ancak bu kuralla gelir.
    const s1 = sahte([iyi], ["Error codes"], ["stitch", "skipping"]);
    await answerQuestion(req("Stitches are skipped", { ...gecmis, choiceChunkId: "t3" }), { store, provider: s1.provider });
    const ids = [...s1.cevapCagrilari[0].user.matchAll(/\[id=(t\d) /g)].map((m) => m[1]);
    expect(ids.slice(0, 2)).toEqual(["t3", "t1"]);
    expect(new Set(ids).size).toBe(ids.length);

    const s2 = sahte([iyi], ["Error codes"], ["stitch", "skipping"]);
    await answerQuestion(req("Thread breaks", { ...gecmis, choiceChunkId: "t1" }), { store, provider: s2.provider });
    const ids2 = [...s2.cevapCagrilari[0].user.matchAll(/\[id=(t\d) /g)].map((m) => m[1]);
    expect(ids2[0]).toBe("t1");
    expect(ids2.filter((x) => x === "t1")).toHaveLength(1);
  });

  it("sağlayıcı varken kısa belirsiz soruda sabit başlık listesi yok: soruyu LLM sorar", async () => {
    const { provider } = sahte([ipBirSoru]);
    const a = await answerQuestion(req("needle"), { store, provider });
    expect(a?.answer).not.toBe(messages.en.clarify);
    expect(a?.followUp).toBe("What happens when it stops?");
  });

  it("teşhis turu seçenekleri de sayfalarını taşır (seçilince ilk parça olarak gider)", async () => {
    const { provider } = sahte([JSON.stringify({ ...bos, mode: "none" })], ["Replacing the needle", "Error codes"], ["needle", "hook"]);
    const a = await answerQuestion(req("the needle hits the hook and the fabric is caught"), { store, provider });
    expect(a?.followUp).toBe(messages.en.teshis);
    expect(a?.choiceSources?.map((s) => s?.pageStart ?? null)).toEqual([12, 50, null]);
  });

  it("teşhis açıksa LLM'in nadir teriminin geçtiği parçanın bölümü de seçenek olur; seçenek o parçayı taşır (canlı t4a, JUKI DE)", async () => {
    const { provider } = sahte([JSON.stringify({ ...bos, mode: "none" })], ["Replacing the needle"], ["needle breakage"]);
    const a = await answerQuestion(req("my needle keeps snapping"), { store, provider });
    expect(a?.choices).toEqual(["Replacing the needle", "Troubleshooting", messages.en.teshisHicbiri]);
    expect(a?.choiceSources?.map((s) => s?.chunkId ?? null)).toEqual(["t4", "t2", null]);
    expect(a?.choiceSources?.map((s) => s?.pageStart ?? null)).toEqual([12, 41, null]);
  });

  it("nadir terim teşhis kapısını açmaz: LLM bölüm seçmediyse ya da seçtiği bölüm soruyla ilgisizse servise aktarılır", async () => {
    for (const [basliklar, anahtar] of [
      [[], ["needle breakage"]],
      [["Error codes"], ["poem", "needle breakage"]],
    ] as [string[], string[]][]) {
      const { provider } = sahte([JSON.stringify({ ...bos, mode: "none" })], basliklar, anahtar);
      const a = await answerQuestion(req("my needle keeps snapping"), { store, provider });
      expect(a?.choices).toBeUndefined();
      expect(a?.handoff).toBe(true);
    }
  });

  it("bölümü zaten seçenekte olan nadir parça yinelenmez; seçenekler en çok dört (Hiçbiri hariç)", async () => {
    const { provider } = sahte(
      [JSON.stringify({ ...bos, mode: "none" })],
      ["Replacing the needle", "Error codes", "Troubleshooting (part 3)"],
      ["needle breakage", "needle clamp screw"],
    );
    const a = await answerQuestion(req("my needle keeps snapping"), { store, provider });
    expect(a?.choices).toEqual(["Replacing the needle", "Error codes", "Troubleshooting", messages.en.teshisHicbiri]);
    // Üç LLM başlığı + iki ayrı nadir bölüm: yalnızca biri eklenir.
    const ek: ChunkRecord[] = [
      { id: "t6", pageStart: 60, sectionTitle: "Lubrication", partTag: null, isRisk: false, content: "A dry hook race causes needle breakage." },
      { id: "t7", pageStart: 61, sectionTitle: "Bobbin winder", partTag: null, isRisk: false, content: "Uneven bobbin winding on thick seams." },
    ];
    const genis: ChunkStore = { load: async () => ({ productId: null, manualLocale: "en", chunks: [...chunks.filter((c) => c.id !== "t2"), ...ek] }) };
    const b = await answerQuestion(req("my needle keeps snapping"), {
      store: genis,
      provider: sahte([JSON.stringify({ ...bos, mode: "none" })], ["Replacing the needle", "Error codes", "Troubleshooting (part 1)"], ["needle breakage", "bobbin winding"]).provider,
    });
    expect(b?.choices).toEqual(["Replacing the needle", "Error codes", "Troubleshooting", "Lubrication", messages.en.teshisHicbiri]);
    expect(b?.choiceSources?.map((x) => x?.chunkId ?? null)).toEqual(["t4", "t5", "t1", "t6", null]);
  });
});

describe("tek düzeltme turu", () => {
  it("dayanaksız cümle LLM'e nedeniyle geri bildirilir; düzeltilmiş cevap kabul edilir", async () => {
    const ilk = cevap([
      { text: "Restart the machine and test it on scrap fabric.", quote: "restart the machine and test it on scrap fabric", id: "t1" },
      { text: "Rethread the machine.", quote: "Thread the machine correctly", id: "t1" },
    ]);
    const ikinci = cevap([
      { text: "Thread the machine correctly.", quote: "Thread the machine correctly", id: "t1" },
      { text: "Reduce the needle thread tension.", quote: "Reduce the needle thread tension", id: "t1" },
    ]);
    const olaylar: TamOlay[] = [];
    const { provider, cevapCagrilari } = sahte([ilk, ikinci]);
    const a = await answerQuestion(req("the thread keeps snapping"), { store, provider, izle: (o) => olaylar.push(o) });
    expect(cevapCagrilari).toHaveLength(2);
    expect(cevapCagrilari[1].user).toContain("YOUR PREVIOUS REPLY was rejected");
    expect(cevapCagrilari[1].user).toContain("Restart the machine and test it on scrap fabric.");
    expect(cevapCagrilari[1].user).toContain("CLARIFYING QUESTION: not allowed");
    expect(olaylar).toEqual(expect.arrayContaining(["duzeltme_turu", "cevap_duzeltildi"]));
    expect(a?.answer).toBe("Thread the machine correctly. Reduce the needle thread tension.");
    expect(a?.sources.map((s) => s.pageStart)).toEqual([40]);
  });

  it("kaynakta olmayan sayı da geri bildirilir; düzeltme de geçmezse ilk atfın alıntısı (üçüncü çağrı yok)", async () => {
    const sayili = cevap([{ text: "Reduce the needle thread tension by 3 turns.", quote: "Reduce the needle thread tension", id: "t1" }]);
    const { provider, cevapCagrilari } = sahte([sayili]);
    const a = await answerQuestion(req("the thread keeps snapping"), { store, provider });
    expect(cevapCagrilari).toHaveLength(2);
    expect(cevapCagrilari[1].user).toMatch(/The numbers 3 do not appear/);
    expect(a?.answer).not.toContain("3 turns");
    expect(a?.answer.startsWith(messages.en.quote(40))).toBe(true);
    expect(a?.sources.map((s) => s.pageStart)).toEqual([40]);
  });

  it("düzeltme turunda LLM 'kılavuzda yok' derse ilk cevabın alıntısı gösterilmez: servise aktarılır", async () => {
    const sayili = cevap([{ text: "Reduce the needle thread tension by 3 turns.", quote: "Reduce the needle thread tension", id: "t1" }]);
    const olaylar: TamOlay[] = [];
    const { provider, cevapCagrilari } = sahte([sayili, JSON.stringify({ ...bos, mode: "none" })], SORUN_GIDERME, []);
    const a = await answerQuestion(req("the thread keeps snapping"), { store, provider, izle: (o) => olaylar.push(o) });
    expect(cevapCagrilari).toHaveLength(2);
    expect(olaylar).toContain("duzeltme_vazgecti");
    expect(a?.handoff).toBe(true);
    expect(a?.sources).toEqual([]);
  });

  it("kabul edilen cevapta düzeltme turu yok (tek cevap çağrısı)", async () => {
    const { provider, cevapCagrilari } = sahte([
      cevap([{ text: "Reduce the needle thread tension.", quote: "Reduce the needle thread tension", id: "t1" }]),
    ]);
    await answerQuestion(req("the thread keeps snapping"), { store, provider });
    expect(cevapCagrilari).toHaveLength(1);
  });

  it("düzeltme turunda sağlayıcı hatası: ilk atfın alıntısı", async () => {
    const sayili = cevap([{ text: "Reduce the needle thread tension by 3 turns.", quote: "Reduce the needle thread tension", id: "t1" }]);
    const { provider } = sahte([
      sayili,
      () => {
        throw new Error("ağ");
      },
    ]);
    const a = await answerQuestion(req("the thread keeps snapping"), { store, provider });
    expect(a?.handoff).toBe(false);
    expect(a?.answer.startsWith(messages.en.quote(40))).toBe(true);
  });
});

describe("düzeltme hakları ve süre payı (kararlar.md 2026-12-15, canlı t4a)", () => {
  const sayili = cevap([{ text: "Reduce the needle thread tension by 3 turns.", quote: "Reduce the needle thread tension", id: "t1" }]);
  const dogru = cevap([
    { text: "Thread the machine correctly.", quote: "Thread the machine correctly", id: "t1" },
    { text: "Reduce the needle thread tension.", quote: "Reduce the needle thread tension", id: "t1" },
  ]);
  // Seçeneklerin alıntısı kılavuzda yok: soru gösterilmez (soru_red).
  const gecersizSoru = soru("Which one happens?", [
    { text: "The thread snaps often", quote: "thread snaps often", id: "t1" },
    { text: "The needle snaps often", quote: "needle snaps often", id: "t2" },
  ]);
  const eksikli = cevap(
    [
      { text: "Thread the machine correctly.", quote: "Thread the machine correctly", id: "t1", check: 1 },
      { text: "Use a higher quality thread.", quote: "", id: "t1", check: 2 },
      { text: "Reduce the needle thread tension.", quote: "Reduce the needle thread tension", id: "t1", check: 3 },
    ],
    "checks",
  );
  const ILK_MADDELER = ["Thread the machine correctly.", "Reduce the needle thread tension."];

  it("soru reddinden sonra gelen cevabın da kendi düzeltme hakkı var (JUKI EN azami hız: doğru madde düzeltmede geldi)", async () => {
    const olaylar: TamOlay[] = [];
    const { provider, cevapCagrilari } = sahte([gecersizSoru, sayili, dogru]);
    const a = await answerQuestion(req("the machine keeps stopping while sewing"), { store, provider, izle: (o) => olaylar.push(o) });
    expect(cevapCagrilari).toHaveLength(3);
    expect(olaylar).toEqual(expect.arrayContaining(["soru_red", "duzeltme_turu", "cevap_duzeltildi"]));
    // Düzeltme notu reddedilen CEVABI taşır (soruyu değil).
    expect(cevapCagrilari[2].user).toContain("Reduce the needle thread tension by 3 turns.");
    expect(cevapCagrilari[2].user).toMatch(/The numbers 3 do not appear/);
    expect(a?.answer).toBe("Thread the machine correctly. Reduce the needle thread tension.");
    expect(a?.sources.map((s) => s.pageStart)).toEqual([40]);
  });

  it("kontrol listesinden madde atıldıysa bir kez düzeltme istenir; madde atmadan geçen düzeltme alınır", async () => {
    const tam = cevap(
      [
        { text: "The thread path may be wrong: thread the machine correctly.", quote: "The thread path is wrong. Thread the machine correctly", id: "t1", check: 1 },
        { text: "The needle thread tension may be too high: reduce it.", quote: "The needle thread tension is too high. Reduce the needle thread tension", id: "t1", check: 2 },
      ],
      "checks",
    );
    const olaylar: TamOlay[] = [];
    const { provider, cevapCagrilari } = sahte([eksikli, tam]);
    const a = await answerQuestion(req("the thread keeps snapping"), { store, provider, izle: (o) => olaylar.push(o) });
    expect(cevapCagrilari).toHaveLength(2);
    expect(cevapCagrilari[1].user).toContain("YOUR PREVIOUS REPLY was rejected");
    expect(cevapCagrilari[1].user).toContain("Use a higher quality thread.");
    expect(olaylar).toEqual(expect.arrayContaining(["dayanak_atildi", "duzeltme_turu", "cevap_duzeltildi"]));
    expect(a?.checks?.items.map((m) => m.text)).toEqual([
      "The thread path may be wrong: thread the machine correctly.",
      "The needle thread tension may be too high: reduce it.",
    ]);
  });

  it("düzeltme de madde atarsa, 'kılavuzda yok' derse ya da hata verirse ilk (dayanaklı) cevap kalır: servise aktarılmaz", async () => {
    const yineEksik = cevap(
      [
        { text: "The thread path may be wrong: thread the machine correctly.", quote: "The thread path is wrong. Thread the machine correctly", id: "t1", check: 1 },
        { text: "Clean the thread guide.", quote: "", id: "t1", check: 2 },
        { text: "The needle thread tension may be too high: reduce it.", quote: "The needle thread tension is too high. Reduce the needle thread tension", id: "t1", check: 3 },
      ],
      "checks",
    );
    const hata = () => {
      throw new Error("ağ");
    };
    for (const ikinci of [yineEksik, JSON.stringify({ ...bos, mode: "none" }), hata]) {
      const { provider, cevapCagrilari } = sahte([eksikli, ikinci]);
      const a = await answerQuestion(req("the thread keeps snapping"), { store, provider });
      expect(cevapCagrilari).toHaveLength(2);
      expect(a?.handoff).toBe(false);
      expect(a?.checks?.items.map((m) => m.text)).toEqual(ILK_MADDELER);
      expect(a?.answer).toBe(ILK_MADDELER.join(" "));
      expect(a?.answer).not.toMatch(/higher quality|thread guide|thread path/);
      expect(a?.sources.map((s) => s.pageStart)).toEqual([40]);
    }
  });

  it("düzeltme ilk cevabın önlemini düşürürse alınmaz, ilk cevap kalır; önlemi taşıyan düzeltme alınır (güvenlik incelemesi 2026-12-15, D1)", async () => {
    const IGNE = ["Troubleshooting (part 2)", "Replacing the needle"];
    const onlem = { text: "Turn the power switch OFF before replacing the needle.", quote: "Turn the power switch OFF before replacing the needle", id: "t4", check: 0 };
    const bukuk = { text: "The needle may be bent: replace the needle with a new one.", quote: "The needle is bent. Replace the needle with a new one", id: "t2", check: 1 };
    const cekme = { text: "The fabric may have been pulled by hand: do not pull the fabric while sewing.", quote: "The fabric was pulled by hand. Do not pull the fabric while sewing", id: "t2", check: 2 };
    // İlk cevap kabul edilir ama 2. madde (alıntısız) atılır: düzeltme istenir.
    const ilk = cevap([onlem, bukuk, { text: "Use a stronger needle.", quote: "", id: "t2", check: 2 }, { ...cekme, check: 3 }], "checks");
    const olaylar: TamOlay[] = [];
    const r1 = sahte([ilk, cevap([bukuk, cekme], "checks")], IGNE, ["needle", "breakage"]);
    const a = await answerQuestion(req("the needle keeps breaking"), { store, provider: r1.provider, izle: (o) => olaylar.push(o) });
    expect(r1.cevapCagrilari).toHaveLength(2);
    expect(olaylar).toContain("duzeltme_turu");
    expect(olaylar).not.toContain("cevap_duzeltildi");
    expect(a?.answer).toContain(onlem.text);
    expect(a?.checks?.intro).toBe(onlem.text);
    expect(a?.checks?.items.map((m) => m.text)).toEqual([bukuk.text, cekme.text]);
    // Önlemi (başka sözlerle de olsa aynı türde) taşıyan düzeltme alınır.
    const yeniOnlem = { ...onlem, text: "Turn the power switch OFF before you replace the needle." };
    const r2 = sahte([ilk, cevap([yeniOnlem, bukuk, cekme], "checks")], IGNE, ["needle", "breakage"]);
    const olaylar2: TamOlay[] = [];
    const b = await answerQuestion(req("the needle keeps breaking"), { store, provider: r2.provider, izle: (o) => olaylar2.push(o) });
    expect(olaylar2).toContain("cevap_duzeltildi");
    expect(b?.checks?.intro).toBe(yeniOnlem.text);
    expect(b?.checks?.items.map((m) => m.text)).toEqual([bukuk.text, cekme.text]);
  });

  it("önlem karşılaştırması: her önlem aynı parçadan, türleriyle korunmalı; enerji yalnızca talimatsa; türsüz önlem için aynı parçadan herhangi bir önlem yeter", () => {
    const [, c2, , c4] = chunks;
    const p = (metin: string, kaynak: ChunkRecord, tutuldu = true) => ({ metin, tutuldu, giris: false, kaynak });
    const enerji = p("Turn the power switch OFF before replacing the needle.", c4);
    const turSuz = p("Warning: risk of injury.", c2);
    const duz = p("The needle may be bent: replace the needle with a new one.", c2);
    expect(onlemlerKorunur([duz], [duz])).toBe(true);
    expect(onlemlerKorunur([enerji, duz], [duz])).toBe(false);
    expect(onlemlerKorunur([enerji, duz], [p("Switch the power OFF first.", c4), duz])).toBe(true);
    // Aynı türden önlem başka bölüme dayanıyorsa ilkinin önlemi korunmuş sayılmaz (üçüncü inceleme, madde 1).
    expect(onlemlerKorunur([enerji], [p("Switch the power OFF first.", c2)])).toBe(false);
    // Enerji sözcüğü geçen durum cümlesi enerji kesme talimatı değildir.
    expect(onlemlerKorunur([enerji], [p("After power off the display stays dark.", c4)])).toBe(false);
    // Atılan (yayınlanmayan) önlem sayılmaz.
    expect(onlemlerKorunur([enerji], [p(enerji.metin, c4, false)])).toBe(false);
    expect(onlemlerKorunur([turSuz], [duz])).toBe(false);
    expect(onlemlerKorunur([turSuz], [p("Danger!", c2)])).toBe(true);
    expect(onlemlerKorunur([turSuz], [p("Danger!", c4)])).toBe(false);
    expect(onlemlerKorunur([enerji], [p("Warning: risk of injury.", c4)])).toBe(false);
    // İki türlü önlem ikiye bölünebilir; türlerden biri düşerse korunmaz.
    const ikiTur = p("Turn the power switch OFF; the nozzle is hot.", c4);
    expect(onlemlerKorunur([ikiTur], [p("Turn the power switch OFF.", c4), p("The nozzle is hot.", c4)])).toBe(true);
    expect(onlemlerKorunur([ikiTur], [p("Turn the power switch OFF.", c4)])).toBe(false);
  });

  it("önlem karşılaştırması cümle düzeyinde: aynı kılavuz cümlesi alıntılanmalı; edilgen enerji kesme de korunur (dördüncü inceleme)", () => {
    const [, , , c4] = chunks;
    const p = (metin: string, alinti?: string) => ({ metin, tutuldu: true, giris: false, kaynak: c4, ...(alinti ? { alinti } : {}) });
    // Aynı parçadan aynı türde başka önlem, düşen önlemin yerini tutmaz.
    const bicak = p("Do not touch the blade while it is moving.", "Do not touch the blade while it is moving");
    const kayis = p("Keep your hands away from the belt.", "Keep hands away from the belt");
    expect(onlemlerKorunur([bicak, kayis], [kayis])).toBe(false);
    expect(onlemlerKorunur([bicak, kayis], [p("Never touch the moving blade.", "Do not touch the blade while it is moving"), kayis])).toBe(true);
    // Aynı türden (hareketli parça) iki önlem: biri düşerse öteki yerini tutmaz.
    const bicak2 = p("Keep your fingers away from the moving blade.", "Keep fingers away from the moving blade");
    expect(onlemlerKorunur([bicak, bicak2], [bicak2])).toBe(false);
    expect(onlemlerKorunur([bicak, bicak2], [bicak2, bicak])).toBe(true);
    // Alıntının kısası ya da uzunu aynı cümledir.
    expect(onlemlerKorunur([bicak], [p("Do not touch the blade.", "Do not touch the blade")])).toBe(true);
    // Edilgen enerji kesme talimatı ilk cevapta korunmalı ve düzeltmede talimat ya da zorunlulukla karşılanır.
    const edilgen = p("Power must be turned off before servicing.", "Power must be turned off before servicing");
    const sicak = p("The nozzle is hot; wear gloves.", "The nozzle is hot");
    expect(onlemlerKorunur([edilgen, sicak], [sicak])).toBe(false);
    expect(onlemlerKorunur([edilgen, sicak], [edilgen, sicak])).toBe(true);
    expect(onlemlerKorunur([edilgen], [p("Power switch is OFF.", "Power must be turned off before servicing")])).toBe(false);
    // Düzeltmede zorunluluk kipiyle yazılan enerji kesme (talimat biçimi değil) de enerji kesmeyi karşılar.
    const fis = p("Unplug the machine before cleaning.", "Unplug the machine before cleaning");
    expect(onlemlerKorunur([fis], [p("The machine should be unplugged before cleaning.", "Unplug the machine before cleaning")])).toBe(true);
    const guc = p("Bakımdan önce gücü kesin.", "Unplug the machine before cleaning");
    expect(onlemlerKorunur([guc], [p("Bakımdan önce güç kesilmelidir.", "Unplug the machine before cleaning")])).toBe(true);
    // Enerji kesme diye tanınmayan edilgen biçim ("ist … vom Netz zu trennen") de aynı kılavuz cümlesinin alıntısıyla korunur.
    const netz = p("Die Maschine ist vor der Wartung vom Netz zu trennen.", "Die Maschine ist vor der Wartung vom Netz zu trennen");
    const nadel = p("Vorsicht, die Nadel ist spitz.", "Vorsicht, die Nadel ist spitz");
    expect(onlemlerKorunur([netz, nadel], [netz, nadel])).toBe(true);
    expect(onlemlerKorunur([netz, nadel], [nadel])).toBe(false);
  });

  it("yalnızca etiketten oluşan parça ('Check 2:') atılmış madde sayılmaz: düzeltme istenmez (D5)", async () => {
    const etiketli = cevap(
      [
        { text: "Check 1:", quote: "", id: "t1", check: 1 },
        { text: "The thread path may be wrong: thread the machine correctly.", quote: "The thread path is wrong. Thread the machine correctly", id: "t1", check: 1 },
        { text: "Check 2:", quote: "", id: "t1", check: 2 },
        { text: "The needle thread tension may be too high: reduce it.", quote: "The needle thread tension is too high. Reduce the needle thread tension", id: "t1", check: 2 },
      ],
      "checks",
    );
    const olaylar: TamOlay[] = [];
    const { provider, cevapCagrilari } = sahte([etiketli]);
    const a = await answerQuestion(req("the thread keeps snapping"), { store, provider, izle: (o) => olaylar.push(o) });
    expect(cevapCagrilari).toHaveLength(1);
    expect(olaylar).not.toContain("duzeltme_turu");
    expect(olaylar).not.toContain("dayanak_atildi");
    expect(a?.checks?.items.map((m) => m.text)).toEqual([
      "The thread path may be wrong: thread the machine correctly.",
      "The needle thread tension may be too high: reduce it.",
    ]);
  });

  it("süre payı (45 sn) geçtiyse düzeltme başlamaz: tarayıcının zaman aşımından önce cevap döner", async () => {
    let simdi = 1_000_000;
    const saat = vi.spyOn(Date, "now").mockImplementation(() => simdi);
    try {
      const gec = (yanit: string, ms: number) => () => {
        simdi += ms;
        return yanit;
      };
      // Cevap reddi: pay geçti, ilk atfın alıntısı.
      const r1 = sahte([gec(sayili, 46_000), dogru]);
      const a = await answerQuestion(req("the thread keeps snapping"), { store, provider: r1.provider });
      expect(r1.cevapCagrilari).toHaveLength(1);
      expect(a?.answer.startsWith(messages.en.quote(40))).toBe(true);
      // Pay içinde düzeltme yapılır.
      simdi = 1_000_000;
      const r2 = sahte([gec(sayili, 44_000), dogru]);
      const b = await answerQuestion(req("the thread keeps snapping"), { store, provider: r2.provider });
      expect(r2.cevapCagrilari).toHaveLength(2);
      expect(b?.answer).toBe("Thread the machine correctly. Reduce the needle thread tension.");
      // Soru reddi: pay geçtiyse cevap da istenmez.
      simdi = 1_000_000;
      const r3 = sahte([gec(gecersizSoru, 46_000), dogru]);
      await answerQuestion(req("the machine keeps stopping while sewing"), { store, provider: r3.provider });
      expect(r3.cevapCagrilari).toHaveLength(1);
    } finally {
      saat.mockRestore();
    }
  });
});

describe("adım adım kontrol", () => {
  it("arıza listesi: olası nedenler kılavuz sırasıyla madde madde, her madde kaynağıyla; answer tam metni taşır", async () => {
    const { provider } = sahte([
      cevap(
        [
          { text: "Check these causes one by one:", quote: "", id: "", check: 0 },
          { text: "1) The needle may not be installed correctly: insert it fully with the long groove facing left.", quote: "Insert the needle fully with the long groove facing left", id: "t3", check: 1 },
          { text: "2) The needle may be too thin for the thread: use a thicker needle.", quote: "The needle is too thin for the thread. Use a thicker needle", id: "t3", check: 2 },
        ],
        "checks",
      ),
    ]);
    const olaylar: TamOlay[] = [];
    const a = await answerQuestion(req("my stitches skip"), { store, provider, izle: (o) => olaylar.push(o) });
    expect(olaylar).toContain("kontrol_listesi");
    expect(a?.checks?.intro).toBe("Check these causes one by one:");
    expect(a?.checks?.items.map((m) => m.text)).toEqual([
      "The needle may not be installed correctly: insert it fully with the long groove facing left.",
      "The needle may be too thin for the thread: use a thicker needle.",
    ]);
    expect(a?.checks?.items.map((m) => m.sources.map((s) => s.pageStart))).toEqual([[42], [42]]);
    expect(a?.answer).toContain("1) The needle may not be installed correctly");
    expect(a?.answer).toContain("2) The needle may be too thin");
  });

  it("maddeler arasındaki önlem cümlesi ait olduğu SONRAKİ maddenin başına gider", async () => {
    const { provider } = sahte([
      cevap(
        [
          { text: "Thread the machine correctly.", quote: "Thread the machine correctly", id: "t1", check: 1 },
          { text: "Turn the power switch OFF before replacing the needle.", quote: "Turn the power switch OFF before replacing the needle", id: "t4", check: 0 },
          { text: "Replace the bent needle with a new one.", quote: "The needle is bent. Replace the needle with a new one", id: "t2", check: 2 },
        ],
        "checks",
      ),
    ], ["Troubleshooting (part 1)", "Troubleshooting (part 2)", "Replacing the needle"]);
    const a = await answerQuestion(req("the thread keeps snapping and the needle is bent"), { store, provider });
    expect(a?.checks?.items).toHaveLength(2);
    expect(a?.checks?.items[0].text).toBe("Thread the machine correctly.");
    expect(a?.checks?.items[1].text).toBe("Turn the power switch OFF before replacing the needle. Replace the bent needle with a new one.");
    expect(a?.checks?.items[1].sources.map((s) => s.pageStart)).toEqual([12, 41]);
    // Önlem girişte de görünür: kart girişi ilk kontrolden önce okunur (güvenlik incelemesi 2026-12-14, Ö1).
    expect(a?.checks?.intro).toBe("Turn the power switch OFF before replacing the needle.");
  });

  it("numaralı maddedeki önlem cümlesi de girişe yazılır (güvenlik incelemesi 2026-12-14, K-b)", async () => {
    const { provider } = sahte([
      cevap(
        [
          { text: "Thread the machine correctly.", quote: "Thread the machine correctly", id: "t1", check: 1 },
          { text: "Turn the power switch OFF before replacing the needle.", quote: "Turn the power switch OFF before replacing the needle", id: "t4", check: 2 },
          { text: "Replace the bent needle with a new one.", quote: "The needle is bent. Replace the needle with a new one", id: "t2", check: 2 },
        ],
        "checks",
      ),
    ], ["Troubleshooting (part 1)", "Troubleshooting (part 2)", "Replacing the needle"]);
    const a = await answerQuestion(req("the thread keeps snapping and the needle is bent"), { store, provider });
    expect(a?.checks?.intro).toBe("Turn the power switch OFF before replacing the needle.");
    expect(a?.checks?.items[1].text).toContain("Turn the power switch OFF before replacing the needle.");
  });

  it("riskli konuyu yalnızca anan kontrol maddesi girişte tekrarlanmaz (canlı v0.1.75, EMAX düşük basınç)", async () => {
    const parca = (id: string, content: string) => ({ id, pageStart: 34, sectionTitle: "Troubleshooting Chart", partTag: null, isRisk: false, content });
    const maddeler = ["Improperly adjusted pressure regulator: adjust the pressure regulator to the proper settings.", "V-belts slipping: adjust the belt tension of the compressor."];
    const depo = { load: async () => ({ productId: "p", manualLocale: "en" as const, chunks: [parca("e1", maddeler.join(" "))] }) };
    const { provider } = sahte([cevap(maddeler.map((text, i) => ({ text, quote: text, id: "e1", check: i + 1 })), "checks")], ["Troubleshooting Chart"], ["pressure", "belt"]);
    const a = await answerQuestion(req("air pressure is low, what should i check"), { store: depo, provider });
    expect(a?.checks?.items).toHaveLength(2);
    expect(a?.checks?.intro ?? "").toBe("");
  });

  it("maddedeki gerçek önlem girişte kalır: basınç boşaltma, soğuma, koruyucu donanım, yasak (güvenlik incelemesi 2026-12-21)", async () => {
    const parca = (content: string) => ({ id: "e1", pageStart: 34, sectionTitle: "Troubleshooting Chart", partTag: null, isRisk: false, content });
    const ilk = "Loose fitting: tighten the fitting by hand.";
    for (const onlem of [
      "Leaking pressure line: relieve the tank pressure first, then replace the line.",
      "Pressure too high: depressurize the system and adjust the regulator.",
      "Clogged hot nozzle: let the nozzle cool down and clean it.",
      "Damaged pressure hose: wear safety glasses and replace the hose.",
      "Worn drive belt: do not reach into the drive belt, replace the belt.",
      "Depressurize the system and then adjust the regulator.",
    ]) {
      const depo = { load: async () => ({ productId: "p", manualLocale: "en" as const, chunks: [parca(`${ilk} ${onlem}`)] }) };
      const { provider } = sahte([cevap([ilk, onlem].map((text, i) => ({ text, quote: text, id: "e1", check: i + 1 })), "checks")], ["Troubleshooting Chart"], ["pressure", "fitting"]);
      const a = await answerQuestion(req("air pressure is low, what should i check"), { store: depo, provider });
      expect(a?.checks?.intro, onlem).toContain(onlem);
    }
  });

  it("maddeler kılavuz sırasında değilse ya da numara geçersizse kart kurulmaz (düz cevap kalır)", async () => {
    const ters = [
      { text: "The needle may be too thin for the thread: use a thicker needle.", quote: "The needle is too thin for the thread. Use a thicker needle", id: "t3", check: 1 },
      { text: "The needle may not be installed correctly: insert it fully with the long groove facing left.", quote: "Insert the needle fully with the long groove facing left", id: "t3", check: 2 },
    ];
    const buyuk = [
      { text: "The needle may not be installed correctly: insert it fully with the long groove facing left.", quote: "Insert the needle fully with the long groove facing left", id: "t3", check: 1 },
      { text: "The needle may be too thin for the thread: use a thicker needle.", quote: "The needle is too thin for the thread. Use a thicker needle", id: "t3", check: 13 },
    ];
    for (const parts of [ters, buyuk]) {
      const olaylar: TamOlay[] = [];
      const { provider } = sahte([cevap(parts, "checks")]);
      const a = await answerQuestion(req("my stitches skip"), { store, provider, izle: (o) => olaylar.push(o) });
      expect(a?.checks, parts[1].text).toBeUndefined();
      expect(olaylar).toContain("kontrol_sira");
      expect(a?.handoff).toBe(false);
      expect(a?.answer).toContain("use a thicker needle");
      expect(a?.answer).toContain("insert it fully");
    }
  });

  it("tek dayanaklı madde kalırsa ya da tür 'steps' ise kontrol listesi yok (düz cevap)", async () => {
    const tek = sahte([
      cevap(
        [
          { text: "Insert the needle fully with the long groove facing left.", quote: "Insert the needle fully with the long groove facing left", id: "t3", check: 1 },
          { text: "Use a thicker needle.", quote: "Use a thicker needle", id: "t3", check: 1 },
        ],
        "checks",
      ),
    ]);
    expect((await answerQuestion(req("my stitches skip"), { store, provider: tek.provider }))?.checks).toBeUndefined();
    const adim = sahte([
      cevap(
        [
          { text: "Insert the needle fully with the long groove facing left.", quote: "Insert the needle fully with the long groove facing left", id: "t3", check: 1 },
          { text: "Use a thicker needle.", quote: "Use a thicker needle", id: "t3", check: 2 },
        ],
        "steps",
      ),
    ]);
    expect((await answerQuestion(req("my stitches skip"), { store, provider: adim.provider }))?.checks).toBeUndefined();
  });

  it("reddedilen cevapta (alıntıya düşüş) kontrol listesi yok", async () => {
    const { provider } = sahte([
      cevap(
        [
          { text: "Replace the motor with a 400 W motor.", quote: "Replace the motor with a stronger motor", id: "t3", check: 1 },
          { text: "Use a thicker needle.", quote: "Use a thicker needle", id: "t3", check: 2 },
        ],
        "checks",
      ),
    ]);
    const a = await answerQuestion(req("my stitches skip"), { store, provider });
    expect(a?.checks).toBeUndefined();
    expect(a?.answer.startsWith(messages.en.quote(42))).toBe(true);
  });
});

describe("yapılandırılmış çıktı", () => {
  it("cevap ve sorgu yeniden yazma çağrıları şemalı; şema bütün alanları zorunlu tutar", async () => {
    const { provider, cevapCagrilari, yenidenYazma } = sahte([
      cevap([{ text: "Reduce the needle thread tension.", quote: "Reduce the needle thread tension", id: "t1" }]),
    ]);
    await answerQuestion(req("the thread keeps snapping"), { store, provider });
    expect(cevapCagrilari[0].sema).toBe(CEVAP_SEMA);
    expect(yenidenYazma[0].sema).toMatchObject({ required: ["titles", "keywords"], additionalProperties: false });
    const sema = CEVAP_SEMA as { required: string[]; properties: Record<string, unknown> };
    expect(new Set(sema.required)).toEqual(new Set(Object.keys(sema.properties)));
  });

  it("şemasız (eski biçim) cevap yine okunur: mode yoksa içerikten çıkarılır", async () => {
    const { provider } = sahte([JSON.stringify({ answer: "Reduce the needle thread tension.", sourceIds: ["t1"] })]);
    const a = await answerQuestion(req("the thread keeps snapping"), { store, provider });
    expect(a?.handoff).toBe(false);
    expect(a?.sources.map((s) => s.pageStart)).toEqual([40]);
  });
});

describe("tam kılavuz modunda da aynı kurallar", () => {
  it("doğrulanmış soru gösterilir; doğrulanamayan soru yerine bir kez cevap istenir", async () => {
    const s1 = sahte([ipBirSoru]);
    const a = await answerQuestion(req("the machine keeps stopping while sewing"), { store, provider: s1.provider, mod: "tam" });
    expect(s1.cevapCagrilari[0].user).toContain("CLARIFYING QUESTION: allowed");
    expect(a?.choices).toEqual(["The thread breaks", "The needle breaks", messages.en.teshisHicbiri]);

    const s2 = sahte([
      soru("Which?", [{ text: "The motor is too weak", quote: "the motor is too weak", id: "t1" }]),
      cevap([{ text: "Reduce the needle thread tension.", quote: "Reduce the needle thread tension", id: "t1" }]),
    ]);
    const b = await answerQuestion(req("the machine keeps stopping while sewing"), { store, provider: s2.provider, mod: "tam" });
    expect(s2.cevapCagrilari).toHaveLength(2);
    expect(s2.cevapCagrilari[1].system).toBe(s2.cevapCagrilari[0].system); // önbellek tutar
    expect(b?.answer).toBe("Reduce the needle thread tension.");
  });
});

describe("güvenlik incelemesi 2026-12-14", () => {
  const uyariliParcalar: ChunkRecord[] = [
    { id: "w1", pageStart: 20, sectionTitle: "Belt problems", partTag: null, isRisk: true, content: "Belt slipping: The belt is loose. Unplug the machine before adjusting the belt. Tighten the belt to the correct tension." },
    { id: "w2", pageStart: 22, sectionTitle: "Motor problems", partTag: null, isRisk: true, content: "Motor noise: The bearing is worn. The motor housing can get very hot, do not touch it during operation. Replace the bearing." },
  ];
  const uyariliDepo: ChunkStore = { load: async () => ({ productId: null, manualLocale: "en", chunks: uyariliParcalar }) };

  it("K1: emir, risk sözcüğü, soru işaretsiz ya da çok cümleli soru ve emir/risk taşıyan seçenek gösterilmez", async () => {
    const secenek = [
      { text: "The thread breaks", quote: "Thread breakage", id: "t1" },
      { text: "The needle breaks", quote: "Needle breakage", id: "t2" },
    ];
    for (const kotu of [
      soru("Turn off the machine, then tell me: what happens when it stops?", secenek),
      soru("What happens when it stops", secenek),
      soru("The thread is the usual cause. What happens when it stops?", secenek),
      soru("Does it stop when you touch the hot motor?", secenek),
      soru("What happens?", [secenek[0], { text: "Remove the needle", quote: "Needle breakage", id: "t2" }]),
      soru("What happens?", [secenek[0], { text: "The motor gets very hot", quote: "Needle breakage", id: "t2" }]),
    ]) {
      const olaylar: TamOlay[] = [];
      const { provider } = sahte([kotu, JSON.stringify({ ...bos, mode: "none" })]);
      const a = await answerQuestion(req("the machine keeps stopping while sewing"), { store, provider, izle: (o) => olaylar.push(o) });
      expect(a?.answer.includes(messages.en.soruOnek), kotu).toBe(false);
      expect(olaylar, kotu).toContain("soru_red");
    }
  });

  it("K1: kılavuz başka dildeyse soru izni yok (seçenek metni alıntısıyla karşılaştırılamaz)", async () => {
    const { provider, cevapCagrilari } = sahte([ipBirSoru, JSON.stringify({ ...bos, mode: "none" })]);
    const a = await answerQuestion(req("makine dikerken sürekli duruyor", { locale: "tr" }), { store, provider });
    expect(cevapCagrilari[0].user).toContain("CLARIFYING QUESTION: not allowed");
    expect(a?.answer.includes(messages.tr.soruOnek)).toBe(false);
  });

  it("K1: seçeneklerin parçalarında kılavuz uyarısı varsa soru uyarıyla gelir, enerji kesme önce", async () => {
    const { provider } = sahte(
      [
        soru("What do you notice?", [
          { text: "The motor is noisy", quote: "Motor noise", id: "w2" },
          { text: "The belt slips", quote: "Belt slipping", id: "w1" },
        ]),
      ],
      ["Belt problems", "Motor problems"],
      ["belt", "motor"],
    );
    const kayitlar: { risk: boolean }[] = [];
    const a = await answerQuestion(req("the machine runs badly"), { store: uyariliDepo, provider, log: async (k) => void kayitlar.push(k) });
    expect(a?.choices).toEqual(["The motor is noisy", "The belt slips", messages.en.teshisHicbiri]);
    expect(a?.risk).toBe(true);
    expect(a?.warning).toContain("Unplug the machine before adjusting the belt.");
    expect(a?.warning).toContain("The motor housing can get very hot");
    expect(a!.warning!.indexOf("Unplug")).toBeLessThan(a!.warning!.indexOf("motor housing"));
    expect(a?.answer.startsWith(`${a?.warning}\n\n${messages.en.soruOnek}`)).toBe(true);
    expect(a?.sources).toEqual([]);
    expect(kayitlar).toEqual([expect.objectContaining({ risk: true, grounded: false, handoff: false })]);
  });

  it("Ö2: tam modda reddedilen cevap başka parçaya atıf yaptıysa arama birincisinin uyarısı da gösterilir", async () => {
    const yanlis = cevap([{ text: "Replace the bearing after 500 hours.", quote: "Replace the bearing", id: "w2" }]);
    const { provider } = sahte([yanlis]);
    const a = await answerQuestion(req("how do I adjust the slipping belt"), { store: uyariliDepo, provider, mod: "tam" });
    expect(a?.answer).not.toContain("500");
    expect(a?.sources.map((s) => s.pageStart)).toEqual([22]);
    expect(a?.risk).toBe(true);
    expect(a?.warning).toContain("Unplug the machine before adjusting the belt.");
  });
});

describe("LLM çağrısı düşerse tahmin yok", () => {
  const hatali = (): LlmProvider => ({
    name: "hatali",
    async complete() {
      throw new Error("ağ");
    },
  });

  it("kesin eşleşme yoksa sözcük aramasının birincisi gösterilmez: teknik sorun + servis, teşhis sorusu yok", async () => {
    for (const mod of ["parca", "tam"] as const) {
      const olaylar: TamOlay[] = [];
      const a = await answerQuestion(req("the thread keeps snapping"), { store, provider: hatali(), mod, izle: (o) => olaylar.push(o) });
      expect(a?.answer, mod).toBe(messages.en.teknikSorun);
      expect(a?.handoff).toBe(true);
      expect(a?.sources).toEqual([]);
      expect(a?.choices).toBeUndefined();
      expect(olaylar).toContain("llm_hatasi");
    }
  });

  it("hata kodunu taşıyan bölüm ve kullanıcının seçtiği seçeneğin bölümü alıntılanır", async () => {
    const kod = await answerQuestion(req("what does E-07 mean"), { store, provider: hatali() });
    expect(kod?.handoff).toBe(false);
    expect(kod?.answer.startsWith(messages.en.quote(50))).toBe(true);
    const secim = await answerQuestion(
      req("The needle breaks", {
        history: [
          { role: "user", text: "the machine keeps stopping while sewing" },
          { role: "assistant", text: `${messages.en.soruOnek}\nWhat happens when it stops?` },
        ],
        choiceChunkId: "t2",
      }),
      { store, provider: hatali() },
    );
    // Seçilen bölüm iğne değiştirtiyor ("Replace the needle with a new one"): kılavuzun iğne değiştirme önkoşulu (s.12) başta
    // (önkoşul uyarısı, 2026-12-15), ardından seçilen bölümün alıntısı.
    expect(secim?.warning).toContain("Turn the power switch OFF before replacing the needle.");
    expect(secim?.answer.startsWith(secim!.warning!)).toBe(true);
    expect(secim?.answer.slice(secim!.warning!.length).trimStart().startsWith(messages.en.quote(41))).toBe(true);
  });

  it("riskli soruda uyarı yine başta", async () => {
    const a = await answerQuestion(req("the needle broke and my finger got caught"), { store, provider: hatali() });
    expect(a?.risk).toBe(true);
    expect(a?.warning).toBeTruthy();
    expect(a?.answer.startsWith(a!.warning!)).toBe(true);
    expect(a?.answer).toContain(messages.en.teknikSorun);
    expect(a?.handoff).toBe(true);
  });

  it("ölçü dizgisi arıza kodu sayılmaz: 'M8', 'A4', 'error 8' + M8'li parça alıntılanmaz (güvenlik incelemesi 2026-12-14, B1)", async () => {
    const olcu: ChunkRecord[] = [
      ...chunks,
      { id: "m1", pageStart: 30, sectionTitle: "Pump cover", partTag: null, isRisk: false, content: "Fasten the pump cover with four M8 bolts. Cut an A4 sheet as a template for the pump cover gasket." },
    ];
    const s: ChunkStore = { load: async () => ({ productId: null, manualLocale: "en", chunks: olcu }) };
    for (const q of ["what size is the M8 bolt on the pump cover", "pump cover gasket template A4 sheet", "error 8 on the pump cover"]) {
      const a = await answerQuestion(req(q), { store: s, provider: hatali() });
      expect(a?.sources, q).toEqual([]);
      expect(a?.answer, q).toBe(messages.en.teknikSorun);
    }
    // Gerçek arıza kodu ve arıza sözcüğüyle yazılmış numarası yine kesin eşleşmedir.
    for (const q of ["what does E-07 mean", "E07 motor overload", "error 7 on the display"]) {
      const a = await answerQuestion(req(q), { store: s, provider: hatali() });
      expect(a?.sources.map((x) => x.pageStart), q).toEqual([50]);
      expect(a?.answer, q).toContain(`${messages.en.quote(50)}\nE-07 Motor overload`);
    }
  });
});

describe("kod kararı sıkı (güvenlik incelemesi 2026-12-14, B1)", () => {
  it("'at 3000 rpm' kod değildir: LLM bölüm seçimi atlanmaz", async () => {
    const { provider, yenidenYazma } = sahte([cevap([{ text: "Reduce the needle thread tension.", quote: "Reduce the needle thread tension", id: "t1" }])]);
    await answerQuestion(req("thread tension too high at 3000 rpm"), { store, provider });
    expect(yenidenYazma).toHaveLength(1);
  });

  it("arama birincisi sorulan arıza kodunu taşıyorsa bölüm seçimi atlanır", async () => {
    const { provider, yenidenYazma } = sahte([cevap([{ text: "Remove the fabric.", quote: "Remove the fabric", id: "t5" }])]);
    await answerQuestion(req("what does E-07 mean"), { store, provider });
    expect(yenidenYazma).toHaveLength(0);
  });
});

describe("netleştirici soru iş yaptırmaz (güvenlik incelemesi 2026-12-14, K-a)", () => {
  it("Almanca soru işaretli iş fiili emirdir; soru kipi ve algı fiilleri değildir", () => {
    expect(soruEmirIceriyor("Drehen Sie das Handrad bis die Nadel oben steht?", "de")).toBe(true);
    expect(soruEmirIceriyor("Öffnen Sie die Abdeckung?", "de")).toBe(true);
    expect(soruEmirIceriyor("Sehen Sie Öl unter der Maschine?", "de")).toBe(false);
    expect(soruEmirIceriyor("Haben Sie die Nadel gewechselt?", "de")).toBe(false);
    expect(soruEmirIceriyor("Wo reißt der Faden?", "de")).toBe(false);
    expect(soruEmirIceriyor("Ist der Riemen gerissen?", "de")).toBe(false);
    expect(soruEmirIceriyor("Turn the handwheel, does the needle go up?", "en")).toBe(true);
    expect(soruEmirIceriyor("Where does the thread break?", "en")).toBe(false);
  });
});

describe("canlıda LLM zorunlu: sağlayıcı yoksa tahmin yok", () => {
  it("llmZorunlu: kesin eşleşme yoksa teknik sorun + servis; arıza kodu yine alıntılanır", async () => {
    const a = await answerQuestion(req("the needle thread tension is too high"), { store, llmZorunlu: true });
    expect(a?.answer).toBe(messages.en.teknikSorun);
    expect(a?.handoff).toBe(true);
    expect(a?.sources).toEqual([]);
    const kod = await answerQuestion(req("what does E-07 mean"), { store, llmZorunlu: true });
    expect(kod?.answer.startsWith(messages.en.quote(50))).toBe(true);
  });

  it("verilmezse ortamdan: UYGULAMA_ORTAMI=canli açık; test/geliştirmede sözcük aramasının birincisi alıntılanır", async () => {
    try {
      vi.stubEnv("UYGULAMA_ORTAMI", "canli");
      const canli = await answerQuestion(req("the needle thread tension is too high"), { store });
      expect(canli?.answer).toBe(messages.en.teknikSorun);
      vi.stubEnv("UYGULAMA_ORTAMI", "test");
      const test = await answerQuestion(req("the needle thread tension is too high"), { store });
      expect(test?.answer.startsWith(messages.en.quote(40))).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
