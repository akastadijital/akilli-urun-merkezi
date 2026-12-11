import { describe, expect, it } from "vitest";
import { kayitliDegerler } from "./kayitliDegerler";

describe("kayitliDegerler", () => {
  it("kayıttan sonra veritabanına yazılan sade biçimi verir", () => {
    expect(kayitliDegerler({ adim: "tamam", whatsapp: "905000000000", eposta: "servis@example.com" })).toEqual({
      whatsapp: "905000000000",
      eposta: "servis@example.com",
    });
  });
  it("boşaltılan kanal boş metin olur", () => {
    expect(kayitliDegerler({ adim: "tamam", whatsapp: null, eposta: "servis@example.com" })).toEqual({ whatsapp: "", eposta: "servis@example.com" });
  });
  it("hata ya da ilk durumda alanlara dokunulmaz", () => {
    expect(kayitliDegerler({ adim: "bos" })).toBeNull();
    expect(kayitliDegerler({ adim: "hata", hatalar: { whatsapp: "x" } })).toBeNull();
  });
});
