import { describe, expect, it } from "vitest";
import type { LlmIstek, LlmProvider } from "@/lib/ai/provider";
import { insanKusurlari, nedenTr } from "@/modules/ceviri/oge";
import { metinleriCevir } from "./cevir";
import { adCiftleri, adDefteri, listeSatirlari, parcaAdi } from "./parca-adi";

const LISTE = "Parts Key\n2 Grinder Housing\n5 Auger: Replacement Part # 177PMG125 (MG12)\n14 Bearing\n17 Bearing\n24 Worm\n31 Enclosure";
const FR: Record<string, string> = {
  "Parts Key": "Légende des pièces",
  "2 Grinder Housing": "2 Carter",
  "5 Auger: Replacement Part # 177PMG125 (MG12)": "5 Vis sans fin : pièce de rechange # 177PMG125 (MG12)",
  "14 Bearing": "14 Roulement",
  "17 Bearing": "17 Roulement",
  "24 Worm": "24 Vis sans fin",
  "31 Enclosure": "31 Carter",
};
const TERIM = [{ kaynak: "Auger", hedef: "vis sans fin" }, { kaynak: "Grinder Housing", hedef: "carter" }];

/** İlk turda FR sözlüğü; parça adı çakışması söylenince `duzelt` */
const llm = (duzelt: Record<string, string>, cagri: LlmIstek[] = []): LlmProvider => ({
  name: "sahte",
  async complete(i) {
    if (i.system.startsWith("You are the safety reviewer"))
      return JSON.stringify({ items: [...i.user.matchAll(/^\d+\. SOURCE/gm)].map((_, n) => ({ n: n + 1, same: true, difference: "" })) });
    cagri.push(i);
    const s = [...i.user.split("\n\nA previous")[0].matchAll(/^\d+\. (.*)$/gm)].map((x) => x[1]);
    const ikinci = i.system.includes("come from a parts list");
    return JSON.stringify({ items: s.map((x, n) => ({ n: n + 1, text: (ikinci && duzelt[x]) || FR[x] || x.replace(/^(\d+ )?/, "$1FR ") })) });
  },
});

describe("parça adı", () => {
  it("numaralı ad satırı tanınır; adım, cümle ve kısa liste sayılmaz", () => {
    expect(parcaAdi("24 Worm")).toBe("Worm");
    expect(parcaAdi("5 Vis sans fin : pièce # 177")).toBe("Vis sans fin");
    expect(parcaAdi("3. Remove the tray.")).toBeNull();
    expect(parcaAdi("Worm")).toBeNull();
    expect(listeSatirlari(LISTE)).toHaveLength(6);
    expect(listeSatirlari("1. Cleaning\n2. Storage")).toEqual([]);
  });
  it("defter: farklı parça aynı adı alamaz; aynı parça, çoğul ve sözcük sırası çakışma değildir", () => {
    const d = adDefteri("en", "fr");
    expect(d.kusur({ kaynak: "Auger", hedef: "Vis sans fin" })).toBeNull();
    expect(d.kusur({ kaynak: "Worm", hedef: "vis sans fin" })).toBe('"vis sans fin" is already the name of a different part: Auger');
    expect(d.kusur({ kaynak: "Augers", hedef: "Vis sans fin" })).toBeNull();
    expect(d.kusur({ kaynak: "M6 Screw", hedef: "Vis M6" })).toBeNull();
    expect(d.kusur({ kaynak: "Screw M6", hedef: "Vis M6" })).toBeNull();
    expect(d.kusur({ kaynak: "Screw M8", hedef: "Vis M8" })).toBeNull();
  });
  it("canlı denemedeki hata: yalnızca bağlaçla ayrılan iki ad aynı addır (de / à vis sans fin); içeriği farklı olan değildir", () => {
    const f = adDefteri("en", "fr");
    expect(f.kusur({ kaynak: "Worm Shaft", hedef: "Arbre de vis sans fin" })).toBeNull();
    expect(f.kusur({ kaynak: "Worm", hedef: "Arbre à vis sans fin" })).toMatch(/different part: Worm Shaft/);
    expect(f.kusur({ kaynak: "Shaft for the Worm", hedef: "Arbre de la vis sans fin" })).toBeNull();
    // "sans / avec" ve parça harfi anlam taşır.
    for (const [kaynak, hedef] of [["Cover with Seal", "Couvercle avec joint"], ["Cover without Seal", "Couvercle sans joint"], ["Seal A", "Joint A"], ["Seal D", "Joint D"], ["Seal L 20", "Joint L 20"], ["Seal D 20", "Joint D 20"]])
      expect(f.kusur({ kaynak, hedef }), hedef).toBeNull();
    const i = adDefteri("en", "it");
    expect(i.kusur({ kaynak: "Motor Cover", hedef: "Coperchio del motore" })).toBeNull();
    expect(i.kusur({ kaynak: "Motor Guard", hedef: "Coperchio motore" })).not.toBeNull();
    const d = adDefteri("en", "de");
    expect(d.kusur({ kaynak: "Motor Cover", hedef: "Deckel für den Motor" })).toBeNull();
    expect(d.kusur({ kaynak: "Motor Guard", hedef: "Deckel des Motors" })).toBeNull();
  });
  it("çiftler satır satır eşlenir; satır sayısı farklıysa eşlenmez", () => {
    expect(adCiftleri(LISTE, LISTE.split("\n").map((x) => FR[x]).join("\n"))).toContainEqual({ kaynak: "Worm", hedef: "Vis sans fin" });
    expect(adCiftleri(LISTE, "2 Carter\n24 Vis")).toEqual([]);
  });
});

describe("kılavuz çevirisinde aynı ada düşen parçalar", () => {
  it("canlı denemedeki iki çift: terim listesindeki parça adını korur, öbürü yeniden çevrilir", async () => {
    const cagri: LlmIstek[] = [];
    const [r] = await metinleriCevir(llm({ "24 Worm": "24 Vis de réducteur", "31 Enclosure": "31 Boîtier" }, cagri), [LISTE], "en", "fr", { terimler: TERIM });
    expect(r.kusurlar).toEqual([]);
    expect(r.metin.split("\n").slice(1)).toEqual(["2 Carter", "5 Vis sans fin : pièce de rechange # 177PMG125 (MG12)", "14 Roulement", "17 Roulement", "24 Vis de réducteur", "31 Boîtier"]);
    expect(cagri).toHaveLength(2);
    expect(cagri[1].user).toMatch(/1\. 24 Worm\n2\. 31 Enclosure/);
    expect(cagri[1].system).toContain("different part: Auger");
  });
  it("yine çakışırsa kaydedilmiş sayılmaz: nedeniyle insana gider", async () => {
    const [r] = await metinleriCevir(llm({ "31 Enclosure": "31 Boîtier" }), [LISTE], "en", "fr", { terimler: TERIM });
    expect(r.kusurlar).toEqual([{ kaynak: "24 Worm", ceviri: "24 Vis sans fin", neden: '"Vis sans fin" is already the name of a different part: Auger' }]);
    expect(nedenTr(r.kusurlar[0].neden)).toMatch(/başka bir parçada da kullanılmış \(Auger\)/);
  });
  it("önceki bölümde çevrilmiş parçanın adı da alınmıştır; çakışma yoksa ek çağrı yapılmaz", async () => {
    const adlar = [{ kaynak: "Ball Race", hedef: "Roulement" }];
    const [r] = await metinleriCevir(llm({ "24 Worm": "24 Vis de réducteur", "31 Enclosure": "31 Boîtier" }), [LISTE], "en", "fr", { terimler: TERIM, adlar });
    expect(r.kusurlar.map((k) => k.kaynak)).toEqual(["14 Bearing", "17 Bearing"]);
    const cagri: LlmIstek[] = [];
    await metinleriCevir(llm({}, cagri), ["1 Tray\n2 Knife\n3 Motor"], "en", "fr");
    expect(cagri).toHaveLength(1);
  });
  it("insanın düzeltmesinde de uyarılır", () => {
    const m = (metin: string) => ({ baslik: null, metin, neden: null, cozum: null });
    const c = LISTE.split("\n").map((x) => FR[x]).join("\n");
    expect(insanKusurlari(m(LISTE), m(c), "en", "fr").map(nedenTr).filter((x) => x.includes("başka bir parçada"))).toHaveLength(2);
    expect(insanKusurlari(m(LISTE), m(c.replace("24 Vis sans fin", "24 Vis de réducteur").replace("31 Carter", "31 Boîtier")), "en", "fr")).toEqual([]);
  });
});
