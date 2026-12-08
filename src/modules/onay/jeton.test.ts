import { describe, expect, it } from "vitest";
import { jetonGecerliMi, jetonOzeti, jetonUret, onayAdresi } from "./jeton";

describe("onay jetonu", () => {
  it("43 karakterlik base64url üretir; her seferinde farklı; özeti 64 hex", () => {
    const a = jetonUret();
    const b = jetonUret();
    expect(a.jeton).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a.jeton).not.toBe(b.jeton);
    expect(a.ozet).toMatch(/^[0-9a-f]{64}$/);
    expect(jetonOzeti(a.jeton)).toBe(a.ozet);
    expect(a.ozet).not.toContain(a.jeton);
  });
  it("biçim denetimi: kısa, uzun, ve yol/SQL karakterleri reddedilir", () => {
    expect(jetonGecerliMi(jetonUret().jeton)).toBe(true);
    for (const kotu of ["", "abc", "a".repeat(42), "a".repeat(44), `${"a".repeat(42)}/`, `${"a".repeat(41)}'--`, 5, null, undefined]) {
      expect(jetonGecerliMi(kotu)).toBe(false);
    }
  });
  it("adres: site varsa tam, yoksa yol", () => {
    expect(onayAdresi("https://ornek.com", "J")).toBe("https://ornek.com/onay/J");
    expect(onayAdresi(null, "J")).toBe("/onay/J");
  });
});
