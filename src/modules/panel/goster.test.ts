import { describe, expect, it } from "vitest";
import { listele, ORNEK_DEMO } from "./goster";

const u = (slug: string, status: string, demo_until: string | null) => ({ slug, name: slug, model: null, status, demo_until, companies: { slug: "f", name: "F" } });

describe("Telefonda göster listesi", () => {
  it("süresi dolmamış demo ve yayındaki ürün girer; taslak ve süresi dolan girmez; örnek demo sonda", () => {
    const l = listele([u("yayin", "published", null), u("demo", "draft", "2026-12-25T00:00:00Z"), u("eski", "draft", "2026-12-24"), u("taslak", "draft", null)], "2026-12-25");
    expect(l.map((x) => x.yol)).toEqual(["/demo/f/demo", "/p/yayin", ORNEK_DEMO.yol]);
  });
});
