import { describe, expect, it } from "vitest";
import { rastgeleYetki, yetkiBasligi } from "./yetki";

describe("yetki", () => {
  it("iki çağrıda farklı değer üretir", () => {
    const a = rastgeleYetki();
    const b = rastgeleYetki();
    expect(a.parola).not.toBe(b.parola);
    expect(a.parola).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
  it("Basic başlığı üretir", () => {
    expect(yetkiBasligi({ kullanici: "a", parola: "b" })).toBe("Basic YTpi");
  });
});
