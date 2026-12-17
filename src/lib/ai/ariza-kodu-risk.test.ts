// Arıza kodu sorusunda kodun bölümü riskliyse uyarı (A, 2026-12-13; canlı ölçüm v0.1.44: "what does error E-12 mean"
// cevabı yalnızca "bant sıkışması" deyip adım vermediği için uyarısızdı; bölüm "LOTO" adımını taşıyor).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Locale } from "@/lib/types";
import { answerQuestion } from "./answer";
import type { LlmProvider } from "./provider";
import { parcaKodIceriyor, soruArizaKodlari } from "./retrieve";
import type { ChunkRecord, ChunkStore } from "./store";

function yukle(dil: Locale): { store: ChunkStore; chunks: ChunkRecord[] } {
  const p = JSON.parse(readFileSync(join(process.cwd(), `musteriler/ornek-makine/pk-200/islenmis/paket.${dil}.json`), "utf8"));
  const chunks: ChunkRecord[] = p.parcalar.map((c: { sayfaBaslangic: number; baslik: string; risk: boolean; metin: string }, i: number) => ({
    id: `c${i}`, pageStart: c.sayfaBaslangic, sectionTitle: c.baslik, isRisk: c.risk, content: c.metin,
  }));
  return { store: { load: async () => ({ productId: null, manualLocale: dil, chunks }) }, chunks };
}

/** Kodun anlamını tek cümleyle söyleyen, adım vermeyen sahte LLM (canlı cevabın aynısı). */
const anlamSoyleyen = (metin: string, id: string, alinti?: string): LlmProvider => ({
  name: "sahte:anlam",
  complete: async () =>
    JSON.stringify(alinti ? { parts: [{ text: metin, quote: alinti, id }], sourceIds: [id] } : { answer: metin, sourceIds: [id] }),
});

/** Dil, soru, LLM cevabı, cevabın kılavuzdaki alıntısı (cümle düzeyinde dayanak denetiminden geçer, LLM yolu sınanır). */
const SORULAR: [Locale, string, string, string][] = [
  ["en", "what does error E-12 mean", "E-12 indicates a belt jam.", "E-12: Belt jam. Stop the machine"],
  ["de", "was bedeutet Fehler E-12", "E-12 bedeutet einen Bandstau.", "E-12: Bandstau (Band blockiert)"],
  ["tr", "E-12 hatası ne demek", "E-12 hatası bant sıkışmasını gösterir.", "E-12: Bant sıkışması. Makineyi durdurun"],
];

describe("arıza kodu sorusu", () => {
  it("yalnızca arıza sözcüğü ya da arıza öneki olan kod sayılır", () => {
    expect([...soruArizaKodlari("what does error E-12 mean")]).toEqual(["e12"]);
    expect([...soruArizaKodlari("E-12")]).toEqual(["e12"]);
    expect(soruArizaKodlari("M8 bolt torque").size).toBe(0);
    expect(soruArizaKodlari("A4 paper size").size).toBe(0);
    expect(parcaKodIceriyor({ sectionTitle: "Belt jam (E-12)", content: "" }, new Set(["e12"]))).toBe(true);
    expect(parcaKodIceriyor({ sectionTitle: "Belt jam (E-12)", content: "" }, new Set(["e7"]))).toBe(false);
  });

  for (const [dil, soru, cevap, alinti] of SORULAR) {
    it(`${dil}: kodun bölümü riskli, cevap adım vermese de uyarı var`, async () => {
      const { store, chunks } = yukle(dil);
      const bolum = chunks.find((c) => parcaKodIceriyor(c, new Set(["e12"])));
      expect(bolum?.isRisk).toBe(true);
      const a = await answerQuestion(
        { productSlug: "pk-200", locale: dil, sessionId: "test-0001", question: soru },
        { store, provider: anlamSoyleyen(cevap, bolum!.id, alinti) },
      );
      if (!a) throw new Error("cevap yok");
      expect(a.handoff).toBe(false);
      expect(a.answer, "LLM cevabı yayınlanmalı (yol sınansın)").toContain(cevap);
      expect(a.risk).toBe(true);
      expect(a.warning).toBeTruthy();
      expect(a.answer.startsWith(a.warning!)).toBe(true);
    });
  }

  it("riskli olmayan bölümün kodu uyarı açmaz", async () => {
    const { chunks } = yukle("en");
    const temiz = chunks.map((c) => ({ ...c, isRisk: false }));
    const bolum = temiz.find((c) => parcaKodIceriyor(c, new Set(["e12"])))!;
    const a = await answerQuestion(
      { productSlug: "pk-200", locale: "en", sessionId: "test-0001", question: "what does error E-12 mean" },
      { store: { load: async () => ({ productId: null, manualLocale: "en", chunks: temiz }) }, provider: anlamSoyleyen("E-12 indicates a belt jam.", bolum.id, "E-12: Belt jam. Stop the machine") },
    );
    expect(a?.risk).toBe(false);
  });
});
