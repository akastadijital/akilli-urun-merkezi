import { describe, expect, it } from "vitest";
import { isaret, metinDurumu, satirlaraBol } from "./tanima";

const w = (text: string, x0: number, x1: number, confidence = 95) => ({ text, confidence, bbox: { x0, x1, y0: 100, y1: 120 } });
const satir = (words: ReturnType<typeof w>[], rowHeight = 20) => ({ words, baseline: { x0: 0, y0: 118, x1: 500, y1: 118 }, rowAttributes: { rowHeight } });
const blok = (...lines: ReturnType<typeof satir>[]) => [{ paragraphs: [{ lines }] }];

describe("taranmış kılavuz", () => {
  it("metin durumu: tamamı taranmış, karışık, normal", () => {
    expect(metinDurumu([0, 3, 0])).toEqual({ taranmis: true, metinsiz: [1, 2, 3] });
    expect(metinDurumu([900, 0, 800])).toEqual({ taranmis: false, metinsiz: [2] });
    expect(metinDurumu([900, 700])).toEqual({ taranmis: false, metinsiz: [] });
    expect(metinDurumu([])).toEqual({ taranmis: false, metinsiz: [] });
  });

  it("tablo satırı sütun boşluğundan bölünür, sözcük arası bölünmez", () => {
    const r = satirlaraBol(blok(satir([w("Çalışma", 10, 80), w("basıncı", 88, 150), w("6", 300, 310, 60), w("bar", 318, 350)])));
    expect(r.map((s) => [s.metin, s.guven])).toEqual([["Çalışma basıncı", 95], ["6 bar", 60]]);
  });

  it("yalnız çizgi/leke olan satır atılır; uyarı ve sayı satırı kalır", () => {
    const r = satirlaraBol(blok(satir([w("—|", 10, 30, 10)]), satir([w("DİKKAT", 10, 80, 5)]), satir([w("8", 10, 20, 0)])));
    expect(r.map((s) => s.metin)).toEqual(["DİKKAT", "8"]);
  });

  it("gövde boyuna yakın satırlar eşitlenir, başlık büyük kalır", () => {
    const r = satirlaraBol(blok(satir([w("a", 0, 9)], 20), satir([w("b", 0, 9)], 24), satir([w("c", 0, 9)], 20), satir([w("BAŞLIK", 0, 90)], 40)));
    expect(r.map((s) => s.boy)).toEqual([20, 20, 20, 40]);
  });

  it("işaret: emin olunmayan ve rakamlı satır", () => {
    expect(isaret({ metin: "Kapağı açın", guven: 95 })).toBeNull();
    expect(isaret({ metin: "Kapağı açın", guven: 60 })).toBe("belirsiz");
    expect(isaret({ metin: "6 bar", guven: 96 })).toBe("rakam");
  });
  it("boş motor çıktısı", () => expect(satirlaraBol(null)).toEqual([]));
});
