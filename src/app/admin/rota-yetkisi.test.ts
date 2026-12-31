// Panelin her rota işleyicisi yetkiyi kendisi de denetler: proxy atlansa bile (yanlış eşleştirici, müşteri alan adı) veri dönmez.
// Yeni rota eklenince liste kendiliğinden büyür; denetimsiz rota bu testi düşürür.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ okundu: 0 }));
vi.mock("@/lib/supabase", () => {
  const istemci = () => {
    db.okundu++;
    return null;
  };
  return { getSupabase: istemci, getServiceSupabase: istemci };
});

type Isleyici = (istek: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
const rotalar = import.meta.glob<Record<string, unknown>>("./**/route.ts");
const YONTEMLER = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];
const basic = (p: string) => `Basic ${btoa(`admin:${p}`)}`;

beforeEach(() => {
  db.okundu = 0;
  vi.stubEnv("ADMIN_KULLANICI", "admin");
  vi.stubEnv("ADMIN_PAROLA", "parola");
});
afterEach(() => vi.unstubAllEnvs());

describe("panel rotaları", () => {
  it("rotalar bulunur", () => expect(Object.keys(rotalar).length).toBeGreaterThanOrEqual(9));

  it.each(Object.keys(rotalar))("%s kimliksiz ve yanlış parolalı isteği veri okumadan reddeder", async (yol) => {
    const modul = await rotalar[yol]();
    const yontemler = YONTEMLER.filter((y) => typeof modul[y] === "function");
    expect(yontemler.length).toBeGreaterThan(0);
    const parametreler = { slug: "ornek-makine", firma: "ornek-makine", urun: "pk-200", kod: "abc234", plaka: "kd-1" };
    const cagir = (y: string, auth?: string) =>
      (modul[y] as Isleyici)(new Request("http://x/admin/r", { method: y, headers: auth ? { authorization: auth } : {} }), { params: Promise.resolve(parametreler) });
    for (const y of yontemler) {
      expect((await cagir(y)).status, y).toBe(401);
      expect((await cagir(y, basic("yanlis"))).status, y).toBe(401);
      vi.stubEnv("ADMIN_PAROLA", "");
      expect([401, 404], `${y}: panel kapalıyken`).toContain((await cagir(y, basic(""))).status);
      vi.stubEnv("ADMIN_PAROLA", "parola");
    }
    expect(db.okundu).toBe(0);
  });
});
