import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const s = vi.hoisted(() => ({ yetki: null as string | null, firma: null as null | Record<string, unknown>, yazilan: [] as Record<string, unknown>[], hata: null as null | { code: string }, var_: true }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(s.yetki ? { authorization: s.yetki } : {}) }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/supabase", () => ({
  getServiceSupabase: () => {
    if (!s.var_) return null;
    const son = { eq: () => son, then: (ok: (x: unknown) => unknown) => Promise.resolve({ error: s.hata }).then(ok) };
    return { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: s.firma, error: null }) }) }), update: (v: Record<string, unknown>) => (s.yazilan.push(v), son) }) };
  },
}));
import { alanAdiDogrula, alanAdiKaydet } from "./alan-adi-eylemleri";

const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ firma: "f", ...o })) f.set(k, v);
  return f;
};
const BOS = { adim: "bos" } as const;
const cevap = (firma: unknown) => vi.stubGlobal("fetch", vi.fn(async () => Response.json({ firma })));

beforeEach(() => {
  vi.stubEnv("ADMIN_KULLANICI", "admin");
  vi.stubEnv("ADMIN_PAROLA", "parola");
  Object.assign(s, { yetki: `Basic ${btoa("admin:parola")}`, firma: { id: "c1", custom_domain: null, domain_verified_at: null }, yazilan: [], hata: null, var_: true });
});
afterEach(() => (vi.unstubAllEnvs(), vi.unstubAllGlobals()));

describe("alan adı kaydı", () => {
  it("sade adı yazar; yetkisiz, bozuk ve başkasında kayıtlı ad reddedilir", async () => {
    expect(await alanAdiKaydet(BOS, fd({ alan: "https://QR.Firma.com/" }))).toMatchObject({ adim: "tamam" });
    expect(s.yazilan).toEqual([{ custom_domain: "qr.firma.com" }]);
    expect(await alanAdiKaydet(BOS, fd({ alan: "firma" }))).toMatchObject({ adim: "hata" });
    s.hata = { code: "23505" };
    expect(await alanAdiKaydet(BOS, fd({ alan: "qr.b.com" }))).toMatchObject({ neden: expect.stringMatching(/başka bir firmada/) });
    s.yetki = null;
    expect(await alanAdiKaydet(BOS, fd({ alan: "qr.c.com" }))).toEqual({ adim: "hata", neden: "Yetkisiz." });
    expect(s.yazilan).toHaveLength(2);
  });
  it("doğrulanmış adres basılı etiketlerde olabilir: bilerek onaylanmadan değişmez, silinmez", async () => {
    s.firma = { id: "c1", custom_domain: "qr.firma.com", domain_verified_at: "2026-12-22" };
    for (const alan of ["qr.yeni.com", ""]) expect(await alanAdiKaydet(BOS, fd({ alan }))).toMatchObject({ onayGerek: true });
    expect(s.yazilan).toEqual([]);
    expect(await alanAdiKaydet(BOS, fd({ alan: "qr.yeni.com", degistir: "evet" }))).toMatchObject({ adim: "tamam" });
  });
});

describe("bağlantı denetimi", () => {
  beforeEach(() => void (s.firma = { id: "c1", custom_domain: "qr.firma.com", domain_verified_at: null }));
  it("adres bu firmayı açıyorsa doğrulanır", async () => {
    cevap("f");
    expect(await alanAdiDogrula(BOS, fd({}))).toMatchObject({ adim: "tamam" });
    expect(fetch).toHaveBeenCalledWith("https://qr.firma.com/api/alan-adi", expect.objectContaining({ redirect: "error" }));
    expect(s.yazilan).toEqual([{ domain_verified_at: expect.any(String) }]);
  });
  it("ulaşılamayan, başka site ya da başka firma: doğrulanmaz", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("ENOTFOUND"); }));
    expect(await alanAdiDogrula(BOS, fd({}))).toMatchObject({ adim: "hata", neden: expect.stringMatching(/henüz/) });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>")));
    expect(await alanAdiDogrula(BOS, fd({}))).toMatchObject({ adim: "hata" });
    cevap("baska");
    expect(await alanAdiDogrula(BOS, fd({}))).toMatchObject({ neden: expect.stringMatching(/bu firmayı açmıyor/) });
    s.firma!.custom_domain = null;
    expect(await alanAdiDogrula(BOS, fd({}))).toMatchObject({ neden: expect.stringMatching(/Önce/) });
    expect(s.yazilan).toEqual([]);
  });
});
