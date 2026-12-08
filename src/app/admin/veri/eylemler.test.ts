import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const baslik = vi.hoisted(() => ({ authorization: null as string | null }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(baslik.authorization ? { authorization: baslik.authorization } : {}),
}));

import { yedekYukle } from "./eylemler";
import { GET } from "./indir/route";

const basic = (k: string, p: string) => `Basic ${btoa(`${k}:${p}`)}`;

beforeEach(() => {
  vi.stubEnv("ADMIN_KULLANICI", "admin");
  vi.stubEnv("ADMIN_PAROLA", "parola");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  baslik.authorization = null;
});
afterEach(() => vi.unstubAllEnvs());

describe("yedek yükleme eylemi", () => {
  it("yetkisiz isteği reddeder", async () => {
    expect(await yedekYukle({ adim: "bos" }, new FormData())).toEqual({ adim: "hata", neden: "Yetkisiz." });
    baslik.authorization = basic("admin", "yanlis");
    expect(await yedekYukle({ adim: "bos" }, new FormData())).toEqual({ adim: "hata", neden: "Yetkisiz." });
  });
  it("yetkili ama anahtar yoksa yüklemez", async () => {
    baslik.authorization = basic("admin", "parola");
    expect(await yedekYukle({ adim: "bos" }, new FormData())).toEqual({
      adim: "hata",
      neden: "Sunucu anahtarı yok; yükleme yapılamaz.",
    });
  });
});

describe("yedek indirme yolu", () => {
  it("parola yoksa 404, yanlışsa 401, doğruysa anahtarsız 503", async () => {
    const istek = (auth?: string) =>
      new Request("http://x/admin/veri/indir", { headers: auth ? { authorization: auth } : {} });
    expect((await GET(istek(basic("admin", "yanlis")))).status).toBe(401);
    expect((await GET(istek())).status).toBe(401);
    expect((await GET(istek(basic("admin", "parola")))).status).toBe(503);
    vi.stubEnv("ADMIN_PAROLA", "");
    expect((await GET(istek())).status).toBe(404);
  });
});
