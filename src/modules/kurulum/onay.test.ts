import { describe, expect, it } from "vitest";
import { TEST_ONAY_ONEKI, onayDenetle, onaylayanMetni, qrMetni } from "./onay";

describe("onaylayanMetni", () => {
  it("TEST ortamında önekli", () =>
    expect(onaylayanMetni("TEST", "Ayşe Kaya", "Teknik Müdür")).toBe(
      "TEST — üretici onayı değildir: Ayşe Kaya, Teknik Müdür",
    ));
  it("GELİŞTİRME ortamında da önekli", () =>
    expect(onaylayanMetni("GELİŞTİRME", "Ayşe Kaya", "Teknik Müdür")).toBe(`${TEST_ONAY_ONEKI}: Ayşe Kaya, Teknik Müdür`));
  it("CANLI ortamında önek yok", () =>
    expect(onaylayanMetni("CANLI", "Ayşe Kaya", "Teknik Müdür")).toBe("Ayşe Kaya, Teknik Müdür"));
  it("boşlukları kırpar", () => expect(onaylayanMetni("CANLI", "  Ayşe Kaya ", " Teknik Müdür ")).toBe("Ayşe Kaya, Teknik Müdür"));
  it("boşluk ve denetim karakterlerini teke indirir", () =>
    expect(onaylayanMetni("CANLI", "Ayşe\n\t  Kaya\u0000", "Teknik\r\nMüdür")).toBe("Ayşe Kaya, Teknik Müdür"));
  it("önek sabiti", () => expect(TEST_ONAY_ONEKI).toBe("TEST — üretici onayı değildir"));
});

describe("onayDenetle", () => {
  it("dolu ad ve unvan: hata yok", () => expect(onayDenetle("Ayşe Kaya", "Teknik Müdür")).toEqual({}));
  it("boş ad ve unvan: alan hataları", () =>
    expect(onayDenetle(" ", "")).toEqual({ ad: "Onaylayanın adı gerekli.", unvan: "Unvan gerekli." }));
  it("200 karakterden uzun", () =>
    expect(onayDenetle("a".repeat(201), "b".repeat(201))).toEqual({ ad: "En çok 200 karakter.", unvan: "En çok 200 karakter." }));
});

describe("qrMetni", () => {
  it("site adresi varsa tam adres", () => expect(qrMetni("https://ornek.com", "pk-200")).toBe("https://ornek.com/p/pk-200"));
  it("yoksa kalıcı yol", () => expect(qrMetni(null, "pk-200")).toBe("/p/pk-200"));
});
