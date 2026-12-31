import { describe, expect, it } from "vitest";
import { plakaCevir, type PlakaSatiri } from "./depo";
import { ORNEK_FIRMA } from "./ornek";
import { teklifKur } from "./teklif";
import { bugunTr, guncelMi } from "./tazelik";

const BUGUN = "2026-12-31";
const satir = (ek: Partial<PlakaSatiri> = {}): PlakaSatiri => ({
  code: "p1", name_tr: "Beyaz", name_en: null, name_ar: null, kind: "mermer", finish: "cilali", lot: "L-1", width_cm: 300, height_cm: 190, thickness_mm: 20,
  stock: 24, m2_cents: 7850, bookmatch: false, photo_url: "https://x.test/a.webp", photo_small_url: "https://x.test/b.webp", status: "published", ...ek,
});

describe("stok ve fiyat tazeliği", () => {
  it("30. gün günceldir, 31. gün eskidir, bilinmeyen tarih eskidir; gün Türkiye saatiyle döner", () => {
    expect(guncelMi("2026-12-01", BUGUN)).toBe(true);
    expect(guncelMi("2026-11-30", BUGUN)).toBe(false);
    expect(guncelMi(null, BUGUN)).toBe(false);
    expect(bugunTr(new Date("2026-12-30T21:30:00Z"))).toBe(BUGUN);
  });
  it("stok ve fiyat ayrı ayrı eskir; eski değer alıcıya giden veriden düşer", () => {
    expect(plakaCevir(satir({ stock_verified_on: "2026-12-30", price_verified_on: "2026-11-01" }), BUGUN)).toMatchObject({ stok: 24, stokTarihi: "2026-12-30", m2Sent: null, fiyatEski: true });
    expect(plakaCevir(satir({ stock_verified_on: "2026-11-01", price_verified_on: "2026-12-30" }), BUGUN)).toMatchObject({ stok: null, m2Sent: 7850, fiyatTarihi: "2026-12-30" });
    expect(plakaCevir(satir(), BUGUN)).toMatchObject({ stok: null, m2Sent: null, fiyatEski: true });
    // Fiyatı hiç girilmemiş plaka "eski fiyat" demez.
    expect(plakaCevir(satir({ m2_cents: null }), BUGUN)).not.toHaveProperty("fiyatEski");
  });
  it("eski fiyat teklif tutarına girmez, istek açık kalır", () => {
    const firma = { ...ORNEK_FIRMA, slug: "tas-a", plakalar: [plakaCevir(satir(), BUGUN)] };
    const t = teklifKur(firma, { plaka: "p1", dizilim: "duz", fire: 10, olcu: { m2: 10 } })!;
    expect(t.sonuc).toMatchObject({ tutarSent: null, eksik: 0 });
  });
});
