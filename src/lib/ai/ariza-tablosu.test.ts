import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { answerQuestion } from "./answer";
import { arizaSatiri, arizaSatirlari } from "./ariza-tablosu";
import { dayanakDenetle } from "./dayanak";
import type { LlmProvider } from "./provider";
import type { ChunkRecord } from "./store";

const parcalar = (yol: string): ChunkRecord[] =>
  (JSON.parse(readFileSync(yol, "utf8")).parcalar as Record<string, never>[]).map((c, i) => ({
    id: `p${i}`, pageStart: c.sayfaBaslangic, pageEnd: c.sayfaBitis, sectionTitle: c.baslik, partTag: null, isRisk: c.risk, content: c.metin,
  }));
const juki = parcalar("musteriler/juki/juki-ddl8700/islenmis/paket.en.json");
const emax = parcalar("musteriler/emax/emax-rotary-screw/islenmis/paket.en.json");
const s57 = juki.find((c) => c.content.includes("(CN37)") && c.content.includes("Phenomenon:"))!;
const SORU = "we put an auto lifter on it but the presser foot wont come up when i heel the pedal";
const s33 = emax.find((c) => c.pageStart === 33 && c.content.includes("Problem:"))!;

describe("arizaSatirlari", () => {
  it("JUKI s.57: alıntılanan belirtinin bütün satırları kalır, öbür belirtiler düşer", () => {
    const m = arizaSatirlari(s57.content, ["Cause: Auto-lifter function is OFF.", "Corrective measure: Connect the cord properly."], SORU)!;
    expect(m.match(/Phenomenon:/g)).toHaveLength(3);
    expect(m).toContain("Auto-lifter function is OFF");
    expect(m).toContain("KFL system");
    expect(m).toContain("(CN37)");
    expect(m).not.toContain("Touch-back");
    expect(m).not.toContain("CN30");
    expect(m.startsWith("4. Error codes In case of the following")).toBe(true);
  });

  it("yalnızca birden çok belirtide geçen alıntı varsa o belirtilerin hepsi kalır", () => {
    const m = arizaSatirlari(s57.content, ["Connect the cord properly."], SORU)!;
    expect(m).toContain("(CN37)");
    expect(m).toContain("(CN30)");
    expect(m).not.toContain("Touch-back");
  });

  it("yerine oturmayan alıntı, alıntı yokluğu ya da tablo olmayan metin: daraltılmaz", () => {
    expect(arizaSatirlari(s57.content, ["Auto-lifter function is OFF.", "Loosen the big screw first."], SORU)).toBeNull();
    expect(arizaSatirlari(s57.content, [], SORU)).toBeNull();
    expect(arizaSatirlari("Turn off the power.\nOpen the cover.\nClean it.\nClose the cover.", ["Open the cover."], "open cover")).toBeNull();
  });

  it("soruya başka belirti daha yakınsa ya da seçilen belirti soruyla hiç örtüşmüyorsa daraltılmaz (Ö4)", () => {
    expect(arizaSatirlari(s57.content, ["Cause: Auto-lifter function is OFF."], "machine does not stop when the pedal is back in its neutral position")).toBeNull();
    expect(arizaSatirlari(s57.content, ["Cause: Auto-lifter function is OFF."], "xyz")).toBeNull();
    // Beraberlik: "does not run" (pedal) ve "fails to run" (motor kablosu) soruya eşit uzaklıkta, ikisi de görünmeli.
    expect(arizaSatirlari(s57.content, ["the sewing machine does not run."], "my sewing machine will not run")).toBeNull();
  });

  it("uyarı satırının alıntısı belirti seçtirmez (Ö5)", () => {
    const uyari = "Electrical checks must be done by a qualified electrician";
    expect(arizaSatirlari(s33.content, [uyari], "compressor will not start")).toBeNull();
    const m = arizaSatirlari(s33.content, [uyari, "Loss of Control Voltage"], "compressor shuts down while loading")!;
    expect(m).not.toContain("will not start");
  });

  it("belirti başka parçada sürüyorsa daraltılmaz (Ö3)", () => {
    const satir = "Phenomenon: Presser foot does not go up even when auto-lifter device is attached. (Continued) Cause: Broken spring. Corrective measure: Replace it.";
    expect(arizaSatirlari(s57.content, ["Cause: Auto-lifter function is OFF."], SORU, ["Other text.", satir])).toBeNull();
    expect(arizaSatirlari(s57.content, ["Cause: Auto-lifter function is OFF."], SORU, ["Other text.", s57.content])).not.toBeNull();
  });

  it("nedeni olmayan belirti satırı ya da etiketi ayrı satırda uyarı: daraltılmaz (Ö6)", () => {
    const t = (ek: string) => `Problem: Pump leaks | Cause: Seal | Correction: Replace\n${ek}Problem: Motor hums | Cause: Fuse | Correction: Replace fuse\nProblem: Belt slips | Cause: Wear | Correction: Replace belt`;
    expect(arizaSatirlari(t(""), ["Cause: Wear"], "belt slips")).toBe("Problem: Belt slips | Cause: Wear | Correction: Replace belt");
    expect(arizaSatirlari(t("Problem: Oil hot | Solution: Wait\n"), ["Cause: Wear"], "belt slips")).toBeNull();
    expect(arizaSatirlari(t("WARNING:\n1. Hot oil may cause burns.\n2. Keep hands clear.\n"), ["Cause: Wear"], "belt slips")).toBeNull();
  });

  it("EMAX s.33: düşen satırların altındaki uyarı satırları kalır, devam talimatı satırıyla birlikte gider", () => {
    const m = arizaSatirlari(s33.content, ["Compressor shuts down under compression mode/while loading"], "compressor shuts down while loading")!;
    expect(m).not.toContain("will not start");
    expect(m).not.toContain("Check complete circuit");
    expect(m).toContain("⚠ ADDED WARNING: Electrical checks");
    expect(m).toContain("TURN OFF POWER before attempting to move pump");
    expect(m).toContain("Loss of Control Voltage");
  });
});

it("reddedilen LLM cevabı: yalnız ilgili satırlar + tam tablonun sayfası; uyarı tam tabloyla aynı", async () => {
  const sor = (quote: string, id = s57.id) => {
    const provider: LlmProvider = {
      name: "sahte",
      complete: async () =>
        JSON.stringify({ mode: "answer", kind: "steps", parts: [
          { text: "Order a completely new pneumatic compressor assembly from the dealer and calibrate it.", quote, id, check: 0 },
        ], sourceIds: [s57.id], warnings: [], question: "", options: [] }),
    };
    return answerQuestion(
      { productSlug: "juki-ddl8700", locale: "en", sessionId: "tablo", question: "we put an auto lifter on it but the presser foot wont come up when i heel the pedal" },
      { store: { load: async () => ({ productId: null, manualLocale: "en", chunks: juki }) }, provider, mod: "tam" },
    );
  };
  const kisa = (await sor("Cause: Auto-lifter function is OFF."))!;
  const tam = (await sor("Buy a compressor from the dealer today."))!;
  expect(kisa.answer).toContain("From the manual (page 57):");
  expect(kisa.answer.match(/Phenomenon:/g)).toHaveLength(3);
  expect(kisa.answer).toContain("see the full table on page 57 of the manual.]");
  expect(tam.answer.match(/Phenomenon:/g)).toHaveLength(11);
  expect(tam.answer).not.toContain("Only the rows");
  // Kimliği uydurma alıntı: tabloda varsa satırı seçer, hiçbir yerde yoksa tablo tam kalır (Ö1).
  expect((await sor("Cause: Auto-lifter function is OFF.", "uydurma"))!.answer.match(/Phenomenon:/g)).toHaveLength(3);
  expect(kisa.warning).toBe(tam.warning);
  expect(kisa.risk).toBe(true);
});

describe("tablo satırını anlatan madde düşmez (canlı v0.1.98, EMAX 'air pressure is low')", () => {
  const s34 = emax.find((c) => c.content.includes("Possible cause 7: Low oil level") && c.content.includes("Air pressure is too low"))!;
  const satirlar: [string, string][] = [
    ["Check air demand: decrease air consumption or increase number of compressors in system.", "Possible cause 1: Air demand too high | Resolution 1: Decrease air consumption or increase number of compressors in system"],
    ["Check the suction valve: disassemble and clean it, then apply lubricating oil to the valve.", "Possible cause 3: Suction valve not opening properly which reduces incoming air flow | Resolution 3: Disassemble and clean suction valve. Apply lubricating oil to valve"],
    ["Check the load solenoid: disassemble and clean the solenoid valve, and replace it if needed.", "Possible cause 5: Load solenoid not operating properly | Resolution 5: Disassemble and clean solenoid valve. Replace if needed."],
    ["Check the oil level and add oil if it is low.", "Possible cause 7: Low oil level | Resolution 7: Add oil"],
  ];
  const denetle = (p: [string, string][], id = s34.id) =>
    dayanakDenetle(p.map(([metin, alinti], i) => ({ metin, alinti, id, kontrol: i + 1 })), emax, [s34], true, true, "en", "air pressure is low, what should i check");

  it("canlı cevabın dört maddesi de kalır; atılacak olan kılavuzun kendi satırıyla, uyarısıyla yazılır", () => {
    const d = denetle(satirlar);
    expect(d.red).toBe(false);
    expect(d.atilan).toEqual([]);
    expect(d.metin).toContain("Suction valve not opening properly which reduces incoming air flow: Disassemble and clean suction valve.");
    expect(d.metin).toContain("Low oil level: Add oil.");
    expect(d.metin).toMatch(/Load solenoid not operating properly: Disassemble and clean solenoid valve\. Replace if needed\. ⚠ ADDED WARNING: .*lock out and tag out.* Check for proper voltage/);
  });

  it("uydurma ya da ters cümle hiç gösterilmez, yerine kılavuzun satırı gelir; aynı satır iki kez yazılmaz", () => {
    const [, , , [, yag]] = satirlar;
    const d = denetle([satirlar[0], ["Replace the whole compressor with a bigger one.", yag], ["Paint the unit blue every single week.", yag]]);
    expect(d.metin).not.toMatch(/bigger|blue/);
    expect(d.metin.match(/Low oil level: Add oil\./g)).toHaveLength(1);
  });

  it("satırda olmayan tehlike/önlem söyleyen, satırı belirsiz ya da kimliği yanlış madde kurtarılmaz", () => {
    const [, , , [, yag]] = satirlar;
    expect(denetle([satirlar[0], ["Disconnect the power cord, then add oil.", yag]]).metin).not.toContain("Low oil level");
    expect(denetle([satirlar[0], ["Do something entirely different here.", yag]], "yok").metin).not.toContain("Low oil level");
    expect(denetle([satirlar[0], ["Never add oil to the unit.", yag]]).metin).not.toContain("Low oil level");
    expect(arizaSatiri(s57.content, "Corrective measure: Connect the cord properly.")).toBeNull();
    expect(arizaSatiri(s34.content, "Problem: Air pressure is too low")).toBeNull();
    expect(arizaSatiri(s34.content, "Electrical checks must be done by a qualified electrician")).toBeNull();
  });

  it("başka belirtinin satırı bu arızanın nedeni gibi yazılmaz", () => {
    const baska = "Possible cause 2: Defective pressure sensor | Resolution 2: Check for damage to diaphragm and contacts.";
    expect(arizaSatiri(s34.content, baska)).not.toBeNull();
    expect(denetle([satirlar[0], ["Buy a completely new machine today.", baska]]).metin).not.toContain("Defective pressure sensor");
  });

  it("uçtan uca: kontrol listesi eksiksiz, girişe satırın yalnız uyarısı çıkar, düzeltme turu gerekmez", async () => {
    let cagri = 0;
    const provider: LlmProvider = {
      name: "sahte",
      complete: async () => {
        cagri++;
        return JSON.stringify({ mode: "answer", kind: "checks", parts: satirlar.map(([text, quote], i) => ({ text, quote, id: s34.id, check: i + 1 })), sourceIds: [s34.id], warnings: [], question: "", options: [] });
      },
    };
    const a = (await answerQuestion(
      { productSlug: "emax-rotary-screw", locale: "en", sessionId: "liste", question: "air pressure is low, what should i check" },
      { store: { load: async () => ({ productId: null, manualLocale: "en", chunks: emax }) }, provider, mod: "tam" },
    ))!;
    expect(cagri).toBe(1);
    expect(a.checks?.items).toHaveLength(4);
    expect(a.checks?.intro).toContain("lock out and tag out");
    expect(a.checks?.intro).not.toContain("Disassemble and clean solenoid");
    expect(a.answer).toContain("Low oil level: Add oil.");
    expect(a.warning).toBeTruthy();
  });

  it("JUKI biçimi (hücre çizgisi yok): neden ve düzeltme", () => {
    expect(arizaSatiri(s57.content, "Cord of auto-lifter device is not connected to connector (CN37).")?.metin).toBe(
      "Cord of auto-lifter device is not connected to connector (CN37): Connect the cord properly.",
    );
  });
});
