import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { gosterimAc, yerelIp, yolIzinli, type Gosterim } from "./goster";

const ag = (address: string) => [{ address, family: "IPv4" as const, internal: false, netmask: "", mac: "", cidr: null }];

describe("yolIzinli", () => {
  it.each(["/p/pk-200", "/p/pk-200?sekme=asistan&dil=de", "/c/ornek", "/demo/a/b", "/api/export?slug=x", "/_next/static/a.js", "/3d/pk.glb", "/gizlilik"])("geçer: %s", (y) => expect(yolIzinli("GET", y)).toBe(true));
  it.each(["/admin", "/admin/firmalar", "/onay/x", "/musteri/x", "/", "/p/../admin", "/p/%2e%2e/admin", "/p/..%2fadmin", "/p/%252e%252e/admin", "//evil/p/x", "/p//admin", "/P\\admin", "/api/alan-adi", "/_next/image?url=%2Fadmin&w=640&q=75", "/api/chat", "http://evil/p/x"])("geçmez: %s", (y) => expect(yolIzinli("GET", y)).toBe(false));
  it("yalnızca son kullanıcı uçlarına yazılır", () => {
    expect(yolIzinli("POST", "/api/chat")).toBe(true);
    for (const y of ["/p/pk-200", "/admin", "/api/export"]) expect(yolIzinli("POST", y)).toBe(false);
    expect(yolIzinli("DELETE", "/p/pk-200")).toBe(false);
  });
});

describe("yerelIp", () => {
  it("Wi-Fi önce, sanal bağdaştırıcı sonda, dış adres hiç", () => {
    expect(yerelIp({ "vEthernet (WSL)": ag("172.20.0.1"), Ethernet: ag("10.0.0.5"), "Wi-Fi": ag("192.168.1.20") })).toBe("192.168.1.20");
    expect(yerelIp({ "vEthernet (WSL)": ag("172.20.0.1"), Ethernet: ag("10.0.0.5") })).toBe("10.0.0.5");
    expect(yerelIp({ Ethernet: ag("85.1.2.3") })).toBeNull();
  });
});

describe("gosterimAc", () => {
  let ic: Server;
  let g: Gosterim | undefined;
  const gelen: { url?: string; h: Record<string, unknown> }[] = [];
  const ac = async (sure?: number, bitince?: () => void) => {
    gelen.length = 0;
    ic = createServer((r, c) => {
      gelen.push({ url: r.url, h: r.headers });
      if (r.url?.startsWith("/api/export")) return void c.writeHead(302, { Location: `http://127.0.0.1:${(ic.address() as AddressInfo).port}/p/x` }).end();
      r.resume().on("end", () => c.writeHead(200, { "Strict-Transport-Security": "max-age=1" }).end("tamam"));
    });
    await new Promise<void>((t) => ic.listen(0, "127.0.0.1", () => t()));
    g = await gosterimAc("127.0.0.1", (ic.address() as AddressInfo).port, bitince, sure);
    return { kok: g.kok, taban: new URL(g.kok).origin, cerez: `aum_goster=${g.kok.split("/").pop()}` };
  };
  afterEach(() => {
    g?.kapat();
    ic.close();
  });

  it("QR anahtarı çerez olur; anahtarsız istek ve panel sunucuya ulaşmaz", async () => {
    const { kok, taban, cerez } = await ac();
    const giris = await fetch(`${kok}/p/pk-200?dil=de`, { redirect: "manual" });
    expect(giris.status).toBe(302);
    expect(giris.headers.get("location")).toBe("/p/pk-200?dil=de");
    expect(giris.headers.get("set-cookie")).toContain("HttpOnly");
    expect((await fetch(`${taban}/p/pk-200`)).status).toBe(403);
    expect((await fetch(`${taban}/g/yanlisanahtar123/p/pk-200`)).status).toBe(403);
    expect((await fetch(`${kok}/admin`, { redirect: "manual" })).status).toBe(403);
    expect((await fetch(`${taban}/admin`, { headers: { cookie: cerez } })).status).toBe(404);
    expect(gelen).toHaveLength(0);
  });
  it("yetki, eylem ve çerez başlıkları geçmez; yönlendirme telefonda da çalışır", async () => {
    const { taban, cerez } = await ac();
    const r = await fetch(`${taban}/api/chat`, { method: "POST", body: "{}", headers: { cookie: cerez, authorization: "Basic x", "next-action": "a", "x-ai-tani": "1", "x-real-ip": "1.1.1.1" } });
    expect(await r.text()).toBe("tamam");
    expect(r.headers.get("strict-transport-security")).toBeNull();
    for (const b of ["authorization", "next-action", "cookie", "x-ai-tani", "x-real-ip"]) expect(gelen[0].h[b]).toBeUndefined();
    const y = await fetch(`${taban}/api/export?x=1`, { headers: { cookie: cerez }, redirect: "manual" });
    expect(y.headers.get("location")).toBe("/p/x");
  });
  it("süre dolunca kapanır", async () => {
    let bitti = 0;
    const { taban } = await ac(80, () => bitti++);
    await new Promise((t) => setTimeout(t, 200));
    expect(bitti).toBe(1);
    await expect(fetch(`${taban}/p/x`)).rejects.toThrow();
  });
});
