import { describe, expect, it } from "vitest";
import { teklifBaglantisi } from "./teklif";

const urun = { name: "Paketleme Makinesi", model: "PK-200" };

describe("teklifBaglantisi", () => {
  it("WhatsApp varsa wa.me bağlantısı verir; numaradaki boşluk ve işaretler atılır", () => {
    const url = teklifBaglantisi({ whatsapp: "+90 (532) 000 00 00", email: "s@example.com" }, "tr", urun, "Basınç sensörü");
    expect(url).toMatch(/^https:\/\/wa\.me\/905320000000\?text=/);
    expect(decodeURIComponent(url!.split("text=")[1])).toContain('"Basınç sensörü" parçası için teklif');
  });

  it("WhatsApp yoksa konu ve metni hazır mailto verir", () => {
    const url = teklifBaglantisi({ whatsapp: null, email: "servis@example.com" }, "de", urun, "Drucksensor");
    expect(url).toMatch(/^mailto:servis@example\.com\?subject=/);
    expect(decodeURIComponent(url!)).toContain("Angebotsanfrage: PK-200 – Drucksensor");
  });

  it("servis kanalı yoksa bağlantı yok", () => {
    expect(teklifBaglantisi(null, "en", urun, "x")).toBeNull();
    expect(teklifBaglantisi({ whatsapp: " ", email: "" }, "en", urun, "x")).toBeNull();
  });
});
