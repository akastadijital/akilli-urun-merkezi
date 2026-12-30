import { afterEach, beforeEach, expect, it, vi } from "vitest";

const s = vi.hoisted(() => ({ yetki: null as string | null, ekle: vi.fn(), sil: vi.fn(), isVerisi: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(s.yetki ? { authorization: s.yetki } : {}) }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/modules/isler/veri", () => ({ isVerisi: s.isVerisi }));
vi.mock("@/lib/supabase", () => ({
  getServiceSupabase: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: "f1" }, error: null }) }) }),
      insert: s.ekle,
      delete: () => ({ eq: (_: string, id: string) => ({ eq: (_k: string, f: string) => ({ select: () => s.sil(id, f) }) }) }),
    }),
  }),
}));
import { teslimGeriAl, teslimKaydet } from "./teslim-eylemleri";

const ID = "11111111-1111-4111-8111-111111111111";
const veri = (yayinda: boolean) => ({ durum: "tamam", veri: { teslimVar: true, firmalar: [{ slug: "f", urunler: [{ slug: "u", yayinda, model3d: null, kilavuzlar: [{ dil: "tr", revizyon: "r1", durum: "published" }] }] }] } });
beforeEach(() => {
  vi.stubEnv("ADMIN_KULLANICI", "admin");
  vi.stubEnv("ADMIN_PAROLA", "parola");
  s.yetki = `Basic ${btoa("admin:parola")}`;
  s.ekle.mockReset().mockResolvedValue({ error: null });
  s.sil.mockReset().mockResolvedValue({ data: [{ id: ID }], error: null });
  s.isVerisi.mockReset().mockResolvedValue(veri(true));
});
afterEach(() => vi.unstubAllEnvs());

it("teslim: içerik sunucuda hesaplanır; yayında ürün yoksa ya da veri okunamadıysa kayıt yok", async () => {
  expect(await teslimKaydet("f")).toEqual({ tamam: true });
  expect(s.ekle).toHaveBeenCalledExactlyOnceWith({ company_id: "f1", contents: ["u · TR · r1"] });
  s.isVerisi.mockResolvedValue(veri(false));
  expect((await teslimKaydet("f")).tamam).toBe(false);
  s.isVerisi.mockResolvedValue({ durum: "yok", neden: "x" });
  expect((await teslimKaydet("f")).tamam).toBe(false);
  expect(s.ekle).toHaveBeenCalledOnce();
});
it("geri alma yalnızca bu firmanın kaydını siler; silinen yoksa başarı denmez", async () => {
  expect(await teslimGeriAl("f", ID)).toEqual({ tamam: true });
  expect(s.sil).toHaveBeenCalledWith(ID, "f1");
  s.sil.mockResolvedValue({ data: [], error: null });
  expect((await teslimGeriAl("f", ID)).tamam).toBe(false);
});
it("yetkisiz ve bozuk istek bir şey yapmaz", async () => {
  expect((await teslimKaydet("F!")).tamam).toBe(false);
  expect((await teslimGeriAl("f", "x")).tamam).toBe(false);
  s.yetki = null;
  expect(await teslimKaydet("f")).toEqual({ tamam: false, neden: "Yetkisiz." });
  expect(await teslimGeriAl("f", ID)).toEqual({ tamam: false, neden: "Yetkisiz." });
  expect(s.ekle).not.toHaveBeenCalled();
  expect(s.sil).not.toHaveBeenCalled();
});
