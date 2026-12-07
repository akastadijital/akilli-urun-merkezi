import { beforeEach, describe, expect, it, vi } from "vitest";

const servis = vi.hoisted(() => ({ istemci: null as unknown }));
vi.mock("@/lib/supabase", () => ({ getServiceSupabase: () => servis.istemci }));

import { yayinSonrasi } from "@/modules/kurulum/akis";
import type { KurulumTaslagi } from "@/modules/kurulum/taslak";
import { adimBul, firmalar, kurulumEtiketi, kurulumuBirlestir, type FirmaKarti } from "./firmalar";

const taslak = (slug: string, adim: number, urunler: { slug: string; yayinda?: boolean }[] = []): KurulumTaslagi => ({
  firmaSlug: slug,
  adim,
  guncelleme: "2026-12-08T10:00:00.000Z",
  veri: {
    firma: { slug, ad: `Firma ${slug}`, logo: `https://x/${slug}.svg` },
    firmaKilitli: false,
    urunEkleme: false,
    urunler: urunler.map((u) => ({ slug: u.slug, ad: u.slug, model: "M", adim: 3, kilitli: false, yayinda: u.yayinda })),
  },
});
const kart = (slug: string, urun = 0, yayinda = 0): FirmaKarti => ({
  slug,
  ad: slug.toUpperCase(),
  logo: null,
  urun,
  yayindaUrun: yayinda,
  adim: adimBul(urun, yayinda),
});

describe("kurulumEtiketi", () => {
  it("hiç ürün yayında değilse adım", () => expect(kurulumEtiketi(taslak("a", 2))).toBe("kurulumda: adım 2"));
  it("bir kısmı yayındaysa oran", () =>
    expect(kurulumEtiketi(taslak("a", 8, [{ slug: "x", yayinda: true }, { slug: "y" }, { slug: "z" }]))).toBe(
      "kurulumda: 1/3 ürün yayında",
    ));
  it("hepsi yayındaysa etiket yok", () =>
    expect(kurulumEtiketi(taslak("a", 8, [{ slug: "x", yayinda: true }]))).toBeNull());
});

describe("kurulumEtiketi: sihirbazda yayınlama", () => {
  it("son ürün yayınlanınca (yayinSonrasi) etiket kalkar; taslak satırı silinmez", () => {
    const t = taslak("a", 7, [{ slug: "x", yayinda: true }, { slug: "y" }]);
    expect(kurulumEtiketi(t)).toBe("kurulumda: 1/2 ürün yayında");
    const sonra = yayinSonrasi(t, "y");
    expect(kurulumEtiketi(sonra)).toBeNull();
    expect(kurulumuBirlestir([kart("a", 2, 2)], [sonra])[0].kurulum).toBeUndefined();
  });
});

describe("kurulumuBirlestir", () => {
  it("çekirdekte olmayan taslak firma kart olur; çekirdektekine kurulum eklenir", () => {
    const r = kurulumuBirlestir([kart("a", 2, 1), kart("b")], [taslak("b", 3, [{ slug: "b1" }]), taslak("c", 2)]);
    expect(r.map((k) => [k.slug, k.kurulum?.adim ?? null])).toEqual([
      ["a", null],
      ["b", "kurulumda: adım 3"],
      ["c", "kurulumda: adım 2"],
    ]);
    const c = r[2];
    expect(c).toMatchObject({ ad: "Firma c", logo: "https://x/c.svg", urun: 0, yayindaUrun: 0, adim: "boş" });
    // Çekirdek kartın sayıları değişmez.
    expect(r[1]).toMatchObject({ ad: "B", urun: 0, adim: "boş" });
  });
  it("taslak yoksa kartlar aynen", () => {
    const k = [kart("a", 1, 0)];
    expect(kurulumuBirlestir(k, [])).toEqual(k);
  });
});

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
          const sonuc = Promise.resolve(
            t === "kurulum_taslagi"
              ? { data: null, error: { message: "relation does not exist" } }
              : { data: veri[t], error: null },
          );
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
  it("taslak tablosu okunamazsa (migration yok) kartlar yine gelir; okunursa birleşir", async () => {
    // Yukarıdaki test taslak okuma hatasıyla geçti; burada taslak dolu.
    servis.istemci = {
      from: (t: string) => ({
        select: () => {
          const veri: Record<string, unknown[]> = {
            companies: [{ id: "a", slug: "a", name: "A", logo_url: null }],
            products: [],
            kurulum_taslagi: [
              { firma_slug: "yeni-firma", adim: 2, guncelleme: "x", veri: taslak("yeni-firma", 2).veri },
            ],
          };
          const sonuc = Promise.resolve({ data: veri[t], error: null });
          return Object.assign(sonuc, { order: () => sonuc });
        },
      }),
    };
    const r = await firmalar();
    expect(r.durum === "tamam" && r.veri.map((k) => [k.slug, k.kurulum?.adim ?? null])).toEqual([
      ["a", null],
      ["yeni-firma", "kurulumda: adım 2"],
    ]);
  });
});
