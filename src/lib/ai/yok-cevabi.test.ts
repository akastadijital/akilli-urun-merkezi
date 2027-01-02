import { describe, expect, it } from "vitest";
import { answerQuestion } from "./answer";
import type { LlmProvider } from "./provider";
import type { ChunkRecord } from "./store";
import { kodBlogu, kodunBolumu, resimliIsBolumu } from "./yok-cevabi";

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
    expect(kodunBolumu("DDL 9000 Fehler E-12", [...tum, parca("m", 1, "Modelle", "DDL-8700A, DDL-8700H")])).toBeNull();
    expect(resimliIsBolumu("Wie wechsle ich die Nadelstange?", tum)).toBeNull();
    expect(resimliIsBolumu("Wie stelle ich die neue Nadel ein?", tum)).toBeNull();
    const en = [parca("n", 7, "Attaching the needle", "WARNING: Turn off the power before starting this work.")];
    expect(resimliIsBolumu("how do I replace the needle", en)).not.toBeNull();
    expect(resimliIsBolumu("how do I replace the needle bar", en)).toBeNull();
    expect(resimliIsBolumu("wie viel kostet eine nadel", tum)).toBeNull();
  });
  it("aynı numaralı iki ayrı kod varsa tahmin edilmez", () => {
    expect(kodunBolumu("Fehler 12", [E12, parca("d", 21, "Motor (F-12)", "F-12: Motor überhitzt.")])).toBeNull();
  });
});

describe("kod listesinde yalnız sorulan kod", () => {
  const liste = "• Check the plug.\nE733 Inverse rotation of motor\n• Encoder connection is wrong.\nE799 Thread trimming time-out\n• Belt has slackened.\nE808 Solenoid short circuit";
  it("sorulan kodun satırları", () => expect(kodBlogu(liste, "getting E733, what is it")).toBe("E733 Inverse rotation of motor\n• Encoder connection is wrong."));
  it("art arda kodlar ortak çözümüyle gelir, üstteki emniyet kuralı kırpılmaz", () => {
    const ortak = "E730 Encoder failure\nE731 Hole sensor failure\n• Check the connector.\nE799 Time-out\n• Belt.";
    expect(kodBlogu(ortak, "E730 what is it")).toContain("Check the connector");
    expect(kodBlogu(ortak, "E730 what is it")).not.toContain("Belt");
    expect(kodBlogu(`WARNING: Turn off the power before checking.\n${ortak}`, "E730")).toBeNull();
  });
  it("kod yoksa ya da liste değilse bölümün tamamı", () => {
    expect(kodBlogu(liste, "motor stops")).toBeNull();
    expect(kodBlogu("E733 Inverse rotation\nCheck it.", "E733")).toBeNull();
  });
});

describe("reddedilen cevapta bölümün tamamı yerine alıntılanan kılavuz cümleleri", () => {
  const P = { ...parca("t", 9, "Operating", ""), content: "Start the tractor and engage the PTO. Never attempt to remove objects from the rotary bar until the tractor has been shut down and the tines have completely stopped. Select a low gear." };
  const soru = async (metin: string, icerik = P.content) => {
    const provider: LlmProvider = { name: "sahte", complete: async () => JSON.stringify({ mode: "answer", kind: "steps", parts: [{ text: metin, quote: "Never attempt to remove objects from the rotary bar until the tractor has been shut down and the tines have completely stopped.", id: "t", check: 0 }], sourceIds: ["t"], warnings: [], question: "", options: [] }) };
    return answerQuestion({ productSlug: "x", locale: "en", sessionId: "yok-cevabi-2", question: "wire wrapped around the tines, how do i get it out" }, { store: { load: async () => ({ productId: null, manualLocale: "en", chunks: [{ ...P, content: icerik }] }) }, provider, mod: "tam", sayfaDili: "en" });
  };
  it("düz yazıda yalnız o cümle", async () => {
    const a = await soru("Turn 45 bolts on the unrelated flange quickly.");
    expect(a!.answer).toContain("Never attempt to remove objects");
    expect(a!.answer).not.toContain("Start the tractor");
  });
  it("maddeli yordamda da bölümün tamamı; kırpılan alıntı bunu söyler", async () => {
    expect((await soru("Turn 45 bolts on the unrelated flange quickly.", `• Lower the tiller.\n• Stop the engine.\n${P.content}`))!.answer).toContain("Start the tractor");
    expect((await soru("Turn 45 bolts on the unrelated flange quickly."))!.answer).toContain("Only part of this section is shown");
  });
  it("numaralı yordamda bölümün tamamı", async () => {
    const a = await soru("Turn 45 bolts on the unrelated flange quickly.", `1. Lower the tiller.\n2. Stop the engine.\n${P.content}`);
    expect(a!.answer).toContain("Start the tractor");
  });
});
