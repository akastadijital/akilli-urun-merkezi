import { beforeEach, describe, expect, it, vi } from "vitest";

const servis = vi.hoisted(() => ({ istemci: null as unknown }));
vi.mock("@/lib/supabase", () => ({ getServiceSupabase: () => servis.istemci }));

import { adimBul, firmalar } from "./firmalar";

describe("adimBul", () => {
  it("yayında ürünü olan yayında", () => expect(adimBul(2, 1)).toBe("yayında"));
  it("ürünü olup hiçbiri yayında değilse taslak", () => expect(adimBul(2, 0)).toBe("taslak"));
  it("ürünsüz boş", () => expect(adimBul(0, 0)).toBe("boş"));
});

describe("firmalar", () => {
  beforeEach(() => {
    servis.istemci = null;
  });
  it("servis anahtarı yoksa yok", async () => {
    expect(await firmalar()).toEqual({ durum: "yok", neden: "Sunucu anahtarı yok" });
  });
  it("kartları ve sayıları üretir", async () => {
    const veri: Record<string, unknown[]> = {
      companies: [
        { id: "a", slug: "a", name: "A", logo_url: null },
        { id: "b", slug: "b", name: "B", logo_url: null },
        { id: "c", slug: "c", name: "C", logo_url: null },
      ],
      products: [
        { company_id: "a", status: "published" },
        { company_id: "a", status: "draft" },
        { company_id: "b", status: "draft" },
      ],
    };
    servis.istemci = {
      from: (t: string) => ({
        select: () => {
          const sonuc = Promise.resolve({ data: veri[t], error: null });
          return Object.assign(sonuc, { order: () => sonuc });
        },
      }),
    };
    const r = await firmalar();
    expect(r.durum).toBe("tamam");
    if (r.durum === "tamam")
      expect(r.veri.map((k) => [k.slug, k.urun, k.yayindaUrun, k.adim])).toEqual([
        ["a", 2, 1, "yayında"],
        ["b", 1, 0, "taslak"],
        ["c", 0, 0, "boş"],
      ]);
  });
});
