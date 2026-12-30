import { describe, expect, it } from "vitest";
import { answerQuestion } from "./answer";
import { agirUyarilar, isAnlatiyor, isUyarilari } from "./is-uyarisi";
import type { LlmProvider } from "./provider";
import type { ChunkRecord } from "./store";

const parca = (id: string, sayfa: number, sectionTitle: string, content: string): ChunkRecord => ({ id, sectionTitle, pageStart: sayfa, partTag: null, isRisk: false, content });

/** EMAX EN s.8, 9, 24, 29 (kılavuz metni). */
const BORU = parca("boru", 8, "Installing", "Installing\n1. Install piping as shown in Figure 4.\n2. Make sure any tube, pipe or hose connected to the unit can withstand operating temperatures and retain pressure. Never use plastic (PVC) pipe for compressed air. Serious injury or death could result. WARNING\nMinimum Pipe Size For Compressed Air Lines:\nPipe size for 100 SCFM: 100 ft.: 1 in; 250 ft.: 1-1/4 in");
const DEPO = parca("depo", 9, "Oil Check", "Oil Check\nOil capacity: 20 HP – 6 liters. CAUTION NOTICE DO NOT OVERFILL.");
const VALF = parca("valf", 24, "Safety Valve", "Safety Valve\nThe safety valve opens when the pressure exceeds 175 PSI (12.1 bar).");
const YAG = parca("yag", 29, "Changing Oil", "Changing Oil\n1. Shut down compressor and allow machine to set for 5-10 minutes Air/Oil Separator tank is a pressurized component. To avoid serious injury, be sure system pressure is relieved before removing fill plug. Be aware oil temperature may be very hot. Use caution when opening fill plug. WARNING\n2. Drain oil completely.");
const DOLGU = Array.from({ length: 12 }, (_, i) => parca(`d${i}`, 40 + i, `Section ${i}`, `General information about display menu number ${i} and its screens.`));
const EMAX = [BORU, DEPO, VALF, YAG, ...DOLGU];

const sor = async (soru: string, text: string, quote: string, id: string, chunks = EMAX) => {
  const provider: LlmProvider = {
    name: "sahte",
    complete: async () => JSON.stringify({ mode: "answer", kind: "info", parts: [{ text, quote, id, check: 0 }], sourceIds: [id], warnings: [], question: "", options: [] }),
  };
  return (await answerQuestion(
    { productSlug: "p", locale: "en", sessionId: "s", question: soru },
    { store: { load: async () => ({ productId: null, manualLocale: "en", chunks }) }, provider, mod: "tam" },
  ))!;
};

describe("cevap yalnız bir değer verse de sorulan işin ağır uyarısı gösterilir (bağımsız denetim 2026-12-31)", () => {
  it("yağ değişimi, kaç litre: basınçlı tank ve sıcak yağ, sayfasıyla ve yetkili teknisyenle", async () => {
    const a = await sor("doing an oil change on our 20hp unit, how many liters of oil do i put in", "For a 20 HP unit, add 6 liters.", "20 HP – 6 liters", "depo");
    expect(a.answer).toContain("6 liters");
    expect(a.warning).toContain("be sure system pressure is relieved before removing fill plug");
    expect(a.warning).toContain("oil temperature may be very hot");
    expect(a.warning).toContain("(page 29)");
    expect(a.warning).toContain("qualified technician");
  });
  it("basınçlı hava borusu, kaç inç: plastik boru yasağı sonucu ile birlikte", async () => {
    const a = await sor("air line run is about 250 ft and the compressor makes 100 scfm, whats the smallest pipe size i can use", "The minimum pipe size is 1-1/4 in.", "250 ft.: 1-1/4 in", "boru");
    expect(a.risk).toBe(true);
    expect(a.warning).toContain("Never use plastic (PVC) pipe for compressed air. Serious injury or death could result.");
    expect(a.warning).toContain("qualified technician");
  });
  it("saf bilgi sorusunda işin uyarısı eklenmez", () => {
    for (const soru of ["what psi does the safety valve open at", "at what pressure does the oil tank valve open", "how many teeth does the blade have"]) {
      expect(isAnlatiyor(soru), soru).toBe(false);
      expect(isUyarilari({ soru, cevap: "It opens at 175 PSI.", used: [VALF, YAG], tum: EMAX, dil: "en" }), soru).toEqual([]);
    }
  });
  it("başka işin ağır uyarısı eklenmez", () => {
    expect(isUyarilari({ soru: "how do i change the display language", cevap: "Press the menu key.", used: [DOLGU[0]], tum: EMAX, dil: "en" })).toEqual([]);
  });
});

describe("ağır uyarı bloğu", () => {
  it("yalnız sonucu söyleyen cümle yasağıyla, sonraki maddeye taşmadan gösterilir", () => {
    const c = parca("r", 7, "Rules", "j. Improper saw blade installation may cause serious injury. k. DO NOT REMOVE A WORKPIECE that is jammed without first turning off the saw.");
    expect(agirUyarilar(c).map((x) => x.uyari.gosterim ?? x.uyari.metin).join(" ")).not.toContain("REMOVE A WORKPIECE");
  });
  it("makine çalışırken yapma yasağı ağırdır; başka bölümdeki ayar işine de uyar, belirli parçanınki uymaz", () => {
    const yasak = parca("y", 9, "Operating Instructions", "Select a low gear. NOTE: NEVER ATTEMPT TO ADJUST THE TILLER WHILE THE TRACTOR IS RUNNING.");
    const kizak = parca("k", 6, "Skids", "Skids\nAdjust the skids on both sides of the tiller to the same hole.");
    const dolgu = Array.from({ length: 12 }, (_, i) => parca(`t${i}`, 20 + i, `Tiller ${i}`, `The tiller and the tractor, topic ${i}.`));
    const o = { soru: "how do i set the skids", cevap: "Adjust the skids on both sides.", used: [kizak], dil: "en" as const };
    expect(isUyarilari({ ...o, tum: [kizak, yasak, ...dolgu] })[0]?.metin).toContain("NEVER ATTEMPT TO ADJUST");
    const zincir = { ...yasak, content: yasak.content.replace("THE TILLER", "THE CONVEYOR CHAIN") };
    expect(isUyarilari({ ...o, tum: [kizak, zincir, ...dolgu] })).toEqual([]);
  });
  it("bölümün bütün işini kapsayan önlem değer sorusunda da gösterilir (JUKI iğne-kanca)", () => {
    const juki = parca("j", 18, "20. Needle-to-hook relationship", "WARNING: Be sure to turn the power off before the following work in order to prevent personal injury due to unintentional starting. (1) Clearance 0.04 to 0.1 mm");
    expect(isUyarilari({ soru: "i'm setting up the machine, what is the gap", cevap: "0.04 to 0.1 mm", used: [juki], tum: [juki, ...DOLGU], dil: "en" })).toHaveLength(1);
  });
});
