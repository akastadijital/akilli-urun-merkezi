import { describe, expect, it } from "vitest";
import { defaultLocale, dict, locales, pickLocale } from "./i18n";

describe("pickLocale", () => {
  it("başlık yoksa varsayılan dili döner", () => expect(pickLocale(null)).toBe(defaultLocale));
  it("q değerine göre seçer", () => expect(pickLocale("en;q=0.5, de;q=0.9")).toBe("de"));
  it("bölge kodunu yok sayar", () => expect(pickLocale("tr-TR,tr;q=0.9")).toBe("tr"));
  it("desteklenmeyen dilde varsayılana düşer", () => expect(pickLocale("fr-FR,ja;q=0.8")).toBe(defaultLocale));
});

describe("dict", () => {
  it("her dilde aynı anahtarlar var", () => {
    const keys = Object.keys(dict.tr).sort();
    for (const l of locales) expect(Object.keys(dict[l]).sort()).toEqual(keys);
  });
});

describe("pickLocale: kalite değerleri", () => {
  it("q=0 dili dışlar; boşluklu q okunur; eşit q'da sıra korunur", () => {
    expect(pickLocale("tr;q=0, de")).toBe("de");
    expect(pickLocale("en; q=0.4, tr; q=0.9")).toBe("tr");
    expect(pickLocale("de, tr")).toBe("de");
    expect(pickLocale("fr, tr;q=abc")).toBe(defaultLocale);
  });
});
