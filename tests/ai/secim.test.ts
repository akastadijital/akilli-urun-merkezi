import { describe, expect, it } from "vitest";
import type { ChatAnswer } from "../../src/lib/contracts";
import { kapsar, sayfaYazisi, secimYap } from "../../scripts/ai/secim";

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
  it("kaynaksız seçenek yoksa ve sayfa uymuyorsa seçim yapılmaz (cevapsız sayılır)", () => {
    const hepsiKaynakli = { ...SORU, choices: ["A", "B"], choiceSources: [kaynak("a", 1), kaynak("b", 2)] };
    expect(secimYap({}, hepsiKaynakli, [3])).toBeUndefined();
  });
});
