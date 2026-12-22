import { describe, expect, it } from "vitest";
import { gecerliStok, parcaAdi, parcaDenetle } from "./parca";

const p = { tag: "x", label: "Basınç sensörü", labels: { en: "Pressure sensor", de: "Drucksensor", fr: " " } };

describe("parça adı", () => {
  it("sayfanın dili, yoksa İngilizce, o da yoksa ana ad", () => {
    expect(parcaAdi(p, "tr")).toBe("Basınç sensörü");
    expect(parcaAdi(p, "de")).toBe("Drucksensor");
    expect(parcaAdi(p, "fr")).toBe("Pressure sensor");
    expect(parcaAdi({ label: "Gövde", labels: {} }, "ar")).toBe("Gövde");
    expect(parcaAdi({ label: "Gövde", labels: null }, "en")).toBe("Gövde");
  });
});

describe("stok: eski bilgi gösterilmez", () => {
  const s = (stock_date: string | null, stock_status = "stokta") => gecerliStok({ ...p, stock_status, lead_days: 2, stock_date }, "2026-12-22");
  it("30 gün içinde girilen bilgi tarihiyle döner", () => {
    expect(s("2026-12-22")).toEqual({ durum: "stokta", gun: 2, tarih: "2026-12-22" });
    expect(s("2026-11-22")).not.toBeNull();
  });
  it("31 günlük, tarihsiz, gelecekteki ya da bilinmeyen durum gösterilmez", () => {
    for (const d of ["2026-11-21", null, "2026-12-23"]) expect(s(d), String(d)).toBeNull();
    expect(s("2026-12-22", "var")).toBeNull();
  });
});

describe("panel formu denetimi", () => {
  const d = (o: Record<string, string>) => parcaDenetle((a) => o[a] ?? "");
  it("geçerli form: boşluklar sadeleşir, boş çeviri yazılmaz", () => {
    expect(d({ ad: "  Ana  servo ", ad_en: "Main servo", ad_fr: " ", sku: "420-SRV-750", stok: "tedarik", gun: "5" })).toEqual({
      deger: { label: "Ana servo", labels: { en: "Main servo" }, sku: "420-SRV-750", stock_status: "tedarik", lead_days: 5 },
    });
    expect(d({ ad: "Gövde" })).toEqual({ deger: { label: "Gövde", labels: {}, sku: null, stock_status: null, lead_days: null } });
  });
  it.each([
    [{ ad: "" }, /boş olamaz/],
    [{ ad: "x".repeat(81) }, /80 karakter/],
    [{ ad: "A", sku: "<b>1</b>" }, /Parça numarası/],
    [{ ad: "A", sku: "12-" }, /Parça numarası/],
    [{ ad: "A", stok: "var" }, /Stok durumu/],
    [{ ad: "A", stok: "stokta", gun: "0" }, /1 ile 365/],
    [{ ad: "A", stok: "stokta", gun: "-2" }, /1 ile 365/],
    [{ ad: "A", gun: "3" }, /stok durumunu/],
  ] as [Record<string, string>, RegExp][])("%j reddedilir", (o, hata) => {
    const r = d(o);
    expect("hata" in r && r.hata).toMatch(hata);
  });
});
