// Cevap denetimi v0.1.109 (304 cevap): doğru yazılmış kısa adımın silinmesi, yarım kılavuz cümlesi, sıkılmayan vida, taşırma uyarısı.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { birlestir, dayanakDenetle, kilavuzCumlesi, tasmaEkle, type CevapParcasi } from "./dayanak";
import { eksikAdimlariEkle } from "./eksik-adim";
import type { ChunkRecord } from "./store";

const parca = (content: string, id = "k"): ChunkRecord => ({ id, pageStart: 5, sectionTitle: "Procedure", partTag: null, isRisk: false, content });
const denetle = (c: ChunkRecord, p: [string, string][], dil: "en" | "de" = "en") => {
  const parcalar: CevapParcasi[] = p.map(([metin, alinti]) => ({ metin, alinti, id: c.id }));
  return { parcalar, d: dayanakDenetle(parcalar, [c], [c], true, true, dil) };
};

describe("kısa ama tam adım silinmez", () => {
  const c = parca('Circuit breaker trips:\n1. Determine cause of overload and correct\n2. Remove electrical enclosure cover\n3. Press the red "Reset" button and then the green "Start" button.\n4. Replace cover\n5. Plug in machine\n6. Press machine "On" button to resume case sealing.');
  it("3M sigorta: kapağı ve fişi takma adımı kalır", () => {
    const { d } = denetle(c, [
      ["Remove the electrical enclosure cover.", "Remove electrical enclosure cover"],
      ['Press the red "Reset" button and then the green "Start" button.', 'Press the red "Reset" button and then the green "Start" button.'],
      ["Replace the cover.", "Replace cover"],
      ["5. Plug in the machine.", "Plug in machine"],
    ]);
    expect(d.atilan).toEqual([]);
    expect(d.metin).toContain("Replace the cover.");
    expect(d.metin).toContain("Plug in the machine.");
  });
  it("adımı değiştiren ya da adımın tamamı olmayan kısa cümle geçmez", () => {
    for (const [m, a] of [["Unplug the machine.", "Plug in machine"], ["Do not plug in the machine.", "Plug in machine"], ["Plug in the heater.", "Plug in machine"], ["Remove the cover.", "enclosure cover"]] as [string, string][]) {
      const { d } = denetle(c, [['Press the red "Reset" button and then the green "Start" button.', 'Press the red "Reset" button and then the green "Start" button.'], [m, a]]);
      expect(d.metin, m).not.toContain(m);
    }
  });
  it("yasak listesinin maddesi adım sayılmaz", () => {
    const y = parca("Read this section first. Never do the following:\n1. Open cover\n2. Bridge switch\n3. Clean the running blade with a cloth or by hand");
    expect(denetle(y, [["Open the cover.", "Open cover"]]).d.metin).not.toContain("Open the cover");
  });
  // Güvenlik denetçisi 2026-12-28 (K1, K2): yasak ya da koşul söyleyen girişin altındaki kısa madde.
  it.each([
    ["satıra taşan önceki madde", "Never do the following while the press is live:\n1. Reach under the ram to\nremove a stuck part\n2. Open cover\n3. Clean the ram surface"],
    ["alt başlık", "Never do the following:\nAt the saw table:\n1. Clean the ram surface\n2. Open cover\n3. Reach under the ram"],
    ["iki cümleli giriş", "Do not do any of these. See the list below:\n1. Clean the ram surface\n2. Open cover\n3. Reach under the ram"],
    ["girişi başka parçada", "1. Clean the ram surface\n2. Open cover\n3. Reach under the ram"],
    ["satıra taşan koşul", "To clean the press:\n1. Clean the ram surface\n2. Open cover\nafter the blade has stopped completely.\n3. Reach under the ram"],
    ["koşullu giriş", "If the machine is still under pressure:\n1. Clean the ram surface\n2. Open cover\n3. Reach under the ram"],
    ["kısa sözcüklü koşul", "If the oil is hot:\n1. Clean the ram surface\n2. Open cover\n3. Reach under the ram"],
    ["tehlikeli işler başlığı", "Unsafe practices:\n1. Clean the ram surface\n2. Open cover\n3. Reach under the ram"],
    ["parçanın son satırı noktasız", "To clean the press:\n1. Clean the ram surface\n2. Open cover"],
    ["başka yordam", "To clean the press:\n1. Wipe the outer housing\n2. Open cover\n3. Reach under the ram"],
  ])("kısa adım kabul edilmez: %s", (_ad, icerik) => {
    expect(denetle(parca(icerik), [["Open the cover.", "Open cover"], ["Clean the ram surface.", "Clean the ram surface"]]).d.metin).not.toContain("Open the cover");
  });
  it("düz yordamda kabul edilir; anahtar harfi düşerse edilmez", () => {
    const y = parca("To raise the frame:\n1. Push and hold the upper frame raising switch A.\n2. Release switch A\n3. Shut off the air supply valve.");
    const ilk: [string, string] = ["Push and hold the upper frame raising switch A.", "Push and hold the upper frame raising switch A."];
    expect(denetle(y, [ilk, ["Release switch A.", "Release switch A"]]).d.metin).toContain("Release switch A.");
    expect(denetle(y, [ilk, ["Release the switch.", "Release switch A"]]).d.metin).not.toContain("Release the switch");
  });
  it("LLM kısa adımı atlarsa kılavuzdan eklenir", () => {
    const { parcalar, d } = denetle(c, [
      ["Determine the cause of the overload and correct it.", "Determine cause of overload and correct"],
      ["Remove the electrical enclosure cover.", "Remove electrical enclosure cover"],
      ['Press the red "Reset" button and then the green "Start" button.', 'Press the red "Reset" button and then the green "Start" button.'],
      ['Press the machine "On" button to resume case sealing.', 'Press machine "On" button to resume case sealing.'],
    ]);
    expect(eksikAdimlariEkle(parcalar, d, birlestir).eklenen).toEqual(["Replace cover.", "Plug in machine."]);
  });
});

describe("gevşetilen vida sıkılır", () => {
  const de = parca("1) Den Maschinenkopf kippen und einen Schraubendreher von der Unterseite einführen.\n2) Die Tellerschrauben 2 und 3 im Transportexzenternocken 1 lösen, die Schraube 2 in Pfeilrichtung verschieben und fest anziehen. Dann Schraube 3 anziehen.\n3) Um die Standard-Einstellung zu erzielen, muss die Oberseite fluchten.");
  it("cevabın söylediği sonraki sıkma cümlesi de yazılır, söylemediği yazılmaz", () => {
    const a = "Die Tellerschrauben 2 und 3 im Transportexzenternocken 1 lösen";
    expect(kilavuzCumlesi(a, de, "Die Tellerschrauben 2 und 3 lösen, Schraube 2 verschieben und anziehen, anschließend Schraube 3 anziehen.")).toMatch(/fest anziehen\. Dann Schraube 3 anziehen\.$/);
    expect(kilavuzCumlesi(a, de, "Die Tellerschrauben lösen.")).toMatch(/fest anziehen\.$/);
    expect(kilavuzCumlesi(a, de)).toMatch(/fest anziehen\.$/);
  });
  const c = parca("1. Turn the handwheel to the lowest point and loosen screw 1.\n2. Align mark A with the bushing, then tighten screw 1.\n3. Loosen the hook setscrews and align mark B with the bushing.\n4. Align the hook blade point with the center of the needle.");
  it("sıkma adımı atlandıysa cevap eksik olduğunu söyler", () => {
    const { parcalar, d } = denetle(c, [
      ["Turn the handwheel to the lowest point and loosen screw 1.", "Turn the handwheel to the lowest point and loosen screw 1."],
      ["Align the hook blade point with the center of the needle.", "Align the hook blade point with the center of the needle."],
    ]);
    const r = eksikAdimlariEkle(parcalar, d, birlestir);
    expect(r.yazilamayan).toEqual([c]);
    expect(r.eklenen).toEqual([]);
  });
  it("sıkmayı tek cümlede söyleyen cevap not almaz", () => {
    const { parcalar, d } = denetle(c, [
      ["Turn the handwheel to the lowest point and loosen screw 1, align mark A with the bushing and tighten screw 1.", "Turn the handwheel to the lowest point and loosen screw 1."],
      ["Align the hook blade point with the center of the needle.", "Align the hook blade point with the center of the needle."],
    ]);
    expect(d.parcalar.every((x) => x.tutuldu)).toBe(true);
    expect(eksikAdimlariEkle(parcalar, d, birlestir).yazilamayan).toEqual([]);
  });
  it("ard cümle, kısa cümlenin neyden söz ettiğini düşürmez", () => {
    const f = parca("The filter element is not washable. Do not attempt to clean. Replace the element.");
    expect(kilavuzCumlesi("Do not attempt to clean", f, "Do not try cleaning, replace the element.")).toMatch(/^The filter element is not washable\. Do not attempt to clean\./);
  });
  it("neden listesinin birkaçını anlatan cevap not almaz", () => {
    const n = parca("Causes:\n" + ["Oil level is low", "Fan is blocked", "Radiator is clogged", "Filter is dirty", "Belt is slipping", "Ambient air is hot", "Valve is stuck open"].map((x, i) => `${i + 1}. ${x} on the unit`).join("\n"));
    const { parcalar, d } = denetle(n, ["Oil level is low on the unit", "Filter is dirty on the unit", "Valve is stuck open on the unit"].map((x) => [`${x}.`, x] as [string, string]));
    expect(eksikAdimlariEkle(parcalar, d, birlestir).yazilamayan).toEqual([]);
  });
  it("gevşetme yoksa tek bilgi veren cevap not almaz", () => {
    const { parcalar, d } = denetle(c, [["Align the hook blade point with the center of the needle.", "Align the hook blade point with the center of the needle."]]);
    expect(eksikAdimlariEkle(parcalar, d, birlestir).yazilamayan).toEqual([]);
  });
});

describe("doldurma miktarı taşırma uyarısıyla verilir", () => {
  const c = parca("4. Open oil fill port and add new oil\n125 – 150 HP – 70 liters (18 gal/4 pints)\n175 – 200 HP – 80 liters CAUTION DO NOT OVERFILL. Residual oil may still be in the compressor.");
  const calis = (metin: string, k = c) => {
    const s = { metin, tutuldu: true, giris: false, kaynak: k, alinti: "x" };
    return tasmaEkle({ metin, red: false, atilan: [], dayanak: [k], parcalar: [s] } as unknown as Parameters<typeof tasmaEkle>[0]).metin;
  };
  it("eklenir, zaten varsa ya da hacim yoksa eklenmez", () => {
    expect(calis("The oil capacity is 70 liters.")).toBe("The oil capacity is 70 liters. Do not overfill.");
    expect(calis("It takes 70 liters. Do not overfill.")).toBe("It takes 70 liters. Do not overfill.");
    expect(calis("Open the oil fill port.")).toBe("Open the oil fill port.");
    expect(calis("Add 70 liters of oil.", parca("70 liters of oil."))).toBe("Add 70 liters of oil.");
    expect(calis("The tank volume is 500 liters.")).toBe("The tank volume is 500 liters.");
    expect(calis("Add 3 liters of oil.", parca("Do not overfill above 3.5 liters. Close the cap."))).toBe("Add 3 liters of oil. Do not overfill above 3.5 liters.");
    expect(calis("Add 3 liters of oil.", parca("Do not overfill above approx. 3.5 liters. Close the cap."))).toContain("above approx. 3.5 liters.");
    expect(calis("3 litre yağ koyun.", parca("AŞIRI DOLDURMAYIN. Kapağı kapatın."))).toMatch(/^3 litre yağ koyun\. A/);
  });
});

it("RIDGID: eklenen uyarı kanal kesiminde koruyucu taktırmaz", () => {
  const p = readFileSync("musteriler/ridgid/ridgid-r4540/islenmis/paket.en.json", "utf8");
  expect(p).toContain("raised for through cuts, lowered for non-through cuts");
  expect(p).not.toContain("reinstall them before cutting");
});
