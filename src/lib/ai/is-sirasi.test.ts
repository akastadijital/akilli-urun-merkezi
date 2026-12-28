import { describe, expect, it } from "vitest";
import { birlestir, dayanakDenetle, type CevapParcasi } from "./dayanak";
import { eksikAdimlariEkle, fisCeker } from "./eksik-adim";
import { dogrulamaEkle, etiketleriKoru, kesmeyiOneAl, ortadanBaslayan, sayacNotu } from "./is-sirasi";
import type { ChunkRecord } from "./store";

const parca = (content: string, id = "c", sayfa = 54, sectionTitle = "Procedure"): ChunkRecord => ({ id, sectionTitle, pageStart: sayfa, partTag: null, isRisk: true, content });
type Soz = [string, string, ChunkRecord];
const kabul = (...x: Soz[]) => {
  const parcalar: CevapParcasi[] = x.map(([metin, alinti, c]) => ({ metin, alinti, id: c.id }));
  const kaynak = [...new Set(x.map(([, , c]) => c))];
  const d = dayanakDenetle(parcalar, kaynak, kaynak, true, true, "en", "", true);
  expect(d.red).toBe(false);
  expect(d.atilan).toEqual([]);
  return { parcalar, d };
};
const ayni = (c: ChunkRecord, ...x: string[]): Soz[] => x.map((y) => [y, y, c]);

/** JUKI s.49 ve s.54 (canlı v0.1.110: kapak fiş takılıyken açtırılıyordu). */
const KAPAK = parca("WARNING: remove the cover after turning off the power switch and a lapse of 5 minutes or more.", "k", 49, "Removing the rear cover");
const SIGORTA = parca(
  "Replacing the fuse\n1) Press the OFF button of the power switch to turn the power OFF.\n2) Check that the power switch is in the OFF state. Remove the power cord from the plug receptacle.\n3) Open the cover of the control box.\n4) Remove fuses 1 and 2 by holding their glass section. Be sure to remove the fuses after LED 3 has completely gone out.\n5) Use the fuse which has the specified fuse capacity.",
  "s",
);
const GUC: Soz = ["Press the OFF button of the power switch to turn the power OFF.", "Press the OFF button of the power switch to turn the power OFF.", SIGORTA];
const KAPAGI_AC: Soz = ["Remove the cover after a lapse of 5 minutes or more.", "remove the cover after turning off the power switch and a lapse of 5 minutes or more.", KAPAK];
const FIS: Soz = ["Remove the power cord from the plug receptacle.", "Remove the power cord from the plug receptacle.", SIGORTA];

describe("fişi çekme adımı kapaktan önce", () => {
  it("öne alınır, metni değişmez, öbür cümlelerin sırası korunur", () => {
    const { parcalar, d } = kabul(GUC, KAPAGI_AC, FIS, ...ayni(SIGORTA, "Open the cover of the control box."));
    const r = kesmeyiOneAl(parcalar, d, birlestir);
    expect(r.tasinan).toEqual([FIS[0]]);
    expect(r.d.metin).toBe(`${GUC[0]} ${FIS[0]} ${KAPAGI_AC[0]} Open the cover of the control box.`);
    expect(r.parcalar.map((x) => x.metin)).toEqual(r.d.parcalar.map((x) => x.metin));
  });
  it("numaralı cevap yeniden numaralanır", () => {
    const { parcalar, d } = kabul(...([GUC, KAPAGI_AC, FIS] as Soz[]).map(([m, a, c], i) => [`${i + 1}. ${m}`, a, c] as Soz));
    expect(kesmeyiOneAl(parcalar, d, birlestir).d.metin).toBe(`1. ${GUC[0]}\n2. ${FIS[0]}\n3. ${KAPAGI_AC[0]}`);
  });
  it("Ö1: gücü kapatma da kapağın ardında kalmışsa fişle birlikte, önünde taşınır", () => {
    const { parcalar, d } = kabul(KAPAGI_AC, GUC, FIS);
    expect(kesmeyiOneAl(parcalar, d, birlestir).d.metin).toBe([GUC, FIS, KAPAGI_AC].map((x) => x[0]).join(" "));
  });
  it("Ö2: baştan fiş çektiren cevapta sondaki fiş çekme yerinde kalır", () => {
    const once = parca("Safety: Unplug the machine before service.", "g", 5, "Safety");
    const { parcalar, d } = kabul(...ayni(once, "Unplug the machine before service."), KAPAGI_AC, FIS);
    expect(kesmeyiOneAl(parcalar, d, birlestir).tasinan).toEqual([]);
  });
  it("Ö4: kılavuzdan sonradan eklenen fiş adımı da öne alınır", () => {
    const c = parca("Belt\n1. Turn off the main switch.\n2. Unplug the machine from the socket.\n3. Open the cover of the drive.\n4. Loosen the motor bolts.\n5. Take out the worn belt.");
    const { parcalar, d } = kabul(KAPAGI_AC, ...ayni(c, "Turn off the main switch.", "Open the cover of the drive.", "Loosen the motor bolts.", "Take out the worn belt."));
    const a = eksikAdimlariEkle(parcalar, d, birlestir, "", "steps", [c]);
    expect(a.eklenen).toEqual(["Unplug the machine from the socket."]);
    const r = kesmeyiOneAl(a.parcalar, a.d, birlestir);
    expect(r.d.metin.startsWith(`Turn off the main switch. Unplug the machine from the socket. ${KAPAGI_AC[0]}`)).toBe(true);
  });
  it("doğru sıraya dokunulmaz", () => {
    const { parcalar, d } = kabul(GUC, FIS, KAPAGI_AC);
    const r = kesmeyiOneAl(parcalar, d, birlestir);
    expect([r.tasinan, r.duzeltilemeyen, r.d]).toEqual([[], [], d]);
  });
  it("kılavuz kapağı fişten önce açtırıyorsa sıra değişmez", () => {
    const c = parca("Service\n1. Open the outer cover of the cabinet.\n2. Unplug the machine from the socket inside.\n3. Open the inner cover of the cabinet.");
    const { parcalar, d } = kabul(...ayni(c, "Open the outer cover of the cabinet.", "Unplug the machine from the socket inside."));
    expect(kesmeyiOneAl(parcalar, d, birlestir).tasinan).toEqual([]);
  });
  it("yerine bağlı söz taşınmaz, sayfası söylenir", () => {
    const { parcalar, d } = kabul(GUC, KAPAGI_AC, ["Then remove the power cord from the plug receptacle.", FIS[1], SIGORTA]);
    const r = kesmeyiOneAl(parcalar, d, birlestir);
    expect(r.tasinan).toEqual([]);
    expect(r.duzeltilemeyen).toEqual([SIGORTA]);
  });
  it.each([
    ["Unplug the machine.", true],
    ["Disconnect the power cord.", true],
    ["Netzstecker ziehen.", true],
    ["Makinenin fişini prizden çekin.", true],
    ["Remove the panel cable from connector 2.", false],
    ["Unplug the sensor connector.", false],
    ["Plug in the machine.", false],
    ["Ziehen Sie den Netzstecker.", true],
    ["Disconnect the machine from the power supply.", true],
    ["Fişi prizden çıkarın.", true],
    ["Do not unplug the machine.", false],
    ["Unplug the machine. Never pull by the cord.", true],
    ["Ziehen Sie den Netzstecker, nicht am Kabel.", true],
    ["Ziehen Sie nicht den Netzstecker.", false],
  ])("fiş çekme sayılır mı: %s → %s", (x, beklenen) => expect(fisCeker(x)).toBe(beklenen));
  it("iki adım anlatan cevapta aradaki fiş çekme düşmüşse cevap eksik olduğunu söyler", () => {
    const { parcalar, d } = kabul(GUC, ...ayni(SIGORTA, "Use the fuse which has the specified fuse capacity."));
    expect(eksikAdimlariEkle(parcalar, d, birlestir, "", "info").yazilamayan).toEqual([SIGORTA]);
  });
});

describe("gösterge numarası düşmez", () => {
  it("LED 3", () => {
    const { d } = kabul(["Remove the fuses after the LED has completely gone out.", "Be sure to remove the fuses after LED 3 has completely gone out.", SIGORTA]);
    expect(etiketleriKoru(d).metin).toBe("Remove the fuses after the LED 3 has completely gone out.");
  });
  it("alıntı lambayı içermiyorsa bölümden alınır; bölümde birden çok lamba varsa dokunulmaz", () => {
    const metin = "Remove fuses 1 and 2 by holding their glass section, and only after the LED has gone out.";
    const alinti = "Remove fuses 1 and 2 by holding their glass section.";
    const yap = (c: ChunkRecord) => etiketleriKoru({ metin, red: false, atilan: [], dayanak: [c], parcalar: [{ metin, tutuldu: true, giris: false, kaynak: c, alinti }] }).metin;
    expect(yap(SIGORTA)).toContain("after the LED 3 has gone out");
    const guc = "Remove the fuses after the power LED has gone out.";
    expect(etiketleriKoru({ metin: guc, red: false, atilan: [], dayanak: [SIGORTA], parcalar: [{ metin: guc, tutuldu: true, giris: false, kaynak: SIGORTA, alinti }] }).metin).toBe(guc);
    const panel = "Wait until the LED on the operation panel has gone out.";
    expect(etiketleriKoru({ metin: panel, red: false, atilan: [], dayanak: [SIGORTA], parcalar: [{ metin: panel, tutuldu: true, giris: false, kaynak: SIGORTA, alinti }] }).metin).toBe(panel);
    expect(yap(parca(`${SIGORTA.content} LED 4 shows the head state.`))).toBe(metin);
  });
  it.each([
    ["iki ayrı numara", "Loosen the screw slowly by hand.", "Loosen screw 2 and screw 3 slowly by hand."],
    ["birim", "Set the switch voltage selector now.", "Set the switch 5 V voltage selector now."],
    ["tur sayısı", "Turn the screw two turns to the left.", "Turn the screw 2 turns to the left."],
    ["süre", "Hold the knob for three seconds.", "Hold the knob 3 seconds."],
    ["tanımlık", "Turn the knob a quarter turn.", "Turn the knob A quarter turn."],
    ["çoğul numara", "Loosen the screw slowly by hand.", "Loosen screw 2 and 3 slowly by hand."],
  ])("%s: dokunulmaz", (_ad, metin, alinti) => {
    const c = parca(alinti);
    const d = { metin, red: false, atilan: [], dayanak: [c], parcalar: [{ metin, tutuldu: true, giris: false, kaynak: c, alinti }] };
    expect(etiketleriKoru(d).metin).toBe(metin);
  });
});

describe("onarımdan sonraki doğrulama", () => {
  const EKSEN = "Loosen the three screws that connect the Z-axis assembly. Re-attach the Z-axis according to the assembly manual. Pay special attention to the correct alignment of both parts. ";
  const SONRA = ["Once the 3D printer is reassembled, move the nozzle close to the steel sheet without touching it.", "Then, carefully move the print head by hand and observe, whether the nozzle keeps the same distance."];
  const anlat = (c: ChunkRecord) => kabul(...ayni(c, "Loosen the three screws that connect the Z-axis assembly.", "Re-attach the Z-axis according to the assembly manual."));
  it("kılavuz metniyle, yerine eklenir", () => {
    const { parcalar, d } = anlat(parca(`${EKSEN}${SONRA.join(" ")} Slight deviations are allowed.`));
    const r = dogrulamaEkle(parcalar, d, birlestir);
    expect(r.eklenen).toEqual(SONRA);
    expect(r.d.metin.endsWith(SONRA.join(" "))).toBe(true);
  });
  it("işi anlatmayan cevaba, denetim söylemeyen cümleye ve yazılamayan metne dokunulmaz", () => {
    const c = parca(`${EKSEN}${SONRA.join(" ")}`);
    const baska = kabul(...ayni(c, "Loosen the three screws that connect the Z-axis assembly."));
    expect(dogrulamaEkle(baska.parcalar, baska.d, birlestir).eklenen).toEqual([]);
    for (const son of ["Once the 3D printer is reassembled, plug it in and observe the nozzle.", "Once the 3D printer is reassembled, enjoy your next print.", `${SONRA[0]} Then, observe the nozzle | Table 3.`]) {
      const { parcalar, d } = anlat(parca(EKSEN + son));
      expect(dogrulamaEkle(parcalar, d, birlestir).eklenen, son).toEqual([]);
    }
  });
});

describe("bakım sayacı", () => {
  const DEGIS = parca("1. Relieve all air pressure.\n2. Replace air/oil separator filter. Do not attempt to clean.", "d", 31, "Air/Oil Separator Filter");
  const AYIRICI = parca("The filter removes oil mist. Remember to reset maintenance timer when filter is replaced.", "a", 24, "11 Air/Oil Separator Filter");
  const HAVA = parca("Remember to reset maintenance timer when filter is replaced.", "h", 22, "3 Air Suction Filter (Air Intake)");
  it("değiştirilen parçanın bölümündeki söz döner", () => {
    const { d } = kabul(["Replace the air/oil separator filter.", "Replace air/oil separator filter.", DEGIS]);
    expect(sayacNotu(d, [HAVA, DEGIS, AYIRICI])).toEqual({ soz: "Remember to reset maintenance timer when filter is replaced.", kaynak: AYIRICI });
    expect(sayacNotu(d, [HAVA, DEGIS])).toBeNull();
  });
  it("sıfırlamayı zaten söyleyen ya da parça değiştirtmeyen cevapta yok", () => {
    const { d } = kabul(["Relieve all air pressure.", "Relieve all air pressure.", DEGIS]);
    expect(sayacNotu(d, [DEGIS, AYIRICI])).toBeNull();
    const iki = kabul(["Replace the air/oil separator filter.", "Replace air/oil separator filter.", DEGIS], ...ayni(AYIRICI, "Remember to reset maintenance timer when filter is replaced."));
    expect(sayacNotu(iki.d, [DEGIS, AYIRICI])).toBeNull();
  });
});

describe("sayfalara bölünmüş yordamın ortası", () => {
  const P1 = parca("6 First screen for resetting. Press the two arrow keys to select Level 3.", "p1", 16, "Resetting Alarms");
  const P2 = parca("Enter the password. 8 Press both arrows again. 9 CHANGE FILTER shows. 10 Using Enter change NO to YES.", "p2", 17, "Resetting Alarms (part 2)");
  const P3 = parca("Press Down Arrow. 12 Using Enter move over to NO and change it to YES. 13 Press Down Arrow once more.", "p3", 18, "Resetting Alarms (part 3)");
  const son = ayni(P3, "Using Enter move over to NO and change it to YES.");
  it("baştan bu bölüme kadarki parçalar döner", () => {
    expect(ortadanBaslayan(kabul(...son).d, [P1, P2, P3])).toEqual([P1, P2, P3]);
  });
  it("cevap başını da anlatıyorsa ya da bölümler numarayla sürmüyorsa boş", () => {
    expect(ortadanBaslayan(kabul(...ayni(P1, "Press the two arrow keys to select Level 3."), ...son).d, [P1, P2, P3])).toEqual([]);
    const ayri = parca("Error E7 means the belt is loose.", "p2", 17, "Resetting Alarms (part 2)");
    expect(ortadanBaslayan(kabul(...son).d, [P1, ayri, P3])).toEqual([]);
  });
});
