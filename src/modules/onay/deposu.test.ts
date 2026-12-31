// Sahip: A. Onay bağlantısı veritabanı erişimi (deposu.ts): RPC adları/argümanları, hata eşlemesi ve süre sınırı.
// Asıl kurallar: veritabanının iç hata metni üreticiye gösterilmez (yalnızca fonksiyonun kendi P0001 metni);
// okuma süre sınırlı, karar (yayınlama) sınırsız.
import { beforeEach, describe, expect, it, vi } from "vitest";

const durum: {
  istemci: { rpc: (ad: string, args: Record<string, unknown>) => Promise<unknown> } | null;
  secenekler: ({ zamanAsimiMs?: number } | undefined)[];
  cagrilar: { ad: string; args: Record<string, unknown> }[];
} = { istemci: null, secenekler: [], cagrilar: [] };

vi.mock("@/lib/supabase", () => ({
  getServiceSupabase: (s?: { zamanAsimiMs?: number }) => {
    durum.secenekler.push(s);
    return durum.istemci;
  },
}));

const { istekDurumu, istekOku, istekOlustur, kararVer } = await import("./deposu");
const { ACIK_OKUMA_ZAMAN_ASIMI_MS } = await import("@/lib/zaman-asimi");

function cevap(r: { data?: unknown; error?: { code?: string; message?: string } | null } | "firlat") {
  durum.istemci = {
    rpc: async (ad, args) => {
      durum.cagrilar.push({ ad, args });
      if (r === "firlat") throw new Error("fetch failed: ECONNRESET 10.0.0.5");
      return { data: r.data ?? null, error: r.error ?? null };
    },
  };
}

const ozet = "o".repeat(43);
const karar = { ozet, karar: "onay" as const, ad: "Ayşe", unvan: "Kalite Müdürü", not: null, onayMetni: "Okudum, onaylıyorum." };

beforeEach(() => {
  durum.istemci = null;
  durum.secenekler = [];
  durum.cagrilar = [];
});

describe("onay deposu", () => {
  it("servis anahtarı yoksa veritabanına gitmeden 'Sunucu anahtarı yok'", async () => {
    expect(await istekOku(ozet)).toEqual({ tamam: false, neden: "Sunucu anahtarı yok" });
    expect(await kararVer(karar)).toEqual({ tamam: false, neden: "Sunucu anahtarı yok" });
  });

  it("okuma süre sınırlı; karar ve bağlantı oluşturma sınırsız", async () => {
    cevap({ data: { durum: "yok" } });
    await istekOku(ozet);
    await kararVer(karar);
    await istekOlustur({ urun: "u", dil: "tr", revizyon: "1", ozet });
    expect(durum.secenekler.map((s) => s?.zamanAsimiMs)).toEqual([ACIK_OKUMA_ZAMAN_ASIMI_MS, undefined, undefined]);
  });

  it("süresi dolmuş bağlantı ad, unvan ve notu vermez (migration uygulanmamış ortamda da)", async () => {
    const k = { zaman: "2026-12-01T10:00:00Z", ad: "Ayşe", unvan: "Müdür", not: "x" };
    cevap({ data: { durum: "approved", bitis: new Date(Date.now() + 60_000).toISOString(), karar: { ...k } } });
    expect(await istekOku(ozet)).toMatchObject({ veri: { karar: k } });
    for (const bitis of [new Date(Date.now() - 1000).toISOString(), "bozuk"]) {
      cevap({ data: { durum: "approved", bitis, karar: { ...k } } });
      expect(await istekOku(ozet)).toMatchObject({ veri: { karar: { zaman: k.zaman, ad: null, unvan: null, not: null } } });
    }
  });

  it("olmayan jeton 'yok'; var olan içerik aynen döner", async () => {
    cevap({ data: { durum: "yok" } });
    expect(await istekOku(ozet)).toEqual({ tamam: true, veri: "yok" });
    const icerik = { durum: "open", bitis: "2026-12-25", icerik_degisti: false };
    cevap({ data: icerik });
    expect(await istekOku(ozet)).toEqual({ tamam: true, veri: icerik });
    expect(durum.cagrilar.at(-1)).toEqual({ ad: "onay_istegi_oku", args: { jeton_ozeti: ozet } });
  });

  it("karar RPC'si doğru argümanlarla (not_, onaylayan, onay_metni)", async () => {
    cevap({ data: { durum: "onaylandi" } });
    expect(await kararVer({ ...karar, not: "tamam" })).toEqual({ tamam: true, veri: { durum: "onaylandi" } });
    expect(durum.cagrilar[0]).toEqual({
      ad: "onay_istegi_karar",
      args: { jeton_ozeti: ozet, karar: "onay", onaylayan: "Ayşe", unvan: "Kalite Müdürü", not_: "tamam", onay_metni: "Okudum, onaylıyorum." },
    });
  });

  it("bağlantı varsayılan 14 gün; panel durumu ürün/dil/revizyonla", async () => {
    cevap({ data: { id: "1", bitis: "x" } });
    await istekOlustur({ urun: "u", dil: "tr", revizyon: "1", ozet });
    expect(durum.cagrilar[0].args.gun).toBe(14);
    await istekDurumu({ urun: "u", dil: "tr", revizyon: "1" });
    expect(durum.cagrilar[1]).toEqual({ ad: "onay_istegi_durumu", args: { urun: "u", dil: "tr", revizyon: "1" } });
  });

  it("fonksiyonun kendi P0001 metni üreticiye gider", async () => {
    cevap({ error: { code: "P0001", message: "Bu bağlantının süresi dolmuş." } });
    expect(await kararVer(karar)).toEqual({ tamam: false, neden: "Bu bağlantının süresi dolmuş." });
  });

  it("migration yoksa (PGRST202) anlaşılır neden", async () => {
    cevap({ error: { code: "PGRST202", message: "Could not find the function public.onay_istegi_oku" } });
    const r = await istekOku(ozet);
    expect(r.tamam).toBe(false);
    if (!r.tamam) expect(r.neden).toMatch(/core_onay_istegi/);
  });

  it("başka veritabanı hatası ya da ağ hatası iç metni sızdırmaz", async () => {
    cevap({ error: { code: "42501", message: "permission denied for table approvals" } });
    expect(await kararVer(karar)).toEqual({ tamam: false, neden: "Veritabanına ulaşılamadı" });
    cevap({ error: { code: "P0001" } });
    expect(await kararVer(karar)).toEqual({ tamam: false, neden: "Veritabanına ulaşılamadı" });
    cevap("firlat");
    expect(await istekOku(ozet)).toEqual({ tamam: false, neden: "Veritabanına ulaşılamadı" });
  });
});
