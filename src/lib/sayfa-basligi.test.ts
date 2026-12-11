import { describe, expect, it } from "vitest";
import { sayfaBasligi } from "./sayfa-basligi";

describe("sayfaBasligi", () => {
  it("ad + model · firma", () => {
    expect(sayfaBasligi("Paketleme Makinesi", "PK-200", "Örnek Makine A.Ş.")).toBe("Paketleme Makinesi PK-200 · Örnek Makine A.Ş.");
  });
  it("model adın içindeyse yinelenmez (büyük/küçük harf duyarsız)", () => {
    expect(sayfaBasligi("Original Prusa MINI+", "mini+", "Prusa Research")).toBe("Original Prusa MINI+ · Prusa Research");
  });
  it("firma ya da model yoksa", () => {
    expect(sayfaBasligi("Kabin", "", null)).toBe("Kabin");
    expect(sayfaBasligi("Kabin", "K-1", null)).toBe("Kabin K-1");
  });
});
