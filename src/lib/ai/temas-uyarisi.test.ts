// El teması uyarısının nesnesi cevaptaki adımda geçiyorsa uyarı gösterilir (A, 2026-12-19). Bağımsız sınav v0.1.59 (JUKI EN):
// "checking hook oil with the paper, how long do i keep the paper under the hook" cevabı "Place the paper under the hook
// immediately after the machine stops running" diyordu, uyarısızdı; bölümde "… fingers to come in contact with the hook" vardı.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { answerQuestion } from "./answer";
import { temasNesneleri } from "./kilavuz-uyarisi";
import type { LlmProvider } from "./provider";
import type { ChunkRecord, ChunkStore } from "./store";

type PaketParca = { sayfaBaslangic: number; sayfaBitis?: number; baslik: string; risk: boolean; metin: string };
const p = JSON.parse(readFileSync(join(process.cwd(), "musteriler/juki/juki-ddl8700/islenmis/paket.en.json"), "utf8"));
const chunks: ChunkRecord[] = p.parcalar.map((c: PaketParca, i: number) => ({
  id: `c${i}`, pageStart: c.sayfaBaslangic, pageEnd: c.sayfaBitis, sectionTitle: c.baslik, isRisk: c.risk, content: c.metin,
}));
const yag = chunks.find((c) => c.sectionTitle === "9. adjusting the amount of oil (oil splashes)")!;
const store: ChunkStore = { load: async () => ({ productId: null, manualLocale: "en", chunks }) };

const SURE = { text: "Complete the oil amount check within five seconds.", quote: "Confirmation of the amount of oil should be completed in five seconds." };
const KAGIT = {
  text: "Place the paper under the hook immediately after the machine stops running.",
  quote: "Place the amount of oil (oil spots) confirmation paper under the hook immediately after the machine stops running.",
};
const yazan = (parts: { text: string; quote: string }[]): LlmProvider => ({
  name: "sahte:temas",
  complete: async () =>
    JSON.stringify({
      mode: "answer", kind: "info", parts: parts.map((x) => ({ ...x, id: yag.id, check: 0 })),
      sourceIds: [yag.id], warnings: [], question: "", options: [],
    }),
});
const sor = (provider: LlmProvider, question = "checking hook oil with the paper, how long do i keep the paper under the hook") =>
  answerQuestion(
    { productSlug: "juki", locale: "en", sessionId: "abcd1234-ef", question },
    { store, provider },
  );

describe("temasNesneleri", () => {
  it("elin değmemesi gereken parça", () => {
    expect(temasNesneleri("take extreme caution not to allow your fingers to come in contact with the hook")).toEqual(["hook"]);
    expect(temasNesneleri("Keep hands away from the moving blades.")).toEqual(["blade"]);
    expect(temasNesneleri("Keep fingers clear of the machine.")).toEqual([]);
  });
});

describe("cevaptaki adım el teması uyarısının parçasına dokunuyor", () => {
  it("kancanın altına kâğıt koyma adımı kanca uyarısını alır", async () => {
    const r = (await sor(yazan([SURE, KAGIT])))!;
    expect(r.risk).toBe(true);
    expect(r.warning).toContain("contact with the hook");
  });
  // Canlı ölçüm v0.1.71: LLM yalnız süreyi kancayı anarak yazdı; "Complete …" talimat sayılmıyordu, uyarı kaçtı.
  it("kancayı anan süre adımı (\"Complete the hook oil … check\") kanca uyarısını alır", async () => {
    const r = (await sor(yazan([{ ...SURE, text: "Complete the hook oil amount check within five seconds, timed with a watch." }])))!;
    expect(r.risk).toBe(true);
    expect(r.warning).toContain("contact with the hook");
  });
  // Canlı v0.1.107: cevap yalnız süreyi yazdı, parmak uyarısı düştü; soru kâğıdı kancanın altına koyduruyor.
  it("cevap yalnız süre verse de soru eli kancaya yaklaştırıyorsa uyarı gelir", async () => {
    const r = (await sor(yazan([SURE])))!;
    expect(r.warning).toContain("contact with the hook");
  });
  it("ne soru ne adım parçaya dokunuyorsa uyarı yok (yalnız süre)", async () => {
    const r = (await sor(yazan([SURE]), "how many seconds does the oil amount check take"))!;
    expect(r.risk).toBe(false);
  });
});
