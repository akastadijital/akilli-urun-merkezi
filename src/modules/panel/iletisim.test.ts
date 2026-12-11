import { describe, expect, it } from "vitest";
import { iletisimDenetle } from "./iletisim";

describe("iletisimDenetle", () => {
  it("WhatsApp'ı rakama indirger, e-postayı küçük harfe çevirir", () => {
    expect(iletisimDenetle({ whatsapp: " +90 (532) 123-45.67 ", eposta: " Servis@Firma.COM ", yayindaUrunVar: true })).toEqual({
      tamam: true,
      whatsapp: "905321234567",
      eposta: "servis@firma.com",
    });
  });

  it("boş alan null olur; yayında ürün yoksa ikisi de boş olabilir", () => {
    expect(iletisimDenetle({ whatsapp: "", eposta: "  ", yayindaUrunVar: false })).toEqual({ tamam: true, whatsapp: null, eposta: null });
    expect(iletisimDenetle({ eposta: "a@b.co", yayindaUrunVar: true })).toEqual({ tamam: true, whatsapp: null, eposta: "a@b.co" });
  });

  it("yayında ürünü olan firmada iki kanal birden boşaltılamaz", () => {
    const r = iletisimDenetle({ whatsapp: "", eposta: "", yayindaUrunVar: true });
    expect(r.tamam).toBe(false);
    if (!r.tamam) expect(r.hatalar.whatsapp).toMatch(/en az bir servis kanalı/);
  });

  it("geçersiz biçimleri reddeder", () => {
    for (const whatsapp of ["0532123456", "12345", "90abc5321234", "9".repeat(16)]) {
      const r = iletisimDenetle({ whatsapp, eposta: "a@b.co", yayindaUrunVar: false });
      expect(r.tamam, whatsapp).toBe(false);
    }
    for (const eposta of ["servis", "a@b", "a b@c.de", `${"a".repeat(200)}@b.co`]) {
      const r = iletisimDenetle({ whatsapp: "905321234567", eposta, yayindaUrunVar: false });
      expect(r.tamam, eposta).toBe(false);
      if (!r.tamam) expect(r.hatalar.eposta).toBeDefined();
    }
    expect(iletisimDenetle({ whatsapp: 905321234567, eposta: null, yayindaUrunVar: false })).toEqual({
      tamam: true,
      whatsapp: null,
      eposta: null,
    });
  });
});
