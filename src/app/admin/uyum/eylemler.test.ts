import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const baslik = vi.hoisted(() => ({ authorization: null as string | null }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(baslik.authorization ? { authorization: baslik.authorization } : {}),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

// Sahte veritabanı: ürün okuma + güncelleme kaydı. null = sunucu anahtarı yok.
const db = vi.hoisted(() => ({
  istemci: null as unknown,
  urun: { slug: "pk-200", companies: { slug: "ornek-makine" } } as unknown,
  guncellemeler: [] as Record<string, unknown>[],
  guncellemeHatasi: null as { message: string } | null,
}));
vi.mock("@/lib/supabase", () => ({ getServiceSupabase: () => db.istemci }));
const yukleme = vi.hoisted(() => ({ cagri: [] as string[], sonuc: { tamam: true, adres: "https://cdn.test/yayin/ornek-makine/abc-doc.pdf" } as unknown }));
vi.mock("@/modules/kurulum/dosya", () => ({
  dosyaYukle: async (_d: File, tur: string, firma: string) => {
    yukleme.cagri.push(`${tur}:${firma}`);
    return yukleme.sonuc;
  },
}));

import { beyanKaydet } from "./eylemler";

const basic = (k: string, p: string) => `Basic ${btoa(`${k}:${p}`)}`;
const sahteIstemci = () => ({
  from: () => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: db.urun, error: null }) }) }),
    update: (v: Record<string, unknown>) => ({
      eq: async () => {
        db.guncellemeler.push(v);
        return { error: db.guncellemeHatasi };
      },
    }),
  }),
});
const form = (o: Record<string, string | File>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};
const pdf = () => new File([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])], "beyan.pdf", { type: "application/pdf" });

beforeEach(() => {
  vi.stubEnv("ADMIN_KULLANICI", "admin");
  vi.stubEnv("ADMIN_PAROLA", "parola");
  baslik.authorization = basic("admin", "parola");
  db.istemci = sahteIstemci();
  db.urun = { slug: "pk-200", companies: { slug: "ornek-makine" } };
  db.guncellemeler = [];
  db.guncellemeHatasi = null;
  yukleme.cagri = [];
  yukleme.sonuc = { tamam: true, adres: "https://cdn.test/yayin/ornek-makine/abc-doc.pdf" };
});
afterEach(() => vi.unstubAllEnvs());

describe("uygunluk beyanı eylemi", () => {
  it("yetkisiz isteği reddeder, hiçbir şey yazmaz", async () => {
    baslik.authorization = basic("admin", "yanlis");
    expect(await beyanKaydet({ adim: "bos" }, form({ urun: "pk-200", beyan: pdf() }))).toEqual({ adim: "hata", neden: "Yetkisiz." });
    expect(db.guncellemeler).toEqual([]);
  });

  it("geçersiz ürün adresi ve anahtarsız ortam", async () => {
    expect((await beyanKaydet({ adim: "bos" }, form({ urun: "../x" }))).adim).toBe("hata");
    db.istemci = null;
    expect(await beyanKaydet({ adim: "bos" }, form({ urun: "pk-200", beyan: pdf() }))).toEqual({
      adim: "hata",
      neden: "Sunucu anahtarı yok; kaydedilemez.",
    });
  });

  it("PDF'i firmanın klasörüne yükler ve ürüne bağlar", async () => {
    const r = await beyanKaydet({ adim: "bos" }, form({ urun: "pk-200", beyan: pdf() }));
    expect(r).toEqual({ adim: "tamam", adres: "https://cdn.test/yayin/ornek-makine/abc-doc.pdf" });
    expect(yukleme.cagri).toEqual(["pdf:ornek-makine"]);
    expect(db.guncellemeler).toEqual([{ declaration_url: "https://cdn.test/yayin/ornek-makine/abc-doc.pdf" }]);
  });

  it("dosya yoksa ya da yükleme denetimi reddederse yazmaz", async () => {
    expect(await beyanKaydet({ adim: "bos" }, form({ urun: "pk-200" }))).toEqual({ adim: "hata", neden: "Beyan PDF'ini seçin." });
    yukleme.sonuc = { tamam: false, neden: "Dosya içeriği türüyle uyuşmuyor." };
    expect(await beyanKaydet({ adim: "bos" }, form({ urun: "pk-200", beyan: pdf() }))).toEqual({
      adim: "hata",
      neden: "Dosya içeriği türüyle uyuşmuyor.",
    });
    expect(db.guncellemeler).toEqual([]);
  });

  it("kaldır: dosya yüklemeden bağlantıyı siler", async () => {
    expect(await beyanKaydet({ adim: "bos" }, form({ urun: "pk-200", kaldir: "1" }))).toEqual({ adim: "tamam", adres: null });
    expect(yukleme.cagri).toEqual([]);
    expect(db.guncellemeler).toEqual([{ declaration_url: null }]);
  });

  it("ürün yoksa ya da migration uygulanmamışsa anlaşılır hata", async () => {
    db.urun = null;
    expect(await beyanKaydet({ adim: "bos" }, form({ urun: "yok", kaldir: "1" }))).toEqual({ adim: "hata", neden: "Ürün bulunamadı." });
    db.urun = { slug: "pk-200", companies: { slug: "ornek-makine" } };
    db.guncellemeHatasi = { message: 'column "declaration_url" of relation "products" does not exist' };
    const r = await beyanKaydet({ adim: "bos" }, form({ urun: "pk-200", kaldir: "1" }));
    expect(r.adim === "hata" && r.neden).toContain("core_uygunluk_beyani");
  });
});
