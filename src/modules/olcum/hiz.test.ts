import { describe, expect, it, vi } from "vitest";
import { AZAMI_GOVDE, govdeCokBuyuk, istemciAnahtari, izinVar, olcumSinirlari } from "./hiz";

vi.mock("./server", () => ({ recordEvent: vi.fn(async () => "stored") }));

describe("ölçüm hız sınırı", () => {
  it("oturum başına 10 dakikada 60 olay; pencere geçince yeniden izin", () => {
    const s = olcumSinirlari();
    const t = 1_000_000;
    for (let i = 0; i < 60; i++) expect(izinVar(s, "1.1.1.1", "s-oturum01", t + i)).toBe(true);
    expect(izinVar(s, "1.1.1.1", "s-oturum01", t + 61)).toBe(false);
    expect(izinVar(s, "1.1.1.1", "s-oturum02", t + 62)).toBe(true);
    expect(izinVar(s, "1.1.1.1", "s-oturum01", t + 10 * 60_000 + 1)).toBe(true);
  });

  it("IP başına 300: oturum kimliğini değiştirmek sınırı aşmaz", () => {
    const s = olcumSinirlari();
    for (let i = 0; i < 300; i++) expect(izinVar(s, "2.2.2.2", `s-rastgele${i}`, 5)).toBe(true);
    expect(izinVar(s, "2.2.2.2", "s-yepyeni1", 5)).toBe(false);
    expect(izinVar(s, "3.3.3.3", "s-yepyeni1", 5)).toBe(true);
  });

  it("istemci anahtarı: CDN başlığı önce, sonra x-forwarded-for'un ilki", () => {
    expect(istemciAnahtari(new Headers({ "cf-connecting-ip": "9.9.9.9", "x-forwarded-for": "1.1.1.1" }))).toBe("9.9.9.9");
    expect(istemciAnahtari(new Headers({ "x-forwarded-for": "4.4.4.4, 10.0.0.1" }))).toBe("4.4.4.4");
    expect(istemciAnahtari(new Headers())).toBe("bilinmiyor");
  });

  it("gövde boyutu", () => {
    expect(govdeCokBuyuk(new Headers({ "content-length": String(AZAMI_GOVDE + 1) }))).toBe(true);
    expect(govdeCokBuyuk(new Headers({ "content-length": "120" }))).toBe(false);
    expect(govdeCokBuyuk(new Headers())).toBe(false);
  });
});

describe("POST /api/track", async () => {
  const { POST } = await import("@/app/api/track/route");
  const { recordEvent } = await import("./server");
  const istek = (govde: unknown, ip = "5.5.5.5", ham?: string) =>
    new Request("http://x/api/track", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: ham ?? JSON.stringify(govde),
    });
  const olay = (sessionId: string) => ({ event: "open", productSlug: "pk-200", locale: "tr", sessionId });

  it("geçerli olay 204 ve kaydedilir; geçersiz 400; büyük gövde 413", async () => {
    expect((await POST(istek(olay("s-route0001")))).status).toBe(204);
    expect(recordEvent).toHaveBeenCalledTimes(1);
    expect((await POST(istek({ event: "login" }))).status).toBe(400);
    expect((await POST(istek(null, "5.5.5.5", "x".repeat(AZAMI_GOVDE + 1)))).status).toBe(413);
  });

  it("oturum sınırı aşılınca 429 ve kayıt yapılmaz", async () => {
    vi.mocked(recordEvent).mockClear();
    for (let i = 0; i < 60; i++) expect((await POST(istek(olay("s-route0002"), "6.6.6.6"))).status).toBe(204);
    const r = await POST(istek(olay("s-route0002"), "6.6.6.6"));
    expect(r.status).toBe(429);
    expect(r.headers.get("retry-after")).toBe("600");
    expect(recordEvent).toHaveBeenCalledTimes(60);
  });
});
