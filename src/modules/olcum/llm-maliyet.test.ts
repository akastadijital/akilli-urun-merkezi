import { describe, expect, it } from "vitest";
import { dolarHesapla, maliyetTopla } from "./llm-maliyet";

describe("LLM maliyet tahmini", () => {
  it("Haiku 5.5: 1M giriş 0,10 $, 1M çıkış 0,50 $, önbellek okuma girişin 0,1 katı", () => {
    expect(dolarHesapla("claude:claude-haiku-5-5", { giris: 1_000_000, cikis: 0, onbellekOkuma: 0, onbellekYazma: 0 })).toBeCloseTo(0.1);
    expect(dolarHesapla("claude:claude-haiku-5-5", { giris: 0, cikis: 1_000_000, onbellekOkuma: 0, onbellekYazma: 0 })).toBeCloseTo(0.5);
    expect(dolarHesapla("claude:claude-haiku-5-5", { giris: 0, cikis: 0, onbellekOkuma: 1_000_000, onbellekYazma: 1_000_000 })).toBeCloseTo(0.135);
  });

  it("bilinmeyen model null (uydurma fiyat yok)", () => {
    expect(dolarHesapla("gemini:gemini-3.8-flash", { giris: 1000, cikis: 1000, onbellekOkuma: 0, onbellekYazma: 0 })).toBeNull();
  });

  it("günleri model başına toplar; fiyatsız model toplama ve cevap başına ortalamaya girmez", () => {
    const t = maliyetTopla([
      { llm_model: "claude:claude-haiku-5-5", cevap: "2", cagri: "3", giris: "1000000", cikis: "0", onbellek_okuma: "0", onbellek_yazma: "0" },
      { llm_model: "claude:claude-haiku-5-5", cevap: 2, cagri: 4, giris: 0, cikis: 1_000_000, onbellek_okuma: 0, onbellek_yazma: 0 },
      { llm_model: "gemini:x", cevap: 5, cagri: 5, giris: 10, cikis: 10, onbellek_okuma: 0, onbellek_yazma: 0 },
      { llm_model: null, cevap: 1, cagri: -4, giris: "abc", cikis: 1, onbellek_okuma: 0, onbellek_yazma: 0 },
    ]);
    expect(t.satirlar[0]).toMatchObject({ model: "claude:claude-haiku-5-5", cevap: 4, cagri: 7, giris: 1_000_000, cikis: 1_000_000 });
    expect(t.satirlar[0].dolar).toBeCloseTo(0.6);
    expect(t.dolar).toBeCloseTo(0.6);
    expect(t.cevap).toBe(10);
    expect(t.cevapBasina).toBeCloseTo(0.15);
    expect(t.fiyatsizModel).toBe(true);
    expect(t.satirlar.find((s) => s.model === "bilinmiyor")).toMatchObject({ cagri: 0, giris: 0, dolar: null });
  });

  it("boş veri: satır yok, ortalama yok", () => {
    expect(maliyetTopla([])).toEqual({ satirlar: [], dolar: 0, cevap: 0, cevapBasina: null, fiyatsizModel: false });
  });
});
