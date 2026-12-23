import { describe, expect, it } from "vitest";
import type { LlmIstek, LlmProvider } from "@/lib/ai/provider";
import { kilavuzKusuru, metinleriCevir } from "./cevir";
import { gecenTerimler, terimIstemi, terimKusuru, terimListesiCikar, TERIM_METIN, type UrunTerimi } from "./terim-listesi";

const T: UrunTerimi[] = [
  { kaynak: "Grinder", hedef: "hachoir" },
  { kaynak: "Grinder Head", hedef: "tête du hachoir" },
  { kaynak: "Grinding Plate", hedef: "grille" },
  { kaynak: "Auger", hedef: "vis sans fin" },
];
const llm = (cevap: unknown, cagri: LlmIstek[] = []): LlmProvider => ({ name: "sahte", complete: async (i) => (cagri.push(i), typeof cevap === "string" ? cevap : JSON.stringify(cevap)) });

describe("terim denetimi", () => {
  it("canlı denemedeki hata: aynı makineye başka ad (broyeur, meuleuse) reddedilir", () => {
    const k = "Tie back loose hair before operating the Grinder.";
    expect(terimKusuru(k, "Attachez les cheveux avant d’utiliser la meuleuse.", T, "en", "fr")).toMatch(/"Grinder" must be "hachoir"/);
    expect(terimKusuru("NEVER OPERATE THE GRINDER UNATTENDED.", "N’UTILISEZ JAMAIS LE BROYEUR SANS SURVEILLANCE.", T, "en", "fr")).not.toBeNull();
    expect(terimKusuru(k, "Attachez les cheveux avant d’utiliser le hachoir.", T, "en", "fr")).toBeNull();
    expect(terimKusuru("Clean both grinders.", "Nettoyez les deux HACHOIRS.", T, "en", "fr")).toBeNull();
  });
  it("uzun terim önce: kısa terim onun içinde ayrıca aranmaz; başka sözcüğün parçası terim sayılmaz", () => {
    expect(gecenTerimler("Attach the grinder head and the auger.", T, "en").map((t) => t.kaynak)).toEqual(["Grinder Head", "Auger"]);
    expect(gecenTerimler("Regrinder settings", T, "en")).toEqual([]);
    expect(terimKusuru("Remove the auger.", "Retirez la vis.", T, "en", "fr")).not.toBeNull();
    expect(terimKusuru("Remove the auger.", "Retirez la vis sans fin.", T, "en", "fr")).toBeNull();
  });
  it("çekimli karşılık kabul edilir (de, tr, es, it); Arapçada aranmaz", () => {
    expect(terimKusuru("Clean the grinders.", "Reinigen Sie die Fleischwölfe.", [{ kaynak: "Grinder", hedef: "Fleischwolf" }], "en", "de")).toBeNull();
    expect(terimKusuru("Clean the knife.", "Bıçağı temizleyin.", [{ kaynak: "Knife", hedef: "Bıçak" }], "en", "tr")).toBeNull();
    expect(terimKusuru("Reinigen Sie die Messer.", "Limpie las cuchillas.", [{ kaynak: "Messer", hedef: "cuchilla" }], "de", "es")).toBeNull();
    expect(terimKusuru("Bıçakları temizleyin.", "Pulire le lame.", [{ kaynak: "Bıçak", hedef: "lama" }], "tr", "it")).toBeNull();
    expect(terimKusuru("Clean the grinder.", "نظف المفارم.", [{ kaynak: "Grinder", hedef: "مفرمة" }], "en", "ar")).toBeNull();
  });
  it("canlı denemedeki yanlış alarm: tamlamada terim, listedeki tamlamanın verdiği biçimle de karşılanır", () => {
    const L: UrunTerimi[] = [
      { kaynak: "Grinder", hedef: "Hachoir" },
      { kaynak: "Grinder Head", hedef: "Tête de hachage" },
      { kaynak: "Grinding Plate", hedef: "Grille de hachage" },
    ];
    expect(terimKusuru("Not Shown Grinder Plates: Replacement Part # 177MG1243", "Grilles de hachage non représentées : Pièce de rechange n° 177MG1243", L, "en", "fr")).toBeNull();
    expect(terimKusuru("Not Shown Grinder Plates", "Grilles de meuleuse non représentées", L, "en", "fr")).not.toBeNull();
    // Makinenin kendisi: yalnızca kendi adı.
    expect(terimKusuru("Clean the grinder.", "Nettoyez le hachage.", L, "en", "fr")).not.toBeNull();
    expect(terimKusuru("Grinder Plates fit the grinder.", "Les grilles de hachage vont sur la machine.", L, "en", "fr")).not.toBeNull();
    expect(terimKusuru("Be sure the grinder is unplugged.", "Assurez-vous que le hachage est débranché.", L, "en", "fr")).not.toBeNull();
    // Listede örneği yoksa gevşemez.
    expect(terimKusuru("Not Shown Grinder Plates", "Grilles de hachage non représentées", [L[0], L[2]], "en", "fr")).not.toBeNull();
  });
  it("canlı denemedeki hata: ünsüz önünde kesme işareti (qu’commerciales) reddedilir; doğru kısaltma, kod ve öbür diller geçer", () => {
    const k = "Equipment used for residential or other non-commercial purposes";
    expect(kilavuzKusuru(k, "Les équipements utilisés à des fins résidentielles ou autres qu’commerciales", "en", "fr")).toMatch(/qu’commerciales/);
    expect(kilavuzKusuru("Clean the unit.", "Nettoyez l'machine.", "en", "fr")).toMatch(/l'machine/);
    expect(kilavuzKusuru("Clean the unit.", "Pulire dell’macchina.", "en", "it")).toMatch(/dell’macchina/);
    // Doğru kısaltmanın ardındaki hata ve kısa sözcük de görülür; büyük harfli cümle dahil.
    expect(kilavuzKusuru("Clean the unit.", "Retirez l’écrou puis l’vis.", "en", "fr")).toMatch(/l’vis/);
    expect(kilavuzKusuru("CLEAN THE UNIT.", "NETTOYEZ L’MACHINE.", "en", "fr")).toMatch(/L’MACHINE/);
    for (const h of ["Les équipements utilisés à des fins autres que commerciales", "N’UTILISEZ JAMAIS l’appareil jusqu’à l’arrêt", "Aujourd’hui, l’huile et l’humidité", "Raccordez l’M12 et l’RCD", "Il y a : allez-y, l’yttrium", "S’il s’arrête, qu’il refroidisse d’abord"])
      expect(kilavuzKusuru("Clean the unit.", h, "en", "fr"), h).toBeNull();
    for (const h of ["Pulire l’unità dell’impianto", "Un po’ d’olio nell’ingranaggio, c’è", "Un po’ di grasso"]) expect(kilavuzKusuru("Clean the unit.", h, "en", "it"), h).toBeNull();
    expect(kilavuzKusuru("Clean the unit.", "E-12'nin nedenini PK-200'den okuyun, d'ler", "en", "tr")).toBeNull();
  });
  it("canlı denemedeki hata: ünlü önünde kısaltılmamış sözcük (PLUS QUE À LA MAIN) reddedilir", () => {
    const k = "DO NOT TIGHTEN MORE THAN HAND-TIGHT.";
    expect(kilavuzKusuru(k, "NE SERREZ PAS LA BAGUE PLUS QUE À LA MAIN.", "en", "fr")).toBe("missing elision before a vowel: QUE À");
    expect(kilavuzKusuru(k, "NE SERREZ PAS LA BAGUE PLUS QU’À LA MAIN.", "en", "fr")).toBeNull();
    for (const [h, x] of [["Débranchez le appareil.", "le appareil"], ["Un litre de huile", "de huile"], ["Il faut que ils sèchent", "que ils"], ["Il ne y a rien", "ne y"], ["Attendez jusque à demain", "jusque à"], ["Coupez si il fume", "si il"], ["Ce est chaud", "Ce est"], ["La étape", "La étape"]])
      expect(kilavuzKusuru("Clean the unit.", h, "en", "fr"), h).toBe(`missing elision before a vowel: ${x}`);
    for (const [h, x] of [["Pulire il ingranaggio", "il ingranaggio"], ["Lo stato della unità", "della unità"], ["IL OLIO È CALDO", "IL OLIO"]])
      expect(kilavuzKusuru("Clean the unit.", h, "en", "it"), h).toBe(`missing elision before a vowel: ${x}`);
    // Emir + zamir, "ou/et", h aspiré, onze, marka, kod ve öbür diller doğrudur.
    for (const h of ["Placez-le à plat et retirez-la avec soin", "Le ou les capots, la hauteur, la haute tension", "Le onze et le oui", "de Avantco", "JOINT DE EPDM", "Ce à quoi il sert", "Si elle fume", "Presque arrêté, quelque effort", "le yaourt", "RÉGLEZ LE 8 DE A À Z"])
      expect(kilavuzKusuru("EPDM SEAL Avantco 8 A", h, "en", "fr"), h).toBeNull();
    for (const h of ["Della o delle", "Lo apre", "Una alla volta", "Di olio", "Il e la", "Lo iodio"]) expect(kilavuzKusuru("Clean the unit.", h, "en", "it"), h).toBeNull();
    expect(kilavuzKusuru("Clean the unit.", "Saque la arandela de acero", "en", "es")).toBeNull();
  });
  it("canlı denemedeki tutarsızlık: iki terim üst üste binince sondaki aranır (Sausage Stuffing Tube = tube à saucisse)", () => {
    const L: UrunTerimi[] = [
      { kaynak: "Sausage Stuffing", hedef: "embossage" },
      { kaynak: "Stuffing Tube", hedef: "tube à saucisse" },
    ];
    expect(gecenTerimler("Not Shown Sausage Stuffing Tubes", L, "en").map((t) => t.kaynak)).toEqual(["Stuffing Tube"]);
    expect(terimKusuru("Not Shown Sausage Stuffing Tubes", "Tubes d’embossage non représentés", L, "en", "fr")).toMatch(/"Stuffing Tube" must be "tube à saucisse"/);
    expect(terimKusuru("Not Shown Sausage Stuffing Tubes", "Tubes à saucisse non représentés", L, "en", "fr")).toBeNull();
    // Terim cümlede ayrıca tek başına geçiyorsa o da aranır.
    expect(gecenTerimler("Sausage stuffing needs a sausage stuffing tube.", L, "en")).toHaveLength(2);
    expect(terimIstemi(L)).toMatch(/overlap/);
  });
  it("satır başındaki parça numarası yerinde kalır", () => {
    expect(kilavuzKusuru("39 Hex Head Bolt", "Boulon à tête hexagonale 39", "en", "fr")).toMatch(/start with the number 39/);
    expect(kilavuzKusuru("39 Hex Head Bolt", "39 Boulon à tête hexagonale", "en", "fr")).toBeNull();
    expect(kilavuzKusuru("3. Remove the tray.", "3. Retirez le plateau.", "en", "fr")).toBeNull();
    expect(kilavuzKusuru("24 hours later it stops.", "Il s’arrête 24 heures plus tard.", "en", "fr")).toBeNull();
  });
});

describe("terim listesi çıkarma", () => {
  it("metinde geçmeyen, yinelenen ve bozuk terim alınmaz; ürün ve metin isteme girer", async () => {
    const cagri: LlmIstek[] = [];
    const cevap = { terms: [{ source: "Grinder", target: "hachoir" }, { source: "grinder", target: "broyeur" }, { source: "Laser", target: "laser" }, { source: "Tray", target: "" }, { source: "Head", target: "tête = x" }] };
    expect(await terimListesiCikar(llm(cevap, cagri), "Meat Grinder (177MG12)", ["Clean the Grinder.", "Tray and Head"], "en", "fr")).toEqual([{ kaynak: "Grinder", hedef: "hachoir" }]);
    expect(cagri[0].user).toMatch(/Machine: Meat Grinder \(177MG12\)[\s\S]*Clean the Grinder\.[\s\S]*Tray and Head/);
  });
  it("okunamayan cevap hata fırlatır; uzun kılavuzda her bölümün başı gider", async () => {
    await expect(terimListesiCikar(llm("olmadı"), "M", ["Clean."], "en", "fr")).rejects.toThrow(/terim listesi/);
    const cagri: LlmIstek[] = [];
    const uzun = Array.from({ length: 4 }, (_, i) => `BOLUM${i} ${"a ".repeat(TERIM_METIN / 4)}`);
    expect(await terimListesiCikar(llm({ terms: [] }, cagri), "M", uzun, "en", "fr")).toEqual([]);
    expect(cagri[0].user.length).toBeLessThan(TERIM_METIN + 1000);
    expect(cagri[0].user).toContain("BOLUM3");
  });
  it("boş liste isteme satır eklemez", () => expect(terimIstemi([])).toBe(""));
});

describe("kılavuz çevirisinde terimler", () => {
  /** Çevirmen ilk turda yanlış ad yazar, düzeltme turunda listeye uyar. */
  const cevirmen = (cagri: LlmIstek[]): LlmProvider => ({
    name: "sahte",
    async complete(i) {
      cagri.push(i);
      if (i.system.startsWith("You are the safety reviewer"))
        return JSON.stringify({ items: [...i.user.matchAll(/^\d+\. SOURCE/gm)].map((_, n) => ({ n: n + 1, same: true, difference: "" })) });
      const duzelt = i.user.includes("A previous translation");
      const c = [...i.user.split("\n\nA previous")[0].matchAll(/^\d+\. (.*)$/gm)].map((x) => x[1]);
      return JSON.stringify({ items: c.map((x, n) => ({ n: n + 1, text: x.includes("Grinder") ? `Nettoyez l'intérieur ${duzelt ? "du hachoir" : "de la meuleuse"}.` : `FR ${x}` })) });
    },
  });
  it("yanlış makine adı yazan cümle düzeltmeye gider; makine denetçiye de söylenir; kesme işareti tektir", async () => {
    const cagri: LlmIstek[] = [];
    const [r] = await metinleriCevir(cevirmen(cagri), ["Clean inside the Grinder."], "en", "fr", { urun: "Meat Grinder (177MG12)", terimler: T });
    expect(r).toEqual({ metin: "Nettoyez l’intérieur du hachoir.", kusurlar: [] });
    expect(cagri[0].system).toMatch(/Meat Grinder \(177MG12\)[\s\S]*vous imperative[\s\S]*Grinder = hachoir/);
    expect(cagri.find((c) => c.user.includes("must be"))).toBeDefined();
    expect(cagri.find((c) => c.system.startsWith("You are the safety reviewer"))!.user).toMatch(/Meat Grinder/);
  });
  it("denetçi kararlaştırılan terimleri bilir: tek sözcüklü karşılık eksik sayılmaz, yanlış makine yine bildirilir", async () => {
    const cagri: LlmIstek[] = [];
    await metinleriCevir(cevirmen(cagri), ["Clean."], "en", "fr", { urun: "Meat Grinder", terimler: [{ kaynak: "Sausage Stuffing", hedef: "Embossage" }] });
    const denetci = cagri.find((c) => c.system.startsWith("You are the safety reviewer"))!.user;
    expect(denetci).toMatch(/Sausage Stuffing = Embossage/);
    expect(denetci).toMatch(/different kind of machine[\s\S]*"same" is false/);
    const bos: LlmIstek[] = [];
    await metinleriCevir(cevirmen(bos), ["Clean."], "en", "fr");
    expect(bos.find((c) => c.system.startsWith("You are the safety reviewer"))!.user).not.toMatch(/terms/i);
  });
  it("metnin başındaki bölüm başlığı ayrı çevrilir; tek sözcüklü başlık cümleyi bölmez", async () => {
    const giden = async (m: string[]) => {
      const cagri: LlmIstek[] = [];
      await metinleriCevir(cevirmen(cagri), m, "en", "fr");
      return cagri.filter((c) => !c.system.startsWith("You are the safety")).flatMap((c) => c.user.match(/^\d+\. .*/gm) ?? []);
    };
    expect(await giden(["Safety Warnings", "Safety Warnings Keep hands clear."])).toEqual(["1. Safety Warnings", "2. Keep hands clear."]);
    expect(await giden(["Power", "Power Cord must hang free."])).toEqual(["1. Power", "2. Power Cord must hang free."]);
    expect(await giden(["Safety Warnings", "Safety Warnings are on page two."])).toEqual(["1. Safety Warnings", "2. Safety Warnings are on page two."]);
  });
});
