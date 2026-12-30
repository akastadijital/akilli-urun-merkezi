import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AZAMI_ACIK_EYLEM, kapi as proxy, proxy as tamProxy } from "./proxy";

const basic = (k: string, p: string) => `Basic ${btoa(`${k}:${p}`)}`;
const istek = (ip: string, auth?: string) =>
  new NextRequest("http://x/admin/gelisim", {
    headers: { "x-forwarded-for": ip, ...(auth ? { authorization: auth } : {}) },
  });

beforeEach(() => {
  vi.stubEnv("ADMIN_KULLANICI", "admin");
  vi.stubEnv("ADMIN_PAROLA", "parola");
});
afterEach(() => vi.unstubAllEnvs());

describe("proxy: /admin kaba kuvvet sınırı", () => {
  it("başlıksız istekler sayılmaz; doğru parola geçer", () => {
    for (let i = 0; i < 30; i++) expect(proxy(istek("10.0.0.1")).status).toBe(401);
    expect(proxy(istek("10.0.0.1", basic("admin", "parola"))).status).toBe(200);
  });
  it("10 yanlış denemeden sonra aynı istemci doğru parolayla da 429 alır; başka istemci etkilenmez", () => {
    for (let i = 0; i < 10; i++) expect(proxy(istek("10.0.0.2", basic("admin", "yanlis"))).status).toBe(401);
    const kilitli = proxy(istek("10.0.0.2", basic("admin", "parola")));
    expect(kilitli.status).toBe(429);
    expect(kilitli.headers.get("Retry-After")).toBe("600");
    expect(proxy(istek("10.0.0.3", basic("admin", "parola"))).status).toBe(200);
  });
  it("platform başlığı varken x-forwarded-for döndürmek kilidi aşamaz", () => {
    const dene = (xff: string, auth: string) =>
      proxy(new NextRequest("http://x/admin/gelisim", { headers: { "cf-connecting-ip": "10.0.0.9", "x-forwarded-for": xff, authorization: auth } }));
    for (let i = 0; i < 10; i++) expect(dene(`1.2.3.${i}`, basic("admin", "yanlis")).status).toBe(401);
    expect(dene("1.2.3.99", basic("admin", "parola")).status).toBe(429);
  });
  it("panel eylemi /admin dışındaki yola gönderilse de yanlış parola sayılır ve kilit uygulanır", () => {
    const eylem = (auth: string) =>
      proxy(
        new NextRequest("http://x/onay/jeton", {
          method: "POST",
          headers: { "x-forwarded-for": "10.0.0.5", "next-action": "abc123", "content-length": "100", authorization: auth },
        }),
      );
    for (let i = 0; i < 10; i++) expect(eylem(basic("admin", "yanlis")).status).toBe(401);
    expect(eylem(basic("admin", "parola")).status).toBe(429);
    // Kilit /admin'e de geçer (aynı istemci).
    expect(proxy(istek("10.0.0.5", basic("admin", "parola"))).status).toBe(429);
  });
  it("kimlik bilgisi taşımayan ya da doğru parolalı eylem isteği /admin dışında geçer", () => {
    const eylem = (auth?: string) =>
      proxy(
        new NextRequest("http://x/onay/jeton", {
          method: "POST",
          headers: { "x-forwarded-for": "10.0.0.6", "next-action": "abc123", "content-length": "100", ...(auth ? { authorization: auth } : {}) },
        }),
      );
    for (let i = 0; i < 20; i++) expect(eylem().status).toBe(200);
    expect(eylem(basic("admin", "parola")).status).toBe(200);
  });
  it("parola tanımsızsa 404 (sayaç işlemez)", () => {
    vi.stubEnv("ADMIN_PAROLA", "");
    expect(proxy(istek("10.0.0.4", basic("admin", "x"))).status).toBe(404);
  });
});

describe("proxy: herkese açık sunucu eylemi gövde sınırı", () => {
  const eylem = (yol: string, uzunluk?: string) =>
    new NextRequest(`http://x${yol}`, {
      method: "POST",
      headers: { "next-action": "abc123", ...(uzunluk !== undefined ? { "content-length": uzunluk } : {}) },
    });

  it("sınır içindeki onay formu geçer", () => {
    expect(proxy(eylem("/onay/jeton", "3000")).status).toBe(200);
    expect(proxy(eylem("/onay/jeton", String(AZAMI_ACIK_EYLEM))).status).toBe(200);
  });
  it("sınırı aşan gövde 413, uzunluğu bildirilmeyen ya da bozuk 411", () => {
    expect(proxy(eylem("/onay/jeton", String(AZAMI_ACIK_EYLEM + 1))).status).toBe(413);
    expect(proxy(eylem("/p/pk-200", String(50 * 1024 * 1024))).status).toBe(413);
    expect(proxy(eylem("/onay/jeton")).status).toBe(411);
    expect(proxy(eylem("/onay/jeton", "abc")).status).toBe(411);
  });
  it("Next-Action başlığı olmadan da: multipart/urlencoded POST aynı sınıra girer (Next bunu da eylem sayar)", () => {
    const form = (yol: string, tur: string, uzunluk?: string, yontem = "POST") =>
      new NextRequest(`http://x${yol}`, {
        method: yontem,
        headers: { "content-type": tur, ...(uzunluk !== undefined ? { "content-length": uzunluk } : {}) },
      });
    const MP = "multipart/form-data; boundary=----x";
    expect(proxy(form("/p/pk-200", MP, String(30 * 1024 * 1024))).status).toBe(413);
    expect(proxy(form("/onay/jeton", "application/x-www-form-urlencoded", String(AZAMI_ACIK_EYLEM + 1))).status).toBe(413);
    expect(proxy(form("/", MP)).status).toBe(411);
    expect(proxy(form("/onay/jeton", MP, "2000")).status).toBe(200);
    // Rota işleyicileri ve GET bu kuralın dışında (kendi sınırları var).
    expect(proxy(form("/api/track", MP, String(30 * 1024 * 1024))).status).toBe(200);
    expect(proxy(form("/p/pk-200", MP, String(30 * 1024 * 1024), "PUT")).status).toBe(200);
  });

  it("matcher başlıksız form isteğini de proxy'ye getirir (/api ve /admin dışı)", async () => {
    const { config } = await import("./proxy");
    const kural = config.matcher.find(
      (m) => typeof m !== "string" && m.has?.some((h) => h.key === "content-type"),
    ) as { source: string; has: { value: string }[] };
    expect(kural).toBeDefined();
    const deger = new RegExp(`^${kural.has[0].value}$`);
    expect(deger.test("multipart/form-data; boundary=x")).toBe(true);
    expect(deger.test("application/x-www-form-urlencoded")).toBe(true);
    expect(deger.test("application/json")).toBe(false);
  });

  it("/admin eylemleri bu sınıra girmez (PDF yükleme), Basic Auth sürer", () => {
    expect(proxy(eylem("/admin/kurulum", String(50 * 1024 * 1024))).status).toBe(401);
  });
});

describe("proxy: müşteri alan adı", () => {
  const git = async (host: string, yol: string) => tamProxy(new NextRequest(`https://${host}${yol}`, { headers: { host } }));
  const M = "qr.ornek-makine.example";
  it("kök adres firma sayfasını açar; adres çubuğu değişmez (rewrite)", async () => {
    const r = await git(M, "/?dil=de");
    expect(r.headers.get("x-middleware-rewrite")).toBe(`https://${M}/c/ornek-makine?dil=de`);
    expect(r.headers.get("x-middleware-request-x-alan-adi-firmasi")).toBe("ornek-makine");
  });
  it("ürün sayfası hangi firmanın adresinden açıldığını bilir", async () => {
    const r = await git(M, "/p/pk-200");
    expect(r.status).toBe(200);
    expect(r.headers.get("x-middleware-request-x-alan-adi-firmasi")).toBe("ornek-makine");
  });
  it("panel, demo ve başka firmanın listesi bu adreste yok; kendi listesi var", async () => {
    for (const yol of ["/admin", "/admin/firmalar", "/demo/a/b", "/c/baska", "/tas/ornek-tas", "/dogal-tas"]) expect((await git(M, yol)).status, yol).toBe(404);
    expect((await git(M, "/c/ornek-makine")).status).toBe(200);
  });
  it("sitenin kendi adresi, yerel makine, IP ve tanınmayan alan adı eskisi gibi", async () => {
    vi.stubEnv("SITE_URL", "https://merkez.example.com");
    for (const h of ["merkez.example.com", "www.merkez.example.com", "localhost:3000", "192.168.1.5:3000", "onizleme.platform.dev"]) {
      expect((await git(h, "/")).headers.get("x-middleware-rewrite"), h).toBeNull();
      expect((await git(h, "/admin")).status, h).toBe(401);
    }
  });
});
