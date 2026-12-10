import { describe, expect, it } from "vitest";
import { SAGLIK_ADRESI, sunucuyaUlasiliyor } from "./ulasim";

describe("sunucuyaUlasiliyor", () => {
  it("sunucu cevap verirse true (hata kodu da cevaptır); önbelleksiz istek", async () => {
    const istekler: [string, RequestInit | undefined][] = [];
    const getir = (async (u: string, o?: RequestInit) => {
      istekler.push([u, o]);
      return new Response(null, { status: 500 });
    }) as typeof fetch;
    expect(await sunucuyaUlasiliyor(getir)).toBe(true);
    expect(istekler[0][0]).toBe(SAGLIK_ADRESI);
    expect(istekler[0][1]?.cache).toBe("no-store");
  });

  it("ağ hatasında false", async () => {
    const getir = (async () => {
      throw new TypeError("Failed to fetch");
    }) as typeof fetch;
    expect(await sunucuyaUlasiliyor(getir)).toBe(false);
  });

  it("cevap gelmezse zaman aşımında false", async () => {
    const getir = ((_u: string, o?: RequestInit) =>
      new Promise((_, red) => o?.signal?.addEventListener("abort", () => red(new DOMException("iptal", "AbortError"))))) as typeof fetch;
    expect(await sunucuyaUlasiliyor(getir, 20)).toBe(false);
  });
});
