import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AZAMI_ACIK_EYLEM, proxy } from "./proxy";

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
  it("/admin eylemleri bu sınıra girmez (PDF yükleme), Basic Auth sürer", () => {
    expect(proxy(eylem("/admin/kurulum", String(50 * 1024 * 1024))).status).toBe(401);
  });
});
