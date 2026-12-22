import { describe, expect, it } from "vitest";
import { teklifBaglantisi } from "./teklif";

const urun = { name: "Paketleme Makinesi", model: "PK-200" };

describe("teklifBaglantisi", () => {
  it("WhatsApp varsa wa.me bağlantısı verir; numaradaki boşluk ve işaretler atılır", () => {
    const url = teklifBaglantisi({ whatsapp: "+90 (532) 000 00 00", email: "s@example.com" }, "tr", urun, { ad: "Basınç sensörü", no: "200-PS-01" });
    expect(url).toMatch(/^https:\/\/wa\.me\/905320000000\?text=/);
    expect(decodeURIComponent(url!.split("text=")[1])).toBe(
      "Merhaba, Paketleme Makinesi (PK-200) için yedek parça talep ediyorum.\nParça: Basınç sensörü\nParça no: 200-PS-01\nMakine seri no: ",
    );
  });

  it("WhatsApp yoksa konu ve metni hazır mailto verir", () => {
    const url = teklifBaglantisi({ whatsapp: null, email: "servis@example.com" }, "de", urun, { ad: "Drucksensor" });
    expect(url).toMatch(/^mailto:servis@example\.com\?subject=/);
    expect(decodeURIComponent(url!)).toContain("Ersatzteilanfrage: PK-200 – Drucksensor");
    // Parça numarası bilinmiyorsa satırı hiç yazılmaz.
    expect(decodeURIComponent(url!)).not.toContain("Teile-Nr.");
  });

  it("servis kanalı yoksa bağlantı yok", () => {
    expect(teklifBaglantisi(null, "en", urun, { ad: "x" })).toBeNull();
    expect(teklifBaglantisi({ whatsapp: " ", email: "" }, "en", urun, { ad: "x" })).toBeNull();
  });
});
