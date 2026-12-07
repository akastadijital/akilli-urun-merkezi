import { describe, expect, it } from "vitest";
import { adresDenetle, slugOner } from "./adres";

describe("slugOner", () => {
  it("Türkçe harfleri çevirir, şirket eklerini atar", () => {
    expect(slugOner("Örnek Makine San. ve Tic. A.Ş.")).toBe("ornek-makine");
    expect(slugOner("Çağ Isı Şti.")).toBe("cag-isi");
    expect(slugOner("Örnek Makine A.Ş.")).toBe("ornek-makine");
  });
  it("en çok 80 karakter, sonda tire yok", () => {
    const s = slugOner(`${"a".repeat(79)} bbbbbbbb`);
    expect(s.length).toBeLessThanOrEqual(80);
    expect(s.endsWith("-")).toBe(false);
    expect(slugOner("abcdefghi ".repeat(10)).endsWith("-")).toBe(false);
  });
});

describe("adresDenetle", () => {
  it("kullanılan, bozuk ve geçerli adres", () => {
    expect(adresDenetle("ornek-makine", new Set(["ornek-makine"]))).toBe("Bu adres kullanılıyor");
    expect(adresDenetle("A_b", new Set())).toMatch(/küçük harf/);
    expect(adresDenetle("ornek-makine", new Set())).toBeNull();
  });
});
