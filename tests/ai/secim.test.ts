import { describe, expect, it } from "vitest";
import type { ChatAnswer } from "../../src/lib/contracts";
import { anahtarEksik, bolumParcalari, kapsar, sayfaYazisi, secimYap } from "../../scripts/ai/secim";

const kaynak = (chunkId: string, pageStart: number) => ({ chunkId, pageStart, sectionTitle: "Troubleshooting" });
const SORU: ChatAnswer = {
  answer: "To give you the right steps, I need to ask one thing:\nWhere does the thread break?",
  followUp: "Where does the thread break?",
  choices: ["At the needle eye", "At the bobbin", "None fit, authorized service"],
  choiceSources: [kaynak("c40", 40), kaynak("c41", 41), null],
  sources: [],
  risk: false,
  handoff: false,
};

describe("ölçüm aracı seçim kuralı", () => {
  it("kaynağı beklenen sayfada olan seçeneği seçer ve parçasını gönderir", () => {
    expect(secimYap({}, SORU, [41])).toEqual({ metin: "At the bobbin", chunkId: "c41", neden: "beklenen sayfa 41" });
    expect(secimYap({}, SORU, [99, 40])?.chunkId).toBe("c40");
  });
  it("hiçbir seçenek beklenen sayfada değilse 'Hiçbiri' (parçasız) ve bunu işaretler", () => {
    const s = secimYap({}, SORU, [77]);
    expect(s).toMatchObject({ metin: "None fit, authorized service", sayfaYok: true });
    expect(s).not.toHaveProperty("chunkId");
  });
  it("cevabı olmayan soruda 'Hiçbiri' seçer, sayfaYok işaretlemez", () => {
    const s = secimYap({}, SORU, []);
    expect(s?.metin).toBe("None fit, authorized service");
    expect(s).not.toHaveProperty("sayfaYok");
  });
  it("soru dosyasındaki `secim` önceliklidir; seçilen seçeneğin parçası da gider", () => {
    expect(secimYap({ secim: "bobbin" }, SORU, [40])).toMatchObject({ metin: "At the bobbin", chunkId: "c41" });
    expect(secimYap({ secim: "hicbiri" }, SORU, [40])?.metin).toBe("None fit, authorized service");
    expect(secimYap({ secim: "yok böyle" }, SORU, [40])).toBeUndefined();
  });
  it("birden çok sayfaya yayılan seçenek kaynağı: aralıktaki beklenen sayfa seçilir", () => {
    const aralikli: ChatAnswer = {
      ...SORU,
      choiceSources: [kaynak("c40", 40), { chunkId: "c59", pageStart: 59, pageEnd: 60, sectionTitle: "Error codes" }, null],
    };
    expect(secimYap({}, aralikli, [60])).toEqual({ metin: "At the bobbin", chunkId: "c59", neden: "beklenen sayfa 59–60" });
    expect(secimYap({}, aralikli, [61])).toMatchObject({ metin: "None fit, authorized service", sayfaYok: true });
  });
  it("kapsar / sayfaYazisi", () => {
    expect(kapsar({ pageStart: 59, pageEnd: 60 }, 60)).toBe(true);
    expect(kapsar({ pageStart: 59, pageEnd: 60 }, 59)).toBe(true);
    expect(kapsar({ pageStart: 59, pageEnd: 60 }, 61)).toBe(false);
    expect(kapsar({ pageStart: 59 }, 60)).toBe(false);
    expect(kapsar({ pageStart: 59, pageEnd: 58 }, 58)).toBe(false);
    expect(sayfaYazisi({ pageStart: 59, pageEnd: 60 })).toBe("59–60");
    expect(sayfaYazisi({ pageStart: 59 })).toBe("59");
  });
  it("choiceSources yoksa (eski sunucu) son seçenek 'Hiçbiri' sayılır, parça gönderilmez", () => {
    const eski = { ...SORU, choiceSources: undefined };
    expect(secimYap({}, eski, [40])).toMatchObject({ metin: "None fit, authorized service", sayfaYok: true });
    expect(secimYap({}, eski, [40])).not.toHaveProperty("chunkId");
  });
  it("teşhis turu: beklenen sayfa seçeneğin bölümünün devamındaysa (tek seçenek) o seçilir; ilk parça yine gönderilir", () => {
    const parcalar = [
      { id: "a1", sectionTitle: "Adjustments", pageStart: 27 },
      { id: "t1", sectionTitle: "Troubleshooting", pageStart: 31 },
      { id: "t2", sectionTitle: "Troubleshooting (part 2)", pageStart: 32 },
      { id: "t3", sectionTitle: "Troubleshooting (Continued)", pageStart: 33 },
      { id: "m1", sectionTitle: "Maintenance", pageStart: 35 },
    ];
    const teshis: ChatAnswer = {
      ...SORU,
      choices: ["Adjustments", "Troubleshooting", "None fit, authorized service"],
      choiceSources: [kaynak("a1", 27), { chunkId: "t1", pageStart: 31, sectionTitle: "Troubleshooting" }, null],
    };
    const aile = (id: string) => bolumParcalari(parcalar, id);
    expect(bolumParcalari(parcalar, "t1").map((x) => x.id)).toEqual(["t1", "t2", "t3"]);
    expect(secimYap({}, teshis, [33], aile)).toMatchObject({ metin: "Troubleshooting", chunkId: "t1" });
    // Bölüm bilgisi verilmezse (netleştirici soru) eski kural: "Hiçbiri".
    expect(secimYap({}, teshis, [33])).toMatchObject({ metin: "None fit, authorized service", sayfaYok: true });
    // Beklenen sayfa hiçbir seçeneğin bölümünde değilse yine "Hiçbiri".
    expect(secimYap({}, teshis, [35], aile)).toMatchObject({ metin: "None fit, authorized service", sayfaYok: true });
    // İki seçeneğin bölümü de kapsıyorsa (belirsiz) seçim yapılmaz, "Hiçbiri".
    const ikisi = { ...teshis, choiceSources: [kaynak("t2", 32), { chunkId: "t1", pageStart: 31, sectionTitle: "Troubleshooting" }, null] };
    expect(secimYap({}, ikisi, [33], aile)).toMatchObject({ metin: "None fit, authorized service" });
  });

  it("kaynaksız seçenek yoksa ve sayfa uymuyorsa seçim yapılmaz (cevapsız sayılır)", () => {
    const hepsiKaynakli = { ...SORU, choices: ["A", "B"], choiceSources: [kaynak("a", 1), kaynak("b", 2)] };
    expect(secimYap({}, hepsiKaynakli, [3])).toBeUndefined();
  });
});

describe("ölçüm aracı anahtar değer denetimi", () => {
  it("anahtardaki sayıların hepsi cevapta geçiyorsa eksik yok", () => {
    expect(anahtarEksik(["150 psi", "ISO VG 46"], "Set it to 150 psi and use ISO VG 46 oil (page 9).")).toEqual([]);
    expect(anahtarEksik(undefined, "x")).toEqual([]);
    expect(anahtarEksik([], "x")).toEqual([]);
  });
  it("farklı ya da eksik sayıyı yakalar (komşu tablo satırı)", () => {
    expect(anahtarEksik(["150 psi", "ISO VG 46"], "Set it to 125 psi, ISO VG 46.")).toEqual(["150 psi"]);
    expect(anahtarEksik(["5,000 sti/min"], "Max speed is 4,000 sti/min.")).toEqual(["5,000 sti/min"]);
  });
  it("ondalık virgül ve binlik ayırıcı dilden bağımsız eşleşir; sözcükler karşılaştırılmaz", () => {
    expect(anahtarEksik(["0.4 mm nozzle"], "Die Düse hat 0,4 mm.")).toEqual([]);
    expect(anahtarEksik(["1,500 rpm"], "1500 dev/dk")).toEqual([]);
    expect(anahtarEksik(["1.500 U/min"], "1,500 rpm")).toEqual([]);
    expect(anahtarEksik(["check valve"], "Çek valfi kontrol edin.")).toEqual([]);
  });
});
