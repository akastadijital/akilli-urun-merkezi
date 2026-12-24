import { afterEach, beforeEach, expect, it, vi } from "vitest";

const s = vi.hoisted(() => ({ yetki: null as string | null, rpc: vi.fn(), kapat: vi.fn(), hata: null as null | { code: string } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(s.yetki ? { authorization: s.yetki } : {}) }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/supabase", () => ({
  getServiceSupabase: () => ({
    rpc: s.rpc,
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: "f1" }, error: null }) }) }),
      update: (v: unknown) => ({ eq: (k: string, x: unknown) => ({ is: async () => (s.kapat(v, k, x), { error: s.hata }) }) }),
    }),
  }),
}));
import { jetonOzeti } from "@/modules/onay/jeton";
import { musteriBaglantisi } from "./musteri-eylemleri";

const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const BOS = { adim: "bos" } as const;
beforeEach(() => {
  vi.stubEnv("ADMIN_KULLANICI", "admin");
  vi.stubEnv("ADMIN_PAROLA", "parola");
  Object.assign(s, { yetki: `Basic ${btoa("admin:parola")}`, hata: null });
  s.rpc.mockReset().mockResolvedValue({ data: "2027-12-24", error: null });
  s.kapat.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

it("bağlantı: veritabanına yalnızca adresteki jetonun özeti gider", async () => {
  const r = await musteriBaglantisi(BOS, fd({ firma: "f", islem: "olustur" }));
  if (r.adim !== "hazir") throw new Error(r.adim);
  const jeton = r.adres.split("/musteri/")[1];
  expect(s.rpc).toHaveBeenCalledExactlyOnceWith("musteri_baglantisi_olustur", { firma: "f", jeton_ozeti: jetonOzeti(jeton) });
});
it("yetkisiz ve bozuk istek bir şey yapmaz; arızada bağlantı verilmez", async () => {
  expect(await musteriBaglantisi(BOS, fd({ firma: "F!", islem: "olustur" }))).toMatchObject({ adim: "hata" });
  s.yetki = null;
  expect(await musteriBaglantisi(BOS, fd({ firma: "f", islem: "olustur" }))).toEqual({ adim: "hata", neden: "Yetkisiz." });
  expect(await musteriBaglantisi(BOS, fd({ firma: "f", islem: "kapat" }))).toEqual({ adim: "hata", neden: "Yetkisiz." });
  expect(s.rpc).not.toHaveBeenCalled();
  expect(s.kapat).not.toHaveBeenCalled();
  s.yetki = `Basic ${btoa("admin:parola")}`;
  s.rpc.mockResolvedValue({ data: null, error: { code: "x" } });
  expect(await musteriBaglantisi(BOS, fd({ firma: "f", islem: "olustur" }))).toMatchObject({ adim: "hata" });
});
it("kapatma yalnızca bu firmanın bağlantısını kapatır; başarısızsa kapandı demez", async () => {
  expect(await musteriBaglantisi(BOS, fd({ firma: "f", islem: "kapat" }))).toEqual({ adim: "kapandi" });
  expect(s.kapat).toHaveBeenCalledWith({ revoked_at: expect.any(String) }, "company_id", "f1");
  s.hata = { code: "x" };
  expect(await musteriBaglantisi(BOS, fd({ firma: "f", islem: "kapat" }))).toMatchObject({ adim: "hata" });
});
