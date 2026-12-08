import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { proxy } from "./proxy";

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
  it("parola tanımsızsa 404 (sayaç işlemez)", () => {
    vi.stubEnv("ADMIN_PAROLA", "");
    expect(proxy(istek("10.0.0.4", basic("admin", "x"))).status).toBe(404);
  });
});
