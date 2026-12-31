import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Veritabanı sayacı burada gerçekten sayar: bellek sınırı ayrı örneklerde sıfırlanır, ortak sayaç sıfırlanmaz.
const db = vi.hoisted(() => ({ sayac: new Map<string, number>(), upsert: 0, hata: false, anahtarlar: [] as string[] }));
vi.mock("@/lib/supabase", () => ({
  getServiceSupabase: () => {
    const urun = { select: () => urun, eq: () => urun, maybeSingle: async () => ({ data: { id: "u", company_id: "f", parts: [], manuals: [] }, error: null }) };
    return {
      rpc: async (_ad: string, a: { anahtarlar: string[]; sinirlar: number[] }) => {
        if (db.hata) return { data: null, error: { message: "yok" } };
        let izin = true;
        a.anahtarlar.forEach((k, i) => {
          db.anahtarlar.push(k);
          db.sayac.set(k, (db.sayac.get(k) ?? 0) + 1);
          if (db.sayac.get(k)! > a.sinirlar[i]) izin = false;
        });
        return { data: izin, error: null };
      },
      from: (t: string) => (t === "requests" ? { upsert: async () => (db.upsert++, { error: null }) } : urun),
    };
  },
}));

const HARF = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
let sira = 0;
const no = () => {
  let n = ++sira;
  let s = "";
  for (let i = 0; i < 6; i++, n = Math.floor(n / 32)) s += HARF[n % 32];
  return `T-${s}`;
};
async function yeniUc() {
  vi.resetModules();
  const { POST } = await import("./route");
  return (ip: string, oturum: string, urun = "pk-200") =>
    POST(
      new Request("http://x/api/talep", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": ip },
        body: JSON.stringify({ no: no(), tur: "servis", productSlug: urun, sessionId: oturum, locale: "tr" }),
      }),
    ).then((r) => r.status);
}

beforeEach(() => {
  db.sayac.clear();
  db.upsert = 0;
  db.hata = false;
  db.anahtarlar = [];
});
afterEach(() => vi.restoreAllMocks());

describe("/api/talep sınırı", () => {
  it("aynı IP oturum döndürse de 21. istekte 429; kayıt yazılmaz, başka IP etkilenmez", async () => {
    const at = await yeniUc();
    for (let i = 0; i < 20; i++) expect(await at("1.1.1.1", `oturum-${i}xx`)).toBe(204);
    expect(await at("1.1.1.1", "oturum-yeni")).toBe(429);
    expect(db.upsert).toBe(20);
    expect(await at("1.1.1.2", "oturum-baska")).toBe(204);
  });

  it("sınır veritabanında tutulur: sunucu yeniden başlasa da sürer; IP açık yazılmaz", async () => {
    const at = await yeniUc();
    for (let i = 0; i < 20; i++) await at("2.2.2.2", `oturum-${i}xx`);
    const yeni = await yeniUc();
    expect(await yeni("2.2.2.2", "oturum-yeni")).toBe(429);
    expect(db.anahtarlar.join()).not.toContain("2.2.2.2");
  });

  it("ürün tavanı dağıtık saldırıyı durdurur; başka ürünün kaydı sürer", async () => {
    const at = await yeniUc();
    for (let i = 0; i < 100; i++) expect(await at(`3.3.${i}.1`, `oturum-${i}xx`)).toBe(204);
    expect(await at("3.4.0.1", "oturum-yeni")).toBe(429);
    expect(await at("3.4.0.1", "oturum-yeni", "pk-300")).toBe(204);
  });

  it("tek istemci ürünün hakkını tüketemez", async () => {
    const at = await yeniUc();
    for (let i = 0; i < 300; i++) await at("4.4.4.4", `oturum-${i}xx`);
    expect(await at("4.4.4.5", "oturum-gercek")).toBe(204);
  });

  it("veritabanı sayacı çalışmazsa bellek sınırı sürer ve günlüğe yazılır", async () => {
    db.hata = true;
    const uyari = vi.spyOn(console, "warn").mockImplementation(() => {});
    const at = await yeniUc();
    for (let i = 0; i < 20; i++) expect(await at("5.5.5.5", `oturum-${i}xx`)).toBe(204);
    expect(await at("5.5.5.5", "oturum-yeni")).toBe(429);
    expect(uyari).toHaveBeenCalled();
  });
});
