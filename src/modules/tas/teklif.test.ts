import { describe, expect, it } from "vitest";
import { ORNEK_FIRMA } from "./ornek";
import { kanallar, para, teklifCoz, teklifKur, teklifSorgusu, type TeklifSecimi } from "./teklif";

const p = ORNEK_FIRMA.plakalar[0];
const coz = (s: string) => teklifCoz(Object.fromEntries(new URLSearchParams(s)));
const secim: TeklifSecimi = { plaka: p.id, dizilim: "ikili", fire: 20, olcu: { m2: 45.5 } };

describe("teklif bağlantısı", () => {
  it("gidiş dönüş aynı seçimi verir", () => {
    const olculu: TeklifSecimi = { ...secim, olcu: { parcalar: [{ enCm: 300, boyCm: 120.5, adet: 2 }, { enCm: 60, boyCm: 60, adet: 40 }] } };
    for (const s of [secim, olculu]) expect(coz(teklifSorgusu(s))).toEqual(s);
  });
  it("bozuk, eksik ya da yinelenen değer reddedilir", () => {
    for (const s of ["", `plaka=${p.id}`, `plaka=${p.id}&m2=abc`, `plaka=${p.id}&m2=-5`, `plaka=${p.id}&olcu=10x10`, `plaka=${p.id}&m2=5&dizilim=x`, `plaka=${p.id}&m2=5&fire=1e3`])
      expect(coz(s), s).toBeNull();
    // Ekran en çok iki ondalık yazar; elle yazılan "1.250" bin iki yüz elli mi belli değildir.
    expect(coz(`plaka=${p.id}&m2=1.250`)).toBeNull();
    expect(coz(`plaka=${p.id}&m2=0.12`)).toMatchObject({ olcu: { m2: 0.12 } });
    expect(teklifCoz({ plaka: [p.id, "x"], m2: "5" })).toBeNull();
  });
  it("bağlantıya yazılan fiyat yok sayılır: fiyat stoktan", () => {
    const t = teklifKur(ORNEK_FIRMA, coz(`${teklifSorgusu(secim)}&fiyat=1&m2Sent=1`))!;
    expect(t.sonuc.tutarSent).toBe(Math.round((t.sonuc.plaka * p.enCm * p.boyCm * p.m2Sent!) / 10_000));
  });
  it("olmayan plaka, sınır dışı ölçü ve kelebek olmayan plakada kelebek: özet yok", () => {
    expect(teklifKur(ORNEK_FIRMA, { ...secim, plaka: "yok" })).toBeNull();
    expect(teklifKur(ORNEK_FIRMA, { ...secim, olcu: { m2: 0 } })).toBeNull();
    const duz = ORNEK_FIRMA.plakalar.find((x) => !x.kelebek)!;
    expect(teklifKur(ORNEK_FIRMA, { ...secim, plaka: duz.id })).toBeNull();
    expect(teklifKur(ORNEK_FIRMA, null)).toBeNull();
  });
  it("kod: aynı seçimde aynı, fiyat ya da ölçü değişince farklı", () => {
    const kod = teklifKur(ORNEK_FIRMA, secim)!.kod;
    expect(kod).toMatch(/^[2-9A-HJ-NP-Z]{6}$/);
    expect(teklifKur(ORNEK_FIRMA, secim)!.kod).toBe(kod);
    expect(teklifKur(ORNEK_FIRMA, { ...secim, olcu: { m2: 45.6 } })!.kod).not.toBe(kod);
    const zamli = { ...ORNEK_FIRMA, plakalar: [{ ...p, m2Sent: p.m2Sent! + 100 }] };
    expect(teklifKur(zamli, secim)!.kod).not.toBe(kod);
  });
});

describe("mesaj ve biçim", () => {
  it("tanımlı olmayan kanalın bağlantısı yoktur; alıcısız paylaşım yalnız örnek firmada", () => {
    const f = { ...ORNEK_FIRMA, ornek: false };
    expect(kanallar({ ...f, whatsapp: "+90 555 111 22 33", eposta: null }, "k", "a b&c")).toEqual({ whatsapp: "https://wa.me/905551112233?text=a%20b%26c", eposta: null });
    expect(kanallar({ ...f, whatsapp: null, eposta: "a@b.example" }, "k", "s\nt")).toEqual({ whatsapp: null, eposta: "mailto:a@b.example?subject=k&body=s%0At" });
    expect(kanallar({ ...f, whatsapp: null, eposta: null }, "k", "x")).toEqual({ whatsapp: null, eposta: null });
    expect(kanallar(ORNEK_FIRMA, "k", "x")).toEqual({ whatsapp: "https://wa.me/?text=x", eposta: "mailto:?subject=k&body=x" });
  });
  it("para: Arapçada da Latin rakam", () => {
    expect(para(1234550, "EUR", "tr")).toBe("12.345,50 EUR");
    expect(para(1234550, "EUR", "en")).toBe("12,345.50 EUR");
    expect(para(1234550, "EUR", "ar")).toMatch(/^12,345\.50 EUR$/);
  });
});
