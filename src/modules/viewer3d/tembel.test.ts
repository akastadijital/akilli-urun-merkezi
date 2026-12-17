import { describe, expect, it } from "vitest";
import { boyutMetni, OTOMATIK_BAYT, otomatikYuklensinMi, UCG_BAYT } from "./ModelViewer3D";

describe("3D'nin kendiliğinden yüklenmesi (mobil veri)", () => {
  it("küçük model ve hızlı bağlantı: kendiliğinden", () => {
    expect(otomatikYuklensinMi(7164, { effectiveType: "4g" })).toBe(true);
    expect(otomatikYuklensinMi(null, undefined)).toBe(true);
  });
  it("veri tasarrufu ya da 2G: dokununca", () => {
    expect(otomatikYuklensinMi(7164, { saveData: true, effectiveType: "4g" })).toBe(false);
    for (const e of ["slow-2g", "2g"]) expect(otomatikYuklensinMi(7164, { effectiveType: e }), e).toBe(false);
  });
  it("3G tahmininde yalnızca boyutu bilinen küçük model kendiliğinden (tahmin masaüstünde de 3g diyebilir)", () => {
    expect(otomatikYuklensinMi(7164, { effectiveType: "3g" })).toBe(true);
    expect(otomatikYuklensinMi(UCG_BAYT, { effectiveType: "3g", type: "wifi" })).toBe(true);
    expect(otomatikYuklensinMi(UCG_BAYT + 1, { effectiveType: "3g", type: "wifi" })).toBe(false);
    expect(otomatikYuklensinMi(null, { effectiveType: "3g" })).toBe(false);
  });
  it("büyük model yalnızca Wi-Fi/kabloda kendiliğinden; tür bilinmiyorsa dokununca", () => {
    const b = OTOMATIK_BAYT + 1;
    expect(otomatikYuklensinMi(b, { effectiveType: "4g", type: "cellular" })).toBe(false);
    expect(otomatikYuklensinMi(b, { effectiveType: "4g" })).toBe(false);
    expect(otomatikYuklensinMi(b, undefined)).toBe(false);
    expect(otomatikYuklensinMi(b, { effectiveType: "4g", type: "wifi" })).toBe(true);
    expect(otomatikYuklensinMi(b, { type: "ethernet" })).toBe(true);
    expect(otomatikYuklensinMi(OTOMATIK_BAYT, undefined)).toBe(true);
  });
  it("boyut kullanıcının dilinde", () => {
    expect(boyutMetni(4752924, "tr")).toBe("4,5 MB");
    expect(boyutMetni(4752924, "en")).toBe("4.5 MB");
    expect(boyutMetni(7164, "de")).toBe("7 KB");
    expect(boyutMetni(10, "tr")).toBe("1 KB");
  });
});
