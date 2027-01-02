import { describe, expect, it } from "vitest";
import { answerQuestion } from "./answer";
import type { LlmProvider } from "./provider";
import type { ChunkRecord } from "./store";
import { kodunBolumu, resimliIsBolumu } from "./yok-cevabi";

const parca = (id: string, sayfa: number, baslik: string, metin: string): ChunkRecord => ({ id, pageStart: sayfa, sectionTitle: baslik, partTag: null, isRisk: true, content: `${baslik} ${metin}` });
const E12 = parca("a", 20, "Bandstau (E-12)", "E-12: Bandstau. Stoppen Sie die Maschine und sperren Sie die Energie (LOTO). Entfernen Sie die Produktreste.");
const NADEL = parca("b", 7, "8. ANBRINGEN DER NADEL", "Um durch plötzliches Anlaufen verursachte Verletzungen zu vermeiden, führen Sie die folgende Arbeit erst aus, nachdem Sie den Netzschalter ausgeschaltet haben.");
const YAG = parca("c", 5, "6. SCHMIERUNG", "Füllen Sie Öl bis zur Markierung HIGH in die Ölwanne und prüfen Sie den Ölstand jeden Tag vor der Arbeit.");
const tum = [YAG, NADEL, E12];
const YOK = '{"mode":"none","kind":"info","parts":[],"sourceIds":[],"warnings":[],"question":"","options":[]}';
const sor = (question: string, cevap: string) => {
  const provider: LlmProvider = { name: "sahte", complete: async () => cevap };
  return answerQuestion({ productSlug: "pk-200", locale: "de", sessionId: "yok-cevabi-1", question }, { store: { load: async () => ({ productId: null, manualLocale: "de", chunks: tum }) }, provider, mod: "tam", sayfaDili: "de" });
};

describe("yapay zekâ 'yok' dedi, yeri kılavuzda kesin belli", () => {
  it("arıza kodunun bölümü uyarısıyla gösterilir", async () => {
    const a = await sor("Fehler 12 auf dem Display", YOK);
    expect(a).toMatchObject({ handoff: false, risk: true });
    expect(a!.sources.map((s) => s.pageStart)).toEqual([20]);
    expect(a!.answer).toContain("Bandstau");
  });
  it("adımları yalnız resimde olan işte sayfa ve uyarı söylenir", async () => {
    const a = await sor("wie setz ich ne neue nadel richtig ein?", YOK);
    expect(a!.answer).toContain("nur als Bild");
    expect(a!.answer).toContain("Seite 7");
    expect(a!.warning).toContain("Netzschalter");
  });
  it("bozuk ya da boş cevapta bu yol çalışmaz, servise aktarılır", async () => {
    for (const c of ["bozuk", '{"mode":"answer","parts":[],"sourceIds":["yok"]}']) expect(await sor("Fehler 12 auf dem Display", c)).toMatchObject({ handoff: true, sources: [] });
  });
  it("kılavuzda olmayan kod, başka model ve başka parça eşleşmez", () => {
    expect(kodunBolumu("Fehler 13 auf dem Display", tum)).toBeNull();
    expect(kodunBolumu("Fehler 12 an der DDL-9000", tum)).toBeNull();
    expect(resimliIsBolumu("wie wechsle ich den Keilriemen?", tum)).toBeNull();
    expect(resimliIsBolumu("wie setz ich bei der DDL-9000 die nadel ein?", tum)).toBeNull();
    expect(resimliIsBolumu("wie viel kostet eine nadel", tum)).toBeNull();
  });
  it("aynı numaralı iki ayrı kod varsa tahmin edilmez", () => {
    expect(kodunBolumu("Fehler 12", [E12, parca("d", 21, "Motor (F-12)", "F-12: Motor überhitzt.")])).toBeNull();
  });
});
