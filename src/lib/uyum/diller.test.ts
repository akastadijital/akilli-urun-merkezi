import { describe, expect, it } from "vitest";
import { dilAdi, hedefDilleriAyristir } from "./diller";

describe("hedefDilleriAyristir", () => {
  it("ayraçlar, büyük harf, tekrar", () => {
    expect(hedefDilleriAyristir(" tr, DE; fr  en/tr ")).toEqual({ tamam: true, diller: ["tr", "de", "fr", "en"] });
  });
  it("boş girdi = boş liste (bilinmiyor)", () => {
    expect(hedefDilleriAyristir("  ")).toEqual({ tamam: true, diller: [] });
  });
  it.each(["türkçe", "tur", "t", "t1", "tr-TR", "'; drop table products; --"])("geçersiz: %s", (g) => {
    expect(hedefDilleriAyristir(g).tamam).toBe(false);
  });
  it("en çok 30 dil", () => {
    const otuzBir = Array.from({ length: 31 }, (_, i) => String.fromCharCode(97 + Math.floor(i / 26), 97 + (i % 26))).join(",");
    expect(hedefDilleriAyristir(otuzBir).tamam).toBe(false);
  });
});

describe("dilAdi", () => {
  it("Türkçe ad, bilinmeyen kod olduğu gibi", () => {
    expect(dilAdi("de")).toBe("Almanca");
    expect(dilAdi("fr")).toBe("Fransızca");
    expect(dilAdi("xx")).toBe("xx");
  });
});
