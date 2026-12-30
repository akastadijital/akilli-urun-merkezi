import { describe, expect, it } from "vitest";
import { cspBaslik } from "./csp";

const yonerge = (csp: string, ad: string) =>
  csp
    .split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${ad} `));

describe("cspBaslik", () => {
  const uretim = cspBaslik(false);

  it("dışarıdan betik, eklenti, çerçeve, base ve başka siteye form yok", () => {
    expect(yonerge(uretim, "script-src")).toBe("script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'");
    expect(yonerge(uretim, "object-src")).toBe("object-src 'none'");
    expect(yonerge(uretim, "frame-ancestors")).toBe("frame-ancestors 'none'");
    expect(yonerge(uretim, "frame-src")).toBe("frame-src 'none'");
    expect(yonerge(uretim, "base-uri")).toBe("base-uri 'self'");
    expect(yonerge(uretim, "form-action")).toBe("form-action 'self'");
    expect(yonerge(uretim, "default-src")).toBe("default-src 'self'");
  });

  it("üretimde eval ve websocket yok; masaüstü (http://localhost) için yükseltme yok", () => {
    expect(uretim).not.toContain("'unsafe-eval'");
    expect(uretim).not.toContain("ws:");
    expect(uretim).not.toContain("upgrade-insecure-requests");
    expect(uretim).not.toMatch(/\*(?!\.)/); // joker kaynak yok
  });

  it("dokulu 3D model için bellekteki görsel (blob:) okunabilir", () => {
    expect(yonerge(uretim, "connect-src")).toContain("blob:");
  });

  it("geliştirmede yalnızca eval ve websocket eklenir", () => {
    const gel = cspBaslik(true);
    expect(yonerge(gel, "script-src")).toContain("'unsafe-eval'");
    expect(yonerge(gel, "connect-src")).toContain("ws:");
    expect(gel.replace(" 'unsafe-eval'", "").replace(" ws:", "")).toBe(uretim);
  });
});
