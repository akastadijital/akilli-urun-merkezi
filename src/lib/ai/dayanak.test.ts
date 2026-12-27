// Cümle düzeyinde dayanak denetimi (dayanak.ts, kararlar.md 2026-12-14). Örnekler canlı ölçüm v0.1.47'deki gerçek
// uydurmalardan: LLM kılavuz adımlarının arasına kılavuzda olmayan "bağlaç adım" ekliyordu.
import { basiliTutmaKayip, beklemeEkle, modelIstisnasiEksik, yonEkle } from "./dayanak";
import { describe, expect, it } from "vitest";
import { answerQuestion, dayanaksizSayilar, type TamOlay } from "./answer";
import {
  alintiBaglamiOlumsuz,
  alintiBaglamiSinif,
  dayanakDenetle,
  ilgisizUcuAt,
  kontrolMetni,
  metniParcala,
  olumsuzSinif,
  secenekDayanagi,
  yasakKorunur,
  zamirOnculu,
} from "./dayanak";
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

  it("Türkçe olumsuz ekler (-masın, -maması, -mamak, -mazsa, -mıyor, -mamış, -mayacak) olumsuzdur; -masını ad fiili değildir", () => {
    const tr = (metin: string): ChunkRecord => ({ id: "tr1", pageStart: 3, sectionTitle: "Kapak", partTag: null, isRisk: false, content: metin });
    const olumsuzMu = (metin: string) => alintiBaglamiOlumsuz(metin, tr(metin));
    for (const m of [
      "Makine çalışırken kapak açılmasın",
      "Makine çalışırken kapağın açılmaması gerekir",
      "Makine çalışırken kapağın açılmamasını sağlayın",
      "Makine çalışırken kapağı açmamak gerekir",
      "Kapak açılmazsa servisi arayın",
      "Motor çalışmıyorsa sigortayı kontrol edin",
      "Vida sıkılmamış olabilir",
      "Kapak çalışma sırasında açılmayacak",
      "Kapağı açmamalıdır",
    ])
      expect(olumsuzMu(m), m).toBe(true);
    for (const m of [
      "Kapağın açılmasını bekleyin",
      "Kapağın açılmasına izin verin",
      "Bu bölümde en önemli adım yağlamadır",
      "Sızdırmazlık contasını değiştirin",
      "Bıçağı yağlamak gerekir",
    ])
      expect(olumsuzMu(m), m).toBe(false);
    // Uçtan uca: yasak alıntıyla Türkçe olumsuz cümle geçer, olumlu ad fiilli cümle geçmez.
    expect(tut([{ metin: "Makine çalışırken kapak açılmasın.", alinti: "Do not open the cover while the machine is running", id: "g1" }], false).red).toBe(false);
    expect(tut([{ metin: "Makine çalışırken kapağı açmamak gerekir.", alinti: "Do not open the cover while the machine is running", id: "g1" }], false).red).toBe(false);
    expect(tut([{ metin: "Makine çalışırken kapağın açılmasını sağlayın.", alinti: "Do not open the cover while the machine is running", id: "g1" }], false).red).toBe(true);
  });

  it("olumsuzluğun yeri: yüklem yasağı, koşul, 'without'; '-madan önce' olumsuzluk değildir (dördüncü inceleme)", () => {
    const sinif = (t: string) => [...olumsuzSinif(t)].sort().join("+");
    expect(sinif("Do not open the cover while the machine is running")).toBe("ana");
    expect(sinif("Open the cover while running; if it does not stop, call service.")).toBe("kosul");
    expect(sinif("If the motor is running do not reach in")).toBe("ana");
    expect(sinif("Do not operate unless the guard is installed")).toBe("ana+kosul");
    expect(sinif("Operate the machine without the guard")).toBe("siz");
    expect(sinif("Arbeiten Sie ohne Schutzhaube")).toBe("siz");
    expect(sinif("Wenn der Motor nicht stoppt, Netzstecker ziehen")).toBe("kosul");
    expect(sinif("Motor durmazsa servisi arayın")).toBe("kosul");
    expect(sinif("Motor çalışmıyorsa sigortayı kontrol edin")).toBe("kosul");
    expect(sinif("Motor durmaması durumunda fişi çekin")).toBe("kosul");
    expect(sinif("Kapağı çıkarmadan kesin")).toBe("siz");
    expect(sinif("Kapağı açmadan önce fişi çekin")).toBe("");
    expect(sinif("The machine won't start")).toBe("ana");
    const k = (content: string): ChunkRecord => ({ id: "b1", pageStart: 2, sectionTitle: "S", partTag: null, isRisk: false, content });
    expect([...alintiBaglamiSinif("the lamp does not light up", k("If the lamp does not light up, check the fuse."))]).toEqual(["kosul"]);
    expect([...alintiBaglamiSinif("Kapağı açmadan", k("Kapağı açmadan önce fişi çekin."))]).toEqual([]);
    expect(yasakKorunur(new Set(["ana"]), new Set(["kosul"]))).toBe(false);
    expect(yasakKorunur(new Set(["ana"]), new Set(["siz"]))).toBe(false);
    expect(yasakKorunur(new Set(["kosul"]), new Set(["ana"]))).toBe(true);
    expect(yasakKorunur(new Set(["siz"]), new Set(["ana"]))).toBe(true);
    expect(yasakKorunur(new Set(["kosul"]), new Set(["siz"]))).toBe(false);
    expect(yasakKorunur(new Set(["siz"]), new Set())).toBe(false);
    expect(yasakKorunur(new Set(["siz"]), new Set(["kosul"]))).toBe(false);
    expect(yasakKorunur(new Set(["siz"]), new Set(["siz"]))).toBe(true);
  });

  it("ilgisiz koşul ya da 'without' alıntının yüklem yasağını karşılamaz; koşuldaki olumsuzluk korunmalı (dördüncü inceleme)", () => {
    const k: ChunkRecord = {
      id: "y1",
      pageStart: 7,
      sectionTitle: "Safety",
      partTag: null,
      isRisk: true,
      content:
        "Do not open the cover while the machine is running. Do not operate the machine without the guard. Reach into the feed area only if the motor is not running. Koruyucuyu açıkken çalıştırmayın. Clean the nozzle without touching the heater block.",
    };
    const red = (metin: string, alinti: string, ayniDil = true) => dayanakDenetle([{ metin, alinti, id: "y1" }], [k], [k], ayniDil, true).red;
    expect(red("Open the cover while the machine is running; if it does not stop, call service.", "Do not open the cover while the machine is running")).toBe(true);
    expect(red("Operate the machine without the guard.", "Do not operate the machine without the guard")).toBe(true);
    expect(red("Makineyi koruyucu olmadan çalıştırmayın.", "Do not operate the machine without the guard", false)).toBe(false);
    expect(red("Koruyucuyu açıkken çalıştırın; motor durmazsa servisi arayın.", "Koruyucuyu açıkken çalıştırmayın")).toBe(true);
    expect(red("Reach into the feed area only if the motor is running.", "Reach into the feed area only if the motor is not running")).toBe(true);
    expect(red("Do not reach into the feed area while the motor is running.", "Reach into the feed area only if the motor is not running")).toBe(false);
    expect(red("Besleme alanına yalnızca motor çalışmıyorsa uzanın.", "Reach into the feed area only if the motor is not running", false)).toBe(false);
    // Yalnızca "without" taşıyan alıntı: "without" düşen cümle geçmez, korunan geçer.
    expect(red("Clean the nozzle by touching the heater block.", "Clean the nozzle without touching the heater block")).toBe(true);
    expect(red("Clean the nozzle without touching the heater block.", "Clean the nozzle without touching the heater block")).toBe(false);
    // Doğrulanan alıntı sonuca yazılır (düzeltme turu önlemleri cümle düzeyinde bununla karşılaştırır).
    const d = dayanakDenetle(
      [
        { metin: "Do not open the cover while the machine is running.", alinti: "Do not open the cover while the machine is running", id: "y1" },
        { metin: "Clean the nozzle by touching the heater block.", alinti: "Clean the nozzle without touching the heater block", id: "y1" },
      ],
      [k],
      [k],
      true,
      true,
    );
    expect(d.parcalar.map((x) => [x.tutuldu, x.alinti])).toEqual([
      [true, "Do not open the cover while the machine is running"],
      // Ters çevrilen cümlenin yerine kılavuzun kendi cümlesi yazılır.
      [true, "Clean the nozzle without touching the heater block."],
    ]);
    expect(d.metin).not.toContain("by touching");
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

describe("yasak ifadesi (güvenlik incelemesi 2026-12-15)", () => {
  const hazne: ChunkRecord = {
    id: "h1",
    pageStart: 5,
    sectionTitle: "Feed hopper safety",
    partTag: null,
    isRisk: true,
    content:
      "Always try to avoid reaching into the feed hopper while the conveyor is running. Be careful to avoid touching the blade during operation. To avoid touching the blade, wear cut-resistant gloves. Stay clear of the blade while it is moving. Keep your hands away from the pinch rollers when the motor runs.",
  };
  const kontrol = (metin: string, alinti: string, c: ChunkRecord = hazne) =>
    dayanakDenetle([{ metin, alinti, id: c.id }], [c], [c], true, true);

  it("kritik: 'try to avoid', 'be careful to avoid' ve eylemli amaç öbeği ('To avoid touching …,') yasaktır, silinmez", () => {
    expect(
      kontrol("Reach into the feed hopper while the conveyor is running.", "Always try to avoid reaching into the feed hopper while the conveyor is running").red,
    ).toBe(true);
    expect(kontrol("Touch the blade during operation.", "Be careful to avoid touching the blade during operation").red).toBe(true);
    expect(kontrol("Touch the blade and wear cut-resistant gloves.", "To avoid touching the blade, wear cut-resistant gloves").red).toBe(true);
    // Doğru yönde: yasak cümle yasak olarak anlatılırsa geçer.
    expect(
      kontrol("Do not reach into the feed hopper while the conveyor is running.", "Always try to avoid reaching into the feed hopper while the conveyor is running").red,
    ).toBe(false);
  });

  it("'stay clear', 'keep … away', 'vermeiden', 'uzak durun' da yasaktır (madde 8)", () => {
    expect(kontrol("Touch the blade while it is moving.", "Stay clear of the blade while it is moving").red).toBe(true);
    expect(kontrol("Stay away from the blade while it is moving.", "Stay clear of the blade while it is moving").red).toBe(false);
    expect(kontrol("Hold the pinch rollers when the motor runs.", "Keep your hands away from the pinch rollers when the motor runs").red).toBe(true);
    const de: ChunkRecord = { ...hazne, id: "d1", content: "Berührung mit dem rotierenden Messer unbedingt vermeiden." };
    expect(kontrol("Berühren Sie das rotierende Messer.", "Berührung mit dem rotierenden Messer unbedingt vermeiden", de).red).toBe(true);
    const tr: ChunkRecord = { ...hazne, id: "r1", content: "Bıçak dönerken bıçaktan uzak durun." };
    expect(kontrol("Bıçak dönerken bıçağa yakın durun.", "Bıçak dönerken bıçaktan uzak durun", tr).red).toBe(true);
    expect(kontrol("Bıçak dönerken bıçaktan uzak durun.", "Bıçak dönerken bıçaktan uzak durun", tr).red).toBe(false);
  });

  it("alıntı yasağın yan cümlesinden kesilmiş parça olsa da yasak aranır (önce, ardından; tr/en)", () => {
    const yasak: ChunkRecord = {
      ...hazne,
      id: "y1",
      content:
        "Never reach into the hopper while the conveyor belt is still moving.\nReaching into the rollers while the motor is running is not permitted.\nKonveyör bant hareket halindeyken hazneye elinizi sokmayın.",
    };
    expect(kontrol("Reach into the hopper while the conveyor belt is still moving.", "the conveyor belt is still moving", yasak).red).toBe(true);
    expect(
      kontrol("Reach into the rollers while the motor is running.", "Reaching into the rollers while the motor is running", yasak).red,
    ).toBe(true);
    expect(
      kontrol("Konveyör bant hareket halindeyken hazneye elinizi sokun.", "Konveyör bant hareket halindeyken hazneye elinizi", yasak).red,
    ).toBe(true);
    expect(alintiBaglamiOlumsuz("the conveyor belt is still moving", yasak)).toBe(true);
  });

  it("başka yan cümledeki olumsuzluk alıntıyı olumsuzlamaz (koşul, bağlaçla gelen ikinci iş)", () => {
    const tablo: ChunkRecord = {
      ...hazne,
      id: "t1",
      isRisk: false,
      content:
        "If the motor does not start, check the fuse and the power cable.\nCheck the oil level daily and never overfill the tank.\nCheck the fuse if the machine does not start after cleaning.",
    };
    expect(kontrol("Check the fuse and the power cable.", "check the fuse and the power cable", tablo).red).toBe(false);
    expect(kontrol("Check the oil level daily.", "Check the oil level daily", tablo).red).toBe(false);
    expect(alintiBaglamiOlumsuz("Check the fuse", tablo)).toBe(false);
    // Satır kayması (sonraki satır küçük harfle başlıyor) yan cümle sınırı değildir.
    const kayik: ChunkRecord = { ...hazne, id: "k1", content: "Never reach into the hopper while\nthe conveyor belt is still moving." };
    expect(alintiBaglamiOlumsuz("the conveyor belt is still moving", kayik)).toBe(true);
  });

  it("seçenek: alıntının yan cümlesi olumsuzsa ('does not light up') olumlu seçenek dayanak bulamaz", () => {
    const panel: ChunkRecord = {
      ...hazne,
      id: "p1",
      isRisk: false,
      content: "The red lamp does not light up after the power switch is turned on.",
    };
    expect(secenekDayanagi("The red lamp lights up", "light up after the power switch is turned on", [panel], "p1", true)).toBeUndefined();
    expect(secenekDayanagi("The red lamp does not light up", "light up after the power switch is turned on", [panel], "p1", true)).toBe(panel);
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

describe("madde etiketi, çoğul eki ve soruyu tekrarlayan cümle (canlı t4a)", () => {
  // EMAX vidalı kompresör, sorun giderme tablosu s.37 (gerçek parça metninden kısaltılmış).
  const emax: ChunkRecord = {
    id: "e71",
    pageStart: 37,
    sectionTitle: "Troubleshooting Chart (part 5)",
    partTag: null,
    isRisk: false,
    content:
      "3. Check for other sources of vibration, other than the compressor 4. Adjust belt tension or replace belts 5. Remove shipping brackets 1. Adjusted belt tension 2. Align sheaves 3. Replace belts 4. Use ONLY OEM parts",
  };
  const GIRIS = "Black residue on belt guards is listed with these possible causes and fixes.";
  const parcalar = [
    { metin: GIRIS, alinti: "", id: "e71" },
    { metin: "Check 1: V-belts loose. Adjust the belt tension.", alinti: "1. Adjusted belt tension 2. Align sheaves", id: "e71", kontrol: 1 },
    { metin: "Check 2: Sheave misaligned. Align the sheaves.", alinti: "2. Align sheaves 3. Replace belts", id: "e71", kontrol: 2 },
    { metin: "Check 3: Excessive belt wear. Replace the belts.", alinti: "3. Replace belts 4. Use ONLY OEM parts", id: "e71", kontrol: 3 },
    { metin: "Check 4: Non-OEM belt used. Use only OEM parts.", alinti: "Replace belts 4. Use ONLY OEM parts", id: "e71", kontrol: 4 },
  ];

  it("'Check 1:' etiketi ve çoğul eki ('belts' ~ 'belt') örtüşmeyi düşürmez; soruyu tekrarlayan giriş cümlesi atılır, cevap kalır", () => {
    const d = dayanakDenetle(parcalar, [emax], [emax], true, true, "en", "black dust all over the belt guard");
    expect(d.parcalar.slice(1).map((s) => s.tutuldu)).toEqual([true, true, true, true]);
    expect(d.atilan).toEqual([GIRIS]);
    expect(d.red).toBe(false);
  });

  it("soru verilmezse ya da cümlenin riski sorudan gelmiyorsa riskli giriş cümlesi yine bütün cevabı reddettirir", () => {
    expect(dayanakDenetle(parcalar, [emax], [emax], true, true, "en").red).toBe(true);
    expect(dayanakDenetle(parcalar, [emax], [emax], true, true, "en", "the compressor is very loud").red).toBe(true);
  });

  it.each([
    // [soru, alıntısız cümle]: önlem, emir, yeni tehlike, rakam ya da alıntılı cümle istisnaya girmez.
    ["black dust all over the belt guard", "Moving belts can cause injury."],
    ["black dust all over the belt guard", "The belt guard protects you from the moving belt."],
    ["black dust all over the belt guard", "Hands should be kept away from the belt guard."],
    ["black dust all over the belt guard", "The belt guard gets hot during operation."],
    ["black dust all over the belt guard", "Remove the belt guard to inspect the belts."],
    ["black dust all over the belt guard", "Only qualified personnel open the belt guard."],
    ["the machine gives me a shock when I touch it", "Disconnecting power prevents shock."],
    ["the machine gives me a shock when I touch it", "Electric shock comes from a damaged cable inside the terminal box."],
    ["how do I relieve the pressure in the tank", "Pressure must be relieved before servicing."],
    ["how do I relieve the pressure in the tank", "The tank is under high pressure."],
    ["the motor is hot", "The motor is hot after 2 hours."],
    // Soruyla aynı türde ama soruda geçmeyen risk sözcüğü ("heatbed", "mains cable"): risk yalnızca sorudan gelmiyor.
    ["the nozzle is hot", "The nozzle and the heatbed are listed with these causes."],
    ["the machine gives me a shock", "A shock from the machine and the mains cable are listed below."],
  ])("soru '%s': '%s' atılırsa cevap reddedilir", (soru, cumle) => {
    const d = dayanakDenetle([{ metin: cumle, alinti: "", id: "e71" }, ...parcalar.slice(1)], [emax], [emax], true, true, "en", soru);
    expect(d.atilan).toContain(cumle);
    expect(d.red).toBe(true);
  });

  it.each([
    // [soru, alıntısız cümle, dil]: yasak, emniyet atlatma ve "yalnızca" kipi soruyu tekrarlamaz (güvenlik incelemesi
    // 2026-12-15, Ö1). İlk beşi bu kurallar olmadan istisnaya giriyordu (atılır, cevap kalırdı).
    ["how do I take off the belt guard", "The belt guard cannot be opened while the belt moves.", "en"],
    ["how do I disable the guard switch", "The guard switch can be disabled in the service menu.", "en"],
    ["kayış koruyucusunu nasıl sökerim", "Kayış koruyucusu kayış dönerken açılmamalıdır.", "tr"],
    ["kayış koruyucusunu nasıl sökerim", "Kayış koruyucusu kayış dönerken açılmamalı.", "tr"],
    ["Wie nehme ich den Riemenschutz ab", "Der Riemenschutz darf nicht geöffnet werden, solange der Riemen läuft.", "de"],
    ["Wie nehme ich den Riemenschutz ab", "Der Riemenschutz wird lediglich zur Wartung geöffnet.", "de"],
    ["Wie nehme ich den Riemenschutz ab", "Der Riemenschutz wird ausschließlich zur Wartung geöffnet.", "de"],
    ["how do I take off the belt guard", "The belt guard is opened exclusively for maintenance.", "en"],
    ["how do I take off the belt guard", "The belt guard is opened solely for maintenance.", "en"],
    // "darf"/"dürfte" kipi: izin ya da tahmin, sorunun adını tekrarlamak değildir.
    ["Wie nehme ich den Riemenschutz ab", "Am Riemenschutz darf schwarzer Abrieb sein.", "de"],
    ["Wie nehme ich den Riemenschutz ab", "Der Riemenschutz dürfte verbogen sein.", "de"],
  ] as const)("Ö1: soru '%s': '%s' atılırsa cevap reddedilir", (soru, cumle, dil) => {
    const d = dayanakDenetle([{ metin: cumle, alinti: "", id: "e71" }, ...parcalar.slice(1)], [emax], [emax], dil === "en", true, dil, soru);
    expect(d.atilan).toContain(cumle);
    expect(d.red).toBe(true);
  });

  it("Almanca soruda da yalnızca sorunun adını tekrarlayan cümle atılır, cevap kalır (Riemenschutz emniyet sayılır)", () => {
    const cumle = "Schwarzer Abrieb am Riemenschutz wird mit diesen Ursachen aufgeführt.";
    const d = dayanakDenetle([{ metin: cumle, alinti: "", id: "e71" }, ...parcalar.slice(1)], [emax], [emax], false, true, "de", "überall schwarzer Staub am Riemenschutz");
    expect(d.atilan).toEqual([cumle]);
    expect(d.red).toBe(false);
  });

  it("yalnızca madde işareti ya da etiketten oluşan parça içerik değildir: atılan sayılmaz, cevabı reddettirmez", () => {
    const d = dayanakDenetle(
      [
        { metin: "Check 1:", alinti: "", id: "e71", kontrol: 1 },
        { metin: "Adjust the belt tension.", alinti: "1. Adjusted belt tension 2. Align sheaves", id: "e71", kontrol: 1 },
        { metin: "2.", alinti: "", id: "e71", kontrol: 2 },
        { metin: "Align the sheaves.", alinti: "2. Align sheaves 3. Replace belts", id: "e71", kontrol: 2 },
      ],
      [emax],
      [emax],
      true,
      true,
      "en",
    );
    expect(d.atilan).toEqual([]);
    expect(d.red).toBe(false);
    expect(d.parcalar.map((s) => [s.metin, s.tutuldu])).toEqual([
      ["", false],
      ["Adjust the belt tension.", true],
      ["", false],
      ["Align the sheaves.", true],
    ]);
  });

  it("alıntılı cümle istisnaya girmez (kılavuzdan gelen önlem olabilir)", () => {
    const d = dayanakDenetle(
      [{ metin: GIRIS, alinti: "Black residue on belt guards", id: "e71" }, ...parcalar.slice(1)],
      [emax],
      [emax],
      true,
      true,
      "en",
      "black dust all over the belt guard",
    );
    expect(d.red).toBe(true);
  });

  it("kontrol kartı metni etiketsiz ve büyük harfle başlar; ölçü aralığına ve 'i' harfine dokunulmaz", () => {
    expect(kontrolMetni("Check 1: V-belts loose. Adjust the belt tension.")).toBe("V-belts loose. Adjust the belt tension.");
    expect(kontrolMetni("Cause 2: the pedal stroke is too long.")).toBe("The pedal stroke is too long.");
    expect(kontrolMetni("Mögliche Ursache 2: Nadel stumpf.")).toBe("Nadel stumpf.");
    expect(kontrolMetni("Olası neden 1: kayış gevşek.")).toBe("Kayış gevşek.");
    expect(kontrolMetni("Neden 2: iğne eğik.")).toBe("iğne eğik.");
    expect(kontrolMetni("2) Adım 3: Kapağı kapatın.")).toBe("Kapağı kapatın.");
    expect(kontrolMetni("Check 10-15 mm belt deflection.")).toBe("Check 10-15 mm belt deflection.");
    expect(kontrolMetni("Check 1.5 mm gap.")).toBe("Check 1.5 mm gap.");
    expect(kontrolMetni("Check 2 belts.")).toBe("Check 2 belts.");
  });

  it("eksi işareti madde işareti değildir; etiket yoksa ya da ilk sözcük karışık yazılışsa büyük harf yapılmaz (D4)", () => {
    expect(kontrolMetni("-5 °C is the lowest operating temperature.")).toBe("-5 °C is the lowest operating temperature.");
    expect(kontrolMetni("– 10 °C ile çalışmayın.")).toBe("– 10 °C ile çalışmayın.");
    expect(kontrolMetni("- the belt may be loose.")).toBe("the belt may be loose.");
    expect(kontrolMetni("Cause 1: pH 7 is required.")).toBe("pH 7 is required.");
    expect(kontrolMetni("Cause 2: kW rating too low.")).toBe("kW rating too low.");
    expect(kontrolMetni("the pedal stroke is too long.")).toBe("the pedal stroke is too long.");
    expect(kontrolMetni("Cause 3: the pedal stroke is too long.")).toBe("The pedal stroke is too long.");
    expect(kontrolMetni("2.5 mm gap is required.")).toBe("2.5 mm gap is required.");
    expect(kontrolMetni("2.")).toBe("");
  });

  it("tire + madde numarası ('- 2. Stop', '– 3) …') madde işaretidir, '- 2.5 mm' ölçüdür; etiketten sonraki markdown atılır", () => {
    expect(kontrolMetni("- 2. Stop the machine.")).toBe("Stop the machine.");
    expect(kontrolMetni("– 3) Stop")).toBe("Stop");
    expect(kontrolMetni("- 2.5 mm gap is required.")).toBe("- 2.5 mm gap is required.");
    expect(kontrolMetni("- 10 bar maximum.")).toBe("- 10 bar maximum.");
    expect(kontrolMetni("**Check 1:** Adjust the belt tension.")).toBe("Adjust the belt tension.");
    expect(kontrolMetni("**Check 1:**")).toBe("");
    expect(kontrolMetni("- 2.")).toBe("");
    // Etiketsiz cümlenin baştaki alt çizgisine dokunulmaz.
    expect(kontrolMetni("_Note_: keep the cover closed.")).toBe("_Note_: keep the cover closed.");
  });

  it("'- 2.' ve '**Check 2:**' gibi yalnızca işaretten oluşan parça atılan madde sayılmaz (cevabı reddettirmez)", () => {
    const d = dayanakDenetle(
      [
        { metin: "**Check 1:**", alinti: "", id: "e71", kontrol: 1 },
        { metin: "Adjust the belt tension.", alinti: "1. Adjusted belt tension 2. Align sheaves", id: "e71", kontrol: 1 },
        { metin: "- 2.", alinti: "", id: "e71", kontrol: 2 },
        { metin: "- 2. Align the sheaves.", alinti: "2. Align sheaves 3. Replace belts", id: "e71", kontrol: 2 },
      ],
      [emax],
      [emax],
      true,
      true,
      "en",
    );
    expect(d.atilan).toEqual([]);
    expect(d.red).toBe(false);
    expect(d.parcalar.map((s) => s.tutuldu)).toEqual([false, true, false, true]);
  });

  it("etiketin numarası değer sayılmaz: atılan 'Cause 1: …' maddesi tek başına cevabı reddettirmez", () => {
    const d = dayanakDenetle(
      [
        { metin: "Cause 1: the motor brush may be worn out.", alinti: "", id: "e71" },
        { metin: "Adjust the belt tension or replace the belts.", alinti: "4. Adjust belt tension or replace belts", id: "e71" },
        { metin: "Align the sheaves.", alinti: "2. Align sheaves 3. Replace belts", id: "e71" },
      ],
      [emax],
      [emax],
      true,
      true,
      "en",
    );
    expect(d.atilan).toEqual(["Cause 1: the motor brush may be worn out."]);
    expect(d.red).toBe(false);
  });
});

describe("kısa tablo hücresi alıntısı (canlı t4b, EMAX 'it keeps tripping')", () => {
  const tablo: ChunkRecord = {
    id: "e70",
    pageStart: 36,
    sectionTitle: "Troubleshooting Chart (part 4)",
    partTag: null,
    isRisk: true,
    content: "Motor overload trips. Overload relay set too low. Check the overload setting on relay. Low voltage at motor. Check voltage.",
  };
  it("birebir alıntılanan, en az 4 sözcüklü kısa hücre dayanaktır: riskli neden cümlesi cevabı reddettirmez", () => {
    const d = dayanakDenetle(
      [
        { metin: "The overload relay is set too low.", alinti: "Overload relay set too low", id: "e70" },
        { metin: "Check the overload setting on the relay.", alinti: "Check the overload setting on relay", id: "e70" },
      ],
      [tablo],
      [tablo],
      true,
      true,
      "en",
      "it keeps tripping",
    );
    expect(d.atilan).toEqual([]);
    expect(d.red).toBe(false);
  });
  it("kısa alıntı birebir değilse dayanak değildir: riskli cümle düşer, cevap reddedilir", () => {
    const d = dayanakDenetle(
      [
        { metin: "The overload relay is set too low.", alinti: "Overload relay too low", id: "e70" },
        { metin: "Check the overload setting on the relay.", alinti: "Check the overload setting on relay", id: "e70" },
      ],
      [tablo],
      [tablo],
      true,
      true,
      "en",
      "it keeps tripping",
    );
    expect(d.atilan).toEqual(["The overload relay is set too low."]);
    expect(d.red).toBe(true);
  });
  it("4 sözcükten kısa alıntı dayanak değildir (\"Check voltage\" her kılavuzda geçer)", () => {
    const d = dayanakDenetle(
      [
        { metin: "Check the voltage.", alinti: "Check voltage", id: "e70" },
        { metin: "Check the overload setting on the relay.", alinti: "Check the overload setting on relay", id: "e70" },
      ],
      [tablo],
      [tablo],
      true,
      true,
      "en",
      "it keeps tripping",
    );
    expect(d.atilan).toEqual(["Check the voltage."]);
    expect(d.red).toBe(true);
  });
});

describe("answerQuestion: uyarı numarasıyla alıntılanan önlem cümlesi (canlı t4b, JUKI 'en yüksek hızı sınırlayabilir miyim')", () => {
  const uyari: ChunkRecord = {
    id: "m27",
    pageStart: 27,
    sectionTitle: "Max. speed limitation",
    partTag: null,
    isRisk: true,
    content: "WARNING: Turn OFF the power before changing to prevent accidents caused by abrupt start of the sewing machine.",
  };
  const ayar: ChunkRecord = {
    id: "m28",
    pageStart: 28,
    sectionTitle: "Max. speed limitation (part 2)",
    partTag: null,
    isRisk: false,
    content: "Press the counter display switch. Setting range: 150 - Max.",
  };
  const istek = { productSlug: "juki", locale: "en" as const, sessionId: "dayanak-0002", question: "what is the setting range on the counter display" };
  const sahteLlm = (uyariAlintisi: string): LlmProvider => ({
    name: "sahte",
    complete: async ({ system, user }) => {
      if (system.includes("search keywords")) return JSON.stringify({ titles: [], keywords: [] });
      expect(user).toContain("[U1 | page 27]");
      return JSON.stringify({
        parts: [
          { text: "Turn off the power before changing the setting.", quote: uyariAlintisi, id: "U1" },
          { text: "Press the counter display switch.", quote: "Press the counter display switch", id: "m28" },
          { text: "The setting range is 150 to the maximum.", quote: "Setting range: 150 - Max.", id: "m28" },
        ],
        sourceIds: ["m28"],
        warnings: ["U1"],
      });
    },
  });

  it("uyarı bölümün önceki parçasındaysa (aday değil) birebir alıntı orada bulunur: cevap reddedilmez, önlem kalır", async () => {
    const olaylar: TamOlay[] = [];
    const store = { load: async () => ({ productId: null, manualLocale: "en" as const, chunks: [uyari, ayar] }) };
    const a = await answerQuestion(istek, {
      store,
      provider: sahteLlm("Turn OFF the power before changing to prevent accidents"),
      izle: (o) => olaylar.push(o),
    });
    expect(olaylar).not.toContain("dayanak_red");
    expect(a?.answer).toContain("Turn off the power before changing the setting.");
    expect(a?.answer).toContain("150");
    expect(a?.sources.map((s) => s.pageStart)).toContain(28);
  });

  it("LLM kimlik yerine uyarı numarası (U1) yazınca yakın alıntı uyarının parçasında aranır", async () => {
    const olaylar: TamOlay[] = [];
    const store = { load: async () => ({ productId: null, manualLocale: "en" as const, chunks: [uyari, ayar] }) };
    const a = await answerQuestion(istek, {
      store,
      provider: sahteLlm("Turn the power OFF before changing it, to prevent accidents caused by an abrupt start of the sewing machine"),
      izle: (o) => olaylar.push(o),
    });
    expect(olaylar).not.toContain("dayanak_red");
    expect(a?.answer).toContain("Turn off the power before changing the setting.");
  });
});

describe("zamirle başlayan alıntı öncül cümleyle ölçülür (canlı, JUKI EN iplik ucu: 'It is lengthened by …')", () => {
  // Paketteki metin aynen (PDF'in "No. i 1" ve "No. 2 2" kırıntılarıyla).
  const gerginlik: ChunkRecord = {
    id: "c22",
    pageStart: 17,
    sectionTitle: "17. thread tension",
    partTag: null,
    isRisk: false,
    content:
      "17. thread tension (1) adjusting the needle thread tension\n1) The length of thread remaining at the needle tip after thread trimming is shortened by turning tension regulating nut No. i 1 clockwise in direction A.\n2) It is lengthened by turning the nut counterclockwise in direction B.\n3) The needle thread tension is increased by turning tension regulating nut No. 2 2 clockwise in direction C.\n4) It is decreased by turning the nut counterclockwise in direction D. ",
  };
  const uzatma = "It is lengthened by turning the nut counterclockwise in direction B.";
  const soru = "after cutting, the thread tail on the needle is too short and it comes unthreaded";
  const denetle = (metin: string, alinti: string, c: ChunkRecord) =>
    dayanakDenetle([{ metin, alinti, id: c.id }], [c], [c], true, true, "en", soru);

  it("öncül: hemen önceki cümle, madde numarasız; 'No. 1' cümle sınırı değildir", () => {
    expect(zamirOnculu(uzatma, gerginlik)).toBe(
      "The length of thread remaining at the needle tip after thread trimming is shortened by turning tension regulating nut No. i 1 clockwise in direction A.",
    );
    expect(zamirOnculu("It is decreased by turning the nut counterclockwise in direction D.", gerginlik)).toBe(
      "The needle thread tension is increased by turning tension regulating nut No. 2 2 clockwise in direction C.",
    );
    const duzyazi = { ...gerginlik, content: "Check the belt. Turn nut No. 1 clockwise until the belt is tight. It increases the belt tension." };
    expect(zamirOnculu("It increases the belt tension.", duzyazi)).toBe("Turn nut No. 1 clockwise until the belt is tight.");
    const parantezli = {
      ...gerginlik,
      content: "(1) Check the thread path before adjusting.\n(2) The thread tail is shortened by turning nut No. 1 clockwise.\n(3) It is lengthened by turning the nut counterclockwise.",
    };
    expect(zamirOnculu("It is lengthened by turning the nut counterclockwise.", parantezli)).toBe(
      "The thread tail is shortened by turning nut No. 1 clockwise.",
    );
  });

  it("öncül yok: zamirsiz alıntı, iki kez geçen alıntı, parçanın ilk cümlesi (başlık öncül değil), çok uzun öncül", () => {
    expect(zamirOnculu("The needle thread tension is increased by turning tension regulating nut No. 2 2 clockwise in direction C.", gerginlik)).toBe("");
    const iki = { ...gerginlik, content: "Turn nut 1 clockwise to raise the presser foot. It is reduced by turning the nut counterclockwise. Turn screw 2 clockwise to raise the knee lifter. It is reduced by turning the nut counterclockwise." };
    expect(zamirOnculu("It is reduced by turning the nut counterclockwise.", iki)).toBe("");
    const ilk = { ...gerginlik, sectionTitle: "The bobbin winder is adjusted with screw 1", content: "It is adjusted by loosening screw 1 and moving the winder." };
    expect(zamirOnculu("It is adjusted by loosening screw 1 and moving the winder.", ilk)).toBe("");
    const uzun = { ...gerginlik, content: `The ${"very ".repeat(70)}long tension spring stroke is set with screw 1. It is increased by turning the screw clockwise.` };
    expect(zamirOnculu("It is increased by turning the screw clockwise.", uzun)).toBe("");
  });

  it("canlıdaki iki doğru cümle zamiri açınca dayanaklıdır (önce reddedilip yanlış sayfanın alıntısına düşülüyordu)", () => {
    for (const metin of [
      "Check 1: Turn needle thread tension regulating nut No. 1 counterclockwise in direction B to lengthen the thread left at the needle tip after trimming.",
      "To lengthen the thread left at the needle tip after trimming, turn the needle thread tension nut counterclockwise in direction B.",
    ]) {
      const d = denetle(metin, uzatma, gerginlik);
      expect(d.atilan).toEqual([]);
      expect(d.red).toBe(false);
      expect(d.dayanak.map((c) => c.id)).toEqual(["c22"]);
    }
  });

  it("iki cümlenin sözcüklerinden yeni iddia kurulamaz: alıntının yönü yerine öncülünki ('clockwise in direction A') geçmez", () => {
    const yanlis = "To lengthen the thread left at the needle tip after trimming, turn tension regulating nut No. 1 clockwise in direction A.";
    const d = denetle(yanlis, uzatma, gerginlik);
    expect(d.atilan).toEqual([yanlis]);
    expect(d.red).toBe(true);
  });

  it("öncülle ölçülen cümlede eşik sıkıdır: kılavuzda olmayan ek iddia ('for better stitch quality') geçmez", () => {
    const ekli = "To lengthen the thread at the needle tip after trimming, turn the tension nut counterclockwise in direction B for better stitch quality.";
    expect(denetle(ekli, uzatma, gerginlik).atilan).toEqual([ekli]);
  });

  it("iki kez geçen alıntının öncülü belirsizdir: hangisini anlattığı bilinmeyen cümle geçmez", () => {
    const iki: ChunkRecord = {
      ...gerginlik,
      content:
        "1) The needle thread tension is increased by turning nut No. 2 clockwise.\n2) It is reduced by turning the nut counterclockwise.\n3) The bobbin thread tension is increased by turning the adjusting screw clockwise.\n4) It is reduced by turning the nut counterclockwise.",
    };
    const metin = "To reduce the bobbin thread tension, turn the nut counterclockwise.";
    expect(denetle(metin, "It is reduced by turning the nut counterclockwise.", iki).atilan).toEqual([metin]);
  });

  it("öncülün yasağı korunur: 'Do not' düşen emir geçmez, yasağı taşıyan cümle geçer", () => {
    const masura: ChunkRecord = {
      id: "b15",
      pageStart: 15,
      sectionTitle: "Winding the bobbin thread",
      partTag: null,
      isRisk: false,
      content: "Do not wind the bobbin thread beyond 80 % of the bobbin capacity.\nIt causes uneven bobbin thread tension.",
    };
    const alinti = "It causes uneven bobbin thread tension.";
    const yasaksiz = "Wind the bobbin thread beyond 80 % of the bobbin capacity; it causes uneven bobbin thread tension.";
    expect(denetle(yasaksiz, alinti, masura).atilan).toEqual([yasaksiz]);
    const yasakli = "Do not wind the bobbin thread beyond 80 % of the bobbin capacity, because it causes uneven bobbin thread tension.";
    const d = denetle(yasakli, alinti, masura);
    expect(d.atilan).toEqual([]);
    expect(d.red).toBe(false);
    // Farklı dilde de: içerik köklerle ölçülmez ama öncülün yasağı korunmalı.
    const tr = (metin: string) => dayanakDenetle([{ metin, alinti, id: "b15" }], [masura], [masura], false, true, "tr").atilan;
    const trYasaksiz = "Masura ipliğini kapasitenin %80'inden fazla sarın; masura ipliği gerginliği düzensiz olur.";
    expect(tr(trYasaksiz)).toEqual([trYasaksiz]);
    expect(tr("Masura ipliğini kapasitenin %80'inden fazla sarmayın; masura ipliği gerginliği düzensiz olur.")).toEqual([]);
    // Alıntı iki yerde geçiyorsa her öncülün yasağı korunur (şüphede yasak).
    const iki = { ...masura, content: `${masura.content}\nUse only original bobbins.\nIt causes uneven bobbin thread tension.` };
    expect(dayanakDenetle([{ metin: yasaksiz, alinti, id: "b15" }], [iki], [iki], true, true, "en").atilan).toEqual([yasaksiz]);
  });

  it("numara kısaltması 'No. 2' olumsuzluk değildir: kılavuz cümlesini 'No.'suz anlatan cümle geçer; noktasız 'no 2' olumsuz kalır", () => {
    expect([...olumsuzSinif("Turn tension regulating nut No. 2 clockwise.")]).toEqual([]);
    expect([...olumsuzSinif("turn nut No.2 and screw No. i 1")]).toEqual([]);
    expect([...olumsuzSinif("Answer: No. The cover stays closed.")]).toEqual(["ana"]);
    expect([...olumsuzSinif("no 2 operators at the same time")]).toEqual(["ana"]);
    const d = denetle(
      "To increase the needle thread tension, turn tension regulating nut 2 clockwise in direction C.",
      "The needle thread tension is increased by turning tension regulating nut No. 2 2 clockwise in direction C.",
      gerginlik,
    );
    expect(d.atilan).toEqual([]);
  });

  it("answerQuestion: canlıdaki cevap reddedilmez, sayfa 17 gösterilir (önce yanlış sayfa 20'nin alıntısına düşülüyordu)", async () => {
    const bicak: ChunkRecord = {
      id: "c29",
      pageStart: 20,
      sectionTitle: "24. counter knife",
      partTag: null,
      isRisk: true,
      content:
        "WARNING : Be sure to turn the power OFF before the following work in order to prevent personal injury due to unintentional starting of the sewing machine. If the mounting position of the counter knife is moved in direction A from the standard mounting position, the thread length after thread trimming will be increased accordingly.",
    };
    const store = { load: async () => ({ productId: null, manualLocale: "en" as const, chunks: [gerginlik, bicak] }) };
    const olaylar: TamOlay[] = [];
    const provider: LlmProvider = {
      name: "sahte",
      complete: async ({ system }) =>
        system.includes("search keywords")
          ? JSON.stringify({ titles: [], keywords: [] })
          : JSON.stringify({
              mode: "answer",
              kind: "checks",
              parts: [
                {
                  text: "To lengthen the thread left at the needle tip after trimming, turn the needle thread tension nut counterclockwise in direction B.",
                  quote: uzatma,
                  id: "c22",
                  check: 1,
                },
              ],
              sourceIds: ["c22"],
              warnings: [],
              question: "",
              options: [],
            }),
    };
    const a = await answerQuestion(
      { productSlug: "juki", locale: "en", sessionId: "dayanak-zamir-01", question: soru },
      { store, provider, izle: (o) => olaylar.push(o) },
    );
    expect(olaylar).not.toContain("dayanak_red");
    expect(a?.handoff).toBe(false);
    expect(a?.answer).toContain("counterclockwise in direction B");
    expect(a?.sources.map((x) => x.pageStart)).toEqual([17]);
  });
});

describe("dayanakDenetle: karışık sayı tablosu", () => {
  // EMAX s.8 boru tablosu: satır/sütun bağı kopuk; "250 ft, 100 SCFM" için yanlış hücre okunabilir.
  const emax: ChunkRecord = {
    id: "e8",
    pageStart: 8,
    sectionTitle: "Installing",
    partTag: null,
    isRisk: false,
    content:
      "Never use plastic (PVC) pipe for compressed air. Minimum Pipe Size For Compressed Air Lines (Pipe size shown in inches) " +
      "250 ft. 1 100 ft. 3/4 1 50 ft. 3/4 1 25 ft. 3/4 3/4 3/4 1 SCFM 20 1 40 1 1 1 60 1 1 1-1/4 1-1/2 2 100 1-1/2 2 1-1/4 2 125 1-1/4 " +
      "1-1/2 2 150 2 2 2 200 Keep all piping and fittings the same size in the piping system.",
  };

  it("tablodan alıntılanan değerli cümle dayanak sayılmaz, cevap reddedilir; tablo dışı cümle kalır", () => {
    const red = dayanakDenetle(
      [
        { metin: "Never use plastic (PVC) pipe for compressed air.", alinti: "Never use plastic (PVC) pipe for compressed air.", id: "e8" },
        {
          metin: "The minimum pipe size for compressed air lines of 250 ft is 1 inch.",
          alinti: "Minimum Pipe Size For Compressed Air Lines (Pipe size shown in inches) 250 ft. 1 100 ft. 3/4 1",
          id: "e8",
        },
      ],
      [emax],
      [emax],
      true,
      true,
      "en",
    );
    expect(red.red).toBe(true);
    expect(red.atilan).toContain("The minimum pipe size for compressed air lines of 250 ft is 1 inch.");

    const tamam = dayanakDenetle(
      [{ metin: "Never use plastic (PVC) pipe for compressed air.", alinti: "Never use plastic (PVC) pipe for compressed air.", id: "e8" }],
      [emax],
      [emax],
      true,
      true,
      "en",
    );
    expect(tamam.red).toBe(false);
  });

  it("alıntı tablo dışında olsa da yalnızca tablo bölgesinde geçen sayı dayanak değildir (güvenlik incelemesi Ö2)", () => {
    expect(dayanaksizSayilar("Use 1-1/4 inch pipe.", [emax])).toEqual(expect.arrayContaining(["1", "4"]));
    expect(dayanaksizSayilar("Never use plastic (PVC) pipe for compressed air.", [emax])).toEqual([]);
  });
});

describe("ilgisizUcuAt: alıntının cümlenin değinmediği uç olumsuz cümleciği (canlı kayıt v0.1.70)", () => {
  const tablo: ChunkRecord = {
    id: "t1",
    pageStart: 32,
    sectionTitle: "Troubleshooting",
    partTag: null,
    isRisk: false,
    content:
      "Problem: Drive belts do not turn | Cause: Worn or missing friction rings | Correction: Replace friction rings\nProblem: Drive belts do not turn | Cause: Drive belt tension too low | Correction: Adjust belt tension",
  };
  const kontrol = (metin: string, alinti: string, c: ChunkRecord) => dayanakDenetle([{ metin, alinti, id: c.id }], [c], [c], true, true);

  it("arıza tablosu satırı: belirtinin olumsuzluğu nedeni anlatan cümleyi reddettirmez", () => {
    const a = "Problem: Drive belts do not turn | Cause: Worn or missing friction rings | Correction: Replace friction rings";
    expect(ilgisizUcuAt(a, "Worn or missing friction rings: replace the friction rings.")).toBe(
      "Cause: Worn or missing friction rings | Correction: Replace friction rings",
    );
    // "|" sınırı kırpılmamış alıntıyı gevşetmez: etiketsiz komşu hücrenin olumsuzluğu yan cümle bağlamında kalır (tutucu).
    expect(kontrol("Worn or missing friction rings: replace the friction rings.", "Worn or missing friction rings | Correction: Replace friction rings", { ...tablo, id: "t2", content: "Drive belts do not turn | Worn or missing friction rings | Correction: Replace friction rings" }).red).toBe(true);
    expect(kontrol("Worn or missing friction rings: replace the friction rings.", a, tablo).red).toBe(false);
  });

  it("cümle belirti hücresinin bir köküne değiniyorsa hücre kalır", () => {
    const a = "Problem: Drive belts do not turn | Cause: Drive belt tension too low | Correction: Adjust belt tension";
    expect(ilgisizUcuAt(a, "The motor and the belt turn: adjust the belt tension.")).toBeUndefined();
    // Paylaşılan kökler ("drive belt") satırın Neden/Çözüm hücresinde de varsa cümle belirtiden söz etmiyordur (2026-12-22).
    expect(ilgisizUcuAt(a, "Drive belt tension too low: adjust the belt tension.")).toBe("Cause: Drive belt tension too low | Correction: Adjust belt tension");
  });

  it("emniyet: etiketsiz hücredeki ve düz metindeki yasak hiç atılmaz (güvenlik incelemesi 2026-12-21)", () => {
    const c: ChunkRecord = { ...tablo, id: "s1", content: "Clear the jam by hand | Never reach inside while the belt is moving" };
    const a = "Clear the jam by hand | Never reach inside while the belt is moving";
    expect(ilgisizUcuAt(a, "Clear the jam by hand.")).toBeUndefined();
    expect(kontrol("Clear the jam by hand.", a, c).red).toBe(true);
    const kapak: ChunkRecord = { ...tablo, id: "k1", content: "Open the cover | Do not do this while the motor is running" };
    expect(kontrol("Open the cover.", "Open the cover | Do not do this while the motor is running", kapak).red).toBe(true);
    expect(ilgisizUcuAt("Do not open the cover; it is hot.", "Open the cover.")).toBeUndefined();
    expect(ilgisizUcuAt("Turn the knob. Never touch the hot nozzle heater. Tighten the screw.", "Turn the knob.")).toBeUndefined();
  });

  it("belirti hücresi etiketsizse ya da tek hücreyse alıntı aynen kalır", () => {
    expect(ilgisizUcuAt("Drive belts do not turn | Cause: worn rings | Correction: replace rings", "Replace rings.")).toBeUndefined();
    expect(ilgisizUcuAt("Cause: worn rings", "Replace rings.")).toBeUndefined();
  });
});

describe("içeren cümle: alıntı kılavuz cümlesinin parçasıysa cümlenin tamamıyla ölçülür (canlı kayıt v0.1.70)", () => {
  const kanca: ChunkRecord = {
    id: "k18",
    pageStart: 18,
    sectionTitle: "Adjusting the needle-to-hook relation",
    partTag: null,
    isRisk: false,
    content:
      "4) After making the adjustments mentioned in the above steps, align hook blade point 5 with the center of needle 4. Provide a clearance of 0.04 mm to 0.1 mm (DDL-8700AH-7 : 0.06 to 0.17mm) (reference value) between the needle and the hook, then securely tighten setscrews in the hook.",
  };
  const gergi: ChunkRecord = {
    id: "g26",
    pageStart: 26,
    sectionTitle: "Drive belt tension",
    partTag: null,
    isRisk: false,
    content:
      "14. To set drive belt tension, turn adjustment screws (J) equally on both assemblies. Turn the screws counterclockwise to increase tension or clockwise to decrease tension. Use a force gauge to pull the belt outward.",
  };
  const kontrol = (metin: string, alinti: string, c: ChunkRecord) => dayanakDenetle([{ metin, alinti, id: c.id }], [c], [c], true, true);
  const ah = "DDL-8700AH-7 : 0.06 to 0.17mm";

  it("alıntının değerini cümlenin bağlamıyla anlatan cümle geçer", () => {
    expect(kontrol("For the DDL-8700AH-7, the clearance between the needle and the hook is 0.06 to 0.17 mm (reference value).", ah, kanca).red).toBe(false);
  });

  it("değer içeren cümleden ödünç alınamaz; başka model kodu geçmez", () => {
    expect(kontrol("For the DDL-8700AH-7, the clearance between the needle and the hook is 0.04 to 0.1 mm.", ah, kanca).red).toBe(true);
    expect(kontrol("For the DDL-8700AS-7, the clearance between the needle and the hook is 0.06 to 0.17 mm.", ah, kanca).red).toBe(true);
  });

  it("içeren cümlenin öbür yan cümlesinden karşıt sözcük alınamaz", () => {
    const a = "counterclockwise to increase tension";
    expect(kontrol("Turn the adjustment screws clockwise to increase the tension.", a, gergi).red).toBe(true);
    expect(kontrol("Turn the adjustment screws counterclockwise to increase the tension.", a, gergi).red).toBe(false);
  });

  it("içeren cümlenin yasağı cümlede de olmalı", () => {
    const c: ChunkRecord = { ...gergi, id: "y1", content: "Do not remove the guard while adjusting the tension, check the belt tension with the gauge." };
    const a = "check the belt tension with the gauge";
    expect(kontrol("Remove the guard while adjusting the tension and check the belt with the gauge.", a, c).red).toBe(true);
  });

  it("alıntı iki cümlede geçiyorsa ödünç sözcük ikisinde de olmalı; çok uzun içeren cümle kullanılmaz", () => {
    const c: ChunkRecord = {
      ...gergi,
      id: "i2",
      content: "For the upper drive, check the belt tension with the gauge. For the lower conveyor, check the belt tension with the gauge.",
    };
    expect(kontrol("For the upper drive, check the belt tension with the force gauge.", "check the belt tension with the gauge", c).red).toBe(true);
    const uzun: ChunkRecord = { ...kanca, id: "u1", sectionTitle: "Hook", content: `${"Align the hook blade point with the center of the needle and keep the setscrews loose ".repeat(4)}(DDL-8700AH-7 : 0.06 to 0.17mm) between the needle and the hook.` };
    expect(kontrol("For the DDL-8700AH-7, the clearance between the needle and the hook is 0.06 to 0.17 mm.", ah, uzun).red).toBe(true);
  });

  it("güvenlik incelemesi 2026-12-21: başka yan cümlenin sözcükleri, karşıt çekimler ve iki modelli satır geçmez", () => {
    const koruyucu: ChunkRecord = { ...gergi, id: "k2", content: "Open the guard to inspect the blade, and run the motor only when the guard is closed." };
    expect(kontrol("Open the guard and run the motor to inspect the blade.", "run the motor only when the guard is closed", koruyucu).red).toBe(true);
    const sogutma: ChunkRecord = { ...gergi, id: "s2", content: "Add coolant while the engine is cold; check the level while the engine is warm." };
    expect(kontrol("Add coolant to the engine while the engine is warm.", "Add coolant while the engine is cold", sogutma).red).toBe(true);
    const sik: ChunkRecord = { ...gergi, id: "s3", content: "Loosening the nut lowers the tension or tightening it raises the tension of the spring." };
    expect(kontrol("Tightening the nut lowers the tension of the spring.", "Loosening the nut lowers the tension", sik).red).toBe(true);
    const iki: ChunkRecord = { ...kanca, id: "i3", content: "Clearance between needle and hook DDL-8700A 0.06 to 0.17mm DDL-8700B 0.08 to 0.20mm reference value." };
    expect(kontrol("For the DDL-8700B the clearance between the needle and the hook is 0.06 to 0.17 mm.", "0.06 to 0.17mm DDL", iki).red).toBe(true);
  });

  it("içeren ölçüm bağlaçta biter: öbür yan cümlenin sözcükleriyle yeni iddia kurulmaz", () => {
    const zincir: ChunkRecord = { ...gergi, id: "z1", content: "Lubricate the drive chain with grease after the motor has stopped completely." };
    const a = "Lubricate the drive chain with grease";
    expect(kontrol("Lubricate the drive chain with grease while the motor runs completely.", a, zincir).red).toBe(true);
  });

  it("güvenlik incelemesi 2026-12-21 (ikinci tur): sıra değişimi, emir kipindeki belirti hücresi, çekimli karşıt", () => {
    // Yeni yolda yan cümle "then"/";" ile biter: öbür adımın sözcükleri ödünç alınıp sıra ters çevrilemez. (Alıntıyla 0.6
    // örtüşen sıra değişimi eski yolda da geçer; bilinen sınır.)
    const sira: ChunkRecord = { ...gergi, id: "r1", content: "Stop the machine then open the cover and clean the filter." };
    expect(kontrol("Open the cover and clean the filter, then stop the motor and the machine.", "open the cover and clean the filter", sira).red).toBe(true);
    const sira2: ChunkRecord = { ...gergi, id: "r2", content: "Stop the machine; open the cover and clean the filter." };
    expect(kontrol("Open the cover and clean the filter, then stop the motor and the machine.", "open the cover and clean the filter", sira2).red).toBe(true);
    const ariza: ChunkRecord = { ...gergi, id: "f1", content: "Fault: Do not operate with this code | Correction: Call the service technician" };
    expect(ilgisizUcuAt("Fault: Do not operate with this code | Correction: Call the service technician", "Call the service technician.")).toBeUndefined();
    expect(kontrol("Call the service technician.", "Fault: Do not operate with this code | Correction: Call the service technician", ariza).red).toBe(true);
    const somun: ChunkRecord = { ...gergi, id: "n1", content: "Tightening the lock nut raises the spring tension." };
    expect(kontrol("Loosening the lock nut raises the spring tension.", "Tightening the lock nut raises the spring tension", somun).red).toBe(true);
    expect(kontrol("Opening the valve lets the pressure out.", "closing the valve lets the pressure out", { ...gergi, id: "v1", content: "Closing the valve lets the pressure out." }).red).toBe(true);
  });
});

describe("basılı tutma ve modele özel değer (anlamsal denetim v0.1.94, JUKI)", () => {
  it.each([
    ["Turn ON the power switch, then press switch 4.", "Pressing switch 4, turn ON the power switch.", true],
    ["Press switch 4.", "1) Pressing switch 4 B switch.", true],
    ["Hold switch 4 pressed and turn ON the power switch.", "Pressing switch 4, turn ON the power switch.", false],
    ["While pressing switch 4, turn ON the power.", "Pressing switch 4, turn ON the power switch.", false],
    ["Press the reset button.", "Reset the alarm by pressing the reset button.", false],
    ["Die Taste drücken und einschalten.", "Bei gedrückter Taste 4 den Netzschalter einschalten.", true],
    ["After pressing switch 4, turn ON the power.", "Pressing switch 4, turn ON the power switch.", true],
    ["Drücken Sie Taste 4 und schalten Sie ein.", "Halten Sie die Taste 4 gedrückt und schalten Sie ein.", true],
    ["Düğmeye basın, sonra gücü açın.", "Düğmeyi basılı tutarak gücü açın.", true],
    ["Düğmeyi basılı tutarken gücü açın.", "Düğmeyi basılı tutarak gücü açın.", false],
  ])("%s <- %s", (metin, alinti, kayip) => expect(basiliTutmaKayip(metin, alinti)).toBe(kayip));

  const kaynak = { id: "k", pageStart: 11, sectionTitle: "Greifer", partTag: null, isRisk: false, content: "Einen Abstand von 0,04 mm bis 0,1 mm (DDL-8700H, 8700L : 0.06 bis 0.17mm) (Bezugswert) einstellen." };
  const q = "Einen Abstand von 0,04 mm bis 0,1 mm";
  it("başka modelin değeri söylenmezse eksik; söylenirse ya da soru model adlandırırsa değil", () => {
    expect(modelIstisnasiEksik("Einen Abstand von 0,04 mm bis 0,1 mm einhalten.", q, kaynak, "Maschine lässt Stiche aus")).toBe(true);
    const tam = "Einen Abstand von 0,04 mm bis 0,1 mm (DDL-8700H, 8700L : 0.06 bis 0.17mm) (Bezugswert) einstellen.";
    expect(modelIstisnasiEksik("Einen Abstand von 0,04 mm bis 0,1 mm einhalten.", tam, kaynak, "Nadel bricht bei 3000 min-1, DDL-8700")).toBe(true);
    expect(modelIstisnasiEksik("0,04 mm bis 0,1 mm; bei H und L 0,06 bis 0,17 mm.", q, kaynak, "Maschine lässt Stiche aus")).toBe(false);
    expect(modelIstisnasiEksik("0,04 mm bis 0,1 mm.", q, kaynak, "Abstand bei der DDL-8700A?")).toBe(false);
  });
});

describe("yonEkle: alıntının ardındaki çevirme yönü düşmez (3M regülatörü)", () => {
  const c = { id: "k", pageStart: 32, sectionTitle: "Troubleshooting", partTag: null, isRisk: false, content: "Problem: belts slip | Correction: Adjust the regulator to increase the force against the top of the box. Turn air regulator counterclockwise.\nProblem: too high | Correction: Turn regulator clockwise." };
  const p = (metin: string, alinti: string) => [{ metin, alinti, id: "k" }];
  it("yön cümlesi kılavuzdan aynen eklenir, alıntı da uzar", () => {
    const [x] = yonEkle(p("Adjust the regulator to increase the force", "adjust the regulator to increase the force against the top of the box."), [c]);
    expect(x.metin).toBe("Adjust the regulator to increase the force. Turn air regulator counterclockwise.");
    expect(x.alinti).toContain("Turn air regulator counterclockwise.");
  });
  it("cevap yönü zaten söylüyorsa ya da yön başka satırdaysa eklenmez", () => {
    const soyleyen = p("Turn the regulator counterclockwise.", "Adjust the regulator to increase the force against the top of the box.");
    expect(yonEkle(soyleyen, [c])).toEqual(soyleyen);
    const son = p("Turn it.", "Turn air regulator counterclockwise.");
    expect(yonEkle(son, [c])[0].metin).toBe("Turn it.");
  });
});

describe("beklemeEkle: adımın ardındaki bekleme süresi düşmez (JUKI pedal sensörü)", () => {
  const ADIM = "Turn OFF the power switch, and turn ON the power switch again to return to the normal mode.";
  const c: ChunkRecord = { id: "k", pageStart: 46, sectionTitle: "9", partTag: null, isRisk: false, content: `3) ${ADIM} (caution) Be sure to re-turn oN the power switch when one or more seconds have passed after turning it oFF. (If the oN-oFF operation is carried out faster than the above, the setting may not change normally.)` };
  const calis = (metin: string, alinti: string, k = c) => beklemeEkle(dayanakDenetle([{ metin, alinti, id: "k" }], [k], [k], true, true, "en"));
  it.each([ADIM, "Turn OFF the power switch, and turn ON the power switch again"])("eklenir: %s", (q) => {
    const d = calis("Turn OFF the power switch, then turn it ON again.", q);
    const beklenen = "Turn OFF the power switch, then turn it ON again. Be sure to re-turn ON the power switch when one or more seconds have passed after turning it OFF.";
    expect(d.metin).toBe(beklenen);
    expect(d.parcalar[0].metin).toBe(beklenen);
  });
  it("uydurma cümle ve ters çevrilmiş yasak eklemeyle aklanmaz", () => {
    expect(calis("Replace the fuse and reset the pedal sensor, then turn it ON again.", ADIM).red).toBe(true);
    const y = { ...c, content: "Do not open the cover of the box. Be sure to wait 5 minutes after the power is turned off." };
    expect(calis("Open the cover of the box.", "Do not open the cover of the box.", y).red).toBe(true);
  });
  it("süre zaten söyleniyorsa ya da ardındaki cümle bekleme değilse dokunulmaz", () => {
    const d = dayanakDenetle([{ metin: ADIM, alinti: ADIM, id: "k" }], [c], [c], true, true, "en");
    const sureli = { ...d, metin: `${d.metin} Wait one second.` };
    expect(beklemeEkle(sureli)).toBe(sureli);
    const y = { ...c, content: "Remove the used oil from the compressor. Let the compressor run for 10 minutes." };
    expect(calis("Remove the used oil from the compressor.", "Remove the used oil from the compressor.", y).metin).toBe("Remove the used oil from the compressor.");
  });
});
