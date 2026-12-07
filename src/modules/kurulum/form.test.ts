import { describe, expect, it } from "vitest";
import { firmaFormuDenetle, kilavuzFormuDenetle, urunFormuDenetle } from "./form";

const bos = new Set<string>();
const firma = (o: Partial<Parameters<typeof firmaFormuDenetle>[0]> = {}) => ({
  ad: "Örnek Makine A.Ş.",
  slug: "ornek-makine",
  logoVar: true,
  ...o,
});

describe("firmaFormuDenetle", () => {
  it("geçerli form hatasız", () => {
    expect(firmaFormuDenetle(firma(), bos, false)).toEqual({});
  });
  it("ad boş", () => {
    expect(firmaFormuDenetle(firma({ ad: "  " }), bos, false).ad).toBe("Firma unvanı gerekli.");
  });
  it("logo yok", () => {
    expect(firmaFormuDenetle(firma({ logoVar: false }), bos, false).logo).toBe("Logo gerekli.");
  });
  it("testte servis kanalı boş geçer; canlıda ikisi de boşsa hata", () => {
    expect(firmaFormuDenetle(firma({ whatsapp: "", eposta: "" }), bos, false)).toEqual({});
    expect(firmaFormuDenetle(firma({ whatsapp: "", eposta: "" }), bos, true).whatsapp).toBe(
      "Canlıda en az bir servis kanalı gerekli.",
    );
    expect(firmaFormuDenetle(firma({ eposta: "servis@ornek.com" }), bos, true)).toEqual({});
    expect(firmaFormuDenetle(firma({ whatsapp: "905321234567" }), bos, true)).toEqual({});
  });
  it("e-posta ve WhatsApp biçimi", () => {
    expect(firmaFormuDenetle(firma({ eposta: "servis@" }), bos, false).eposta).toBe(
      "E-posta biçimi geçersiz (ör. servis@firma.com).",
    );
    expect(firmaFormuDenetle(firma({ whatsapp: "+90 532 123" }), bos, false).whatsapp).toBe(
      "Ülke koduyla, yalnızca rakam yazın (ör. 905321234567).",
    );
  });
  it("adres: dolu, biçim, ayrılmış", () => {
    expect(firmaFormuDenetle(firma(), new Set(["ornek-makine"]), false).slug).toBe("Bu adres kullanılıyor.");
    expect(firmaFormuDenetle(firma({ slug: "Örnek" }), bos, false).slug).toMatch(/^Adres yalnızca küçük harf/);
    expect(firmaFormuDenetle(firma({ slug: "yeni" }), bos, false).slug).toBe("Bu adres panelde ayrılmış; başka bir adres seçin.");
  });
  it("unvan en çok 200 karakter", () => {
    expect(firmaFormuDenetle(firma({ ad: "a".repeat(200) }), bos, false)).toEqual({});
    expect(firmaFormuDenetle(firma({ ad: "a".repeat(201) }), bos, false).ad).toBe("En çok 200 karakter.");
  });
});

describe("urunFormuDenetle", () => {
  const u = (slug: string, o: Partial<{ ad: string; model: string }> = {}) => ({ ad: "Pres", model: "PK-200", slug, ...o });
  it("ürün yok", () => {
    expect(urunFormuDenetle([], bos)).toEqual({ urunler: "En az bir ürün ekleyin." });
  });
  it("geçerli liste hatasız", () => {
    expect(urunFormuDenetle([u("pk-200"), u("pk-300")], bos)).toEqual({});
  });
  it("ad ve model zorunlu", () => {
    const h = urunFormuDenetle([u("pk-200", { ad: "", model: " " })], bos);
    expect(h["urunler.0.ad"]).toBe("Ürün adı gerekli.");
    expect(h["urunler.0.model"]).toBe("Model gerekli.");
  });
  it("ad, model, seri en çok 200 karakter", () => {
    const uzun = "a".repeat(201);
    const h = urunFormuDenetle([{ ...u("pk-200", { ad: uzun, model: uzun }), seri: uzun }], bos);
    expect(h).toEqual({
      "urunler.0.ad": "En çok 200 karakter.",
      "urunler.0.model": "En çok 200 karakter.",
      "urunler.0.seri": "En çok 200 karakter.",
    });
    expect(urunFormuDenetle([{ ...u("pk-200", { ad: "a".repeat(200) }), seri: "a".repeat(200) }], bos)).toEqual({});
  });
  it("aynı adres iki üründe: ikincisinde hata", () => {
    const h = urunFormuDenetle([u("pk-200"), u("pk-200")], bos);
    expect(h["urunler.0.slug"]).toBeUndefined();
    expect(h["urunler.1.slug"]).toBe("Bu adres başka bir üründe de var.");
  });
  it("dolu ve biçimsiz adres", () => {
    const h = urunFormuDenetle([u("pk-200"), u("PK 300")], new Set(["pk-200"]));
    expect(h["urunler.0.slug"]).toBe("Bu adres kullanılıyor.");
    expect(h["urunler.1.slug"]).toMatch(/^Adres yalnızca küçük harf/);
  });
});

describe("kilavuzFormuDenetle", () => {
  const k = (o: Partial<Parameters<typeof kilavuzFormuDenetle>[0]> = {}) => ({
    dil: "tr",
    revizyon: "Rev. 3",
    tarih: "2026-12-01",
    pdfVar: true,
    ...o,
  });
  it("geçerli form hatasız", () => {
    expect(kilavuzFormuDenetle(k())).toEqual({});
    expect(kilavuzFormuDenetle(k({ dil: "de" }))).toEqual({});
  });
  it("dil, revizyon, tarih, PDF ayrı hatalar", () => {
    const h = kilavuzFormuDenetle({ dil: "fr", revizyon: "", tarih: "01.12.2026", pdfVar: false });
    expect(h).toEqual({
      dil: "Dil seçin: Türkçe, İngilizce ya da Almanca.",
      revizyon: "Revizyon gerekli.",
      tarih: "Tarih YYYY-AA-GG biçiminde olmalı.",
      pdf: "Kılavuz PDF'i gerekli.",
    });
  });
  it("revizyon en çok 200 karakter", () => {
    expect(kilavuzFormuDenetle(k({ revizyon: "r".repeat(201) })).revizyon).toBe("En çok 200 karakter.");
    expect(kilavuzFormuDenetle(k({ revizyon: "r".repeat(200) }))).toEqual({});
  });
  it("var olmayan tarih reddedilir", () => {
    expect(kilavuzFormuDenetle(k({ tarih: "2026-02-31" })).tarih).toBe("Tarih YYYY-AA-GG biçiminde olmalı.");
  });
});
