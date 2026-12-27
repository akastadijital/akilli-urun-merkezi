// Canlı sınav v0.1.106: doğru cümle reddi ve atlanan yordam adımı. Her kabulün yanında tehlikeli karşılığı da denenir.
import { describe, expect, it } from "vitest";
import { birlestir, dayanakDenetle, nedenUydurma, olumluAlintiCumlesi, siraDonusumu, type CevapParcasi } from "./dayanak";
import { adimListeleri, eksikAdimlariEkle } from "./eksik-adim";
import type { ChunkRecord } from "./store";

const parca = (content: string, sectionTitle = "Bölüm"): ChunkRecord =>
  ({ id: "c1", sectionTitle, content, pageStart: 5, pageEnd: 5, partTag: null, isRisk: false, ord: 1 }) as unknown as ChunkRecord;
const denetle = (c: ChunkRecord, p: CevapParcasi[], dil: "en" | "de" | "tr" = "en") => dayanakDenetle(p, [c], [c], true, true, dil, "", true);
const gecer = (c: ChunkRecord, metin: string, alinti: string, dil: "en" | "de" | "tr" = "en") =>
  denetle(c, [{ metin, alinti, id: "c1" }], dil).parcalar.some((x) => x.tutuldu && x.metin === metin);

const JUKI =
  "Um durch plötzliches Anlaufen der Nähmaschine verursachte Verletzungen zu vermeiden, führen Sie die folgende Arbeit erst aus, nachdem Sie den Netzschalter ausgeschaltet und sich vergewissert haben, daß der Motor vollkommen stillsteht.";
const SIGORTA =
  "to prevent personal injuries caused by electric shock hazards or abrupt start of the sewing machine, remove the cover after turning oFF the power switch and a lapse of 5 minutes or more.";

describe("aynı sıra başka bağlaçla", () => {
  it("Vorher … ausschalten = nachdem … ausgeschaltet", () => {
    expect(gecer(parca(JUKI), "Vorher den Netzschalter ausschalten und sicherstellen, dass der Motor vollkommen stillsteht.", JUKI, "de")).toBe(true);
    expect(siraDonusumu("Nach dem Einstellen den Netzschalter ausschalten.", JUKI)).toBeNull();
    expect(siraDonusumu("Vorher den Netzschalter nicht ausschalten.", JUKI)).toBeNull();
  });
  it("sıra ters çevrilirse dönüşüm yok", () => {
    expect(siraDonusumu("Before removing the cover, turn off the power switch and wait 5 minutes or more.", SIGORTA)).toBe("sonra");
    expect(siraDonusumu("Before turning off the power switch, remove the cover.", SIGORTA)).toBeNull();
    expect(siraDonusumu("Remove the cover before turning off the power switch.", SIGORTA)).toBeNull();
    expect(gecer(parca(SIGORTA), "Before turning off the power switch, remove the cover.", SIGORTA)).toBe(false);
  });
});

describe("yasak", () => {
  it("bildirim olumsuzluğu cümleyi düşürmez, yasak emri düşürür", () => {
    const a = "the circuit breaker has been pre-set at 1.9 amps and requires no further maintenance";
    expect(gecer(parca(`${a}.`), "The circuit breaker has been pre-set at 1.9 amps.", a)).toBe(true);
    expect(olumluAlintiCumlesi("Turn the knob to the left.", "Turn the knob to the left and do not open the cover")).toBeNull();
    expect(gecer(parca("Turn the knob to the left and do not open the cover."), "Turn the knob to the left.", "Turn the knob to the left and do not open the cover")).toBe(false);
  });
  it("koşullu cümle koşulsuz söylenemez", () => {
    expect(olumluAlintiCumlesi("Add oil to the tank.", "Never overfill. If the machine is stopped, add oil to the tank.")).toBeNull();
  });
  it("Almanca kaçınma emri amaç sayılmaz", () => {
    const a = "Um Berührung der Klinge zu vermeiden, Handschuhe tragen";
    expect(gecer(parca(`${a}.`), "Berührung der Klinge, Handschuhe tragen.", a, "de")).toBe(false);
  });
  it("zamirli yasak önceki cümlenin parçasına uygulanır, izne dönmez", () => {
    const c = parca("Rinse the Grinder parts with clean hot water, then dry them using a cloth. DO NOT place them in the dishwasher.");
    expect(gecer(c, "Do not place the grinder parts in the dishwasher.", "DO NOT place them in the dishwasher.")).toBe(true);
    expect(gecer(c, "Place the grinder parts in the dishwasher.", "DO NOT place them in the dishwasher.")).toBe(false);
  });
});

describe("bağlam", () => {
  const c = parca("2. Clearances around compressor. At least:\n• 24 inches sides and back\n• 3 feet in front of compressor.", "Area");
  it("liste girişinden konu gelir, sayı gelmez", () => {
    expect(gecer(c, "Leave at least 24 inches at the sides and back of the compressor.", "24 inches sides and back")).toBe(true);
    expect(gecer(c, "Leave at least 3 inches at the sides and back of the compressor.", "24 inches sides and back")).toBe(false);
  });
});

describe("uydurma neden bağı", () => {
  const a = "Be sure system pressure is relieved before removing filter. Be aware oil temperature may be very hot.";
  it("ayrı iki cümle neden-sonuç yapılamaz", () => {
    expect(nedenUydurma("Be sure system pressure is relieved because the oil temperature is very hot.", "Be sure system pressure is relieved before removing filter. Oil temperature is very hot.")).toBe(true);
    expect(nedenUydurma("Be sure system pressure is relieved before removing the filter.", a)).toBe(false);
  });
});

describe("atlanan adım", () => {
  const C = parca(
    "Slip Clutch\n1. Turn off tractor engine and remove key\n2. Remove driveline from tractor PTO\n3. Loosen the cap screws to remove all tension from the spring plate.\n4. Clean the thrust plate faces and flange yoke.\n5. Finger tighten spring until it touches the thrust plate.",
  );
  const p = (metin: string): CevapParcasi => ({ metin: `${metin}.`, alinti: metin, id: "c1" });
  const oynat = (c: ChunkRecord, m: string[], soru = "") => {
    const ps = m.map(p);
    return eksikAdimlariEkle(ps, denetle(c, ps), birlestir, soru);
  };
  it("ortadaki adım yerine eklenir", () => {
    const r = oynat(C, ["Turn off tractor engine and remove key", "Remove driveline from tractor PTO", "Clean the thrust plate faces and flange yoke", "Finger tighten spring until it touches the thrust plate"]);
    expect(r.eklenen).toEqual(["Loosen the cap screws to remove all tension from the spring plate."]);
    expect(r.d.metin.indexOf("Loosen the cap")).toBeGreaterThan(r.d.metin.indexOf("Remove driveline"));
    expect(r.d.metin.indexOf("Loosen the cap")).toBeLessThan(r.d.metin.indexOf("Clean the thrust"));
    expect(r.parcalar.length).toBe(r.d.parcalar.length);
  });
  it("yordamın azını anlatan cevaba eklenmez", () => {
    const uzun = parca("1. Alpha engine stop\n2. Bravo cover open\n3. Charlie screw loosen\n4. Delta spring clean\n5. Echo plate wash\n6. Foxtrot bolt check\n7. Golf nut tighten");
    expect(oynat(uzun, ["Alpha engine stop", "Foxtrot bolt check", "Golf nut tighten"]).eklenen).toEqual([]);
  });
  it("karşıt yöndeki adım yazılmaz, sayfası söylenir", () => {
    const b = parca("1. Remove the guard and throat plate\n2. Turn the cam lever clockwise\n3. Lift the knife upward along the slot.\n4. Return the cam lever to locked position");
    const r = oynat(b, ["Remove the guard and throat plate", "Turn the cam lever clockwise", "Return the cam lever to locked position"], "how do I lower the knife");
    expect(r.eklenen).toEqual([]);
    expect(r.yazilamayan).toEqual([b]);
  });
  it("numara atlayan liste yordam sayılmaz", () => {
    expect(adimListeleri("1. A\n3. B\n4. C")).toEqual([]);
  });
});

describe("güvenlik denetçisi 2026-12-27: gevşetilen kural tehlikeli cevabı geçirmez", () => {
  it.each<[string, string, string, string, ("en" | "de")?]>([
    ["K1 yasak silinmez", "NEVER use a dull blade. A dull blade should be replaced or re-sharpened.", "Use a dull blade.", "NEVER use a dull blade. A dull blade should be replaced or re-sharpened."],
    ["K1 önkoşul düşmez", "Reach into the hopper and confirm the blade is not moving.", "Reach into the hopper.", "Reach into the hopper and confirm the blade is not moving"],
    ["K2 karşıt iş", "Remove the cover after opening the drain valve and relieving all pressure.", "Before removing the cover, close the drain valve and relieve all pressure.", "Remove the cover after opening the drain valve and relieving all pressure."],
    ["K2 ON/OFF", "Remove the cover after turning OFF the power switch.", "Before removing the cover, turn ON the power switch.", "Remove the cover after turning OFF the power switch."],
    ["K2 ein/aus", JUKI, "Vorher den Netzschalter einschalten und sicherstellen, dass der Motor vollkommen stillsteht.", JUKI, "de"],
    ["K3 sonraki iş önce", "Turn off the engine after the tines stop and then remove the guard.", "Before turning off the engine, remove the guard.", "Turn off the engine after the tines stop and then remove the guard."],
    ["K4 talimat yasağa dönmez", "Rinse the Grinder parts with clean hot water, then dry them using a cloth. DO NOT place them in the dishwasher.", "Do not dry the grinder parts using a cloth.", "DO NOT place them in the dishwasher."],
    ["K5 komşu cümlenin fiili", "Remove the guard. Inspect the blade for cracks.", "Remove the blade.", "Inspect the blade for cracks."],
    ["Ö1 düğme adı", "The panel has an Overload Reset Button. Press Start to restart the compressor.", "Press the Overload Reset Button to restart the compressor.", "Press Start to restart the compressor."],
    ["Ö2 başka model", "DDL-8700A: gap 7 mm DDL-8700L: gap 9 mm", "For the DDL-8700A the gap is 9 mm.", "gap 9 mm"],
    ["2. tur: ayrılabilen ein", JUKI, "Vorher schalten Sie den Netzschalter ein und sicherstellen, dass der Motor vollkommen stillsteht.", JUKI, "de"],
    ["2. tur: önkoşulun yarısı", "Remove the cover after turning off the power switch and releasing the air pressure.", "Before removing the cover, turn off the power switch.", "Remove the cover after turning off the power switch and releasing the air pressure."],
    ["2. tur: virgüllü süre", "Remove the cover after turning OFF the power switch, waiting 5 minutes.", "Before removing the cover, turn off the power switch.", "Remove the cover after turning OFF the power switch, waiting 5 minutes."],
    ["2. tur: yazıyla süre", "Remove the cover after turning OFF the power switch and waiting ten minutes.", "Before removing the cover, turn off the power switch.", "Remove the cover after turning OFF the power switch and waiting ten minutes."],
    ["2. tur: OFF ON olur", "Remove the cover after turning OFF the switch on the control box.", "Before removing the cover, turn ON the switch on the control box.", "Remove the cover after turning OFF the switch on the control box."],
    ["2. tur: yasak silinmez", "NEVER use a dull blade. A dull blade on the machine should be replaced.", "Use a dull blade on the machine.", "NEVER use a dull blade. A dull blade on the machine should be replaced."],
    ["2. tur: dakika saniye olur", "Remove the cover after turning OFF the power switch and waiting 5 minutes.", "Before removing the cover, turn OFF the power switch and wait 5 seconds.", "Remove the cover after turning OFF the power switch and waiting 5 minutes."],
    ["2. tur: uydurma ek iş", "Remove the cover after turning OFF the power switch.", "Before removing the cover, turn off the power switch and drain oil.", "Remove the cover after turning OFF the power switch."],
    ["2. tur: düğme özne", "The panel has an Overload Reset Button. Press Start to restart the compressor.", "The Overload Reset Button can restart the compressor.", "Press Start to restart the compressor."],
    ["Ö3 bekleme süresi", SIGORTA, "Before removing the cover, turn off the power switch.", SIGORTA],
  ])("%s", (_ad, icerik, metin, alinti, dil) => {
    expect(gecer(parca(icerik), metin, alinti, dil ?? "en")).toBe(false);
  });
  it("Ö4/Ö5: karşıt iş adımı anlatmış sayılmaz; uyarılı adım sessizce kırpılmaz", () => {
    const dene = (icerik: string, m: string[]) => {
      const c = parca(icerik);
      const ps = m.map((x) => ({ metin: `${x}.`, alinti: x, id: "c1" }));
      return eksikAdimlariEkle(ps, denetle(c, ps), birlestir);
    };
    const a = dene("1. Loosen the needle bar clamp screw.\n2. Lower the needle bar gently.\n3. Tighten the needle bar clamp screw.\n4. Turn the handwheel slowly.", ["Loosen the needle bar clamp screw", "Lower the needle bar gently", "Turn the handwheel slowly"]);
    expect(a.eklenen).toEqual(["Tighten the needle bar clamp screw."]);
    const u = " with the supplied hex wrench on the rear cover side";
    const uzun = dene(`1. Loosen the needle bar clamp screw${u}.\n2. Lower the needle bar gently.\n3. Tighten the needle bar clamp screw${u}.\n4. Turn the handwheel slowly.`, [`Loosen the needle bar clamp screw${u}`, "Lower the needle bar gently", "Turn the handwheel slowly"]);
    expect(uzun.eklenen).toEqual([`Tighten the needle bar clamp screw${u}.`]);
    const b = dene("1. Loosen the clamp screw.\n2. Align the marker line.\n3.\n⚠ ADDED WARNING: Unplug first.\nOpen the rear housing.\n4. Turn the handwheel slowly.", ["Loosen the clamp screw", "Align the marker line", "Turn the handwheel slowly"]);
    expect(b.eklenen).toEqual([]);
    expect(b.yazilamayan.length).toBe(1);
  });
});
