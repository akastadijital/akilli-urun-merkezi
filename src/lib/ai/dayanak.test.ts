// Cümle düzeyinde dayanak denetimi (dayanak.ts, kararlar.md 2026-12-14). Örnekler canlı ölçüm v0.1.47'deki gerçek
// uydurmalardan: LLM kılavuz adımlarının arasına kılavuzda olmayan "bağlaç adım" ekliyordu.
import { describe, expect, it } from "vitest";
import { answerQuestion, type TamOlay } from "./answer";
import { dayanakDenetle, metniParcala } from "./dayanak";
import type { LlmProvider } from "./provider";
import type { ChunkRecord } from "./store";

const abi: ChunkRecord = {
  id: "a9",
  pageStart: 9,
  sectionTitle: "Operating Instructions",
  partTag: null,
  isRisk: false,
  content:
    "Start the tractor and set at idle RPM. Adjust the back plate with regulating chain until the desired mulching effect is achieved. NOTE: NEVER ATTEMPT TO ADJUST THE ROTARY TILLER WHILE THE TRACTOR IS RUNNING. Tractor ground speed is to be controlled by gear selection ONLY and not engine speed.",
};
const juki: ChunkRecord = {
  id: "j17",
  pageStart: 17,
  sectionTitle: "Adjusting the thread tension",
  partTag: null,
  isRisk: false,
  content: "The bobbin thread tension is increased by turning tension regulating screw 3 clockwise.",
};

describe("dayanakDenetle", () => {
  it("kılavuzda olmayan bağlaç adım atılır, alıntılı adımlar kalır (ABI canlı v0.1.47)", () => {
    const d = dayanakDenetle(
      [
        { metin: "1) Never adjust the rotary tiller while the tractor is running.", alinti: "NEVER ATTEMPT TO ADJUST THE ROTARY TILLER WHILE THE TRACTOR IS RUNNING", id: "a9" },
        { metin: "2) Adjust the back plate using the regulating chain until the desired mulching effect is achieved.", alinti: "Adjust the back plate with regulating chain until the desired mulching effect is achieved", id: "a9" },
        { metin: "3) Restart and test the result.", alinti: "", id: "a9" },
      ],
      [abi],
      [abi],
      true,
      true,
    );
    expect(d.red).toBe(false);
    expect(d.atilan).toEqual(["3) Restart and test the result."]);
    expect(d.metin).toContain("regulating chain");
    expect(d.metin).not.toContain("Restart");
  });

  it("alıntı parçada geçmiyorsa (uydurma alıntı) cümle atılır", () => {
    const d = dayanakDenetle(
      [
        { metin: "Adjust the back plate with the regulating chain.", alinti: "Adjust the back plate with regulating chain", id: "a9" },
        { metin: "Restart the tractor and test the result.", alinti: "Restart the tractor and test the result", id: "a9" },
      ],
      [abi],
      [abi],
      true,
      true,
    );
    expect(d.atilan).toEqual(["Restart the tractor and test the result."]);
  });

  it("alıntı gerçek ama cümle başka bir şey söylüyorsa (aynı dil) atılır", () => {
    const d = dayanakDenetle(
      [
        { metin: "Adjust the back plate with the regulating chain.", alinti: "Adjust the back plate with regulating chain", id: "a9" },
        { metin: "Replace the tines every season for better results.", alinti: "Start the tractor and set at idle RPM", id: "a9" },
      ],
      [abi],
      [abi],
      true,
      true,
    );
    expect(d.atilan).toEqual(["Replace the tines every season for better results."]);
  });

  it("noktalaması/tek sözcüğü değişmiş alıntı kabul edilir", () => {
    const d = dayanakDenetle(
      [{ metin: "Turn screw 3 clockwise to increase the bobbin thread tension.", alinti: "bobbin thread tension is increased, by turning tension regulating screw 3 clockwise", id: "j17" }],
      [juki],
      [juki],
      true,
      true,
    );
    expect(d.red).toBe(false);
    expect(d.dayanak).toEqual([juki]);
  });

  it("farklı dilde cevap: alıntı kılavuz dilinde birebir ise kabul, alıntısız cümle atılır", () => {
    const kabul = dayanakDenetle(
      [{ metin: "Masura ipliği gerginliğini artırmak için 3 numaralı vidayı saat yönünde çevirin.", alinti: "increased by turning tension regulating screw 3 clockwise", id: "j17" }],
      [juki],
      [juki],
      false,
      true,
    );
    expect(kabul.red).toBe(false);
    const red = dayanakDenetle(
      [{ metin: "Masura ipliği gerginliğini artırmak için vidayı çevirin.", id: "j17" }],
      [juki],
      [juki],
      false,
      true,
    );
    expect(red.red).toBe(true);
  });

  it("atılan cümle değer taşıyorsa cevabın tamamı reddedilir (yarım talimat yanıltır)", () => {
    const d = dayanakDenetle(
      [
        { metin: "Adjust the back plate with the regulating chain.", alinti: "Adjust the back plate with regulating chain", id: "a9" },
        { metin: "Set the engine to 1800 RPM before tilling.", alinti: "", id: "a9" },
      ],
      [abi],
      [abi],
      true,
      true,
    );
    expect(d.red).toBe(true);
    expect(d.metin).toBe("");
  });

  it("cevabın çoğu dayanaksızsa reddedilir; kısa giriş cümlesi denetlenmez ve sayılmaz", () => {
    const d = dayanakDenetle(
      [
        { metin: "Follow these steps:" },
        { metin: "Adjust the back plate with the regulating chain.", alinti: "Adjust the back plate with regulating chain", id: "a9" },
        { metin: "Check the tines for wear every week.", alinti: "" },
        { metin: "Lubricate the gearbox monthly with fresh grease.", alinti: "" },
      ],
      [abi],
      [abi],
      true,
      true,
    );
    expect(d.red).toBe(true);
  });

  it("eski biçim (yalnız metin): kılavuz cümlesi geçer, sözcükleri benzeyen uydurma tavsiye geçmez", () => {
    const iyi = dayanakDenetle(metniParcala("Adjust the back plate with the regulating chain until the desired mulching effect is achieved."), [abi], [abi], true);
    expect(iyi.red).toBe(false);
    const kotu = dayanakDenetle(metniParcala("Bypass the tractor safety and adjust the tiller while running."), [abi], [abi], true);
    expect(kotu.red).toBe(true);
  });

  // Güvenlik incelemesi 2026-12-14 bulguları
  const guard: ChunkRecord = {
    id: "g1",
    pageStart: 12,
    sectionTitle: "Cleaning the belt",
    partTag: null,
    isRisk: true,
    content:
      "Do not open the cover while the machine is running. Switch off the main switch and lock it before cleaning. Wipe the belt with a damp cloth.",
  };
  const tut = (parts: Parameters<typeof dayanakDenetle>[0], ayniDil = true) => dayanakDenetle(parts, [guard], [guard], ayniDil, true);

  it("kısa emir cümlesi giriş sayılmaz: alıntısız 'Bypass the sensor.' geçmez, riskli olduğu için cevap reddedilir", () => {
    const d = tut([
      { metin: "Wipe the belt with a damp cloth.", alinti: "Wipe the belt with a damp cloth", id: "g1" },
      { metin: "Bypass the sensor.", alinti: "" },
    ]);
    expect(d.atilan).toEqual(["Bypass the sensor."]);
    expect(d.red).toBe(true);
  });

  it("farklı dilde riskli iddia ilgisiz alıntıyla geçmez", () => {
    const d = tut([{ metin: "Güvenlik sensörünü devre dışı bırakın.", alinti: "Wipe the belt with a damp cloth", id: "g1" }], false);
    expect(d.red).toBe(true);
    const iyi = tut([{ metin: "Temizlikten önce ana şalteri kapatıp kilitleyin.", alinti: "Switch off the main switch and lock it before cleaning", id: "g1" }], false);
    expect(iyi.red).toBe(false);
  });

  it("olumsuzlamayı düşüren cümle geçmez (alıntı yasaklıyor, cümle yaptırıyor)", () => {
    const d = tut([{ metin: "Open the cover while the machine is running.", alinti: "Do not open the cover while the machine is running", id: "g1" }]);
    expect(d.red).toBe(true);
    const tr = tut([{ metin: "Makine çalışırken kapağı açmayın.", alinti: "Do not open the cover while the machine is running", id: "g1" }], false);
    expect(tr.red).toBe(false);
  });

  it("amaç yan cümlesi ('To avoid serious personal injury, …') yasak sayılmaz: önlemi anlatan cümle geçer (canlı t2a, EMAX kayış)", () => {
    const emax: ChunkRecord = {
      id: "e61",
      pageStart: 30,
      sectionTitle: "Belt maintenance",
      partTag: null,
      isRisk: true,
      content:
        "NOTICE To avoid serious personal injury, be sure to relieve all system pressure then lock out power and tag compressor to prevent unexpected movement of the unit. Check belt tension every month.",
    };
    const d = dayanakDenetle(
      [
        {
          metin: "Relieve all system pressure, then lock out power and tag the compressor before working on the belts.",
          alinti: "To avoid serious personal injury, be sure to relieve all system pressure then lock out power and tag compressor",
          id: "e61",
        },
      ],
      [emax],
      [emax],
      true,
      true,
    );
    expect(d.atilan).toEqual([]);
    expect(d.red).toBe(false);
  });

  it("amaç yan cümlesindeki yasak ve emir olarak 'Avoid …' yine olumsuzlama ister", () => {
    const yasak: ChunkRecord = {
      ...guard,
      content: "To avoid injury, do not open the cover while the machine is running. Avoid contact with the belt during operation.",
    };
    const kontrol = (metin: string, alinti: string) => dayanakDenetle([{ metin, alinti, id: "g1" }], [yasak], [yasak], true, true);
    expect(kontrol("Open the cover while the machine is running.", "To avoid injury, do not open the cover while the machine is running").red).toBe(true);
    expect(kontrol("Do not open the cover while the machine is running.", "To avoid injury, do not open the cover while the machine is running").red).toBe(false);
    expect(kontrol("Touch the belt during operation.", "Avoid contact with the belt during operation").red).toBe(true);
    expect(kontrol("Avoid contact with the belt during operation.", "Avoid contact with the belt during operation").red).toBe(false);
  });

  it("atılan önlem cümlesi cevabı reddeder (önlemsiz adım kalmasın)", () => {
    const d = tut([
      { metin: "First disconnect the power supply at the wall.", alinti: "" },
      { metin: "Wipe the belt with a damp cloth.", alinti: "Wipe the belt with a damp cloth", id: "g1" },
      { metin: "Wipe the belt once more with the damp cloth.", alinti: "Wipe the belt with a damp cloth", id: "g1" },
    ]);
    expect(d.red).toBe(true);
  });

  it("yakın (birebir olmayan) alıntı yalnızca gösterilen parçada ve uzun alıntıda kabul edilir", () => {
    const kisa = dayanakDenetle([{ metin: "Wipe the belt with a cloth.", alinti: "cloth belt wipe damp", id: "g1" }], [guard], [guard], true, true);
    expect(kisa.red).toBe(true);
    const baskaParca = dayanakDenetle(
      [{ metin: "Switch off the main switch and lock it before cleaning.", alinti: "switch off the main switch, and lock it, before any cleaning", id: "a9" }],
      [abi, guard],
      [abi],
      true,
      true,
    );
    expect(baskaParca.red).toBe(true);
  });

  it("LLM listesinden madde atılınca numaralar yeniden sıralanır", () => {
    const d = tut([
      { metin: "1) Wipe the belt with a damp cloth.", alinti: "Wipe the belt with a damp cloth", id: "g1" },
      { metin: "2) Polish it until it shines.", alinti: "" },
      { metin: "3) Wipe the belt with a damp cloth again.", alinti: "Wipe the belt with a damp cloth", id: "g1" },
      { metin: "4) Wipe the belt with a damp cloth a third time.", alinti: "Wipe the belt with a damp cloth", id: "g1" },
    ]);
    expect(d.red).toBe(false);
    expect(d.metin).toBe("1) Wipe the belt with a damp cloth.\n2) Wipe the belt with a damp cloth again.\n3) Wipe the belt with a damp cloth a third time.");
  });

  it("iş yaptıran kısa giriş alıntı ister; yalnızca genel sözcüklü ya da emir olmayan giriş denetlenmez (Ü1)", () => {
    const adim = { metin: "Wipe the belt with a damp cloth.", alinti: "Wipe the belt with a damp cloth", id: "g1" };
    const giris = (metin: string, dil: "tr" | "en" | "de") =>
      dayanakDenetle([{ metin }, adim], [guard], [guard], true, true, dil).parcalar[0];
    for (const [metin, dil] of [
      ["Open the cabinet:", "en"],
      ["Remove the cover:", "en"],
      ["Disconnect the hose:", "en"],
      ["Dolabı açın:", "tr"],
      ["Öffnen Sie den Schrank:", "de"],
    ] as const) {
      expect(giris(metin, dil), metin).toMatchObject({ tutuldu: false, giris: false });
    }
    for (const [metin, dil] of [
      ["Follow these steps:", "en"],
      ["Possible causes:", "en"],
      ["Check these causes one by one:", "en"],
      ["Sırayla kontrol edin:", "tr"],
      ["Prüfen Sie nacheinander:", "de"],
      ["Lütfen şu adımları izleyin:", "tr"],
      ["Aşağıdakileri yapın:", "tr"],
      ["Olası nedenler:", "tr"],
      ["Gehen Sie wie folgt vor:", "de"],
      ["Mögliche Ursachen:", "de"],
    ] as const) {
      expect(giris(metin, dil), metin).toMatchObject({ tutuldu: true, giris: true });
    }
  });

  it("metniParcala satır içi madde numaralarını ayırır", () => {
    expect(metniParcala("1) Stop. 2) Clean it.\n3) Restart.").map((p) => p.metin)).toEqual(["1) Stop.", "2) Clean it.", "3) Restart."]);
  });
});

describe("answerQuestion: dayanak denetimi", () => {
  const store = { load: async () => ({ productId: null, manualLocale: "en" as const, chunks: [abi] }) };
  const req = { productSlug: "abi", locale: "en" as const, sessionId: "dayanak-0001", question: "how do I adjust the back plate for a finer mulching effect" };

  it("uydurma adım kullanıcıya gitmez, kalan adımlar ve kaynak sayfası gider", async () => {
    const olaylar: TamOlay[] = [];
    const provider: LlmProvider = {
      name: "sahte",
      complete: async ({ system }) =>
        system.includes("search keywords")
          ? JSON.stringify({ titles: [], keywords: [] })
          : JSON.stringify({
              parts: [
                { text: "Adjust the back plate with the regulating chain until you get the mulching effect you want.", quote: "Adjust the back plate with regulating chain until the desired mulching effect is achieved", id: "a9" },
                { text: "Restart and test the result.", quote: "", id: "a9" },
              ],
              sourceIds: ["a9"],
              warnings: [],
            }),
    };
    const a = await answerQuestion(req, { store, provider, izle: (o) => olaylar.push(o) });
    expect(a?.handoff).toBe(false);
    expect(a?.answer).toContain("regulating chain");
    expect(a?.answer).not.toContain("Restart");
    expect(a?.sources.map((s) => s.pageStart)).toEqual([9]);
    expect(olaylar).toContain("dayanak_atildi");
  });

  it("LLM'in cevabı bütünüyle dayanaksızsa kılavuz alıntısına düşülür (uydurma metin gitmez)", async () => {
    const olaylar: TamOlay[] = [];
    const provider: LlmProvider = {
      name: "sahte",
      complete: async ({ system }) =>
        system.includes("search keywords")
          ? JSON.stringify({ titles: [], keywords: [] })
          : JSON.stringify({ parts: [{ text: "Use finer tines and drive faster for a finer soil.", quote: "", id: "a9" }], sourceIds: ["a9"] }),
    };
    const a = await answerQuestion(req, { store, provider, izle: (o) => olaylar.push(o) });
    expect(a?.answer).not.toContain("finer tines");
    expect(a?.answer).toContain("regulating chain");
    expect(olaylar).toContain("dayanak_red");
  });
});
