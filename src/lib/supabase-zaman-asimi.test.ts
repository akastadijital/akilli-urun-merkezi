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

  it("sınır makul: 3-15 sn", async () => {
    const { ACIK_OKUMA_ZAMAN_ASIMI_MS } = await import("./supabase");
    expect(ACIK_OKUMA_ZAMAN_ASIMI_MS).toBeGreaterThanOrEqual(3000);
    expect(ACIK_OKUMA_ZAMAN_ASIMI_MS).toBeLessThanOrEqual(15_000);
  });
});
