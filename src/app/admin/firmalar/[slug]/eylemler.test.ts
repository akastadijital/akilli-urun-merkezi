import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const baslik = vi.hoisted(() => ({ authorization: null as string | null }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(baslik.authorization ? { authorization: baslik.authorization } : {}),
}));
const yenilenen = vi.hoisted(() => [] as string[]);
vi.mock("next/cache", () => ({ revalidatePath: (p: string) => void yenilenen.push(p) }));

// Sahte veritabanı: firma okuma, yayındaki ürün sayımı, firma güncelleme. null istemci = sunucu anahtarı yok.
const db = vi.hoisted(() => ({
  istemci: null as unknown,
  firma: { id: "c1" } as unknown,
  yayinda: 1,
  guncellemeler: [] as Record<string, unknown>[],
  guncellemeHatasi: null as { message: string } | null,
}));
vi.mock("@/lib/supabase", () => ({ getServiceSupabase: () => db.istemci }));

import { iletisimKaydet } from "./eylemler";

const basic = (k: string, p: string) => `Basic ${btoa(`${k}:${p}`)}`;
const sahteIstemci = () => ({
  from: (tablo: string) =>
    tablo === "companies"
      ? {
          select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: db.firma, error: null }) }) }),
          update: (v: Record<string, unknown>) => ({
            eq: async () => {
              db.guncellemeler.push(v);
              return { error: db.guncellemeHatasi };
            },
          }),
        }
      : { select: () => ({ eq: () => ({ eq: async () => ({ count: db.yayinda, error: null }) }) }) },
});
const form = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};
const BOS = { adim: "bos" } as const;

beforeEach(() => {
  vi.stubEnv("ADMIN_KULLANICI", "admin");
  vi.stubEnv("ADMIN_PAROLA", "parola");
  baslik.authorization = basic("admin", "parola");
  db.istemci = sahteIstemci();
  db.firma = { id: "c1" };
  db.yayinda = 1;
  db.guncellemeler = [];
  db.guncellemeHatasi = null;
  yenilenen.length = 0;
});
afterEach(() => vi.unstubAllEnvs());

describe("firma iletişim eylemi", () => {
  it("temizlenmiş değeri yazar, firma ve ürün sayfalarını yeniler", async () => {
    const r = await iletisimKaydet(BOS, form({ firma: "prusa", whatsapp: "+90 532 123 45 67", eposta: "Servis@Prusa.TEST" }));
    expect(r).toEqual({ adim: "tamam", whatsapp: "905321234567", eposta: "servis@prusa.test" });
    expect(db.guncellemeler).toEqual([{ service_whatsapp: "905321234567", service_email: "servis@prusa.test" }]);
    expect(yenilenen).toEqual(expect.arrayContaining(["/admin/firmalar/prusa", "/admin/uyum", "/c/prusa", "/p/[slug]"]));
  });

  it("yetkisiz, geçersiz adres, anahtarsız ortam ve olmayan firma yazmaz", async () => {
    baslik.authorization = basic("admin", "yanlis");
    expect(await iletisimKaydet(BOS, form({ firma: "prusa", eposta: "a@b.co" }))).toEqual({ adim: "hata", neden: "Yetkisiz." });
    baslik.authorization = basic("admin", "parola");
    expect(await iletisimKaydet(BOS, form({ firma: "../x", eposta: "a@b.co" }))).toEqual({ adim: "hata", neden: "Geçersiz istek." });
    db.firma = null;
    expect(await iletisimKaydet(BOS, form({ firma: "yok", eposta: "a@b.co" }))).toEqual({ adim: "hata", neden: "Firma bulunamadı." });
    db.istemci = null;
    expect((await iletisimKaydet(BOS, form({ firma: "prusa", eposta: "a@b.co" }))).adim).toBe("hata");
    expect(db.guncellemeler).toEqual([]);
  });

  it("biçim hatasını alan adıyla döndürür; yayında ürün varken iki kanal boşaltılamaz", async () => {
    const r = await iletisimKaydet(BOS, form({ firma: "prusa", whatsapp: "0532", eposta: "x" }));
    expect(r.adim).toBe("hata");
    if (r.adim === "hata") expect(Object.keys(r.hatalar ?? {}).sort()).toEqual(["eposta", "whatsapp"]);
    const bos = await iletisimKaydet(BOS, form({ firma: "prusa", whatsapp: "", eposta: "" }));
    expect(bos.adim).toBe("hata");
    db.yayinda = 0;
    expect(await iletisimKaydet(BOS, form({ firma: "prusa", whatsapp: "", eposta: "" }))).toEqual({
      adim: "tamam",
      whatsapp: null,
      eposta: null,
    });
    expect(db.guncellemeler).toEqual([{ service_whatsapp: null, service_email: null }]);
  });

  it("veritabanı hatası genel mesajla döner", async () => {
    db.guncellemeHatasi = { message: "boom" };
    const hata = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await iletisimKaydet(BOS, form({ firma: "prusa", eposta: "a@b.co" }))).toEqual({ adim: "hata", neden: "Kaydedilemedi." });
    hata.mockRestore();
  });
});
