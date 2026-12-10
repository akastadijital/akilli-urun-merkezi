import { beforeEach, describe, expect, it, vi } from "vitest";

const servis = vi.hoisted(() => ({ istemci: null as unknown }));
vi.mock("@/lib/supabase", () => ({ getServiceSupabase: () => servis.istemci }));

import { aktarimEsle, gelenKutusu } from "./gelen-kutusu";

const urunler = [{ id: "u1", slug: "pk-200", name: "PK-200", company: "Örnek Makine" }];
const s = (o: Partial<{ created_at: string; product_id: string; topic: string | null; missing_warning: boolean }> = {}) => ({
  created_at: "2026-12-01T10:00:00Z",
  product_id: "u1",
  locale: "tr",
  topic: "E-14" as string | null,
  risk: false,
  ...o,
});

describe("aktarimEsle", () => {
  it("bilinmeyen product_id satırını atar", () => {
    expect(aktarimEsle([s({ product_id: "yok" }), s()], urunler)).toHaveLength(1);
  });
  it("topic null ise konu null", () => {
    expect(aktarimEsle([s({ topic: null })], urunler)[0].konu).toBeNull();
  });
  it("kılavuzda eksik uyarı işareti taşınır (eski satırda alan yoksa false)", () => {
    const r = aktarimEsle([s({ missing_warning: true }), s({ created_at: "2026-11-30T10:00:00Z" })], urunler);
    expect(r.map((x) => x.eksikUyari)).toEqual([true, false]);
  });
  it("en yeni önce sıralar", () => {
    const r = aktarimEsle([s({ created_at: "2026-12-01T10:00:00Z" }), s({ created_at: "2026-12-03T10:00:00Z" })], urunler);
    expect(r.map((x) => x.zaman)).toEqual(["2026-12-03T10:00:00Z", "2026-12-01T10:00:00Z"]);
  });
});

describe("gelenKutusu", () => {
  beforeEach(() => {
    servis.istemci = null;
  });
  it("servis anahtarı yoksa yok", async () => {
    expect(await gelenKutusu()).toEqual({ durum: "yok", neden: "Sunucu anahtarı yok" });
  });
  it("veritabanı hatasında yok", async () => {
    servis.istemci = {
      from: () => {
        throw new Error("x");
      },
    };
    expect(await gelenKutusu()).toEqual({ durum: "yok", neden: "Veritabanına ulaşılamadı" });
  });

  it("missing_warning sütunu yoksa (migration uygulanmamış) yalnızca aktarılanlarla çalışır", async () => {
    const sorgular: string[] = [];
    const zincir = (sutun: string) => {
      const z = {
        or: () => z,
        gte: () => z,
        order: () => z,
        limit: async () =>
          sutun.includes("missing_warning")
            ? { data: null, error: { message: "column v_chat_ozet.missing_warning does not exist" } }
            : { data: [], error: null },
      };
      return z;
    };
    servis.istemci = { from: () => ({ select: (sutun: string) => (sorgular.push(sutun), zincir(sutun)) }) };
    expect(await gelenKutusu()).toEqual({ durum: "tamam", veri: [] });
    expect(sorgular).toHaveLength(2);
  });
});