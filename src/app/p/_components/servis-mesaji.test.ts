import { describe, expect, it } from "vitest";
import { ozetBirlestir, servisBaglantisi } from "./servis-mesaji";

const etiket = { soru: "Sorun", ozet: "Özet", adres: "Ürün sayfası" };
const temel = `https://wa.me/905551112233?text=${encodeURIComponent("Merhaba, PK-200 için servis desteği istiyorum.")}`;
const metin = (u: string | null) => new URL(u!).searchParams.get("text");

describe("servisBaglantisi", () => {
  it("WhatsApp metnine soru, özet ve ürün adresini ekler", () => {
    const u = servisBaglantisi(temel, {
      soru: "  makine   E-12 verdi\nduruyor ",
      ozet: "kod: e-12 · yakın bölüm: Hata kodları",
      adres: "https://ornek.test/p/pk-200",
      etiket,
    });
    expect(metin(u)).toBe(
      "Merhaba, PK-200 için servis desteği istiyorum.\nSorun: makine E-12 verdi duruyor\nÖzet: kod: e-12 · yakın bölüm: Hata kodları\nÜrün sayfası: https://ornek.test/p/pk-200",
    );
    expect(u!.startsWith("https://wa.me/905551112233?")).toBe(true);
  });

  it("ek yoksa ya da WhatsApp değilse bağlantı aynen döner", () => {
    expect(servisBaglantisi(temel, { etiket })).toBe(temel);
    expect(servisBaglantisi("tel:+90500", { soru: "x", etiket })).toBe("tel:+90500");
  });
  it("yalnız e-postası olan firmada gövdeye eklenir (boşluk %20, satır sonu CRLF)", () => {
    const u = servisBaglantisi("mailto:s@ornek.test?subject=S&body=Merhaba", { soru: "ısı yok", adres: "https://o.test/p/x", etiket })!;
    expect(u.startsWith("mailto:s@ornek.test?subject=S&body=")).toBe(true);
    expect(u).not.toContain("+");
    expect(decodeURIComponent(u.split("body=")[1])).toBe("Merhaba\r\nSorun: ısı yok\r\nÜrün sayfası: https://o.test/p/x");
    expect(servisBaglantisi("https://wa.me.kotu.test/90?text=a", { soru: "x", etiket })).toBe("https://wa.me.kotu.test/90?text=a");
    expect(servisBaglantisi("bozuk adres", { soru: "x", etiket })).toBe("bozuk adres");
    expect(servisBaglantisi(null, { soru: "x", etiket })).toBeNull();
  });

  it("http(s) olmayan adres eklenmez; uzun soru ve toplam metin kırpılır", () => {
    const u = servisBaglantisi(temel, { soru: "a".repeat(2000), adres: "javascript:alert(1)", etiket });
    const m = metin(u)!;
    expect(m).not.toContain("javascript:");
    expect(m).toContain("Sorun: " + "a".repeat(299) + "…");
    expect(m.length).toBeLessThanOrEqual(1200);
  });

  it("metin parametresi yoksa yalnızca ek satırlar yazılır", () => {
    expect(metin(servisBaglantisi("https://wa.me/905551112233", { ozet: "parça: pompa", etiket }))).toBe("Özet: parça: pompa");
  });
});

describe("ozetBirlestir", () => {
  it("seçili parçanın görünen adı sunucu özetinin önüne eklenir; ikisi de boşsa undefined", () => {
    expect(ozetBirlestir("Pressure sensor", "code: E-12 · related section: Error codes", "part")).toBe(
      "part: Pressure sensor · code: E-12 · related section: Error codes",
    );
    expect(ozetBirlestir(undefined, "kod: E-12", "parça")).toBe("kod: E-12");
    expect(ozetBirlestir("  Basınç\n sensörü ", undefined, "parça")).toBe("parça: Basınç sensörü");
    expect(ozetBirlestir(undefined, undefined, "parça")).toBeUndefined();
    expect(ozetBirlestir("", "  ", "parça")).toBeUndefined();
  });
});
