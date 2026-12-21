// Canlı ölçüm v0.1.73'teki iki doğru-ama-reddedilen cevap ve uyarı sanılan arıza tablosu satırı (A, 2026-12-21).
// (1) LLM alıntıyı doğru verdi, kimliği bir önceki parçanınki: alıntı tek bir parçada birebir geçiyorsa kimlik o parçaya çevrilir.
// (2) Arıza tablosunun belirti hücresi ("Air pressure is too low": tek içerik kökü) ve durum etiketi ("Situation 1, … Checks:").
// (3) "Problem: … | Cause: … | Resolution: …" satırı kılavuz uyarısı değildir.
import { describe, expect, it } from "vitest";
import { answerQuestion } from "./answer";
import { dayanakDenetle } from "./dayanak";
import { uyariCumleleri } from "./kilavuz-uyarisi";
import type { LlmProvider } from "./provider";
import type { ChunkRecord, ChunkStore } from "./store";

const parca = (id: string, pageStart: number, sectionTitle: string, content: string): ChunkRecord => ({
  id, pageStart, sectionTitle, partTag: null, isRisk: false, content,
});

const ariza = parca(
  "t1",
  34,
  "Troubleshooting Chart",
  "Problem: Air pressure is too low | Possible cause 1: Inlet screen blocked | Resolution 1: Clean the inlet screen\n" +
    "Problem: Air pressure is too low | Possible cause 2: Worn impeller | Resolution 2: Replace the impeller",
);

describe("tablo hücresi alıntısı ve durum etiketi", () => {
  const denetle = (metin: string) =>
    dayanakDenetle(
      [
        { metin, alinti: "Air pressure is too low", id: ariza.id },
        { metin: "Inlet screen blocked: clean the inlet screen.", alinti: "Clean the inlet screen", id: ariza.id },
      ],
      [ariza],
      [ariza],
      true,
      true,
      "en",
    );
  it("belirti hücresinin tamamı tek içerik köklü olsa da dayanaktır (\"air/too/low\" kök sayılmaz)", () => {
    for (const t of ["Air pressure is too low.", "Situation 1, air pressure is too low. Checks:"]) {
      const r = denetle(t);
      expect(r.red, t).toBe(false);
      expect(r.atilan, t).toEqual([]);
    }
  });
  it("hücreyle tutmayan cümle dayanak sayılmaz (atılır)", () => {
    for (const t of ["Water pressure is too low.", "Situation 2, air pressure is too high. Checks:", "Situation 2, air pressure too high:", "Situation 2, tape too loose:"])
      expect(denetle(t).atilan, t).toContain(t);
  });
  it("kısa hücre alıntısına olumsuzluk eklenemez (güvenlik denetçisi B3)", () => {
    for (const t of ["Air pressure is not too low.", "Air pressure is never too low.", "Situation 1, air pressure is not too low. Checks:"])
      expect(denetle(t).atilan, t).toContain(t);
  });
  it("hücre olmayan kısa alıntı dayanak değildir", () => {
    const duz = parca("d1", 5, "Notes", "If the output is too low, call service.");
    const r = dayanakDenetle([{ metin: "The output is too low.", alinti: "the output is too low", id: duz.id }], [duz], [duz], true, true, "en");
    expect(r.red).toBe(true);
  });
});

describe("hücreyi adlandıran koşul başlığı: fazla sözcük aynı satırda", () => {
  const pompa = parca(
    "t2",
    20,
    "Troubleshooting Chart",
    "Problem: Pressure is too low | Possible cause 1: Pump demand too high | Resolution 1: Reduce the number of open outlets at the pump\n" +
      "Problem: Low pressure in the hose while pump keeps rated pressure | Possible cause 1: Hose kinked | Resolution 1: Straighten the hose",
  );
  const denetle = (metin: string) =>
    dayanakDenetle(
      [
        { metin, alinti: "Problem: Pressure is too low", id: pompa.id },
        { metin: "Reduce the number of open outlets.", alinti: "Reduce the number of open outlets at the pump", id: pompa.id },
      ],
      [pompa],
      [pompa],
      true,
      true,
      "en",
    );
  it("satırdaki sözcükle daraltılan başlık geçer", () => {
    const t = "If pressure is too low at the pump:";
    expect(denetle(t).atilan, t).not.toContain(t);
  });
  it("iki satırın sözcükleri birleştirilemez; başka hücredeki yasak eklenen yasağı karşılamaz", () => {
    const iki = parca(
      "t3",
      21,
      "Troubleshooting Chart",
      "Problem: Pressure is too low | Possible cause 1: Worn seal | Resolution 1: Replace the seal; do not run the pump dry\n" +
        "Problem: Pressure is too low | Possible cause 2: Clogged strainer | Resolution 2: Clean the strainer",
    );
    const d = (metin: string) =>
      dayanakDenetle([{ metin, alinti: "Problem: Pressure is too low", id: iki.id }], [iki], [iki], true, true, "en").atilan;
    expect(d("If pressure is too low with a worn seal:")).toEqual([]);
    for (const t of ["If pressure is too low with a worn strainer:", "If pressure is too low, do not run the pump:"])
      expect(d(t), t).toContain(t);
  });
  it("başka satırın durumu ve satırda olmayan sözcük geçmez", () => {
    for (const t of ["If pressure is too low in the hose:", "If pressure is too low at the valve:", "If pressure is not too low at the pump:"])
      expect(denetle(t).atilan, t).toContain(t);
  });
});

describe("arıza tablosu satırı uyarı değildir", () => {
  it("işaret sözcüğü yoksa sayılmaz", () => {
    expect(uyariCumleleri("Problem: Black residue on belt guards | Possible cause 3: Excessive belt wear | Resolution 3: Replace belts")).toEqual([]);
  });
  it("işaret sözcüğü taşıyan satır ve düz uyarı kalır", () => {
    expect(uyariCumleleri("Problem: Motor hot | Cause: Overload | Correction: WARNING – Disconnect power before opening the cover.").length).toBe(1);
    expect(uyariCumleleri("Keep hands away from belt guards while the machine is running.").length).toBe(1);
    // Sonuç, yasak ya da enerji kesme söyleyen satır işaretsiz de uyarıdır (güvenlik denetçisi B4).
    for (const t of [
      "Problem: Motor hot | Cause: Overload | Resolution: Let cool; never touch the housing, burns may result",
      "Problem: Fuse blown | Cause: Short circuit | Correction: Turn off the power and unplug the machine before opening the cover.",
      "Problem: Cover jammed | Cause: Debris | Correction: Do not open the cover while the blade is moving.",
    ])
      expect(uyariCumleleri(t).length, t).toBe(1);
  });
});

describe("alıntı başka parçada: kimlik çevrilir", () => {
  const baslik = parca("p37a", 37, "TROUBLESHOOTING", "TROUBLESHOOTING For assistance with your machine, call Customer Service.");
  const sss = parca(
    "p37b",
    37,
    "FAILURE TO START",
    "If your machine fails to start, check the plug. Question: Can this unit be converted to 220 volt? | Solution: No",
  );
  const guc = parca("p9", 9, "POWER SOURCE", "This saw is equipped with a 15-amp motor for use with a 120- volt, 60-HZ alternating current.");
  const store: ChunkStore = { load: async () => ({ productId: null, manualLocale: "en", chunks: [guc, baslik, sss] }) };
  const yazan = (id: string): LlmProvider => ({
    name: "sahte:kimlik",
    complete: async () =>
      JSON.stringify({
        mode: "answer",
        kind: "info",
        parts: [
          { text: "No, this unit cannot be converted to 220 volt.", quote: "Question: Can this unit be converted to 220 volt? | Solution: No", id, check: 0 },
          { text: "The saw is made for a 120-volt, 60-HZ supply.", quote: "This saw is equipped with a 15-amp motor for use with a 120- volt, 60-HZ alternating current.", id: guc.id, check: 0 },
        ],
        sourceIds: [id, guc.id],
        warnings: [],
        question: "",
        options: [],
      }),
  });
  const sor = (id: string) =>
    answerQuestion(
      { productSlug: "x", locale: "en", sessionId: "abcd1234-ef", question: "can i rewire it to run on 220v" },
      { store, provider: yazan(id), mod: "tam" },
    );
  it("komşu parçanın kimliğiyle verilen alıntı kendi parçasına bağlanır, cevap kabul edilir", async () => {
    const a = (await sor(baslik.id))!;
    expect(a.answer).toContain("cannot be converted to 220 volt");
    expect(a.sources.map((s) => s.sectionTitle)).toEqual(expect.arrayContaining(["FAILURE TO START"]));
    expect(a.sources.map((s) => s.sectionTitle)).not.toContain("TROUBLESHOOTING");
  });
  it("doğru kimlikle de aynı", async () => {
    expect((await sor(sss.id))!.answer).toContain("cannot be converted to 220 volt");
  });
});

describe("kısa alıntı aynı bölümün devam parçasında: kimlik çevrilir", () => {
  const p1 = parca("m1", 37, "8.2. PET/PETG", "PETG is another commonly used material for 3D printing.");
  const p2 = parca("m2", 37, "8.2. PET/PETG (part 2)", "Tips and tricks. Nozzle temperature: 240 °C. Heatbed temperature: 80 °C.");
  const baska = parca("m3", 38, "8.3. ASA", "Nozzle temperature: 260 °C.");
  const store: ChunkStore = { load: async () => ({ productId: null, manualLocale: "en", chunks: [p1, p2, baska] }) };
  const yazan = (quote: string): LlmProvider => ({
    name: "sahte:kisa",
    complete: async () =>
      JSON.stringify({
        mode: "answer", kind: "info", parts: [{ text: "The nozzle temperature for PETG is 240 °C.", quote, id: p1.id, check: 0 }],
        sourceIds: [p1.id], warnings: [], question: "", options: [],
      }),
  });
  const sor = (quote: string) =>
    answerQuestion(
      { productSlug: "x", locale: "en", sessionId: "abcd1234-ef", question: "what nozzle temp for petg" },
      { store, provider: yazan(quote), mod: "tam" },
    );
  it("aynı bölümde tek geçen kısa alıntı", async () => {
    const a = (await sor("Nozzle temperature: 240 °C"))!;
    expect(a.answer).toContain("240 °C");
    expect(a.sources.map((s) => s.sectionTitle)).toEqual(["8.2. PET/PETG (part 2)"]);
  });
  it("aynı bölümde başka modelin parçasına çevrilmez", async () => {
    const m1 = parca("k1", 12, "Max. speed", "DDL-8700-7: Max speed 4000 sti/min.");
    const m2 = parca("k2", 12, "Max. speed (part 2)", "DDL-8700H-7: Max speed: 3500 sti/min.");
    const st: ChunkStore = { load: async () => ({ productId: null, manualLocale: "en", chunks: [m1, m2] }) };
    const llm: LlmProvider = {
      name: "sahte:model",
      complete: async () =>
        JSON.stringify({
          mode: "answer", kind: "info", parts: [{ text: "The max speed is 3500 sti/min.", quote: "Max speed: 3500 sti/min", id: m1.id, check: 0 }],
          sourceIds: [m1.id], warnings: [], question: "", options: [],
        }),
    };
    const a = (await answerQuestion(
      { productSlug: "x", locale: "en", sessionId: "abcd1234-ef", question: "max speed of this machine" },
      { store: st, provider: llm, mod: "tam" },
    ))!;
    expect(a.answer).not.toMatch(/^The max speed is 3500/);
  });
  it("başka bölümdeki kısa alıntıya çevrilmez (ASA 260 °C)", async () => {
    const a = (await sor("Nozzle temperature: 260 °C"))!;
    expect(a.answer).not.toContain("240 °C is");
    expect(a.sources.map((s) => s.sectionTitle)).not.toContain("8.3. ASA");
  });
});

