import { beforeEach, describe, expect, it, vi } from "vitest";

const servis = vi.hoisted(() => ({ istemci: null as unknown }));
vi.mock("@/lib/supabase", () => ({ getServiceSupabase: () => servis.istemci }));

import { firmaDetay, firmaDetayEsle, type KilavuzKaydi } from "./firma-detay";

const firma = { slug: "ornek", name: "Örnek" };
const urun = (id: string, ad: string, status: string) => ({
  id,
  slug: id,
  name: ad,
  model: "M",
  status,
});
const kil = (o: Partial<KilavuzKaydi> & { id: string }): KilavuzKaydi => ({
  product_id: "p1",
  locale: "tr",
  revision: "1",
  published_at: null,
  created_at: "2026-01-01",
  status: "published",
  ...o,
});

describe("firmaDetayEsle", () => {
  it("yayında olmayan ve demo_until dolu ürün satış demosu olarak görünür", () => {
    const r = firmaDetayEsle(
      firma,
      [{ ...urun("p1", "A", "draft"), demo_until: "2027-01-01" }, { ...urun("p2", "B", "published"), demo_until: "2027-01-01" }],
      [],
      [],
      [],
    );
    const a = r.urunler.find((u) => u.slug === "p1")!;
    const b = r.urunler.find((u) => u.slug === "p2")!;
    expect(a).toMatchObject({ durum: "demo", demoBitis: "2027-01-01" });
    expect(b).toMatchObject({ durum: "yayında", demoBitis: null });
  });

  it("eski revizyon yenisi varken gizlenir; başka kılavuz yoksa gösterilir", () => {
    const r = firmaDetayEsle(
      firma,
      [urun("p1", "A", "published"), urun("p2", "B", "draft")],
      [
        kil({ id: "k1", revision: "1", status: "superseded" }),
        kil({ id: "k2", revision: "2", status: "published" }),
        kil({ id: "k3", product_id: "p2", status: "superseded" }),
      ],
      [],
      [],
    );
    expect(r.urunler[0].kilavuzlar.map((k) => k.revizyon)).toEqual(["2"]);
    expect(r.urunler[1].kilavuzlar.map((k) => k.durum)).toEqual(["eski"]);
  });
  it("dile göre, sonra yeni önce sıralar", () => {
    const r = firmaDetayEsle(
      firma,
      [urun("p1", "A", "published")],
      [
        kil({
          id: "1",
          locale: "tr",
          revision: "1",
          published_at: "2026-01-01",
        }),
        kil({
          id: "2",
          locale: "en",
          revision: "1",
          published_at: "2026-01-01",
        }),
        kil({
          id: "3",
          locale: "tr",
          revision: "2",
          published_at: "2026-03-01",
          status: "draft",
        }),
      ],
      [],
      [],
    );
    expect(r.urunler[0].kilavuzlar.map((k) => `${k.dil}${k.revizyon}`)).toEqual(
      ["en1", "tr2", "tr1"],
    );
  });
  it("onaylı ve 3D bayrakları", () => {
    const r = firmaDetayEsle(
      firma,
      [urun("p1", "A", "published"), urun("p2", "B", "published")],
      [kil({ id: "k1" }), kil({ id: "k2", locale: "en" })],
      [{ manual_id: "k1" }],
      [{ product_id: "p2" }],
    );
    expect(r.urunler[0].kilavuzlar.map((k) => [k.dil, k.onayli])).toEqual([
      ["en", false],
      ["tr", true],
    ]);
    expect(r.urunler.map((u) => u.uc3d)).toEqual([false, true]);
  });
  it("yayındaki ürünler önce, sonra ada göre", () => {
    const r = firmaDetayEsle(
      firma,
      [
        urun("p1", "Z", "published"),
        urun("p2", "A", "draft"),
        urun("p3", "B", "archived"),
        urun("p4", "C", "published"),
      ],
      [],
      [],
      [],
    );
    expect(r.urunler.map((u) => [u.ad, u.durum])).toEqual([
      ["C", "yayında"],
      ["Z", "yayında"],
      ["A", "taslak"],
      ["B", "arşiv"],
    ]);
  });
  it("bilinmeyen ürünün kılavuzları yok sayılır", () => {
    const r = firmaDetayEsle(
      firma,
      [urun("p1", "A", "published")],
      [kil({ id: "x", product_id: "yok" })],
      [],
      [],
    );
    expect(r.urunler[0].kilavuzlar).toEqual([]);
  });
});

describe("firmaDetay", () => {
  beforeEach(() => {
    servis.istemci = null;
  });
  it("servis anahtarı yoksa yok", async () => {
    expect(await firmaDetay("ornek")).toEqual({
      durum: "yok",
      neden: "Sunucu anahtarı yok",
    });
  });
});
