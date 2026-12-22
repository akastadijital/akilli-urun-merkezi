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
