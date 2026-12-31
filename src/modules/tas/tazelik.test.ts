import { afterEach, describe, expect, it, vi } from "vitest";
import { firmaOku, plakaCevir, type GuncelDeger, type PlakaSatiri } from "./depo";
import { teklifKur } from "./teklif";
import { bugunTr, guncelMi } from "./tazelik";

const BUGUN = "2026-12-31";
const satir: PlakaSatiri = {
  code: "p1", name_tr: "Beyaz", name_en: null, name_ar: null, kind: "mermer", finish: "cilali", lot: "L-1", width_cm: 300, height_cm: 190, thickness_mm: 20,
  bookmatch: false, photo_url: "https://x.test/a.webp", photo_small_url: "https://x.test/b.webp", status: "published",
};
const deger: GuncelDeger = { code: "p1", stock: 24, stock_verified_on: "2026-12-30", m2_cents: 7850, price_verified_on: "2026-12-29", price_stale: false };
const firma = { slug: "tas-a", name: "Taş A", currency: "USD", whatsapp: null, email: "a@b.example", stone_slabs: [satir] };

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
/** Veritabanı yanıtlarını taklit eder; istekleri ve kullanılan anahtarı döner. */
function kur(rpc: () => Response, servis = "gizli-servis") {
  const istek: { u: string; anahtar: string | null; govde: unknown }[] = [];
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-k");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", servis);
  vi.stubGlobal("fetch", async (u: string | URL, o: RequestInit) => {
    istek.push({ u: decodeURIComponent(String(u)), anahtar: new Headers(o.headers).get("apikey"), govde: o.body });
    return String(u).includes("/rpc/") ? rpc() : Response.json(firma);
  });
  return istek;
}

describe("stok ve fiyat tazeliği", () => {
  it("30. gün günceldir, 31. gün eskidir, bilinmeyen tarih eskidir; gün Türkiye saatiyle döner", () => {
    expect(guncelMi("2026-12-01", BUGUN)).toBe(true);
    expect(guncelMi("2026-11-30", BUGUN)).toBe(false);
    expect(guncelMi(null, BUGUN)).toBe(false);
    expect(bugunTr(new Date("2026-12-30T21:30:00Z"))).toBe(BUGUN);
  });
  it("yalnız veritabanının güncel saydığı değer görünür; stok ve fiyat ayrı ayrı düşer", () => {
    expect(plakaCevir(satir, deger)).toMatchObject({ stok: 24, stokTarihi: "2026-12-30", m2Sent: 7850, fiyatTarihi: "2026-12-29" });
    expect(plakaCevir(satir, { ...deger, m2_cents: null, price_verified_on: null, price_stale: true })).toMatchObject({ stok: 24, m2Sent: null, fiyatEski: true });
    expect(plakaCevir(satir, { ...deger, stock: null, stock_verified_on: null })).toMatchObject({ stok: null, m2Sent: 7850 });
    // Fiyatı hiç girilmemiş plaka "eski fiyat" demez.
    expect(plakaCevir(satir, { ...deger, m2_cents: null, price_verified_on: null })).not.toHaveProperty("fiyatEski");
  });
  it("herkese açık anahtarla stok, fiyat ve tarih istenmez; değer servis anahtarıyla fonksiyondan gelir", async () => {
    const istek = kur(() => Response.json([deger]));
    expect((await firmaOku("tas-b1"))?.plakalar[0]).toMatchObject({ stok: 24, m2Sent: 7850 });
    const acik = istek.filter((x) => x.anahtar === "anon-k"), gizli = istek.filter((x) => x.anahtar === "gizli-servis");
    expect([acik.length, gizli.length]).toEqual([1, 1]);
    expect(acik[0].u).not.toMatch(/stock|m2_cents|verified/);
    expect(gizli[0].u).toContain("/rpc/tas_guncel");
  });
  it("servis anahtarı ya da fonksiyon yoksa sayfa açılır, stok ve fiyat sorulur; veritabanı hatası gizlenmez", async () => {
    kur(() => Response.json({}), "");
    const f = (await firmaOku("tas-b2"))!;
    expect(f.plakalar[0]).toMatchObject({ stok: null, m2Sent: null });
    expect(teklifKur(f, { plaka: "p1", dizilim: "duz", fire: 10, olcu: { m2: 10 } })!.sonuc).toMatchObject({ tutarSent: null, eksik: 0 });
    kur(() => Response.json({ code: "PGRST202", message: "yok" }, { status: 404 }));
    expect((await firmaOku("tas-b3"))?.plakalar[0]).toMatchObject({ stok: null, m2Sent: null });
    kur(() => Response.json({ code: "XX000", message: "çöktü" }, { status: 400 }));
    await expect(firmaOku("tas-b4")).rejects.toThrow(/okunamadı/);
  });
});
