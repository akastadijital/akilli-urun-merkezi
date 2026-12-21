import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { answerQuestion } from "./answer";
import { kilavuzMetni, kodMetni, konusmadaYabanciModel, modelKodlari, yabanciGucDegeri, yabanciModelKodu } from "./model-kodu";
import type { LlmProvider } from "./provider";
import type { ChunkRecord } from "./store";

const paket = JSON.parse(readFileSync("musteriler/prusa/mini/islenmis/paket.en.json", "utf8")) as {
  parcalar: { baslik: string; sayfaBaslangic: number; metin: string; risk: boolean }[];
};
const chunks: ChunkRecord[] = paket.parcalar.map((c, i) => ({
  id: `c${i}`,
  pageStart: c.sayfaBaslangic,
  sectionTitle: c.baslik,
  partTag: null,
  isRisk: c.risk,
  content: c.metin,
}));
const km = kodMetni(chunks);
const kmet = kilavuzMetni(chunks);

describe("model kodu kapısı (bağımsız sınav v0.1.58: MK3S sorusu MINI kılavuzundan cevaplandı)", () => {
  it("kod adayları: harf+rakam; ölçü, birim, Türkçe ek ve sayfa kod değil", () => {
    expect(modelKodlari("i also got an MK3S, what nozzle temp")).toEqual(["mk3s"]);
    expect(modelKodlari("DDL-9000C same oil? and the R4514 and 800a3")).toEqual(["ddl9000c", "r4514", "800a3"]);
    for (const q of ["0.6 nozzle", "250 ft at 100 scfm", "64gb usb", "2.85lik filament", "3hp motor", "see p12", "1st layer", "is it 3-phase", "110V/220V switch", "5W-30 oil", "4-pin plug", "M8x1.25 bolt"])
      expect(modelKodlari(q), q).toEqual([]);
  });

  it("kılavuzda geçen kod engellenmez, geçmeyen engellenir", () => {
    expect(yabanciModelKodu("what nozzle temp for petg on the MINI+", km, kmet)).toBeUndefined();
    expect(yabanciModelKodu("does the R4514 use the same blade", km, kmet)).toBe("r4514");
    // MK3S kılavuzda yalnızca karşılaştırmada geçer ("as opposed to … MK3S", "compared to … MK3S").
    expect(yabanciModelKodu("i also got an MK3S, what nozzle temp should i use for petg on that one", km)).toBeUndefined();
    expect(yabanciModelKodu("i also got an MK3S, what nozzle temp should i use for petg on that one", km, kmet)).toBe("mk3s");
  });

  it("başka modelin sorusu LLM'e gitmez, servise aktarılır", async () => {
    let cagri = 0;
    const provider: LlmProvider = {
      name: "sahte",
      complete: async () => {
        cagri++;
        return JSON.stringify({ mode: "answer", kind: "info", parts: [{ text: "For PETG, set 240 °C.", quote: "PETG", id: "c0", check: 0 }], sourceIds: ["c0"], warnings: [], question: "", options: [] });
      },
    };
    const a = await answerQuestion(
      { productSlug: "prusa-mini", locale: "en", question: "i also got an MK3S, what nozzle temp should i use for petg on that one", sessionId: "s" },
      { store: { load: async () => ({ productId: "p", chunks, manualLocale: "en" }) }, provider },
    );
    expect(a?.handoff).toBe(true);
    expect(a?.answer).not.toMatch(/240/);
    expect(cagri).toBe(0);
  });

  it("riskli yabancı model sorusunda kırmızı uyarı yine çıkar (güvenlik incelemesi 2026-12-17)", async () => {
    const a = await answerQuestion(
      { productSlug: "prusa-mini", locale: "en", question: "on my MK3S how do i change the hot nozzle while it is heated", sessionId: "s" },
      { store: { load: async () => ({ productId: "p", chunks, manualLocale: "en" }) } },
    );
    expect(a?.handoff).toBe(true);
    expect(a?.risk).toBe(true);
    expect(a?.warning).toBeTruthy();
    expect(a?.answer.startsWith(a!.warning!)).toBe(true);
  });

  it("kılavuzda geçen hata kodu ve vida ölçüsü engellenmez", () => {
    const km2 = kodMetni([{ sectionTitle: "Error codes", content: "E-12 sensor fault. Use M8 bolts." }]);
    expect(yabanciModelKodu("what does E-12 mean", km2)).toBeUndefined();
    expect(yabanciModelKodu("which M8 bolt", km2)).toBeUndefined();
  });
});

describe("güç değeri kapısı (canlı ölçüm v0.1.70/v0.1.71: EMAX'ta olmayan 250 HP, 25 HP satırıyla cevaplandı)", () => {
  const emax = JSON.parse(readFileSync("musteriler/emax/emax-rotary-screw/islenmis/paket.en.json", "utf8")) as typeof paket;
  const emaxParca: ChunkRecord[] = emax.parcalar.map((c, i) => ({
    id: `e${i}`,
    pageStart: c.sayfaBaslangic,
    sectionTitle: c.baslik,
    partTag: null,
    isRisk: c.risk,
    content: c.metin,
  }));
  const emet = kilavuzMetni(emaxParca);

  it("çok modelli kılavuzda olmayan güç değeri yabancı; kılavuzdaki değer, birimi ve aralığı engellenmez", () => {
    expect(yabanciGucDegeri("what is the oil capacity of the 400 HP version", emet)).toBe("400");
    expect(yabanciGucDegeri("400 beygirlik modelin yağ kapasitesi ne", emet)).toBe("400");
    expect(yabanciGucDegeri("Wie viel Öl braucht die 400 PS Ausführung?", emet)).toBe("400");
    for (const q of ["oil capacity of the 150hp unit", "our 7.5 HP one", "the 10 kw model", "the 20-hp unit", "how much oil", "set it to 100 psi", "uses 3 kwh a day"])
      expect(yabanciGucDegeri(q, emet), q).toBeUndefined();
  });

  it("aralıktaki uçlar kılavuz değeri sayılır; tek modelli kılavuzda güç değeri model adı değil", () => {
    const aralik = kilavuzMetni([{ sectionTitle: "Two-Stage, 5-10 Hp Piston Compressors", content: "Motor 7.5HP. Motor 15 HP." }]);
    expect(yabanciGucDegeri("my 5 hp compressor", aralik)).toBeUndefined();
    expect(yabanciGucDegeri("my 10 hp compressor", aralik)).toBeUndefined();
    expect(yabanciGucDegeri("my 30 hp compressor", aralik)).toBe("30");
    const tek = kilavuzMetni([{ sectionTitle: "Motor", content: "The machine has a 6 HP motor." }]);
    expect(yabanciGucDegeri("can i run it on a 2 hp generator", tek)).toBeUndefined();
  });

  it("birim yazımları ve sıralama (güvenlik denetçisi 2026-12-21, G1 ve G4)", () => {
    for (const q of ["the 400 horsepower unit", "400 horse power", "die 400 Pferdestärken Maschine", "400 bg kompresör", "the 7.5 and 400 hp ones"])
      expect(yabanciGucDegeri(q, emet), q).toBe("400");
  });

  it("başka ailede sorulan güç denetlenmez; kılavuz o ailede 3 değer taşıyorsa denetlenir (G2)", () => {
    expect(yabanciGucDegeri("the 11 kW model", emet)).toBeUndefined();
    const kw = kilavuzMetni([{ sectionTitle: "Models", content: "Model A 5.5 kW. Model B 7.5 kW. Model C 11 kW." }]);
    expect(yabanciGucDegeri("the 11 kW model", kw)).toBeUndefined();
    expect(yabanciGucDegeri("the 22 kW model", kw)).toBe("22");
    expect(yabanciGucDegeri("my 30 hp tractor", kw)).toBeUndefined();
  });

  it("takip sorusu kendi modelini taşımıyorsa son iki kullanıcı turundaki model sayılır (G3)", () => {
    const km = kodMetni(emaxParca);
    expect(konusmadaYabanciModel("how much oil does it take?", ["I have the 400 HP model"], km, emet)).toBe("400");
    expect(konusmadaYabanciModel("what about the 150 hp one?", ["I have the 400 HP model"], km, emet)).toBeUndefined();
    expect(konusmadaYabanciModel("how much oil does it take?", ["I have the 400 HP model", "thanks", "ok"], km, emet)).toBeUndefined();
    const km2 = kodMetni([{ sectionTitle: "Error codes", content: "E-12 sensor fault." }]);
    const m2 = kilavuzMetni([{ sectionTitle: "Error codes", content: "E-12 sensor fault." }]);
    expect(konusmadaYabanciModel("what does E-12 mean", ["got E-99 yesterday"], km2, m2)).toBeUndefined();
    expect(konusmadaYabanciModel("how do i reset it", ["got E-99 yesterday"], km2, m2)).toBe("e99");
  });

  it("kılavuzda olmayan güç değerinin sorusu LLM'e gitmez, servise aktarılır; kılavuzdaki değer LLM'e gider", async () => {
    let cagri = 0;
    const provider: LlmProvider = {
      name: "sahte",
      complete: async () => {
        cagri++;
        return '{"mode":"none","kind":"info","parts":[],"sourceIds":[],"warnings":[],"question":"","options":[]}';
      },
    };
    const deps = { store: { load: async () => ({ productId: "p", chunks: emaxParca, manualLocale: "en" as const }) }, provider, mod: "tam" as const };
    const yabanci = await answerQuestion({ productSlug: "emax", locale: "en", question: "what is the oil capacity of the 400 HP version", sessionId: "s" }, deps);
    expect(yabanci?.handoff).toBe(true);
    expect(yabanci?.sources).toEqual([]);
    expect(cagri).toBe(0);
    const takip = await answerQuestion(
      {
        productSlug: "emax",
        locale: "en",
        question: "how much oil does it take?",
        sessionId: "s",
        history: [
          { role: "user", text: "I have the 400 HP model" },
          { role: "assistant", text: "Please contact the authorized service." },
        ],
      },
      deps,
    );
    expect(takip?.handoff).toBe(true);
    expect(cagri).toBe(0);
    await answerQuestion({ productSlug: "emax", locale: "en", question: "what is the oil capacity of the 150 HP version", sessionId: "s" }, deps);
    expect(cagri).toBeGreaterThan(0);
  });
});
