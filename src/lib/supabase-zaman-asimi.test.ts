import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

// Herkese açık okuma (anon istemci) süre sınırlı: veritabanı takılırsa kalıcı QR sayfası süresiz beklemez.
describe("herkese açık okuma zaman aşımı", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("cevap vermeyen veritabanında getProduct 10 sn'de hata fırlatır ('ürün yok' demez), yeniden denemez", async () => {
    vi.useFakeTimers();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://ornek.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-test");
    let istek = 0;
    vi.stubGlobal("fetch", ((_g: RequestInfo | URL, ayar?: RequestInit) => {
      istek++;
      return new Promise((_coz, red) => {
        ayar?.signal?.addEventListener("abort", () => red(new DOMException("aborted", "AbortError")), { once: true });
      });
    }) as typeof fetch);
    const { getProduct } = await import("./data");
    const { ACIK_OKUMA_ZAMAN_ASIMI_MS } = await import("./supabase");

    let sonuc: unknown = "bekliyor";
    const p = getProduct("pk-200").then(
      (v) => (sonuc = v),
      (e: Error) => (sonuc = e),
    );
    await vi.advanceTimersByTimeAsync(ACIK_OKUMA_ZAMAN_ASIMI_MS - 100);
    expect(sonuc).toBe("bekliyor");
    await vi.advanceTimersByTimeAsync(200);
    await p;
    expect(sonuc).toBeInstanceOf(Error);
    expect((sonuc as Error).message).toMatch(/products sorgusu başarısız/);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(istek).toBe(1);
  });

  it("servis istemcisi: sınır yalnızca istenince (herkese açık uç) uygulanır, panel sınırsız kalır", async () => {
    vi.useFakeTimers();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://ornek.supabase.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "servis-test");
    vi.stubGlobal("fetch", ((_g: RequestInfo | URL, ayar?: RequestInit) =>
      new Promise((_coz, red) => {
        ayar?.signal?.addEventListener("abort", () => red(new DOMException("aborted", "AbortError")), { once: true });
      })) as typeof fetch);
    const { ACIK_OKUMA_ZAMAN_ASIMI_MS, getServiceSupabase } = await import("./supabase");
    const durum = { acik: "bekliyor", panel: "bekliyor" };
    void getServiceSupabase({ zamanAsimiMs: ACIK_OKUMA_ZAMAN_ASIMI_MS })!
      .from("products")
      .select("slug")
      .then((r) => (durum.acik = r.error ? "hata" : "tamam"));
    void getServiceSupabase()!
      .from("products")
      .select("slug")
      .then((r) => (durum.panel = r.error ? "hata" : "tamam"));
    await vi.advanceTimersByTimeAsync(ACIK_OKUMA_ZAMAN_ASIMI_MS + 100);
    expect(durum.acik).toBe("hata");
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(durum.panel).toBe("bekliyor");
  });

  it("herkese açık uçlar servis istemcisini süre sınırıyla alır", () => {
    const oku = (y: string) => readFileSync(join(process.cwd(), y), "utf8");
    const SINIRLI = /getServiceSupabase\(\{ zamanAsimiMs: ACIK_OKUMA_ZAMAN_ASIMI_MS \}\)/g;
    expect(oku("src/app/api/export/route.ts").match(SINIRLI)?.length).toBe(1);
    expect(oku("src/app/api/chat/route.ts").match(SINIRLI)?.length).toBe(2);
    expect(oku("src/modules/olcum/server.ts").match(SINIRLI)?.length).toBe(1);
    expect(oku("src/lib/data.ts").match(SINIRLI)?.length).toBe(1);
    expect(oku("src/modules/onay/deposu.ts")).toMatch(/"onay_istegi_oku", \{ jeton_ozeti: ozet \}, \{ zamanAsimiMs: ACIK_OKUMA_ZAMAN_ASIMI_MS \}\)/);
    // yayınlayan karar çağrısı sınırsız: istemci vazgeçse de veritabanında tamamlanabilir
    expect(oku("src/modules/onay/deposu.ts")).not.toMatch(/"onay_istegi_karar"[\s\S]{0,400}(ACIK_OKUMA_ZAMAN_ASIMI_MS|zamanAsimiMs)/);
  });

  it("sınır makul: 3-15 sn", async () => {
    const { ACIK_OKUMA_ZAMAN_ASIMI_MS } = await import("./supabase");
    expect(ACIK_OKUMA_ZAMAN_ASIMI_MS).toBeGreaterThanOrEqual(3000);
    expect(ACIK_OKUMA_ZAMAN_ASIMI_MS).toBeLessThanOrEqual(15_000);
  });
});
