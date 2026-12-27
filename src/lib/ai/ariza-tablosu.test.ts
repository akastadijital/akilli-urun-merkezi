import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { answerQuestion, dayanaksizSayilar } from "./answer";
import { arizaSatiri, arizaSatirlari } from "./ariza-tablosu";
import { dayanakDenetle, eksikNedenleriEkle } from "./dayanak";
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
}, 90_000);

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

  describe("soruyu tekrarlayan başlık listeyi reddettirmez (canlı v0.1.99)", () => {
    const BELIRTI = "Problem: Air pressure is too low";
    const baslikli = (baslik: string, alinti: string, soru = "air pressure is low, what should i check") =>
      dayanakDenetle(
        [{ metin: baslik, alinti, id: s34.id }, ...satirlar.map(([metin, a], i) => ({ metin, alinti: a, id: s34.id, kontrol: i + 1 }))],
        emax, [s34], true, true, "en", soru,
      );

    it.each([
      ["If the compressor itself shows low air pressure, check the following causes in this order:", ""],
      ["If the compressor's air pressure is too low, check these causes in order:", BELIRTI],
      ["Check for these possible causes of low air pressure, in this order:", BELIRTI],
      ["Situation: air pressure is too low at the compressor.", BELIRTI],
    ])("%s", (baslik, alinti) => {
      const d = baslikli(baslik, alinti);
      expect(d.red).toBe(false);
      expect(d.metin.startsWith("Air pressure is too low:")).toBe(true);
      expect(d.metin).toContain("Low oil level: Add oil.");
    });

    it.each([
      ["After switching off the compressor, check the following causes of low air pressure:", ""],
      ["With the power off, check these causes of low air pressure:", ""],
      ["If air pressure is too high, check these causes in order:", ""],
      ["If oil pressure is too low, check these causes in order:", ""],
      ["Relieve the air pressure, then check these causes in order:", ""],
      ["Before checking these causes, release all air pressure:", ""],
      ["The air pressure is dangerous; check these causes in order:", ""],
      ["Bypass the pressure switch and check the following causes:", ""],
      ["Raise the air pressure to 200 psi and check these causes:", ""],
      ["Open the drain with air pressure on, then check these causes in order:", ""],
      ["With the high voltage on, check these causes in order:", ""],
      ["Low air pressure: disconnect power, then check these causes in order:", ""],
      ["The air pressure is low, never open the cover; check these causes:", ""],
    ])("önlem, iş ya da başka tehlike söyleyen başlık atılırsa cevap reddedilir: %s", (baslik, alinti) => {
      expect(baslikli(baslik, alinti).red).toBe(true);
    });

    it("soru farklı sözcüklerle sorulsa da maddelerin belirtisi başlığı tanıtır", () => {
      expect(baslikli("If the compressor's air pressure is too low, check these causes in order:", BELIRTI, "machine is weak today").red).toBe(false);
    });

    it("iki durum kendi başlığıyla kalır; başka belirtinin maddesi durumunu söylemeden başlığın altına giremez", () => {
      const tank = emax.find((c) => c.content.includes("Possible cause 1: Check valve installed between"))!;
      const ilk = { metin: "If the compressor's air pressure is too low, check these causes in order:", alinti: BELIRTI, id: s34.id };
      const ikinci = { metin: "If the storage tank pressure is low while the compressor holds its set pressure, check these causes:", alinti: "Low air pressure in storage tank while compressor maintains programmed air pressure", id: tank.id };
      const yag = { metin: satirlar[3][0], alinti: satirlar[3][1], id: s34.id, kontrol: 1 };
      const valf = { metin: "Check valve installed between compressor and storage tank: remove check valve.", alinti: "Possible cause 1: Check valve installed between compressor & storage tank | Resolution 1: Remove check valve", id: tank.id, kontrol: 2 };
      const d = dayanakDenetle([ilk, yag, ikinci, valf], emax, [s34, tank], true, true, "en", "air pressure is low, what should i check");
      expect(d.red).toBe(false);
      expect(d.metin).toMatch(/^Air pressure is too low:\s[^]*storage tank pressure is low while the compressor holds[^]*Check valve/);
      expect(dayanakDenetle([ilk, yag, valf], emax, [s34, tank], true, true, "en", "air pressure is low, what should i check").red).toBe(true);
    });

    it("araya giren önlem cümlesi ya da yalnız 'pressure' sözcüğü başka durumun maddesini başlığın altına sokmaz", () => {
      const tank = emax.find((c) => c.content.includes("Possible cause 1: Check valve installed between"))!;
      const b = (metin: string) => ({ metin, alinti: "", id: s34.id });
      const yag = { metin: satirlar[3][0], alinti: satirlar[3][1], id: s34.id, kontrol: 1 };
      const valf = { metin: "Check valve installed between compressor and storage tank: remove check valve.", alinti: "Possible cause 1: Check valve installed between compressor & storage tank | Resolution 1: Remove check valve", id: tank.id, kontrol: 2 };
      const onlem = { metin: "Electrical checks must be done by a qualified electrician; disconnect, lock out and tag out the power before opening the electrical panel.", alinti: "Electrical checks must be done by a qualified electrician; disconnect, lock out and tag out the power before opening the electrical panel.", id: s34.id };
      const dene = (p: Parameters<typeof dayanakDenetle>[0]) => dayanakDenetle(p, emax, [s34, tank], true, true, "en", "air pressure is low, what should i check").red;
      const bas = b("If the compressor's air pressure is too low, check these causes in order:");
      expect(dene([bas, yag, onlem])).toBe(false);
      expect(dene([bas, yag, onlem, valf])).toBe(true);
      const ayar = { metin: "Improperly adjusted pressure regulator: adjust pressure regulator to proper settings.", alinti: "Possible cause 4: Improperly adjusted pressure regulator | Resolution 4: Adjust pressure regulator to proper settings.", id: s34.id, kontrol: 3 };
      expect(dene([b("If the storage tank shows low air pressure, check these causes in order:"), valf, ayar])).toBe(true);
    });

    it("başka durumu adlandıran madde kılavuz satırıyla yazılınca durumu kaybolmaz", () => {
      const tank = emax.find((c) => c.content.includes("Possible cause 1: Check valve installed between"))!;
      const d = dayanakDenetle(
        [
          { metin: "If the compressor itself shows low air pressure, check the following causes in this order:", alinti: "", id: s34.id },
          { metin: satirlar[3][0], alinti: satirlar[3][1], id: s34.id, kontrol: 1 },
          { metin: "If the storage tank shows low air pressure while the compressor maintains its programmed air pressure, check the following causes in this order. Check valve installed between the compressor and the storage tank: remove the check valve.", alinti: "Possible cause 1: Check valve installed between compressor & storage tank | Resolution 1: Remove check valve", id: tank.id, kontrol: 2 },
        ],
        emax, [s34, tank], true, true, "en", "air pressure is low, what should i check",
      );
      expect(d.red).toBe(false);
      expect(d.metin).toMatch(/^Air pressure is too low:\s[^]*storage tank[^]*maintains[^]*remove/i);
    });

    it("madde etiketinin numarası değer sayılmaz; etiketsiz sayı ve 'Check 13 mm' sayılır", () => {
      expect(dayanaksizSayilar("Check 13: Replace filter. Check 12: Add oil.", [s57])).toEqual([]);
      expect(dayanaksizSayilar("Check 987 mm gap. Check 3: 987 mm.", [s57])).toContain("987");
    });

    it("belirtiyi de adlandıran ilk madde kılavuz satırıyla yazılır; önlem ekleyen yazılmaz", () => {
      const alinti = "Decrease air consumption or increase number of compressors in system";
      const m = (metin: string) => denetle([[metin, alinti], ...satirlar.slice(1)]);
      const d = m("If air pressure is too low at the compressor: check whether air demand is too high. Decrease air consumption or increase the number of compressors in the system.");
      expect(d.red).toBe(false);
      expect(d.metin).toContain("Air demand too high: Decrease air consumption");
      expect(m("If air pressure is too low at the compressor: relieve the air pressure before you open the unit.").red).toBe(true);
    });
  });

  it("tablo maddesi girişte tekrarlanmaz, önlem söyleyen madde girişte kalır; satırı yineleyen cümle bir kez yazılır (canlı v0.1.100)", async () => {
    const sor = async (parts: { text: string; quote: string; check: number }[]) => {
      const provider: LlmProvider = {
        name: "sahte",
        complete: async () => JSON.stringify({ mode: "answer", kind: "checks", parts: parts.map((p) => ({ ...p, id: s34.id })), sourceIds: [s34.id], warnings: [], question: "", options: [] }),
      };
      return (await answerQuestion(
        { productSlug: "emax-rotary-screw", locale: "en", sessionId: "tekrar", question: "air pressure is low, what should i check" },
        { store: { load: async () => ({ productId: null, manualLocale: "en", chunks: emax }) }, provider, mod: "tam" },
      ))!;
    };
    const regulator = { text: "Adjust the pressure regulator to proper settings.", quote: "Resolution 4: Adjust pressure regulator to proper settings.", check: 1 };
    const yagSatiri = { text: "Check the oil level and top it up.", quote: "Possible cause 7: Low oil level | Resolution 7: Add oil", check: 2 };
    const a = await sor([regulator, yagSatiri, { text: "Add oil.", quote: "Possible cause 7: Low oil level | Resolution 7: Add oil", check: 2 }]);
    expect(a.checks?.items).toHaveLength(10);
    expect(a.checks?.intro).not.toContain("regulator");
    expect(a.answer).toContain("Adjust the pressure regulator");
    expect(a.answer.match(/Add oil/gi)).toHaveLength(1);
    expect(a.warning).toBeTruthy();
    const elektrik = "Electrical checks must be done by a qualified electrician; disconnect, lock out and tag out the power before opening the electrical panel.";
    // Önkoşul söyleyen madde dayanağı tablo satırı olsa da girişte kalır (güvenlik denetçisi 2026-12-26).
    for (const [text, sayac] of [["You must adjust the pressure regulator to proper settings.", "must"], ["Adjust the pressure regulator to proper settings without delay.", "without"]]) {
      const c = await sor([{ ...regulator, text }, { text: "Add oil.", quote: yagSatiri.quote, check: 2 }]);
      expect(c.checks?.intro, text).toContain(sayac);
    }
    const b = await sor([regulator, { text: elektrik, quote: elektrik, check: 2 }, { text: "Add oil.", quote: yagSatiri.quote, check: 3 }]);
    expect(b.checks?.intro).toContain("lock out and tag out");
  });

  describe("LLM'in hiç yazmadığı neden kılavuzdan eklenir (canlı v0.1.101)", () => {
    type P = { text: string; quote: string; check: number };
    const sor = async (parts: P[], chunks = emax, id = s34.id, question = "air pressure is low, what should i check") => {
      const provider: LlmProvider = {
        name: "sahte",
        complete: async () => JSON.stringify({ mode: "answer", kind: "checks", parts: parts.map((p) => ({ ...p, id })), sourceIds: [id], warnings: [], question: "", options: [] }),
      };
      return (await answerQuestion(
        { productSlug: "x", locale: "en", sessionId: "eksik-neden", question },
        { store: { load: async () => ({ productId: null, manualLocale: "en", chunks }) }, provider, mod: "tam" },
      ))!;
    };
    const hepsi: P[] = [
      ["If air demand is too high: decrease air consumption or increase number of compressors in system.", "Decrease air consumption or increase number of compressors in system"],
      ["If the air filter is blocked: clean or replace air filter.", "Clean or replace air filter"],
      ["If the suction valve is not opening properly: disassemble and clean suction valve. Apply lubricating oil to valve.", "Disassemble and clean suction valve. Apply lubricating oil to valve"],
      ["If the pressure regulator is improperly adjusted: adjust pressure regulator to proper settings. Refer to PLC manual.", "Adjust pressure regulator to proper settings. Refer to PLC manual"],
      ["If the load solenoid is not operating properly: disassemble and clean solenoid valve. Replace if needed.", "Disassemble and clean solenoid valve. Replace if needed."],
      ["If maintenance was not reset: check maintenance parameter. Make sure operating time does not exceed preset limit.", "Check maintenance parameter. Make sure operating time does not exceed preset limit."],
      ["If there is an air leak: check compressor & complete air system for air leaks.", "Check compressor & complete air system for air leaks"],
      ["If the compressor is running in unload mode: check pressure settings in PLC; make sure unload pressure is set properly.", "Check pressure settings in PLC; make sure unload pressure is set properly"],
    ].map(([text, quote], i) => ({ text, quote, check: i + 1 }));

    it("eksik iki neden tablodaki yerine girer, öbür maddeler değişmez", async () => {
      const a = await sor(hepsi);
      expect(a.checks?.items.map((x) => x.text)).toEqual([
        ...hepsi.slice(0, 6).map((x) => x.text.charAt(0).toUpperCase() + x.text.slice(1)),
        "Low oil level: Add oil.",
        "V-belts slipping: Adjust belt tension.",
        ...hepsi.slice(6).map((x) => x.text),
      ]);
      expect(a.answer).toContain("Low oil level: Add oil.");
    });

    it("baştaki neden eksikse listenin başına, uyarı taşıyan satır uyarısıyla girişte", async () => {
      const a = await sor(hepsi.filter((x) => x.check !== 1 && x.check !== 5).map((x, i) => ({ ...x, check: i + 1 })));
      expect(a.checks?.items).toHaveLength(10);
      expect(a.checks?.items[0].text).toMatch(/^Air demand too high/);
      expect(a.checks?.intro).toContain("lock out and tag out");
      expect(a.warning).toBeTruthy();
    });

    it("eklenen satırın işi emniyet taramasına girer (LLM hiç söylemedi)", async () => {
      const satir = (i: number, x: string) => `Problem: Labels come out crooked | Possible cause ${i}: ${x}`;
      const chunks = [
        { ...s34, content: [satir(1, "Label roll empty | Resolution 1: Load a new label roll"), satir(2, "Guide not aligned | Resolution 2: Align the label guide"), satir(3, "Dull cutter | Resolution 3: Remove the blade and clean it"), "Problem: Display dark | Possible cause 1: No signal | Resolution 1: Restart the display."].join("\n") },
      ];
      const ilk = [
        { text: "Label roll empty: load a new label roll.", quote: "Label roll empty | Resolution 1: Load a new label roll", check: 1 },
        { text: "Guide not aligned: align the label guide.", quote: "Guide not aligned | Resolution 2: Align the label guide", check: 2 },
      ];
      const a = await sor(ilk, chunks, s34.id, "labels come out crooked");
      expect(a.answer).toContain("Remove the blade");
      expect(a.risk).toBe(true);
    });

    it("maddeye numarayla atıf varsa araya satır girmez, eksik olduğu söylenir", () => {
      const kur = (ek: string) => {
        const parcalar = hepsi.map((x, k) => ({ metin: x.text + (k === 7 ? ek : ""), alinti: x.quote, id: s34.id, kontrol: x.check }));
        const d = { metin: "x", atilan: [], dayanak: [s34], red: false, parcalar: parcalar.map((x) => ({ metin: x.metin, tutuldu: true, giris: false, kaynak: s34, alinti: x.alinti })) };
        return eksikNedenleriEkle(parcalar, d, emax, "air pressure is low");
      };
      expect(kur("").eklenen).toBe(2);
      expect(kur("").yazilamayan).toHaveLength(0);
      expect(kur(" Then repeat check 2.").eklenen).toBe(0);
      expect(kur(" Then repeat check 2.").yazilamayan).toHaveLength(1);
    });

    it("LLM başka belirtinin satırlarını anlattıysa liste tamamlanmaz", async () => {
      const ust = emax.find((c) => c.content.includes("Pressure relief valve opens") && c.content.includes("Excessive oil consumption"))!;
      const a = await sor(
        [
          { text: "Low oil level: add oil.", quote: "Excessive air exhaust temperature causing compressor to shutdown | Possible cause 1: Low oil level | Resolution 1: Add oil", check: 1 },
          { text: "Blocked oil filter: replace oil filter.", quote: "Possible cause 3: Blocked oil filter | Resolution 3: Replace oil filter", check: 2 },
          { text: "Blocked cooler: clean cooler.", quote: "Possible cause 5: Blocked cooler | Resolution 5: Clean cooler", check: 3 },
          { text: "Cooling fan failure: replace cooling fan.", quote: "Possible cause 8: Cooling fan failure | Resolution 8: Replace cooling fan", check: 4 },
        ],
        emax,
        ust.id,
        "air exhaust temperature is lower than normal",
      );
      expect(a.answer).not.toContain("Thermo valve");
    });

    it("tek nedeni anlatan cevaba bütün tablo yazılmaz", async () => {
      const a = await sor([hepsi[1]]);
      expect(a.answer).not.toContain("Low oil level");
    });

    it("sonu güvenilmeyen satır yazılmaz, listenin tam olmadığı söylenir", async () => {
      const chunks = [
        { ...s34, content: ["Air demand too high | Resolution 1: Decrease air consumption", "Blocked air filter | Resolution 2: Clean or replace air filter", "V-belts slipping | Resolution 3: Adjust belt tension 800r3 Operating Sequence"].map((x, i) => `Problem: Air pressure is too low | Possible cause ${i + 1}: ${x}`).join("\n") },
      ];
      const a = await sor(
        [{ text: "Air demand too high: decrease air consumption.", quote: "Air demand too high | Resolution 1: Decrease air consumption", check: 1 }, hepsi[1]],
        chunks,
      );
      expect(a.answer).not.toContain("Operating Sequence");
      expect(a.answer).toContain("The manual lists more possible causes");
      expect(a.checks?.intro).toContain("The manual lists more possible causes");
    });

    it("çözümü iki kez yazan madde bir kez yazılır", async () => {
      const su = emax.find((c) => c.content.includes("Water in air system"))!;
      const a = await sor(
        [
          { text: "Possible cause: after cooler core dirty. Fix: inspect and clean.", quote: "Possible cause 3: After cooler core dirty", check: 1 },
          { text: "Inspect and clean.", quote: "Resolution 3: Inspect & clean", check: 1 },
          { text: "Possible cause: no after cooler on unit. Fix: install after cooler.", quote: "Possible cause 4: No after cooler on unit", check: 2 },
          { text: "Install after cooler.", quote: "Resolution 4: Install after cooler", check: 2 },
        ],
        emax,
        su.id,
        "getting a lot of water in the air system",
      );
      expect(a.checks?.items).toHaveLength(6);
      expect(a.checks?.items[2].text).toBe("Possible cause: after cooler core dirty. Fix: inspect and clean.");
      expect(a.checks?.items[3].text.match(/install after cooler/gi)).toHaveLength(1);
    });
  });

  it("uçtan uca: kontrol listesi eksiksiz, girişe satırın yalnız uyarısı çıkar, düzeltme turu gerekmez", async () => {
    let cagri = 0;
    const provider: LlmProvider = {
      name: "sahte",
      complete: async () => {
        cagri++;
        return JSON.stringify({ mode: "answer", kind: "checks", parts: [{ text: "If the compressor's air pressure is too low, check these causes in order:", quote: "Problem: Air pressure is too low", id: s34.id, check: 0 }, ...satirlar.map(([text, quote], i) => ({ text, quote, id: s34.id, check: i + 1 }))], sourceIds: [s34.id], warnings: [], question: "", options: [] });
      },
    };
    const a = (await answerQuestion(
      { productSlug: "emax-rotary-screw", locale: "en", sessionId: "liste", question: "air pressure is low, what should i check" },
      { store: { load: async () => ({ productId: null, manualLocale: "en", chunks: emax }) }, provider, mod: "tam" },
    ))!;
    expect(cagri).toBe(1);
    expect(a.checks?.items).toHaveLength(10);
    expect(a.checks?.intro.endsWith("Air pressure is too low:")).toBe(true);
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
