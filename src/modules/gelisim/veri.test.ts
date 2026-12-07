import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const servis = vi.hoisted(() => ({ istemci: null as unknown }));
vi.mock("@/lib/supabase", () => ({ getServiceSupabase: () => servis.istemci }));

import { gelisimVerisi, onbellegiSifirla } from "./veri";
import { ortamBilgisi } from "./ortam";

function sahteSupabase(uygulanan: string[] = ["init"]) {
  const sorgu = (n: number) => {
    const o: Record<string, unknown> = {};
    o.eq = () => Promise.resolve({ count: n, error: null });
    o.then = (r: (v: unknown) => unknown) => Promise.resolve({ count: n, error: null }).then(r);
    return o;
  };
  const say: Record<string, number> = { companies: 2, products: 3, manuals: 1 };
  return {
    from: (t: string) => ({ select: () => sorgu(say[t]) }),
    rpc: async () => ({ data: uygulanan, error: null }),
  };
}

function githubSahte(durum = 200) {
  vi.stubGlobal("fetch", async (url: string) => {
    if (durum !== 200) return new Response("{}", { status: durum });
    if (url.includes("/contents/docs/")) return new Response("# x");
    if (url.includes("/contents/supabase/migrations"))
      return new Response(JSON.stringify([{ name: "0001_init.sql" }, { name: "20261208090000_ext_huni.sql" }]));
    return new Response("[]");
  });
}

beforeEach(() => {
  onbellegiSifirla();
  vi.stubEnv("GITHUB_TOKEN", "tok");
  servis.istemci = sahteSupabase();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("gelisimVerisi", () => {
  it("hepsi tamam: sayılar ve eksik migration", async () => {
    githubSahte();
    const v = await gelisimVerisi();
    expect(v.github.durum).toBe("tamam");
    expect(v.sayilar).toEqual({ durum: "tamam", veri: { firma: 2, urun: 3, yayindakiKilavuz: 1 } });
    expect(v.migration).toEqual({ durum: "tamam", veri: { eksik: ["ext_huni"] } });
  });

  it("belirteç yok: github ve migration yok, sayılar dolu", async () => {
    vi.stubEnv("GITHUB_TOKEN", "");
    const v = await gelisimVerisi();
    expect(v.github).toEqual({ durum: "yok", neden: "GitHub belirteci yok" });
    expect(v.migration).toEqual({ durum: "yok", neden: "GitHub belirteci yok" });
    expect(v.sayilar.durum).toBe("tamam");
  });

  it("GitHub 403: hız sınırı nedeni", async () => {
    githubSahte(403);
    const v = await gelisimVerisi();
    expect(v.github).toEqual({ durum: "yok", neden: "GitHub hız sınırı; birkaç dakika sonra yenileyin" });
    expect(v.migration.durum).toBe("yok");
  });

  it("servis anahtarı yok: sayılar ve migration yok", async () => {
    servis.istemci = null;
    githubSahte();
    const v = await gelisimVerisi();
    expect(v.github.durum).toBe("tamam");
    expect(v.sayilar).toEqual({ durum: "yok", neden: "Servis anahtarı yok" });
    expect(v.migration).toEqual({ durum: "yok", neden: "Servis anahtarı yok" });
  });

  it("başarılı sonuç 60 sn önbelleğe alınır, hata alınmaz", async () => {
    githubSahte();
    const a = await gelisimVerisi();
    expect(await gelisimVerisi()).toBe(a);
    onbellegiSifirla();
    servis.istemci = null;
    const h = await gelisimVerisi();
    expect(await gelisimVerisi()).not.toBe(h);
  });
});

describe("ortamBilgisi", () => {
  it("varsayılan GELİŞTİRME, test → TEST, canli → CANLI", () => {
    vi.stubEnv("UYGULAMA_ORTAMI", "");
    expect(ortamBilgisi().ortam).toBe("GELİŞTİRME");
    vi.stubEnv("UYGULAMA_ORTAMI", "test");
    expect(ortamBilgisi().ortam).toBe("TEST");
    vi.stubEnv("UYGULAMA_ORTAMI", "canli");
    vi.stubEnv("UYGULAMA_KULLANICI", "B");
    vi.stubEnv("GUNCELLEME_DURUMU", "garip");
    expect(ortamBilgisi()).toMatchObject({ ortam: "CANLI", kim: "B", guncelleme: null, surum: null });
  });
});
