import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { answerQuestion } from "./answer";
import { kilavuzMetni, kodMetni, modelKodlari, yabanciModelKodu } from "./model-kodu";
import type { LlmProvider } from "./provider";
import type { ChunkRecord } from "./store";

const paket = JSON.parse(readFileSync("musteriler/prusa/mini/islenmis/paket.en.json", "utf8")) as {
  parcalar: { baslik: string; sayfaBaslangic: number; metin: string; risk: boolean }[];
};
const chunks: ChunkRecord[] = paket.parcalar.map((c, i) => ({
  id: `c${i}`,
  pageStart: c.sayfaBaslangic,
  sectionTitle: c.baslik,
  partTag: null,
  isRisk: c.risk,
  content: c.metin,
}));
const km = kodMetni(chunks);
const kmet = kilavuzMetni(chunks);

describe("model kodu kapısı (bağımsız sınav v0.1.58: MK3S sorusu MINI kılavuzundan cevaplandı)", () => {
  it("kod adayları: harf+rakam; ölçü, birim, Türkçe ek ve sayfa kod değil", () => {
    expect(modelKodlari("i also got an MK3S, what nozzle temp")).toEqual(["mk3s"]);
    expect(modelKodlari("DDL-9000C same oil? and the R4514 and 800a3")).toEqual(["ddl9000c", "r4514", "800a3"]);
    for (const q of ["0.6 nozzle", "250 ft at 100 scfm", "64gb usb", "2.85lik filament", "3hp motor", "see p12", "1st layer", "is it 3-phase", "110V/220V switch", "5W-30 oil", "4-pin plug", "M8x1.25 bolt"])
      expect(modelKodlari(q), q).toEqual([]);
  });

  it("kılavuzda geçen kod engellenmez, geçmeyen engellenir", () => {
    expect(yabanciModelKodu("what nozzle temp for petg on the MINI+", km, kmet)).toBeUndefined();
    expect(yabanciModelKodu("does the R4514 use the same blade", km, kmet)).toBe("r4514");
    // MK3S kılavuzda yalnızca karşılaştırmada geçer ("as opposed to … MK3S", "compared to … MK3S").
    expect(yabanciModelKodu("i also got an MK3S, what nozzle temp should i use for petg on that one", km)).toBeUndefined();
    expect(yabanciModelKodu("i also got an MK3S, what nozzle temp should i use for petg on that one", km, kmet)).toBe("mk3s");
  });

  it("başka modelin sorusu LLM'e gitmez, servise aktarılır", async () => {
    let cagri = 0;
    const provider: LlmProvider = {
      name: "sahte",
      complete: async () => {
        cagri++;
        return JSON.stringify({ mode: "answer", kind: "info", parts: [{ text: "For PETG, set 240 °C.", quote: "PETG", id: "c0", check: 0 }], sourceIds: ["c0"], warnings: [], question: "", options: [] });
      },
    };
    const a = await answerQuestion(
      { productSlug: "prusa-mini", locale: "en", question: "i also got an MK3S, what nozzle temp should i use for petg on that one", sessionId: "s" },
      { store: { load: async () => ({ productId: "p", chunks, manualLocale: "en" }) }, provider },
    );
    expect(a?.handoff).toBe(true);
    expect(a?.answer).not.toMatch(/240/);
    expect(cagri).toBe(0);
  });

  it("riskli yabancı model sorusunda kırmızı uyarı yine çıkar (güvenlik incelemesi 2026-12-17)", async () => {
    const a = await answerQuestion(
      { productSlug: "prusa-mini", locale: "en", question: "on my MK3S how do i change the hot nozzle while it is heated", sessionId: "s" },
      { store: { load: async () => ({ productId: "p", chunks, manualLocale: "en" }) } },
    );
    expect(a?.handoff).toBe(true);
    expect(a?.risk).toBe(true);
    expect(a?.warning).toBeTruthy();
    expect(a?.answer.startsWith(a!.warning!)).toBe(true);
  });

  it("kılavuzda geçen hata kodu ve vida ölçüsü engellenmez", () => {
    const km2 = kodMetni([{ sectionTitle: "Error codes", content: "E-12 sensor fault. Use M8 bolts." }]);
    expect(yabanciModelKodu("what does E-12 mean", km2)).toBeUndefined();
    expect(yabanciModelKodu("which M8 bolt", km2)).toBeUndefined();
  });
});
