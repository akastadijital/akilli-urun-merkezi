import { describe, expect, it } from "vitest";
import { birlestir, type CevapParcasi, dayanakDenetle } from "./dayanak";
import { eksikAdimlariEkle } from "./eksik-adim";
import type { ChunkRecord } from "./store";

const parca = (content: string, id = "c", sayfa = 21, sectionTitle = "Latching Knob"): ChunkRecord => ({ id, sectionTitle, pageStart: sayfa, partTag: null, isRisk: true, content });
const calis = (c: ChunkRecord, cift: [string, string][], tur: "steps" | "checks" | "info" = "steps", soru = "", hepsi: ChunkRecord[] = [c]) => {
  const parcalar: CevapParcasi[] = cift.map(([metin, alinti]) => ({ metin, alinti, id: c.id }));
  const d = dayanakDenetle(parcalar, [c], [c], true, true, "en", soru, true);
  expect(d.red).toBe(false);
  return eksikAdimlariEkle(parcalar, d, birlestir, soru, tur, hepsi);
};

/** 3M 800r3 s.21 (canlı v0.1.110: cevap ikinci adımda bitti). */
const KILIT = parca(
  'The mechanical latch is provided to hold the upper frame at the fully raised position. To raise and latch the upper frame:\n1. Push and hold the upper frame raising switch "A".\n2. Push and hold latching knob "B"\n3. Release switch "A"\n4. Release knob "B"\n5. Shut off air supply To release and lower the upper frame:\n1. Turn on air supply\n2. Push and release switch "A"',
);
const IKI: [string, string][] = [
  ['Push and hold the upper frame raising switch "A".', 'Push and hold the upper frame raising switch "A".'],
  ['While holding switch "A", push and hold latching knob "B".', 'Push and hold latching knob "B"'],
];

describe("yarıda biten yordam (canlı v0.1.110)", () => {
  it("kalan adımlar kılavuz metni ve sırasıyla eklenir; sonraki başlık karışmaz", () => {
    const r = calis(KILIT, IKI);
    expect(r.eklenen).toEqual(['Release switch "A".', 'Release knob "B".', "Shut off air supply."]);
    expect(r.d.metin).toMatch(/knob "B"\.\s+Release switch "A"\.\s+Release knob "B"\.\s+Shut off air supply\./);
    expect(r.yazilamayan).toEqual([]);
  });
  it("aynı sözcüğü başka işte kullanan cümle adımı anlatmış sayılmaz", () => {
    const c = parca(`${KILIT.content}\nThe E-Stop switch must not be used for raising the upper head assembly.`);
    const r = calis(c, [["No. The E-Stop switch must not be used for raising the upper head assembly.", "The E-Stop switch must not be used for raising the upper head assembly."], ...IKI]);
    expect(r.eklenen).toContain('Release switch "A".');
  });
  it("bilgi ve kontrol listesi cevabında yordam tamamlanmaz", () => {
    expect(calis(KILIT, IKI, "info").eklenen).toEqual([]);
    expect(calis(KILIT, IKI, "checks").eklenen).toEqual([]);
  });
  it("ortadan başlayan cevap tamamlanmaz", () => {
    const c = parca("Steps:\n1. Clean the outer housing\n2. Wipe the lower rail\n3. Open the front guard\n4. Lift the blade cover\n5. Mount the new filter\n6. Close the front guard");
    expect(calis(c, [["Open the front guard.", "Open the front guard"], ["Lift the blade cover.", "Lift the blade cover"]]).eklenen).toEqual([]);
  });
  it("amaca göre seçenek adımları eklenmez, not da çıkmaz (JUKI itme zamanı)", () => {
    const c = parca("Adjusting:\n1. Tilt the machine head and insert a screwdriver.\n2. Loosen screws 2 and 3, move the cam and tighten the screws.\n3. To advance the feed timing, move the cam in direction A.\n4. To delay the feed timing, move the cam in direction B.");
    const r = calis(c, [
      ["Tilt the machine head and insert a screwdriver.", "Tilt the machine head and insert a screwdriver."],
      ["Loosen screws 2 and 3, move the cam and tighten the screws.", "Loosen screws 2 and 3, move the cam and tighten the screws."],
    ]);
    expect(r.eklenen).toEqual([]);
    expect(r.yazilamayan).toEqual([]);
  });
  it.each([
    ["koşula bağlı adım", "3. If the belt slips, loosen the idler pulley.\n4. Close the rear panel"],
    ["uyarı taşıyan adım", "3. Lift the drive assembly off the pivots. ⚠ WARNING Each assembly weighs 20 kg.\n4. Close the rear panel"],
    ["çok adım", "3. Remove the drive belt\n4. Clean the idler pulley\n5. Mount the spare belt\n6. Close the rear panel"],
  ])("%s: hiçbiri eklenmez, cevap sonunun eksik olduğunu söyler", (_ad, son) => {
    const c = parca(`Belt change:\n1. Open the rear panel\n2. Push the tension lever fully\n${son}`);
    const r = calis(c, [
      ["Open the rear panel.", "Open the rear panel"],
      ["Push the tension lever fully.", "Push the tension lever fully"],
    ]);
    expect(r.eklenen).toEqual([]);
    expect(r.yazilamayan).toEqual([c]);
    expect(r.yalnizSon).toBe(true);
  });
  it("ters yönü soran cevaba adım eklenmez", () => {
    const c = parca("To raise or lower the knife:\n1. Rotate the cam lever clockwise\n2. Lean the knife outward\n3. Lift the knife upward along the slot");
    const r = calis(c, [["Rotate the cam lever clockwise.", "Rotate the cam lever clockwise"], ["Lean the knife outward.", "Lean the knife outward"]], "steps", "how do i lower the knife down");
    expect(r.eklenen).toEqual([]);
    expect(r.yazilamayan).toEqual([c]);
  });
  it("sökerken geçen sözcükler sıkma adımını anlatmış saydırmaz; şekil atfı eklenmez (RIDGID bıçak)", () => {
    const c = parca(
      "To change the blade:\n1. Place the open end wrench on the arbor shaft and the closed end wrench on the nut.\n2. Hold the arbor shaft, then loosen and remove the nut.\n3. Place the new blade on the arbor shaft with teeth facing the front. Place the outer washer with the large side against the blade, then secure with the nut. See Figure 8.\n4. Tighten the nut with the wrenches. See Figure 9.",
    );
    const r = calis(c, [
      ["Place the open end wrench on the arbor shaft and the closed end wrench on the nut.", "Place the open end wrench on the arbor shaft and the closed end wrench on the nut."],
      ["Hold the arbor shaft, then loosen and remove the nut.", "Hold the arbor shaft, then loosen and remove the nut."],
      ["Place the new blade on the arbor shaft with teeth facing the front.", "Place the new blade on the arbor shaft with teeth facing the front."],
    ]);
    expect(r.eklenen).toEqual(["Place the outer washer with the large side against the blade, then secure with the nut.", "Tighten the nut with the wrenches."]);
    expect(r.yazilamayan).toEqual([]);
  });
  // Güvenlik denetçisi 2026-12-29.
  const ayni = (...x: string[]) => x.map((y) => [y, y] as [string, string]);
  it("K1: koruyucuyu takma adımı atlanıp fiş taktırılmaz", () => {
    const c = parca("Blade change:\n1. Unplug the machine.\n2. Remove the blade guard.\n3. Replace the blade with a new one.\n4. Install the blade guard.\n5. Plug in the machine.");
    const r = calis(c, ayni("Unplug the machine.", "Remove the blade guard.", "Replace the blade with a new one."));
    expect(r.eklenen).toEqual(["Install the blade guard.", "Plug in the machine."]);
    const b = calis(c, [...ayni("Unplug the machine.", "Remove the blade guard.", "Replace the blade with a new one.")], "steps");
    expect(b.eklenen.indexOf("Install the blade guard.")).toBeLessThan(b.eklenen.indexOf("Plug in the machine."));
  });
  it("K2: aynı parçadaki başka yordamın sonu eklenmez; eşitlikte hiçbiri", () => {
    const c = parca("Cleaning:\n1. Turn off the power switch.\n2. Open the side cover.\n3. Remove the lint from the hook.\nOiling:\n1. Turn off the power switch.\n2. Open the side cover.\n3. Pour oil into the reservoir.");
    expect(calis(c, ayni("Turn off the power switch.", "Open the side cover.", "Remove the lint from the hook.")).eklenen).toEqual([]);
    expect(calis(c, ayni("Turn off the power switch.", "Open the side cover.")).eklenen).toEqual([]);
  });
  it("K2 eşitlik: iki yordam da aynı ölçüde anlatılmışsa ikisinin de sonu eklenmez", () => {
    const c = parca("Cleaning:\n1. Turn off the power switch.\n2. Open the side cover.\n3. Remove the lint from the hook.\n4. Mount the filter.\nOiling:\n1. Turn off the power switch.\n2. Open the side cover.\n3. Pour oil into the reservoir.\n4. Check the oil gauge.");
    expect(calis(c, ayni("Turn off the power switch.", "Open the side cover.", "Remove the lint from the hook.", "Pour oil into the reservoir.")).eklenen).toEqual([]);
  });
  const UC = "Belt change:\n1. Unplug the machine.\n2. Open the rear panel.\n3. Mount the spare belt.\n";
  it.each([
    ["K3 amaçla başlayan son adım", "4. To finish, install the blade guard.\n5. Plug in the machine."],
    ["Ö3 son adıma yapışan önlem", "4. Shut off the air supply. Model 800a only: set the pressure to 90 psi."],
    ["Ö3 noktasız başlık", "4. Shut off the air supply Lowering the upper frame"],
  ])("%s: eklenmez, not çıkar", (_ad, son) => {
    const c = parca(UC + son);
    const r = calis(c, ayni("Unplug the machine.", "Open the rear panel.", "Mount the spare belt."));
    expect(r.eklenen).toEqual([]);
    expect(r.yazilamayan).toEqual([c]);
  });
  it.each(["If the spring is compressed, release it first.", "⚠ WARNING The spring is under tension.", "Refer to the lockout procedure first if needed | Table 2."])("Ö2: anlatılan adımın düşen koşulu/uyarısı sessizce geçilmez: %s", (x) => {
    const c = parca(`Spring:\n1. Unplug the machine.\n2. Loosen the lower screw. ${x}\n3. Take out the spring.\n4. Mount the spare spring.`);
    const r = calis(c, ayni("Unplug the machine.", "Loosen the lower screw."));
    expect(r.eklenen).toEqual([]);
    expect(r.yazilamayan).toEqual([c]);
  });
  it("Ö1: enerji kesme adımını atlayan kısa cevap tamamlanıp tam gösterilmez", () => {
    const c = parca("Filter:\n1. Disconnect the power.\n2. Open the rear panel.\n3. Mount the spare filter.\n4. Close the rear panel firmly.");
    expect(calis(c, ayni("Open the rear panel.", "Mount the spare filter.")).eklenen).toEqual([]);
  });
  it.each([
    ["seçenek listesi", "Choose one of the stitches:\n1. Press the straight stitch key.\n2. Press the zigzag stitch key.\n3. Hold the buttonhole key."],
    ["yasak listesi", "Never do the following:\n1. Press the straight stitch key.\n2. Press the zigzag stitch key.\n3. Hold the buttonhole key."],
  ])("Ö4: %s tamamlanmaz", (_ad, icerik) => {
    const c = parca(icerik);
    const parcalar: CevapParcasi[] = ["Press the straight stitch key.", "Press the zigzag stitch key."].map((metin) => ({ metin, alinti: metin, id: c.id }));
    const d = dayanakDenetle(parcalar, [c], [c], true, true, "en", "", true);
    expect(eksikAdimlariEkle(parcalar, d, birlestir, "", "steps", [c]).eklenen).toEqual([]);
  });
  it("K4: elektriği kesen cümle havayı kesen adımı anlatmış sayılmaz", () => {
    const c = parca("Belt:\n1. Shut off the electrical supply.\n2. Open the rear panel.\n3. Take out the belt.\n4. Shut off the air supply.");
    expect(calis(c, ayni("Shut off the electrical supply.", "Open the rear panel.", "Take out the belt.")).eklenen).toEqual(["Shut off the air supply."]);
  });
  it("K5: başka numaralı vidanın adımı anlatılmış sayılmaz", () => {
    const c = parca("Hook:\n1. Loosen screw 1.\n2. Move the feeding cam.\n3. Tighten screw 1.\n4. Loosen screw 2.\n5. Adjust the hook.\n6. Tighten screw 2.");
    expect(calis(c, ayni("Loosen screw 1.", "Move the feeding cam.", "Tighten screw 1.")).eklenen).toEqual(["Loosen screw 2.", "Adjust the hook.", "Tighten screw 2."]);
  });
  it.each([
    ["olumsuz cümle adımı kapatmaz", "4. Start the main motor.", ["Do not start the main motor until the panel is mounted."], ["Start the main motor."]],
  ])("K5 ek: %s", (_ad, son, ek, beklenen) => {
    const c = parca(`${ek[0]}\n${UC}${son}`);
    const r = calis(c, ayni("Unplug the machine.", "Open the rear panel.", "Mount the spare belt.", ...ek));
    expect([r.eklenen, r.yazilamayan.length]).not.toEqual([[], 0]);
    if (r.eklenen.length > 0) expect(r.eklenen).toEqual(beklenen);
  });
  it.each([
    ["Ö5 son adımın ikinci işi", "4. Shut off the air supply. Refit the guard and plug in the machine."],
    ["Ö6 bitirme sözü", "4. To finish, install the blade guard.\n5. To restart, plug in the machine."],
    ["ATIF ardındaki koşul", "4. Mount the outer cover. See page 5 before you remove the guard.\n5. Plug in the machine."],
  ])("%s sessizce atılmaz", (_ad, son) => {
    const c = parca(UC + son);
    const r = calis(c, ayni("Unplug the machine.", "Open the rear panel.", "Mount the spare belt."));
    expect(r.yazilamayan.length + r.eklenen.filter((x) => /See page 5 before/.test(x)).length).toBeGreaterThan(0);
  });
  it("K6: baştaki önlem, makineyi yeniden çalıştırdıktan sonraki kapatma adımını anlatmış sayılmaz", () => {
    const c = parca("Turn off the power before you begin.\n1. Turn off the power switch.\n2. Open the side cover.\n3. Oil the hook lightly.\n4. Switch on the machine and listen for noise.\n5. Turn off the power.");
    const r = calis(c, ayni("Turn off the power before you begin.", "Turn off the power switch.", "Open the side cover.", "Oil the hook lightly."));
    // Ya ikisi birden sırayla yazılır ya da hiçbiri yazılmaz ve not çıkar.
    if (r.eklenen.length > 0) expect(r.eklenen).toEqual(["Switch on the machine and listen for noise.", "Turn off the power."]);
    else expect(r.yazilamayan).toEqual([c]);
  });
  it("son adımın emir fiili tanınmayan ikinci cümlesi ve sıkma taşıyan amaç adımları sessizce atılmaz", () => {
    for (const son of ["4. Shut off the air supply. Return the safety lever to lock.", "4. To secure the blade, tighten the nut.\n5. To protect the user, refit the guard."]) {
      const c = parca(UC + son);
      expect(calis(c, ayni("Unplug the machine.", "Open the rear panel.", "Mount the spare belt.")).yazilamayan, son).toEqual([c]);
    }
  });
  it("yordamın tamamını anlatan cevap değişmez", () => {
    const c = parca("Needle:\n1. Turn the handwheel to the highest point.\n2. Loosen screw 2 and insert the needle.\n3. Securely tighten screw 2. (Caution) Thread breakage may occur with polyester thread.");
    const r = calis(c, ["Turn the handwheel to the highest point.", "Loosen screw 2 and insert the needle.", "Securely tighten screw 2."].map((x) => [x, x] as [string, string]));
    expect(r.eklenen).toEqual([]);
    expect(r.yazilamayan).toEqual([]);
  });
  it("yordam sonraki sayfada sürüyorsa iki sayfa da söylenir", () => {
    const c = parca("Belt change:\n1. Open the rear panel\n2. Push the tension lever fully\n3. Remove the drive belt", "c", 25, "Maintenance");
    const c2 = parca("4. Mount the spare belt\n5. Close the rear panel", "d", 26, "Maintenance (Continued)");
    const cift = ["Open the rear panel", "Push the tension lever fully", "Remove the drive belt"].map((x) => [`${x}.`, x] as [string, string]);
    const r = calis(c, cift, "steps", "", [c, c2]);
    expect(r.yazilamayan).toEqual([c, c2]);
    expect(r.yalnizSon).toBe(true);
  });
  it("bilgi cevabına listeyi kapatan sınır eklenir (JUKI diz kaldırıcı)", () => {
    const c = parca("Knee lifter:\n1. The standard height of the presser foot is 10 mm.\n2. You can adjust the presser foot lift up to 13 mm using adjust screw 1.\n3. When you have adjusted the lift to over 10 mm, be sure that the bottom end of needle bar 2 does not hit presser foot 3.");
    const r = calis(c, ["The standard height of the presser foot is 10 mm.", "You can adjust the presser foot lift up to 13 mm using adjust screw 1."].map((x) => [x, x] as [string, string]), "info");
    expect(r.eklenen).toEqual(["When you have adjusted the lift to over 10 mm, be sure that the bottom end of needle bar 2 does not hit presser foot 3."]);
  });
});
