// Canlı sınav v0.1.102 bulguları: doğru cümle silinince yerine kılavuzun kendi cümlesi; düşen koşul; "kılavuzda yok" cümlesi;
// uyarı şeridinin okunur biçimi.
import { describe, expect, it } from "vitest";
import { dayanakDenetle, kilavuzCumlesi, kosulEkle, yokBeyani, type CevapParcasi } from "./dayanak";
import { sayiYakinDayanakli } from "./answer";
import { parcaUyarilari, uyariGosterimi } from "./kilavuz-uyarisi";
import type { ChunkRecord } from "./store";

const parca = (id: string, content: string, sectionTitle = "Bölüm", pageStart = 1): ChunkRecord => ({ id, pageStart, sectionTitle, partTag: null, isRisk: false, content });
const denetle = (p: CevapParcasi[], c: ChunkRecord[], tam = false, soru?: string) => dayanakDenetle(p, c, c, true, true, "en", soru, tam);

const filtre = parca("f", "Replace air/oil separator filter. Do not attempt to clean. Relieve all air pressure from the air/oil separator tank, then wait approximately 5-10 minutes before replacing the filter.", "Separator filter");
const yag = parca("y", "Also make sure oil level does not drop below low level line on site glass during operation. If it does, stop compressor immediately, let rest for 10 minutes, then add oil. Fill to the upper arrow fill line on the sight glass.", "Oil");

describe("kilavuzCumlesi", () => {
  it("kısa ya da göndermeli cümle önceki cümleyle gelir", () => {
    expect(kilavuzCumlesi("Do not attempt to clean", filtre)).toBe("Replace air/oil separator filter. Do not attempt to clean.");
    expect(kilavuzCumlesi("stop compressor immediately, let rest for 10 minutes", yag)).toMatch(/^Also make sure oil level.*If it does, stop compressor immediately/);
  });
  it("bölüm başlığı ve etiket atılır, genel yargının 'It is recommended'ı gönderme sayılmaz", () => {
    expect(kilavuzCumlesi("die folgende Arbeit erst aus, nachdem Sie den Netzschalter ausgeschaltet haben", parca("s", "SCHMIERUNG Um Verletzungen zu vermeiden, führen Sie die folgende Arbeit erst aus, nachdem Sie den Netzschalter ausgeschaltet haben.", "6. SCHMIERUNG"))).toMatch(/^Um Verletzungen/);
    expect(kilavuzCumlesi("recommended to grease the shaft every week", parca("r", "The shaft rotates. It is recommended to grease the shaft every week."))).toBe("It is recommended to grease the shaft every week.");
  });
  it.each([
    ["tablo hücresi", "Drive belts do not turn", "Problem: Drive belts do not turn | Correction: Replace the belts"],
    ["iki yerde geçen alıntı", "Turn the screw slowly", "Turn the screw slowly. Close the cover. Turn the screw slowly."],
    ["başka adıma gönderme", "tighten the bolts again", "As in Step 3, tighten the bolts again with the wrench."],
    ["karışmış şekil etiketi", "turn the switch to position", "Press lever 5 A B and turn the switch to position two."],
    ["koruyucuyu atlatma", "bridge the interlock switch", "Some users bridge the interlock switch to run the machine with the door open."],
    ["yasak listesinin maddesi", "Operate the saw with the blade guard removed", "Never do the following:\n• Operate the saw with the blade guard removed from the table.\n• Stand behind the saw."],
    ["yasak listesinin ikinci maddesi", "Stand behind the saw", "Never do the following:\n• Operate the saw alone in the room.\n• Stand behind the saw while it is cutting wood."],
    ["satıra kaymış maddeli yasak listesi", "Stand behind the saw", "Never do the following:\n• Operate the saw with the blade\nguard removed from the table.\n• Stand behind the saw while it is cutting wood."],
    ["ara başlıklı yasak listesi", "Stand behind the saw", "Never do the following:\nAt the saw table:\n• Stand behind the saw while it is cutting wood."],
    ["imi kaybolmuş yasak listesi", "Stand behind the saw", "Never do the following:\nOperate the saw without its guard fitted.\nStand behind the saw while it is cutting wood."],
    ["noktayla biten yasak girişi", "Stand behind the saw", "Never do the following.\n• Stand behind the saw while it is cutting wood."],
    ["uygunsuz uygulamalar listesi", "Stand behind the saw", "Improper practices:\n• Stand behind the saw while it is cutting wood."],
    ["satır içi yasak listesi", "Stand behind the saw", "Never do the following: • Operate the saw alone in the room. • Stand behind the saw while it is cutting wood."],
    ["koşullu listenin maddesi", "Remove the drain valve", "Only when the tank is empty:\n• Remove the drain valve from the bottom of the tank."],
    ["bitmemiş cümle", "lower the riving knife", "Raise the blade and lower the riving knife"],
  ])("%s: null", (_ad, q, m) => expect(kilavuzCumlesi(q, parca("x", m))).toBeNull());
});

describe("silinen cümlenin yerine kılavuz cümlesi", () => {
  const iyi: CevapParcasi = { metin: "Wait approximately 5-10 minutes before replacing the filter.", alinti: "wait approximately 5-10 minutes before replacing the filter", id: "f" };
  it("yasak kaybolmaz (EMAX ayırıcı filtre)", () => {
    const d = denetle([{ metin: "No, the separator must be swapped for a new one, blowing it out is not allowed.", alinti: "Do not attempt to clean.", id: "f" }, iyi], [filtre]);
    expect(d.red).toBe(false);
    expect(d.metin).toContain("Do not attempt to clean.");
    expect(d.metin).not.toContain("blowing");
  });
  it("LLM cümlesindeki süre ve enerji kesme kılavuz cümlesinde yoksa yerine yazılmaz, cevap reddedilir", () => {
    const c = parca("t", "Loosen the drain plug to release the oil. Fill the tank with new oil to the mark.");
    const d = denetle(
      [
        { metin: "Wait 5 minutes with the power off, then loosen the drain plug.", alinti: "Loosen the drain plug to release the oil.", id: "t" },
        { metin: "Fill the tank with new oil to the mark.", alinti: "Fill the tank with new oil to the mark", id: "t" },
      ],
      [c],
    );
    expect(d.red).toBe(true);
  });
  it("LLM cümlesinin koşulu kılavuz cümlesinde yoksa yerine yazılmaz", () => {
    const c = parca("o", "Replace the oil in the gear housing with the pump. Fill the tank with new oil to the mark.");
    const d = denetle(
      [
        { metin: "If the oil looks milky and foamy inside, swap it.", alinti: "Replace the oil in the gear housing with the pump.", id: "o" },
        { metin: "Fill the tank with new oil to the mark.", alinti: "Fill the tank with new oil to the mark", id: "o" },
      ],
      [c],
    );
    expect(d.metin).toBe("Fill the tank with new oil to the mark.");
  });
  it("hiçbir cümle kendi başına geçmediyse cevap yine reddedilir", () => {
    expect(denetle([{ metin: "No, it must be swapped for a new one, blowing it out is not allowed.", alinti: "Do not attempt to clean.", id: "f" }], [filtre]).red).toBe(true);
  });
  it("kılavuz cümlesinin söylediğini yineleyen LLM cümlesi düşer", () => {
    const d = denetle(
      [
        { metin: "The compressor has to rest as soon as that is seen on the glass.", alinti: "stop compressor immediately, let rest for 10 minutes, then add oil", id: "y" },
        { metin: "Let rest for 10 minutes, then add oil.", alinti: "let rest for 10 minutes, then add oil", id: "y" },
        { metin: "Fill to the upper arrow fill line on the sight glass.", alinti: "Fill to the upper arrow fill line on the sight glass", id: "y" },
      ],
      [yag],
    );
    expect(d.metin.match(/10 minutes/g)).toHaveLength(1);
    expect(d.metin).toContain("stop compressor immediately");
  });
});

describe("düşen koşul", () => {
  const c = parca("k", "Measure the distance (2). If the distances are the same, blade A is parallel. If the distances are different:\n3. Loosen the front trunnion bolts using a 5mm Hex Wrench.\n4. Loosen the rear trunnion bolts using a 5mm Hex Wrench.");
  const adim: CevapParcasi = { metin: "Loosen the front trunnion bolts using a 5mm hex wrench.", alinti: "Loosen the front trunnion bolts using a 5mm Hex Wrench.", id: "k" };
  it("adımın üstündeki koşul satırı eklenir, bir kez", () => {
    const d = kosulEkle(denetle([adim, { metin: "Loosen the rear trunnion bolts using a 5mm hex wrench.", alinti: "Loosen the rear trunnion bolts using a 5mm Hex Wrench.", id: "k" }], [c]));
    expect(d.metin).toMatch(/^If the distances are different: Loosen the front/);
    expect(d.metin.match(/If the distances/g)).toHaveLength(1);
  });
  it("cevap koşulu zaten söylüyorsa eklenmez", () => {
    const d = denetle([{ metin: "If the distances are the same, blade A is parallel.", alinti: "If the distances are the same, blade A is parallel.", id: "k" }, { ...adim, metin: "If the distances are different, loosen the front trunnion bolts using a 5mm hex wrench." }], [c]);
    expect(kosulEkle(d).metin).toBe(d.metin);
  });
  it("kendi koşulunu söyleyen cümlenin başına başka koşul eklenmez (çelişki)", () => {
    const d = denetle([{ ...adim, metin: "If they differ, loosen the front trunnion bolts using a 5mm hex wrench." }], [c]);
    expect(kosulEkle(d).metin).toBe(d.metin);
  });
  it("olumsuz koşul benzer sözcüklerle söylenmiş sayılmaz", () => {
    const n = parca("n", "If the motor does not start:\n1. Replace the fuse of the panel.\nCheck the motor start switch daily.");
    const d = denetle(
      [
        { metin: "Check the motor start switch daily.", alinti: "Check the motor start switch daily", id: "n" },
        { metin: "Replace the fuse of the panel.", alinti: "Replace the fuse of the panel.", id: "n" },
      ],
      [n],
    );
    expect(kosulEkle(d).metin).toContain("If the motor does not start: Replace");
  });
  it("durma koşulu her adımda ayrı aranır", () => {
    const m = parca("d", "Clean the hook with a soft brush after the machine stops. Remove the bobbin cover by hand after the motor has stopped.");
    const d = denetle(
      [
        { metin: "Clean the hook with a soft brush.", alinti: "Clean the hook with a soft brush", id: "d" },
        { metin: "Remove the bobbin cover by hand.", alinti: "Remove the bobbin cover by hand", id: "d" },
      ],
      [m],
    );
    expect(d.metin).toBe(m.content);
  });
  it("'makine durduktan sonra' koşulu cevapta yoksa kılavuz cümlesi yazılır", () => {
    const h = parca("h", "Place the oil amount confirmation paper under the hook immediately after the machine stops running.");
    const d = denetle([{ metin: "Place the oil amount confirmation paper under the hook.", alinti: "Place the oil amount confirmation paper under the hook", id: "h" }], [h]);
    expect(d.metin).toBe(h.content);
    const sade = denetle([{ metin: "Place the oil amount confirmation paper under the hook immediately after the machine stops.", alinti: "Place the oil amount confirmation paper under the hook immediately after the machine stops running", id: "h" }], [h]);
    expect(sade.metin).toBe("Place the oil amount confirmation paper under the hook immediately after the machine stops.");
  });
});

describe("yokBeyani", () => {
  const amper = parca("m", "This saw is equipped with a 15-amp motor for use with a 120-volt current. Figure 22, W. Always unplug the saw.");
  const cumle = "The manual does not state the motor's power in watts or horsepower.";
  it("adı geçen her ölçü kılavuzda yoksa doğru", () => expect(yokBeyani(cumle, [amper])).toBe(true));
  it.each(["Motor: 1.8 kW", "Rated 2 HP motor", "1800 watts"])("birimi geçiyorsa (%s) yanlış", (m) => expect(yokBeyani(cumle, [amper, parca("z", m)])).toBe(false));
  it.each([
    "The manual does not state that you must unplug the saw.",
    "The manual does not mention the motor.",
    "The manual does not state the blade replacement interval.",
    "The manual does not list the horsepower; remove the guard.",
    "The manual does not mention any danger of electric shock.",
  ])("reddedilir: %s", (m) => expect(yokBeyani(m, [amper])).toBe(false));
  it("yalnız tam kılavuz modunda tutulur ve tek başına cevap olmaz", () => {
    const iyi: CevapParcasi = { metin: "The saw is equipped with a 15-amp motor.", alinti: "This saw is equipped with a 15-amp motor", id: "m" };
    expect(denetle([iyi, { metin: cumle, alinti: "", id: "" }], [amper], true).metin).toContain("horsepower");
    expect(denetle([iyi, { metin: cumle, alinti: "", id: "" }], [amper], false).metin).not.toContain("horsepower");
    expect(denetle([{ metin: cumle, alinti: "", id: "" }], [amper], true).red).toBe(true);
  });
});

describe("uyarı şeridinin gösterimi", () => {
  it("giriş cümlesi ilk maddeyle gösterilir", () => {
    const c = parca("a", "ASSEMBLY To reduce the risk of serious injury:\n1. The Riving Knife must be installed for every through cut.\n2. Tighten.");
    expect(parcaUyarilari(c, [c])[0].gosterim).toMatch(/serious injury: 1\. The Riving Knife must be installed/);
  });
  it("yapışmış madde harfi ve şekil artığı atılır, uyarı kalır", () => {
    expect(uyariGosterimi("Improper saw blade installation may cause serious injury. k.")).toBe("Improper saw blade installation may cause serious injury.");
    expect(uyariGosterimi("WARNING: Be sure to turn the power OFF to prevent personal injury. a C b 1 c 1 B A Moving knife b center of needle c Standard")).toMatch(/personal injury\.…$/);
  });
  it("atılacak kısım da uyarıysa hiçbir şey atılmaz", () => {
    const m = "WARNING: Be sure to turn the power OFF to prevent personal injury. a C b 1 c 1 B A Never touch the moving knife, it can cause severe injury.";
    expect(uyariGosterimi(m)).toContain("Never touch");
  });
});

it("düzeltmede çıkarılan sayı, atıf yapılan tablodaki sıra numarasıyla geri gelmez (ABI 'No. 42')", () => {
  const tablo = parca("t", "No. 42 | Rotor | Qty. 1\nNo. 43 | Tiller Tines - Lefthand | Qty. 5': 21", "Parts", 14);
  expect(sayiYakinDayanakli("42", "21 left-hand tines.", [tablo], [parca("u", "x", "Other", 2)])).toBe(true);
  expect(sayiYakinDayanakli("42", "42 tines in total.", [tablo], [parca("u", "x", "Other", 2)])).toBe(false);
});
