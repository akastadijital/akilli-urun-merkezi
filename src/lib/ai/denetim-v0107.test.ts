// Cevap denetimi v0.1.107 (272 cevap, büyük model kılavuzla karşılaştırdı): kesilen alıntı, modele özel bölüm, yarım yordam,
// "kılavuzda uyarı yok" yanlış iddiası.
import { describe, expect, it } from "vitest";
import { alintiMetni, TAM_BOLUM } from "./alinti-pencere";
import { answerQuestion } from "./answer";
import { eksikAdimlariEkle } from "./eksik-adim";
import { birlestir, dayanakDenetle, type CevapParcasi } from "./dayanak";
import { messages } from "./messages";
import { modelBolumu } from "./model-bolumu";
import type { LlmProvider } from "./provider";
import type { ChunkRecord } from "./store";

const parca = (id: string, sayfa: number, baslik: string, content: string): ChunkRecord => ({ id, pageStart: sayfa, sectionTitle: baslik, partTag: null, isRisk: false, content });

describe("modele özel bölüm", () => {
  const genel = parca("a", 12, "21. EINSTELLN DES TRANSPORTZEITPUNKTES", "x");
  const l = parca("b", 13, "22. EINSTELLN DES TRANSPORTZEITPUNKTES (DDL-8700L)", "y");
  const baska = parca("c", 14, "23. NÄHGESCHWINDIGKEIT", "z");
  const tum = [genel, l, baska];
  it("model yazılmadıysa iki bölümün yerini söyler", () => {
    const beklenen = { ozel: [{ modeller: ["DDL-8700L"], sayfa: 13 }], genelSayfa: 12 };
    expect(modelBolumu([l], tum, "Transportzeitpunkt nachstellen, wie?")).toEqual(beklenen);
    expect(modelBolumu([genel], tum, "Transportzeitpunkt nachstellen, wie?")).toEqual(beklenen);
  });
  it("soru başka modeli söylüyor ama özel bölüm gösterildiyse not kalır", () => {
    expect(modelBolumu([l], tum, "DDL-8700H Transportzeitpunkt")).not.toBeNull();
    expect(modelBolumu([genel], tum, "8700L Transportzeitpunkt")).not.toBeNull();
    expect(modelBolumu([genel], tum, "DDL-8700 Transportzeitpunkt")).not.toBeNull();
  });
  it("doğru model yazıldıysa, ya da eş bölüm yoksa not yok", () => {
    expect(modelBolumu([l], tum, "bei der 8700L Transportzeitpunkt verstellen")).toBeNull();
    expect(modelBolumu([l], tum, "DDL-8700L Transportzeitpunkt")).toBeNull();
    expect(modelBolumu([genel], tum, "DDL-8700H Transportzeitpunkt")).toBeNull();
    expect(modelBolumu([baska], tum, "Transportzeitpunkt")).toBeNull();
  });
  it("ölçü, devir ve arıza kodu model sayılmaz: not susmaz", () => {
    for (const q of ["at 230v how do I adjust the feed timing", "bei 4000rpm", "100mm Stoff", "E-12 und Transportzeitpunkt", "3000 Stiche"]) expect(modelBolumu([genel], tum, q), q).not.toBeNull();
    const e12 = parca("x", 3, "Error (E-12)", "x");
    expect(modelBolumu([e12], [e12, parca("y", 4, "Error (E-13)", "y")], "what does this error mean")).toBeNull();
  });
  it("birden çok özel bölümün hepsi yazılır; genel bölüm yoksa 'diğer modeller' denmez", () => {
    const h = parca("h", 11, "20. EINSTELLN DES TRANSPORTZEITPUNKTES (DDL-8700H)", "h");
    const r = modelBolumu([genel], [h, ...tum], "Transportzeitpunkt")!;
    expect(r).toEqual({ ozel: [{ modeller: ["DDL-8700H"], sayfa: 11 }, { modeller: ["DDL-8700L"], sayfa: 13 }], genelSayfa: 12 });
    const g = modelBolumu([h], [h, l], "Transportzeitpunkt")!;
    expect(messages.de.modelBolumu(g.ozel, g.genelSayfa)).not.toContain("andere Modelle");
  });
  it("kısa model adı (PK-200) da modeldir; soruda iki model varsa not kalır", () => {
    const p = [parca("p", 4, "Belt adjustment (PK-200)", "x"), parca("r", 5, "Belt adjustment (PK-300)", "y")];
    expect(modelBolumu([p[0]], p, "how do i adjust the belt")?.ozel.map((x) => x.sayfa)).toEqual([4, 5]);
    expect(modelBolumu([p[0]], p, "how do i adjust the belt on the PK-200")).toBeNull();
    expect(modelBolumu([genel], tum, "DDL-8700L oder DDL-8700H Transportzeitpunkt?")).not.toBeNull();
  });
  it("devam parçası model sayılmaz", () => {
    const p1 = parca("d", 3, "Safety", "x");
    expect(modelBolumu([p1], [p1, parca("e", 4, "Safety (part 2)", "y")], "safety")).toBeNull();
  });
});

describe("alıntı kesilmesi", () => {
  it("bölüm sınıra kadar bütün gösterilir, uzunu kesilir", () => {
    const uzun = (n: number) => `${"The stitch pattern is set with the switch. ".repeat(100).slice(0, n - 40)} Range is 0 to 15 stitches.`;
    expect(alintiMetni(uzun(TAM_BOLUM - 100), "stitch pattern", false, "")).toContain("0 to 15 stitches.");
    expect(alintiMetni(uzun(TAM_BOLUM + 900), "stitch pattern", false, "")).toMatch(/…/);
  });
});

describe("yarım yordam", () => {
  const c = parca(
    "k",
    15,
    "Installing the blade",
    "1. Unplug the saw from the outlet.\n2. Remove the throat plate from the table.\n3. Loosen the arbor nut with both wrenches.\n4. Place the new blade on the arbor shaft.\n5. Install the outer washer and tighten the nut with both wrenches.",
  );

  const p = (metin: string): CevapParcasi => ({ metin, alinti: metin, id: "k" });
  const oynat = (m: string[]) => {
    const ps = m.map(p);
    return eksikAdimlariEkle(ps, denetleKisa(ps), birlestir, "how do i change the blade");
  };
  const denetleKisa = (ps: CevapParcasi[]) => dayanakDenetle(ps, [c], [c], true, true, "en", "", true);
  const adim = ["Unplug the saw from the outlet.", "Remove the throat plate from the table.", "Loosen the arbor nut with both wrenches.", "Place the new blade on the arbor shaft.", "Install the outer washer and tighten the nut with both wrenches."];
  it("son adım düşmüşse eklenmez, sayfası söylenir", () => {
    const r = oynat(adim.slice(0, 4));
    expect(r.eklenen).toEqual([]);
    expect(r.yazilamayan).toEqual([c]);
  });
  it("ilk adım düşmüşse de söylenir; tam yordamda not yok", () => {
    expect(oynat(adim.slice(1)).yazilamayan).toEqual([c]);
    expect(oynat(adim).yazilamayan).toEqual([]);
  });
});

describe("'kılavuzda ayrı uyarı yok' iddiası", () => {
  const sor = async (chunks: ChunkRecord[], metin: string, alinti: string, soru: string) => {
    const provider: LlmProvider = {
      name: "sahte",
      complete: async () => JSON.stringify({ mode: "answer", kind: "info", parts: [{ text: metin, quote: alinti, id: "s", check: 0 }], sourceIds: ["s"], warnings: [], question: "", options: [] }),
    };
    const a = await answerQuestion(
      { productSlug: "x", locale: "en", sessionId: "denetim-v0107", question: soru },
      { store: { load: async () => ({ productId: null, manualLocale: "en", chunks }) }, provider, mod: "tam", sayfaDili: "en" },
    );
    return a?.warning ?? "";
  };
  const CUMLE = "Use a push block when the distance to the blade is less than 50 mm.";
  const SORU = "how do i change the saw blade when the fence is this close, push stick?";
  it("bölümde uyarı varsa 'ayrı uyarı yok' denmez, sayfası söylenir; yoksa eski metin", async () => {
    const w = await sor([parca("s", 6, "Push sticks", `${CUMLE}\nDANGER: Never place your fingers in line with the saw blade or the fence.`)], CUMLE, CUMLE, SORU);
    expect(w).toContain("Read the safety warnings in the manual first (page 6)");
    expect(w).toContain("qualified technician");
    expect(w).not.toContain("no separate warning");
    expect(await sor([parca("s", 6, "Push sticks", CUMLE)], CUMLE, CUMLE, SORU)).toContain("no separate warning");
  });
  it("üç dilde de iki biçim ayrı", () => {
    expect(messages.en.eksikUyari([])).toContain("no separate warning");
    for (const d of ["tr", "en", "de"] as const) {
      expect(messages[d].eksikUyari([], [6])).toContain("6");
      expect(messages[d].eksikUyari([], [6])).not.toMatch(/no separate|ayrı bir uyarı|keinen eigenen/);
    }
  });
});
