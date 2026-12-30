import { describe, expect, it } from "vitest";
import { hesapla, plakadanCikan, sayiOku } from "./hesap";

// 300 × 200 cm = 6 m², 100,00/m²
const p = { enCm: 300, boyCm: 200, stok: 10, m2Sent: 10_000 };

describe("hesapla", () => {
  it("m²: fire eklenir, plaka yukarı yuvarlanır, tutar alınan bütün plakalardan", () => {
    expect(hesapla(p, { m2: 20 }, "duz", 10)).toEqual({
      netM2: 20, gerekliM2: 22, plaka: 4, alinanM2: 24, tutarSent: 240_000, eksik: 0, sigmayan: [], kesimBelirledi: false,
    });
  });
  it("tam bölünen alan ondalık hatayla fazladan plaka istemez", () => {
    expect(hesapla(p, { m2: 60 }, "duz", 10)!.plaka).toBe(11);
    expect(hesapla(p, { m2: 5 }, "duz", 20)!.plaka).toBe(1);
    expect(hesapla(p, { m2: 6.0001 }, "duz", 0)!.plaka).toBe(2);
  });
  it("kelebek: 2'nin ve 4'ün katı", () => {
    expect(hesapla(p, { m2: 14 }, "duz", 0)!.plaka).toBe(3);
    expect(hesapla(p, { m2: 14 }, "ikili", 0)!.plaka).toBe(4);
    expect(hesapla(p, { m2: 26 }, "dortlu", 0)!.plaka).toBe(8);
  });
  it("plakadan tek çıkan parçada alan değil kesim belirler", () => {
    // 10 tezgâh 200 × 160: alan 32 m² → 6 plaka derdi, oysa plakadan 1 tane çıkar.
    const s = hesapla(p, { parcalar: [{ enCm: 200, boyCm: 160, adet: 10 }] }, "duz", 0)!;
    expect(s).toMatchObject({ netM2: 32, plaka: 10, kesimBelirledi: true });
  });
  it("parça döndürülerek de sığar", () => {
    expect(plakadanCikan(p, { enCm: 100, boyCm: 150 })).toBe(4);
    expect(plakadanCikan(p, { enCm: 150, boyCm: 250 })).toBe(1);
    expect(plakadanCikan(p, { enCm: 301, boyCm: 10 })).toBe(0);
  });
  it("sığmayan satır (duvar) alanıyla sayılır ve bildirilir", () => {
    const s = hesapla(p, { parcalar: [{ enCm: 100, boyCm: 100, adet: 1 }, { enCm: 600, boyCm: 280, adet: 1 }] }, "duz", 0)!;
    expect(s).toMatchObject({ netM2: 17.8, plaka: 3, sigmayan: [1], kesimBelirledi: false });
  });
  it("stok yetmezse eksiği söyler", () => {
    expect(hesapla(p, { m2: 70 }, "duz", 0)).toMatchObject({ plaka: 12, eksik: 2 });
  });
  it("geçersiz ölçü ve fire: null", () => {
    for (const m2 of [0, -1, Number.NaN, Infinity, 100_001]) expect(hesapla(p, { m2 }, "duz", 10)).toBeNull();
    for (const fire of [-1, 51, Number.NaN]) expect(hesapla(p, { m2: 1 }, "duz", fire)).toBeNull();
    for (const parcalar of [[], [{ enCm: 0, boyCm: 1, adet: 1 }], [{ enCm: 1, boyCm: 1, adet: 1.5 }], Array(7).fill({ enCm: 1, boyCm: 1, adet: 1 })])
      expect(hesapla(p, { parcalar }, "duz", 10)).toBeNull();
  });
});

describe("sayiOku", () => {
  it("virgül, nokta, Arap ve Fars rakamı", () => {
    expect(["12,5", "12.5", "١٢٫٥", "۱۲.۵", " 40 "].map(sayiOku)).toEqual([12.5, 12.5, 12.5, 12.5, 40]);
  });
  it("belirsiz yazım tahmin edilmez", () => {
    for (const s of ["", "-1", "1.200,5", "1,2,3", "12a", "1e5"]) expect(sayiOku(s)).toBeNull();
  });
});
