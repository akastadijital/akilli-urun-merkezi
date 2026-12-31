import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ suzgec: [] as [string, unknown][], yazilan: [] as unknown[], plaka: { id: "s1" } as { id: string } | null, hata: null as unknown }));
vi.mock("@/lib/supabase", () => ({
  ACIK_OKUMA_ZAMAN_ASIMI_MS: 1,
  getServiceSupabase: () => ({
    from: (t: string) => {
      const z = {
        select: () => z,
        eq: (a: string, v: unknown) => (db.suzgec.push([a, v]), z),
        maybeSingle: async () => ({ data: db.plaka, error: db.hata }),
        insert: async (v: unknown) => (db.yazilan.push([t, v]), { error: null }),
      };
      return z;
    },
  }),
}));

const IYI = { company: "tas-a", slab: "kd-2041", event: "whatsapp", locale: "ar", sessionId: "0123456789abcdef" };
let ip = 0;
async function gonder(govde: unknown, ham = false, baslik: Record<string, string> = {}) {
  const { POST } = await import("./route");
  return POST(new Request("http://x/api/tas-olcum", { method: "POST", headers: { "x-forwarded-for": `9.9.9.${ip}`, ...baslik }, body: ham ? (govde as string) : JSON.stringify(govde) }));
}
beforeEach(() => {
  ip++;
  Object.assign(db, { suzgec: [], yazilan: [], plaka: { id: "s1" }, hata: null });
});

describe("/api/tas-olcum", () => {
  it("yalnız plaka, işlem, dil ve oturum yazılır: ölçü, mesaj, ülke ve IP yazılmaz", async () => {
    const r = await gonder({ ...IYI, m2: 45, mesaj: "Merhaba", ad: "Ali", telefon: "0532" }, false, { "x-vercel-ip-country": "DE" });
    expect(r.status).toBe(204);
    expect(db.yazilan).toEqual([["stone_events", { slab_id: "s1", event: "whatsapp", locale: "ar", session_id: IYI.sessionId }]]);
  });
  it("yalnız yayındaki firmanın yayındaki plakası sayılır", async () => {
    db.plaka = null;
    expect((await gonder(IYI)).status).toBe(204);
    expect(db.yazilan).toEqual([]);
    expect(db.suzgec).toEqual([["code", "kd-2041"], ["status", "published"], ["stone_companies.slug", "tas-a"], ["stone_companies.published", true]]);
  });
  it("örnek firma ölçülmez, veritabanına gidilmez", async () => {
    expect((await gonder({ ...IYI, company: "ornek-tas" })).status).toBe(204);
    expect([db.suzgec, db.yazilan]).toEqual([[], []]);
  });
  it("bozuk istek 400, büyük gövde 413", async () => {
    for (const k of [{ company: "../x" }, { slab: "" }, { event: "teklif" }, { locale: "de" }, { sessionId: "kısa" }, { sessionId: 5 }]) expect((await gonder({ ...IYI, ...k })).status, JSON.stringify(k)).toBe(400);
    expect((await gonder("{", true)).status).toBe(400);
    expect((await gonder("null", true)).status).toBe(400);
    expect((await gonder({ ...IYI, ek: "x".repeat(4000) })).status).toBe(413);
    expect(db.yazilan).toEqual([]);
  });
  it("aynı oturum sınırı aşınca 429", async () => {
    let son = 204;
    for (let i = 0; i < 400 && son === 204; i++) son = (await gonder({ ...IYI, sessionId: "sinir-oturumu" })).status;
    expect(son).toBe(429);
  });
  it("veritabanı hatası (tablo kurulu değil) alıcıya yansımaz", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    db.hata = { code: "42P01", message: "yok" };
    expect((await gonder(IYI)).status).toBe(204);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});
