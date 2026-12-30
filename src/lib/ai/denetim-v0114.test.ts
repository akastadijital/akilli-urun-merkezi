import { describe, expect, it } from "vitest";
import { answerQuestion } from "./answer";
import { birlestir, type CevapParcasi, dayanakDenetle } from "./dayanak";
import { eksikAdimlariEkle } from "./eksik-adim";
import { uydurmaKosuluSil } from "./is-sirasi";
import { beklemeliOnkosul } from "./kilavuz-uyarisi";
import type { LlmProvider } from "./provider";
import type { ChunkRecord } from "./store";

const parca = (content: string, id: string, sayfa: number, sectionTitle: string): ChunkRecord => ({ id, sectionTitle, pageStart: sayfa, partTag: null, isRisk: false, content });
const denetle = (chunks: ChunkRecord[], cift: [string, string, string][], dil: "en" | "de" = "en") => {
  const parcalar: CevapParcasi[] = cift.map(([metin, alinti, id]) => ({ metin, alinti, id }));
  return { parcalar, d: dayanakDenetle(parcalar, chunks, chunks, true, true, dil, "", true) };
};

describe("iki bölümde yinelenen cümle yanlış kimlikle de kabul edilir (canlı v0.1.114, RIDGID en kısa tahta)", () => {
  const CUMLE = "NEVER rip a workpiece shorter than 10 inches (254mm).";
  const YANLIS = parca("Feed the workpiece at an even pace. Do not bend or twist the workpiece.", "x", 7, "Table saw safety rules");
  const sor = async (chunks: ChunkRecord[], quote = CUMLE, text = "Do not rip a workpiece shorter than 10 inches (254mm).") => {
    const provider: LlmProvider = { name: "sahte", complete: async () => JSON.stringify({ mode: "answer", kind: "info", parts: [{ text, quote, id: "x", check: 0 }], sourceIds: ["x"], warnings: [], question: "", options: [] }) };
    return (await answerQuestion(
      { productSlug: "p", locale: "en", sessionId: "s", question: "what is the shortest workpiece i am allowed to rip" },
      { store: { load: async () => ({ productId: null, manualLocale: "en", chunks }) }, provider, mod: "tam" },
    ))!;
  };
  const KOPYA = (id: string, s: number, ad: string, ek = "") => parca(`NEVER use a dull blade. ${CUMLE} Keep the table clean.${ek}`, id, s, ad);
  it("cevap kabul edilir ve cümlenin geçtiği sayfa gösterilir", async () => {
    const a = await sor([YANLIS, KOPYA("k1", 8, "Kickbacks"), KOPYA("k2", 27, "Operation")]);
    expect(a.answer).toContain("shorter than 10 inches");
    expect(a.answer).not.toContain("From the manual");
    expect(a.sources.map((s) => s.pageStart)).toEqual([8]);
  });
  it("kopyalardan biri başka modele aitse çevrilmez", async () => {
    const a = await sor([YANLIS, KOPYA("k1", 8, "Kickbacks"), KOPYA("k2", 27, "Operation", " Applies to TS-450 only.")]);
    expect(a.answer).toContain("From the manual");
  });
  it("değer söylemeyen yasak ve satırı bölünmüş cümle çevrilmez (Ö2)", async () => {
    const kopya = (id: string, s: number, y: string) => parca(`Keep clear. ${y}`, id, s, "Operation");
    const kirik = "NEVER rip a workpiece shorter than 10 inches (254mm)";
    const a = await sor([YANLIS, kopya("k1", 8, `${kirik}\nexcept with a push block.`), kopya("k2", 27, `${kirik}\nexcept with a push block.`)], kirik);
    expect(a.answer).toContain("From the manual");
  });
  it("iki yordamda yinelenen adım çevrilmez: hangi iş olduğu bilinmez (Prusa nozul temizliği ve değişimi)", async () => {
    const adim = "Heat the nozzle to 240 degrees and push the needle into it.";
    const kopya = (id: string, s: number, ad: string) => parca(`${ad}. ${adim}`, id, s, ad);
    const a = await sor([YANLIS, kopya("k1", 48, "Clogged nozzle"), kopya("k2", 49, "Changing the nozzle")], adim, adim);
    expect(a.answer).toContain("From the manual");
  });
  it("cümlenin yalnız bir parçası alıntılandıysa çevrilmez", async () => {
    const yarim = "rip a workpiece shorter than 10 inches (254mm)";
    const a = await sor([YANLIS, KOPYA("k1", 8, "Kickbacks"), KOPYA("k2", 27, "Operation")], yarim, "You can rip a workpiece shorter than 10 inches (254mm).");
    expect(a.answer).not.toMatch(/^You can rip/m);
  });
});

/** JUKI DDL-8700 EN s.49 ve s.54. */
const KAPAK = parca("13. removing the rear cover WARNING: to prevent electric shock, remove the cover after turning off the power switch and a lapse of 5 minutes or more.\n1) Remove three screws.", "k", 49, "13. removing the rear cover");
const SIGORTA = parca(
  'Fuse replacement\n1) Press the OFF button of the power switch to turn the power OFF.\n2) Check that the power switch is in the OFF state. Remove the power cord from the plug receptacle.\n3) Open the cover referring to "#-13. removing the rear cover" p.46. 3\n4) Remove fuses 1 and 2 by holding their glass section.\n5) Use the fuse which has the specified fuse capacity.',
  "s", 54, "1. replacing the fuse",
);
const ayni = (c: ChunkRecord, ...x: string[]): [string, string, string][] => x.map((y) => [y, y, c.id]);
describe("atlanan fiş adımı kılavuzdan yazılır (canlı v0.1.114, JUKI sigorta)", () => {
  const calis = (c: ChunkRecord, sozler: string[]) => {
    const { parcalar, d } = denetle([KAPAK, c], ayni(c, ...sozler));
    expect(d.red).toBe(false);
    return eksikAdimlariEkle(parcalar, d, birlestir, "", "checks", [KAPAK, c]);
  };
  const KAPAT = "Press the OFF button of the power switch to turn the power OFF.";
  const SOK = "Remove fuses 1 and 2 by holding their glass section.";
  it("gücü kapatma ile sigortayı çıkarma arasına girer, eksik adım notu da kalır", () => {
    const r = calis(SIGORTA, [KAPAT, SOK]);
    expect(r.d.metin).toMatch(/power OFF\.\s+Remove the power cord from the plug receptacle\.\s+Remove fuses/);
    expect(r.yazilamayan.map((c) => c.id)).toEqual(["s"]);
  });
  it("koşula bağlı fiş cümlesi yazılmaz, yalnız not çıkar", () => {
    const c = { ...SIGORTA, content: SIGORTA.content.replace("Remove the power cord from", "If the lamp stays lit, remove the power cord from") };
    const r = calis(c, [KAPAT, SOK]);
    expect(r.eklenen).toEqual([]);
    expect(r.yazilamayan.map((x) => x.id)).toEqual(["s"]);
  });
  it("atlanan adımın gönderdiği bölümün bekleme süreli uyarısı gösterilir", () => {
    const uyari = (metinler: string[], c = SIGORTA) => beklemeliOnkosul([c], [KAPAK, c], metinler, { metinler }, []);
    expect(uyari([SOK])?.sayfa).toBe(49);
    // Gönderen adıma henüz gelinmedi.
    expect(uyari([KAPAT])).toBeUndefined();
    expect(uyari([SOK], { ...SIGORTA, content: SIGORTA.content.replace(' referring to "#-13. removing the rear cover" p.46. 3', ".") })).toBeUndefined();
  });
});

/** JUKI DDL-8700L DE s.13. */
const EXZENTER = parca(
  "22. Einstellen Um Verletzungen durch plötzliches Anlaufen der Nähmaschine zu vermeiden, führen Sie die folgende Arbeit erst aus, nachdem Sie den Netzschalter ausgeschaltet und sich vergewissert haben, daß der Motor vollkommen stillsteht. 3 Standard A 1\n1) Den Maschinenkopf kippen und einen Schraubendreher von der Unterseite einführen.\n2) Die Tellerschrauben 2 und 3 im Transportexzenternocken 1 lösen, die Schraube 2 in Pfeilrichtung verschieben und fest anziehen. Dann Schraube 3 anziehen.\n3) Um den Transportzeitpunkt vorzustellen, den Nocken in Richtung A verschieben.\n4) Um den Transportzeitpunkt nachzustellen, den Nocken in Richtung B verschieben.",
  "e", 13, "22. Einstellen des Transportzeitpunktes",
);
describe("gevşeten adımın son sıkma cümlesi (canlı v0.1.114, JUKI eksantrik)", () => {
  const calis = (cift: [string, string, string][]) => {
    const { parcalar, d } = denetle([EXZENTER], cift, "de");
    expect(d.red).toBe(false);
    return eksikAdimlariEkle(parcalar, d, birlestir, "", "steps", [EXZENTER]);
  };
  const KIPP = ayni(EXZENTER, "Den Maschinenkopf kippen und einen Schraubendreher von der Unterseite einführen.")[0];
  const LOS: [string, string, string] = ["Die Tellerschrauben 2 und 3 im Transportexzenternocken 1 lösen.", "Die Tellerschrauben 2 und 3 im Transportexzenternocken 1 lösen", "e"];
  const FEST: [string, string, string] = ["Schraube 2 in Pfeilrichtung verschieben und fest anziehen.", "die Schraube 2 in Pfeilrichtung verschieben und fest anziehen", "e"];
  it("önündeki iş anlatıldıysa eklenir", () => {
    expect(calis([KIPP, LOS, FEST]).d.metin).toMatch(/fest anziehen\.\s+Dann Schraube 3 anziehen\.$/);
  });
  it("cevap gevşetmede bitiyorsa tek başına eklenmez, eksik olduğu söylenir", () => {
    const tam = "Die Tellerschrauben 2 und 3 im Transportexzenternocken 1 lösen, die Schraube 2 in Pfeilrichtung verschieben und fest anziehen.";
    for (const los of [LOS, [LOS[0], tam, "e"] as [string, string, string]]) {
      const r = calis([KIPP, los]);
      expect(r.eklenen).toEqual([]);
      expect(r.yazilamayan.map((c) => c.id)).toEqual(["e"]);
    }
  });
  it("zaten söylendiyse yinelenmez", () => {
    expect(calis([KIPP, LOS, FEST, ["Dann Schraube 3 anziehen.", "Dann Schraube 3 anziehen.", "e"]]).d.metin.match(/Schraube 3 anziehen/g)).toHaveLength(1);
  });
});

/** ABI 70176 s.7. */
const KAVRAMA_METNI =
  "Before operating the implement, make sure the clutch will slip by performing the following:\n1. Turn off tractor engine and remove key\n2. Remove driveline from tractor PTO\n3. Loosen the cap screws to remove all tension from the spring plate.\n4. Hold clutch hub solid and turn shaft to make sure clutch slips.\n5. Reassemble clutch\n6. Finger tighten spring until it is against the thrust plate of the clutch and then tighten each of the nuts by 2 full rotations.\n7. Check friction disc for excessive wear.";
describe("koşulsuz geri sıkma adımına eklenen koşul silinir (canlı v0.1.114, ABI kavrama)", () => {
  const GEVSET: [string, string, string] = ["Loosen the cap screws to remove all tension from the spring plate.", "Loosen the cap screws to remove all tension from the spring plate.", "a"];
  const ALINTI = "Finger tighten spring until it is against the thrust plate of the clutch and then tighten each of the nuts by 2 full rotations.";
  const KOSULLU = "If the clutch slips too much or needs adjusting: finger tighten the spring until it is against the thrust plate, then tighten each nut 2 full rotations.";
  const calis = (metin: string, icerik = KAVRAMA_METNI, once: [string, string, string][] = [GEVSET]) => {
    const { parcalar, d } = denetle([parca(icerik, "a", 7, "Slip Clutch Adjustment")], [...once, [metin, ALINTI, "a"]]);
    expect(d.red).toBe(false);
    return uydurmaKosuluSil(parcalar, d);
  };
  it("adım koşulsuz yazılır", () => {
    const r = calis(KOSULLU);
    expect(r.d.metin).toContain("Finger tighten the spring");
    expect(r.d.metin).not.toContain("slips too much");
    expect(r.parcalar[1].metin).toBe(r.d.parcalar[1].metin);
  });
  it("koşul kılavuzdaysa kalır", () => {
    for (const icerik of [
      KAVRAMA_METNI.replace("6. Finger", "If the clutch slips too much or needs adjusting:\n6. Finger"),
      KAVRAMA_METNI.replace("Before operating", "When the clutch slips too much, it needs adjusting. Before operating"),
    ])
      expect(calis(KOSULLU, icerik).silinen).toEqual([]);
  });
  it("sökme adımı anlatılmadıysa dokunulmaz", () => {
    const TUT: [string, string, string] = ["Hold the clutch hub solid and turn the shaft to make sure the clutch slips.", "Hold clutch hub solid and turn shaft to make sure clutch slips.", "a"];
    expect(calis(KOSULLU, KAVRAMA_METNI, [TUT]).silinen).toEqual([]);
  });
  it("koşulun nerede bittiği belli değilse dokunulmaz", () => {
    expect(calis("If the clutch slips, or needs adjusting: finger tighten the spring until it is against the thrust plate, then tighten each nut 2 full rotations.").silinen).toEqual([]);
  });
});

/** Güvenlik denetçisinin bulguları (2026-12-30). */
describe("yeni kuralların açıkları", () => {
  const YORDAM = "Replace the seal as follows:\n1. Loosen the fitting on the pump.\n2. Fit the new seal.\n3. Tighten the fitting 2 full turns.\n4. Wipe the pump.";
  const GEVSET = "Loosen the fitting on the pump.";
  const SIK = "Tighten the fitting 2 full turns.";
  const sil = (metin: string, icerik = YORDAM, baslik = "Seal") => {
    const c = parca(icerik, "a", 7, baslik);
    const d = { red: false, metin: `${GEVSET} ${metin}`, atilan: [], dayanak: [c], parcalar: [GEVSET, metin].map((m, i) => ({ metin: m, tutuldu: true, giris: false, kaynak: c, alinti: [GEVSET, SIK][i] })) };
    return uydurmaKosuluSil([GEVSET, metin].map((m, i) => ({ metin: m, alinti: [GEVSET, SIK][i], id: "a" })), d as never);
  };
  it("belirti koşulu silinir", () => {
    expect(sil("If the fitting is too loose, tighten the fitting 2 full turns.").d.metin).toBe(`${GEVSET} Tighten the fitting 2 full turns.`);
  });
  it("K1: önlem ya da iş söyleyen söz silinmez", () => {
    for (const x of ["Depressurise the hose, tighten the fitting 2 full turns.", "Before use, tighten the fitting 2 full turns.", "Remove the fuse, tighten the fitting 2 full turns.", "In reverse, tighten the fitting 2 full turns."])
      expect(sil(x).silinen).toEqual([]);
  });
  it("Ö1: önkoşul silinmez", () => {
    for (const x of ["When the pump is unplugged, tighten the fitting 2 full turns.", "When the new seal is installed, tighten the fitting 2 full turns.", "If the pump is still under pressure, tighten the fitting 2 full turns.", "When the blade is completely still, tighten the fitting 2 full turns.", "When the engine has cooled down, tighten the fitting 2 full turns."])
      expect(sil(x).silinen).toEqual([]);
  });
  it("Ö1: kılavuz aynı işi başka sözle ya da başlıkta koşula bağlıyorsa silinmez", () => {
    const x = "If the fitting has too much play, tighten the fitting 2 full turns.";
    expect(sil(x).silinen).toHaveLength(1);
    expect(sil(x, `${YORDAM}\nWhen the joint is loose, tighten the fitting.`).silinen).toEqual([]);
    expect(sil(x, YORDAM.replace("2 full turns.", "2 full turns only after a leak test.")).silinen).toEqual([]);
    expect(sil(x, YORDAM, "If the fitting has play").silinen).toEqual([]);
  });

  const ekle = (c: ChunkRecord, sozler: [string, string][]) => {
    const s = sozler.map(([metin, alinti]) => ({ metin, alinti, id: c.id }));
    const d = { red: false, metin: s.map((x) => x.metin).join(" "), atilan: [], dayanak: [c], parcalar: s.map((x) => ({ metin: x.metin, tutuldu: true, giris: false, kaynak: c, alinti: x.alinti })) };
    return eksikAdimlariEkle(s, d as never, birlestir, "", "steps", [c]);
  };
  it("K2: yasak listesinin sıkma maddesi yazılmaz", () => {
    const c = parca("Never do the following:\n1) Loosen screw 1 while the motor runs. Tighten screw 1 with the blade turning.\n2) Reach under the blade.\n3) Leave the key in the chuck.", "y", 3, "Operation");
    for (const giris of ["Never do the following:", "Do not do the following work after turning the power off:", "Only do the following after a leak test:",
      "Only a qualified electrician may carry out the following work after disconnecting the power:",
      "Folgende Arbeiten dürfen nur von Fachpersonal ausgeführt werden, nachdem der Netzstecker gezogen wurde:",
      "Um Schäden zu vermeiden, dürfen folgende Arbeiten erst von Fachpersonal und nur ausgeführt werden, nachdem Sie den Netzschalter ausgeschaltet haben:",
      "Under no circumstances perform the following steps after switching off the power:",
      "Aşağıdaki işlemler fiş çekildikten sonra bile yapılmamalıdır:"])
      expect(ekle({ ...c, content: c.content.replace("Never do the following:", giris) }, [["Never loosen screw 1 while the motor runs.", "Loosen screw 1 while the motor runs."]]).d.metin).not.toContain("Tighten");
  });
  it("arada yeniden çalıştırma adımı atlandıysa fiş cümlesi yazılmaz, not çıkar", () => {
    const c = parca("Checking the feeder:\n1) Press the stop button.\n2) Unplug the machine.\n3) Close the cover and plug in the machine.\n4) Watch the belt for one turn.", "f", 9, "Checking the feeder");
    const r = ekle(c, [["Press the stop button.", "Press the stop button."], ["Watch the belt for one turn.", "Watch the belt for one turn."]]);
    expect(r.d.metin).not.toContain("Unplug");
    expect(r.yazilamayan).toHaveLength(1);
  });
});
