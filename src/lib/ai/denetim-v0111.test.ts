import { describe, expect, it } from "vitest";
import { birlestir, type CevapParcasi, dayanakDenetle, karsitDegisim, siraDonusumu } from "./dayanak";
import { eksikAdimlariEkle } from "./eksik-adim";
import { onkosulKarsilaniyor, onkosulUyarisi } from "./kilavuz-uyarisi";
import type { ChunkRecord } from "./store";

const parca = (content: string, id: string, sayfa: number, sectionTitle: string): ChunkRecord => ({ id, sectionTitle, pageStart: sayfa, partTag: null, isRisk: true, content });
const denetle = (chunks: ChunkRecord[], cift: [string, string, string][], soru = "") => {
  const parcalar: CevapParcasi[] = cift.map(([metin, alinti, id]) => ({ metin, alinti, id }));
  return { parcalar, d: dayanakDenetle(parcalar, chunks, chunks, true, true, "en", soru, true) };
};

/** 3M 800r3 s.29–31: yordam sayfa sınırında bölünmüş, 4. adım dört cümle. */
const SUTUN_1 = parca(
  "Outer Column – Re-Positioning Refer to Figure 5-2\n1. With air on, raise and latch upper assembly in full raised position. Be sure electrical supply is disconnected.\n2. Place solid blocks 495 to 535 mm [19.5 to 21.0 in] high under front and back of upper assembly as shown in Figure 5-2A.",
  "a", 29, "Special Set-Up Procedure",
);
const SUTUN_2 = parca(
  "Special Set-Up Procedure (Continued) Figure 5-2 – Column Re-Positioning\n3. Actuate raising switch to release upper assembly latch. (Upper assembly will rest on blocks.) Turn off and disconnect air supply.\n4. Remove plastic plugs and M8 x 20 socket head capscrews from (A) and (B) in one side column (4 each). Slide side column up approximately 110 mm [4.25 in] and re-install capscrews in (B) and (C). DO NOT TIGHTEN SCREWS. Repeat procedure for other side column.\n5. Using carpenters square, line up column perpendicular to machine bed as shown in Figure 5-2B. Tighten capscrews and install plastic plugs. Repeat this procedure for both columns.\n6. Remove blocking, unlatch and lower upper assembly. THIS PAGE IS BLANK",
  "b", 30, "Special Set-Up Procedure (Continued)",
);
const DORDUNCU = "Slide side column up approximately 110 mm [4.25 in] and re-install capscrews in (B) and (C).";
const ILK: [string, string, string] = ["With air on, raise and latch the upper assembly in the full raised position.", "With air on, raise and latch upper assembly in full raised position.", "a"];

describe("adımın tamamını anlatıp tek cümlesini alıntılayan söz (canlı v0.1.111, 3M sütun)", () => {
  const SOZ = "4. Remove the plastic plugs and M8 x 20 socket head capscrews in one side column, slide the side column up approximately 110 mm [4.25 in], and re-install the capscrews. Do not tighten the screws. Repeat for the other side column.";
  it("cevap reddedilmez, yerine kılavuzun adımı yazılır", () => {
    const { d } = denetle([SUTUN_1, SUTUN_2], [ILK, [SOZ, DORDUNCU, "b"]]);
    expect(d.red).toBe(false);
    expect(d.metin).toContain("4. Remove plastic plugs and M8 x 20 socket head capscrews from (A) and (B)");
    expect(d.metin).toContain("DO NOT TIGHTEN SCREWS. Repeat procedure for other side column.");
  });
  it("adımda olmayan değer ya da önlem sessizce silinmez: cevap reddedilir", () => {
    for (const soz of [SOZ.replace("110 mm", "160 mm"), `${SOZ} Wait 5 minutes.`, `${SOZ} Disconnect the power cord first.`])
      expect(denetle([SUTUN_1, SUTUN_2], [ILK, [soz, DORDUNCU, "b"]]).d.red).toBe(true);
  });
  it("yasak listesinin maddesi adım diye yazılmaz (giriş önceki sayfada)", () => {
    const y = parca(SUTUN_1.content.replace("Outer Column – Re-Positioning Refer to Figure 5-2", "Never do the following:"), "a", 29, "Special Set-Up Procedure");
    expect(denetle([y, SUTUN_2], [["Clean the outer column with a dry cloth.", "Clean the outer column with a dry cloth.", "z"], [SOZ, DORDUNCU, "b"]]).d.metin).not.toContain("Remove plastic plugs");
  });
  it("yordamın başı bulunamazsa adım yazılmaz", () => {
    expect(denetle([SUTUN_2, SUTUN_1], [ILK, [SOZ, DORDUNCU, "b"]]).d.red).toBe(true);
  });
});

/** ABI 70176 s.5, s.9. */
const MIL = "Never attempt to remove objects from the rotary bar until the tractor has been shut down and the Tiller tines have completely stopped.";
const TEL = "Clean these out immediately to prevent damage to the tiller.";
const ABI = [
  parca(`Check for wire or string wrapped around the tines. ${TEL}`, "e", 5, "Safety"),
  parca(`Raise the tiller slowly. ${MIL} Set the brake.`, "f", 9, "Operating Instructions"),
];
describe("'X olmadan asla Y' cümlesinin olumlu aktarımı (canlı v0.1.111, ABI tel)", () => {
  it("'shut off' ile 'shut down' aynı iştir", () => {
    expect(siraDonusumu("Shut off the tractor and wait until the tines have completely stopped before removing anything from the rotary bar.", MIL)).toBe("asla");
    expect(siraDonusumu("Turn on the tractor and wait until the tines have completely stopped before removing anything from the rotary bar.", MIL)).toBeNull();
    expect(siraDonusumu("Before shutting off the tractor, remove anything from the rotary bar.", MIL)).toBeNull();
  });
  it("'stop the tractor' kılavuz cümlesiyle değişir, cevap reddedilmez", () => {
    const { d } = denetle(ABI, [
      ["Stop the tractor and wait until the tines have completely stopped before removing anything from the rotary bar.", MIL, "f"],
      ["Clean out the wire immediately to prevent damage to the tiller.", TEL, "e"],
    ]);
    expect(d.red).toBe(false);
    expect(d.metin).toContain(MIL);
  });
  it("kılavuzda olmayan bekleme süresi yine reddettirir", () => {
    const { d } = denetle(ABI, [
      ["Stop the tractor and wait 5 minutes before removing anything from the rotary bar.", MIL, "f"],
      ["Clean out the wire immediately to prevent damage to the tiller.", TEL, "e"],
    ]);
    expect(d.red).toBe(true);
  });
});

/** JUKI DDL-8700 EN s.54. */
const SIGORTA = parca(
  'Fuse replacement\n1) Check that the sewing machine is at rest. Press the OFF button of the power switch to turn the power OFF.\n2) Check that the power switch is in the OFF state. Remove the power cord from the plug receptacle.\n3) Open the cover referring to "#-13. removing the rear cover" p.46. 3\n4) Remove fuses 1 and 2 by holding their glass section.\n5) Use the fuse which has the specified fuse capacity.',
  "s", 54, "1. replacing the fuse",
);
const KAPAK = parca("Remove the cover after turning off the power switch and a lapse of 5 minutes or more.", "k", 49, "13. removing the rear cover");
describe("anlatılan adımın düşen fiş cümlesi (canlı v0.1.111, JUKI sigorta)", () => {
  const calis = (cift: [string, string, string][]) => {
    const { parcalar, d } = denetle([KAPAK, SIGORTA], cift);
    expect(d.red).toBe(false);
    return eksikAdimlariEkle(parcalar, d, birlestir, "", "steps", [KAPAK, SIGORTA]);
  };
  const BEKLE: [string, string, string] = ["Before removing the cover, turn the power switch off and wait 5 minutes or more.", KAPAK.content, "k"];
  const KAPAT: [string, string, string] = ["Press the OFF button of the power switch to turn the power OFF.", "Press the OFF button of the power switch to turn the power OFF.", "s"];
  const BAK: [string, string, string] = ["Check that the power switch is in the OFF state.", "Check that the power switch is in the OFF state.", "s"];
  const SOK: [string, string, string] = ["Remove fuses 1 and 2 by holding their glass section.", "Remove fuses 1 and 2 by holding their glass section.", "s"];
  it("fişi çektiren cümle kendi adımının ardına eklenir, kapağı açma adımı için sayfa söylenir", () => {
    const r = calis([BEKLE, KAPAT, BAK, SOK]);
    expect(r.d.metin).toMatch(/OFF state\.\s+Remove the power cord from the plug receptacle\.\s+Remove fuses/);
    expect(r.yazilamayan.map((c) => c.id)).toEqual(["s"]);
  });
  it("fiş zaten çektirildiyse ikinci kez yazılmaz", () => {
    const r = calis([BEKLE, KAPAT, ["Remove the power cord from the plug receptacle.", "Remove the power cord from the plug receptacle.", "s"], SOK]);
    expect(r.d.metin.match(/power cord/g)).toHaveLength(1);
  });
  it("cevap o adımda bitiyorsa cümle tek başına eklenmez, sonun eksik olduğu söylenir", () => {
    const r = calis([KAPAT, BAK]);
    expect(r.eklenen).toEqual([]);
    expect(r.yazilamayan.map((c) => c.id)).toEqual(["s"]);
  });
});

describe("başka işe bağlı uyarı bakım önlemini karşılamaz (canlı v0.1.111, EMAX düşük basınç)", () => {
  const PANO = "⚠ ADDED WARNING: Electrical checks must be done by a qualified electrician; disconnect, lock out and tag out the power before opening the electrical panel.";
  const isler = ["Disassemble and clean suction valve.", "Adjust belt tension.", "Electrical checks must be done by a qualified electrician; disconnect, lock out and tag out the power before opening the electrical panel."];
  it("uyarının kendi cümlesi iş sayılmaz", () => {
    expect(onkosulKarsilaniyor(PANO, isler)).toBe(false);
    // Adımın alıntısı tablo hücresindeki uyarıyı da taşıyor.
    const hucre = `Resolution 5: Disassemble and clean solenoid valve. Replace if needed.\n${PANO}\nCheck for proper voltage`;
    expect(onkosulKarsilaniyor(PANO, ["Disassemble and clean solenoid valve."], { metinler: [hucre] })).toBe(false);
    expect(onkosulKarsilaniyor(PANO, ["Remove the electrical panel and replace the relay."])).toBe(true);
  });
  it("vana söktüren cevapta basıncı boşaltmayı da söyleyen genel uyarı seçilir", () => {
    const genel = parca("Disconnect, tag and lock out power source then release all pressure from the system before attempting to install, service, relocate or perform ANY maintenance.", "g", 28, "Safety Steps");
    const temiz = parca("⚠ ADDED WARNING: Shut the compressor off and relieve system pressure first when cleaning parts.", "t", 23, "Exhaust Probe");
    const tablo = parca("Problem: Air pressure is too low | Possible cause: Suction valve not opening | Resolution: Disassemble and clean suction valve.", "p", 33, "Troubleshooting Chart");
    expect(onkosulUyarisi([tablo], [temiz, genel, tablo], ["Disassemble and clean suction valve."])?.sayfa).toBe(28);
  });
});

/** Güvenlik denetçisinin bulguları (2026-12-29). */
describe("yeni kuralların açıkları", () => {
  it("K1: kapatılan şey başka parça olamaz", () => {
    const yan = "and wait until the tiller tines have completely stopped before removing anything from the rotary bar.";
    expect(siraDonusumu(`Make sure the tractor PTO is off ${yan}`, MIL)).toBeNull();
    expect(siraDonusumu(`Turn the tractor PTO off ${yan}`, MIL)).toBeNull();
    expect(siraDonusumu(`Turn off the tractor ${yan}`, MIL)).toBe("asla");
  });
  const SIKISMA = parca("Clearing a jam:\n1) Press the stop button on the front panel.\n2) Unplug the machine. Open the cover and clear the jam.\n3) Close the cover and tighten the knob.\n4) Start the feeder again.", "j", 12, "Clearing a jam");
  const calis = (c: ChunkRecord, sozler: string[]) => {
    const { parcalar, d } = denetle([c], sozler.map((x) => [x, x, c.id]));
    expect(d.red).toBe(false);
    return eksikAdimlariEkle(parcalar, d, birlestir, "", "steps", [c]);
  };
  it("K2: fiş cümlesi aynı adımın kapağı açtıran cümlesinden önce yazılır", () => {
    const ILKI = "Press the stop button on the front panel.";
    const AC = "Open the cover and clear the jam.";
    expect(calis(SIKISMA, [ILKI, AC, "Close the cover and tighten the knob."]).d.metin).toMatch(/Unplug the machine\.\s+Open the cover/);
    expect(calis(SIKISMA, [ILKI, AC]).d.metin).toMatch(/Unplug the machine\.\s+Open the cover/);
  });
  it("Ö3: yasak listesinin maddesi talimat olarak eklenmez", () => {
    const y = parca("Never do the following:\n1) Pull the power cord to disconnect the plug. Bend the cable sharply.\n2) Cover the air vents of the motor.\n3) Wash the housing with water.", "y", 3, "Handling");
    const { parcalar, d } = denetle([y], [["Do not bend the cable sharply.", "Bend the cable sharply.", "y"], ["Do not cover the air vents of the motor.", "Cover the air vents of the motor.", "y"]]);
    const s = { ...d, red: false, parcalar: d.parcalar.map((x, i) => ({ ...x, tutuldu: true, kaynak: y, alinti: parcalar[i].alinti })) };
    expect(eksikAdimlariEkle(parcalar, s, birlestir, "", "steps", [y]).eklenen).toEqual([]);
  });
  const SOZ = "4. Remove the plastic plugs and M8 x 20 socket head capscrews in one side column, slide the side column up approximately 110 mm [4.25 in], and re-install the capscrews. Do not tighten the screws. Repeat for the other side column.";
  it("Ö4: araya giren koşul satırı görülür", () => {
    for (const kosul of ["If the column is the short version:\n4. ", "For model 800rks only\n4. "]) {
      const y = parca(SUTUN_2.content.replace("\n4. ", `\n${kosul}`), "b", 30, SUTUN_2.sectionTitle);
      expect(denetle([SUTUN_1, y], [ILK, [SOZ, DORDUNCU, "b"]]).d.red).toBe(true);
    }
  });
  it("Ö5: yönü ters anlatılan adımın yerine kılavuz adımı konmaz", () => {
    expect(denetle([SUTUN_1, SUTUN_2], [ILK, [SOZ.replace("column up", "column down"), DORDUNCU, "b"]]).d.red).toBe(true);
  });
  it("Ö5: kısa cümlede de yön değişemez", () => {
    const { d } = denetle([SUTUN_1, SUTUN_2], [ILK, ["Slide the side column down approximately 110 mm [4.25 in] and re-install the capscrews in (B) and (C).", DORDUNCU, "b"]]);
    expect(d.metin ?? "").not.toMatch(/column down/);
  });
  it("Ö6: LLM'in kılavuzda olmayan önlemi sessizce silinmez", () => {
    for (const soz of ["Set the parking brake before removing objects from the rotary bar.", "Set the parking brake, stop the tractor and wait until the tines have completely stopped before removing anything from the rotary bar."])
      expect(denetle(ABI, [[soz, MIL, "f"], ["Clean out the wire immediately to prevent damage to the tiller.", TEL, "e"]]).d.red).toBe(true);
  });
  it("K8: 'Check valve clearance' basınçlı parça işi değildir", () => {
    const genel = parca("Disconnect, tag and lock out power source then release all pressure from the system before attempting to perform ANY maintenance.", "g", 28, "Safety Steps");
    const motor = parca("Turn off the engine and remove the key before adjusting valves. Check valve clearance and adjust the valves.", "m", 12, "Valves");
    expect(onkosulUyarisi([motor], [genel, motor], ["Check valve clearance and adjust the valves."])?.sayfa).toBe(12);
  });
  it("ikinci tur: traktörün başka parçasını kapatmak traktörü kapatmak değildir", () => {
    const yan = "and wait until the tiller tines have completely stopped before removing anything from the rotary bar.";
    for (const ne of ["Turn off the tractor's PTO", "Turn off the tractor-mounted PTO", "Turn off the PTO of the tractor", "Make sure the PTO of the tractor is turned off"])
      expect(siraDonusumu(`${ne} ${yan}`, MIL)).toBeNull();
  });
  it("ikinci tur: vana sökmenin ardından gelen 'for' basınç uyarısını düşürmez", () => {
    const genel = parca("Disconnect, tag and lock out power source then release all pressure from the system before attempting to perform ANY maintenance.", "g", 28, "Safety Steps");
    const vana = parca("Turn off the power before servicing. Remove the check valve for cleaning.", "m", 12, "Valves");
    for (const is of ["Remove the check valve for cleaning.", "Remove the safety valve for inspection.", "Check valve: remove and clean it."]) expect(onkosulUyarisi([vana], [genel, vana], [is])?.sayfa).toBe(28);
  });
  it("ikinci tur: yön yalnız hareket fiilinde karşıttır", () => {
    expect(karsitDegisim("Slide the column down.", "Slide side column up.")).toBe(true);
    expect(karsitDegisim("Shut down the power and check the belt before starting.", "Before start-up, turn off the power and check the belt.")).toBe(false);
    expect(karsitDegisim("Let the motor cool down for 30 minutes.", "Allow up to 30 minutes for the motor to cool.")).toBe(false);
    expect(karsitDegisim("Kolu yukarı kaldırın.", "Aşağıdaki adımda kolu kaldırın.")).toBe(false);
  });
  it.each([
    ["Push the lever down to release the blade.", "Push the lever up to release the blade."],
    ["Slide the side column back down.", "Slide the side column back up."],
    ["Install the blade with the teeth down.", "Install the blade with the teeth up."],
    ["Flip the lever down.", "Flip the lever up."],
  ])("üçüncü tur: ters yön yakalanır: %s", (m, a) => expect(karsitDegisim(m, a)).toBe(true));
});
