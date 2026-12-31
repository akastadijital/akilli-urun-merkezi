import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ satirlar: {} as Record<string, string>, hata: false, sorgu: 0, var_: true }));
vi.mock("@/lib/supabase", () => ({
  getSupabase: () =>
    db.var_
      ? {
          from: () => {
            const b = {
              select: () => b,
              not: () => b,
              order: () => b,
              range: async (x: number, y: number) => (
                db.sorgu++, db.hata ? { data: null, error: { message: "x" } } : { data: Object.entries(db.satirlar).map(([custom_domain, slug]) => ({ slug, custom_domain })).slice(x, y + 1), error: null }
              ),
            };
            return b;
          },
        }
      : null,
}));
import type * as AlanAdi from "./alan-adi";
let alanAdiDenetle: typeof AlanAdi.alanAdiDenetle, alanAdiFirmasi: typeof AlanAdi.alanAdiFirmasi, musteriKoku: typeof AlanAdi.musteriKoku, yabanciAlan: typeof AlanAdi.yabanciAlan;

beforeEach(async () => {
  // Bellekteki liste testler arasında taşınmasın.
  vi.resetModules();
  ({ alanAdiDenetle, alanAdiFirmasi, musteriKoku, yabanciAlan } = await import("./alan-adi"));
  Object.assign(db, { satirlar: { "qr.a.example": "a" }, hata: false, sorgu: 0, var_: true });
  vi.stubEnv("SITE_URL", "https://merkez.example.com");
});

describe("alan adı biçimi", () => {
  it.each([["https://QR.Firma.com/", "qr.firma.com"], ["qr.firma.com.tr", "qr.firma.com.tr"], ["", null]])("%s → %s", (ham, alan) =>
    expect(alanAdiDenetle(ham, "https://merkez.example.com")).toEqual({ tamam: true, alan }));
  it.each(["firma", "qr.firma.com/yol", "qr firma.com", "localhost", "a.local", "10.0.0.1", "qr.firma.com:8080", "merkez.example.com", "x.merkez.example.com", "-a.com"])("%s reddedilir", (ham) =>
    expect(alanAdiDenetle(ham, "https://merkez.example.com").tamam).toBe(false));
});

describe("istek adresi", () => {
  it("sitenin kendisi, yerel makine ve IP veritabanına sorulmaz", () => {
    for (const h of [null, "merkez.example.com", "www.merkez.example.com:443", "localhost:3000", "127.0.0.1:3000", "[::1]:3000"]) expect(yabanciAlan(h), String(h)).toBeNull();
    expect(yabanciAlan("QR.A.example:443")).toBe("qr.a.example");
  });
  it("bir dakika bellekte tutulur; veritabanı takılırsa son bilgiyle sürer", async () => {
    expect(await alanAdiFirmasi("qr.a.example", 1_000)).toBe("a");
    expect(await alanAdiFirmasi("qr.a.example", 50_000)).toBe("a");
    expect(db.sorgu).toBe(1);
    db.hata = true;
    expect(await alanAdiFirmasi("qr.a.example", 100_000)).toBe("a");
    expect(await alanAdiFirmasi("bilinmez.example", 100_000)).toBeNull();
  });
  it("uydurma adres yağmuru veritabanına gitmez; yeni kaydedilen alan adı 10 saniyede görünür", async () => {
    await Promise.all(Array.from({ length: 200 }, (_, i) => alanAdiFirmasi(`x${i}.example`, 1_000)));
    for (let i = 0; i < 200; i++) expect(await alanAdiFirmasi(`y${i}.example`, 5_000)).toBeNull();
    expect(db.sorgu).toBe(1);
    db.satirlar["qr.yeni.example"] = "yeni";
    expect(await alanAdiFirmasi("qr.yeni.example", 5_000)).toBeNull();
    expect(await alanAdiFirmasi("qr.yeni.example", 11_001)).toBe("yeni");
    expect(db.sorgu).toBe(2);
  });
  it("binden çok alan adı eksiksiz okunur; veritabanı ilk seferde takılırsa sonraki istekte yeniden denenir", async () => {
    for (let i = 0; i < 1500; i++) db.satirlar[`q${i}.example`] = `f${i}`;
    db.hata = true;
    expect(await alanAdiFirmasi("q1400.example", 1_000)).toBeNull();
    db.hata = false;
    expect(await alanAdiFirmasi("q1400.example", 1_001)).toBe("f1400");
  });
  it("belgeye yazılan kök: müşteri adresinden gelen istekte o adres", async () => {
    expect(await musteriKoku("qr.a.example")).toBe("https://qr.a.example");
    expect(await musteriKoku("baska.example")).toBeNull();
    expect(await musteriKoku("merkez.example.com")).toBeNull();
  });
});
