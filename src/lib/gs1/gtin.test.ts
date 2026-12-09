import { describe, expect, it } from "vitest";
import { digitalLinkAdresi, gtin14, gtinGecerli, seriGecerli } from "./gtin";

describe("GTIN", () => {
  it("bilinen geçerli kodlar", () => {
    expect(gtinGecerli("4006381333931")).toBe(true); // EAN-13
    expect(gtinGecerli("04006381333931")).toBe(true); // GTIN-14
    expect(gtinGecerli("036000291452")).toBe(true); // UPC-A
    expect(gtinGecerli("96385074")).toBe(true); // EAN-8
  });
  it("yanlış sağlama basamağı, uzunluk ve karakter reddedilir", () => {
    for (const k of ["4006381333932", "123", "", "40063813339311", "abcdefgh", "4006381333 931", "4006381333931\n"])
      expect(gtinGecerli(k), k).toBe(false);
  });
  it("gtin14: sıfırla tamamlar, boşluk/tire temizler, geçersizse null", () => {
    expect(gtin14("4006381333931")).toBe("04006381333931");
    expect(gtin14(" 4006-3813-33931 ")).toBe("04006381333931");
    expect(gtin14("96385074")).toBe("00000096385074");
    expect(gtin14("4006381333932")).toBeNull();
  });
  it("seri no", () => {
    expect(seriGecerli("A-123_4.5")).toBe(true);
    for (const s of ["", "a b", "a/b", "x".repeat(21), "../x"]) expect(seriGecerli(s), s).toBe(false);
  });
  it("Digital Link adresi", () => {
    expect(digitalLinkAdresi("https://x.example/", "4006381333931")).toBe("https://x.example/01/04006381333931");
    expect(digitalLinkAdresi("https://x.example", "4006381333931", "SN1")).toBe("https://x.example/01/04006381333931/21/SN1");
    expect(digitalLinkAdresi("https://x.example", "123")).toBeNull();
    expect(digitalLinkAdresi("https://x.example", "4006381333931", "a/b")).toBeNull();
  });
});
