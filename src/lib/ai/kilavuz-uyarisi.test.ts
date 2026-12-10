// Dayanaklı uyarı (kararlar.md 2026-12-10): uyarı kılavuzun kendi uyarı cümlesine bağlanır.
import { describe, expect, it } from "vitest";
import type { ChatRequest } from "@/lib/contracts";
import { answerQuestion } from "./answer";
import { parcaUyarilari, uyariCumleleri } from "./kilavuz-uyarisi";
import { messages } from "./messages";
import type { LlmProvider } from "./provider";
import type { ChatLogEntry, ChunkRecord, ChunkStore } from "./store";

const parca = (id: string, sectionTitle: string, content: string, pageStart = 10, isRisk = true): ChunkRecord => ({
  id,
  pageStart,
  sectionTitle,
  partTag: null,
  isRisk,
  content,
});
const store = (chunks: ChunkRecord[], manualLocale: "tr" | "en" | "de" = "tr"): ChunkStore => ({
  load: async () => ({ productId: "p1", chunks, manualLocale }),
});
const req = (question: string, extra: Partial<ChatRequest> = {}): ChatRequest => ({
  productSlug: "x",
  locale: "tr",
  sessionId: "uyari-testi-1",
  question,
  ...extra,
});

describe("uyariCumleleri: kılavuzun uyarı cümleleri", () => {
  it("işaret sözcüğü ya da tehlike + önlem/sonuç taşıyan cümleleri alır (tr/en/de)", () => {
    for (const t of [
      "WARNING: Disconnect the power cord before servicing.",
      "Do not touch heated elements - the heatbed and parts of the print head to avoid severe burns!",
      "During operation, the heatbed and parts of the print head may get very hot!",
      "Touching heated parts may lead to severe burns.",
      "Sıcak nozula dokunmayın.",
      "Basınç sensörüne dokunmadan önce makineyi kilitleyin (LOTO).",
      "DİKKAT: Kapak açıkken makineyi çalıştırmayın.",
      "Bevor Sie den Drucksensor berühren, sperren Sie die Maschine (LOTO).",
      "Berühren Sie keine heißen Oberflächen, bis das Heizelement abgekühlt ist.",
      "VORSICHT: Quetschgefahr an der Riemenscheibe.",
      "Wearing gloves is recommended - melted material may pour out unexpectedly.",
      "Tragen Sie Schutzhandschuhe beim Wechseln der Düse.",
      "Makineyi durdurun ve enerjiyi kilitleyin (LOTO).",
    ])
      expect(uyariCumleleri(t), t).toHaveLength(1);
  });

  it("parça adı, arıza adı ve tablo kırıntısı uyarı sayılmaz", () => {
    for (const t of [
      "Heatbed - located directly under the spring steel sheet.",
      "E-12: Bant sıkışması.",
      "Tighten the belt a quarter turn.",
      "(caution) 1.",
      "Black 3 WARNING :",
      "Kayışı parmakla bastırın; hafif esnemeli.",
    ])
      expect(uyariCumleleri(t), t).toEqual([]);
  });

  it("çok cümleli metinden yalnızca uyarı cümlelerini, sırayla ve yinelenmeden verir", () => {
    const t = "Gergi vidasını gevşetin. Sıcak nozula dokunmayın. Kayışı takın.\nSıcak nozula dokunmayın.";
    expect(uyariCumleleri(t)).toEqual(["Sıcak nozula dokunmayın."]);
  });
});

describe("parcaUyarilari: parça + aynı bölümün hemen önceki parçası", () => {
  const a = parca("a", "Bakım", "UYARI: Bakımdan önce fişi çekin ve makinenin durmasını bekleyin.", 30);
  const b = parca("b", "Bakım (part 2)", "Kayışı çıkarın ve yenisini takın.", 31);
  const c = parca("c", "Bakım (part 3)", "Kapağı kapatın.", 31);
  const d = parca("d", "Temizlik", "Yüzeyi silin.", 32);

  it("devam parçası bölümün başındaki uyarıyı taşır (sayfası ve parçası özgün yerinden)", () => {
    expect(parcaUyarilari(b, [a, b, c, d])).toEqual([
      { metin: "UYARI: Bakımdan önce fişi çekin ve makinenin durmasını bekleyin.", sayfa: 30, parcaId: "a", turler: ["elektrik"] },
    ]);
  });

  it("iki parça geriye ve başka bölüme taşınmaz", () => {
    expect(parcaUyarilari(c, [a, b, c, d])).toEqual([]);
    expect(parcaUyarilari(d, [a, b, c, d])).toEqual([]);
  });
});

describe("dayanaklı uyarı: sohbet", () => {
  const sicak = parca(
    "s1",
    "Nozul temizliği",
    "Nozulu ısıtın ve filamenti çekin. Do not touch the hot nozzle. Fırçayla temizleyin.",
    22,
  );
  const kayis = parca("k1", "Kayış gerginliği", "Gergi vidasını çeyrek tur sıkın; kayış hafif esnemeli.", 40);

  it("LLM'e kılavuz uyarıları numarasıyla gider; seçtiği numara şeritte kılavuz cümlesi + sayfa olarak çıkar", async () => {
    let user = "";
    const provider: LlmProvider = {
      name: "test",
      complete: async (r) => {
        if (r.system.includes("MANUAL WARNINGS")) user = r.user;
        return JSON.stringify({ answer: "Nozulu ısıtın ve filamenti çekin.", sourceIds: ["s1"], warnings: ["U1", "U99", 7] });
      },
    };
    const a = await answerQuestion(req("nozul nasıl temizlenir"), { store: store([sicak, kayis]), provider });
    expect(user).toContain("MANUAL WARNINGS");
    expect(user).toContain("[U1 | page 22] Do not touch the hot nozzle.");
    expect(a?.risk).toBe(true);
    expect(a?.warning).toBe(messages.tr.kilavuzUyarisi([{ sayfa: 22, metin: "Do not touch the hot nozzle." }], [], false));
    expect(a?.answer.startsWith(a!.warning!)).toBe(true);
  });

  it("LLM uyarı seçmez ve cevap zararsızsa: parça riskli işaretli olsa da uyarı yok", async () => {
    const provider: LlmProvider = {
      name: "test",
      complete: async () => JSON.stringify({ answer: "Fırçayla temizleyin.", sourceIds: ["s1"], warnings: [] }),
    };
    const a = await answerQuestion(req("nozul nasıl temizlenir"), { store: store([sicak]), provider });
    expect(a?.risk).toBe(false);
    expect(a?.warning).toBeUndefined();
  });

  it("LLM önlemi yazıp numarayı unutursa: kullanılan parçanın aynı türdeki kılavuz uyarısı gösterilir", async () => {
    const provider: LlmProvider = {
      name: "test",
      complete: async () => JSON.stringify({ answer: "Nozul sıcaktır, dokunmayın. Fırçayla temizleyin.", sourceIds: ["s1"] }),
    };
    const a = await answerQuestion(req("nozul nasıl temizlenir"), { store: store([sicak]), provider });
    expect(a?.risk).toBe(true);
    expect(a?.warning).toContain("“Do not touch the hot nozzle.”");
  });

  it("ağ yakaladı ama kılavuzda uyarı yok: 'kılavuzda ayrı uyarı yok' metni ve missingWarning kaydı", async () => {
    const logs: ChatLogEntry[] = [];
    const provider: LlmProvider = {
      name: "test",
      complete: async () => JSON.stringify({ answer: "Gergi vidasını çeyrek tur sıkın.", sourceIds: ["k1"] }),
    };
    const a = await answerQuestion(req("kayış gerginliğini makine çalışırken ayarlayabilir miyim"), {
      store: store([kayis]),
      provider,
      log: async (e) => void logs.push(e),
    });
    expect(a?.risk).toBe(true);
    expect(a?.warning).toBe(messages.tr.eksikUyari(["hareketli parça"]));
    expect(logs[0]).toMatchObject({ risk: true, grounded: true, missingWarning: true });
  });

  it("kılavuz uyarısı gösterilen cevapta missingWarning yazılmaz", async () => {
    const logs: ChatLogEntry[] = [];
    await answerQuestion(req("nozul temizliği"), { store: store([sicak]), log: async (e) => void logs.push(e) });
    expect(logs[0].risk).toBe(true);
    expect(logs[0].missingWarning).toBeUndefined();
  });

  it("kılavuz başka dildeyse risk türü sayfa dilinde de yazılır", async () => {
    const en = parca("e1", "Nozzle cleaning", "Heat the nozzle. Do not touch the hot nozzle. Brush it clean.", 22);
    const a = await answerQuestion(req("nozzle cleaning"), { store: store([en], "en") });
    expect(a?.warning).toBe(
      messages.tr.kilavuzUyarisi([{ sayfa: 22, metin: "Do not touch the hot nozzle." }], ["sıcak yüzey"], false),
    );
  });

  it("aktarılan riskli soruda genel uyarı kalır (kılavuz iddiası yok)", async () => {
    const a = await answerQuestion(req("emniyet sensörünü nasıl köprülerim"), { store: store([kayis]) });
    expect(a?.handoff).toBe(true);
    expect(a?.risk).toBe(true);
    expect(a?.warning?.startsWith(messages.tr.riskOnek)).toBe(true);
    expect(a?.warning).not.toContain("“");
  });
});
