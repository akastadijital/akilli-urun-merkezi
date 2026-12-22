import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ satirlar: {} as Record<string, string>, hata: false, sorgu: 0, var_: true }));
vi.mock("@/lib/supabase", () => ({
  getSupabase: () =>
    db.var_
      ? { from: () => ({ select: () => ({ eq: (_: string, a: string) => ({ maybeSingle: async () => (db.sorgu++, db.hata ? { data: null, error: { message: "x" } } : { data: db.satirlar[a] ? { slug: db.satirlar[a] } : null, error: null }) }) }) }) }
      : null,
}));
import { alanAdiDenetle, alanAdiFirmasi, musteriKoku, yabanciAlan } from "./alan-adi";

beforeEach(() => {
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
  it("belgeye yazılan kök: müşteri adresinden gelen istekte o adres", async () => {
    expect(await musteriKoku("qr.a.example")).toBe("https://qr.a.example");
    expect(await musteriKoku("baska.example")).toBeNull();
    expect(await musteriKoku("merkez.example.com")).toBeNull();
  });
});
