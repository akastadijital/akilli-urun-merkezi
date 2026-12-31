import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { supabaseUyumGirdileri } from "./store";

interface Cagri {
  tablo: string;
  filtreler: [string, unknown][];
}

const URUNLER = [
  {
    slug: "a-urun",
    name: "A",
    model: "A-1",
    serial_range: null,
    status: "published",
    target_locales: ["en"],
    declaration_url: null,
    gtin: null,
    companies: { name: "Firma", service_email: "s@example.com", service_whatsapp: null },
    manuals: [
      { id: "m1", locale: "en", revision: "r2", status: "published", pdf_url: null, approvals: [{ approved_by: "X" }] },
      { id: "m0", locale: "en", revision: "r1", status: "superseded", pdf_url: null, approvals: [{ approved_by: "X" }] },
    ],
  },
  {
    slug: "b-urun",
    name: "B",
    model: "B-1",
    serial_range: null,
    status: "draft",
    target_locales: null,
    declaration_url: null,
    gtin: null,
    companies: null,
    manuals: [],
  },
];

/** Yalnızca store.ts'in kullandığı zincirleri taklit eden istemci; sayım sorgularının eşzamanlılığını da ölçer. */
function sahteIstemci() {
  const cagrilar: Cagri[] = [];
  let ucusta = 0;
  let enCokUcusta = 0;
  const sorgu = (tablo: string) => {
    const c: Cagri = { tablo, filtreler: [] };
    cagrilar.push(c);
    const b = {
      select: () => b,
      is: (k: string, v: unknown) => (c.filtreler.push([k, v]), b),
      eq: (k: string, v: unknown) => (c.filtreler.push([k, v]), b),
      order: () => b,
      then: (coz: (s: unknown) => unknown, red?: (e: unknown) => unknown) => {
        if (tablo === "products") {
          const slug = c.filtreler.find(([k]) => k === "slug")?.[1];
          const data = slug === undefined ? URUNLER : URUNLER.filter((u) => u.slug === slug);
          return Promise.resolve({ data, error: null }).then(coz, red);
        }
        ucusta++;
        enCokUcusta = Math.max(enCokUcusta, ucusta);
        const riskli = c.filtreler.some(([k]) => k === "is_risk");
        return new Promise((r) => setTimeout(r, 5))
          .then(() => {
            ucusta--;
            return { count: riskli ? 4 : 10, error: null };
          })
          .then(coz, red);
      },
    };
    return b;
  };
  return {
    db: { from: sorgu } as unknown as SupabaseClient,
    cagrilar,
    enCokUcusta: () => enCokUcusta,
  };
}

describe("supabaseUyumGirdileri", () => {
  it("bütün ürünleri okur; yalnızca yayındaki kılavuzu sayar, iki sayım aynı anda gider", async () => {
    const s = sahteIstemci();
    const g = await supabaseUyumGirdileri(s.db);
    expect(g.map((x) => x.urun.slug)).toEqual(["a-urun", "b-urun"]);
    const k = g[0].kilavuzlar;
    expect(k.find((x) => x.revizyon === "r2")).toMatchObject({ parcaSayisi: 10, riskliParca: 4, onaylayan: "X" });
    expect(k.find((x) => x.revizyon === "r1")).toMatchObject({ parcaSayisi: 0, riskliParca: 0 });
    const sayimlar = s.cagrilar.filter((c) => c.tablo === "manual_chunks");
    expect(sayimlar).toHaveLength(2);
    expect(sayimlar.every((c) => c.filtreler.some(([k2, v]) => k2 === "manual_id" && v === "m1"))).toBe(true);
    expect(s.enCokUcusta()).toBe(2);
    // satış demoları her zaman dışarıda
    expect(s.cagrilar[0].filtreler).toContainEqual(["demo_until", null]);
  });

  it("slug verilince yalnızca o ürünü sorgular", async () => {
    const s = sahteIstemci();
    const g = await supabaseUyumGirdileri(s.db, { slug: "b-urun" });
    expect(g.map((x) => x.urun.slug)).toEqual(["b-urun"]);
    expect(s.cagrilar[0].filtreler).toContainEqual(["slug", "b-urun"]);
    expect(s.cagrilar.filter((c) => c.tablo === "manual_chunks")).toHaveLength(0);
  });

  it("firma verilince yalnızca o firmanın ürünlerini sorgular", async () => {
    const s = sahteIstemci();
    await supabaseUyumGirdileri(s.db, { firma: "firma-a" });
    expect(s.cagrilar[0].filtreler).toContainEqual(["companies.slug", "firma-a"]);
  });

  it("yalnız 3D sayfası olan, kılavuzsuz ürün: istenirse işaretli gelir, istenmezse gelmez; kılavuzu eklenince denetlenir", async () => {
    const u = URUNLER[1] as (typeof URUNLER)[1] & { showroom_approvals?: unknown };
    const eski = u.manuals;
    u.manuals = [];
    u.showroom_approvals = { product_id: "x" };
    try {
      expect((await supabaseUyumGirdileri(sahteIstemci().db)).map((x) => x.urun.slug)).toEqual(["a-urun"]);
      const hepsi = await supabaseUyumGirdileri(sahteIstemci().db, { kilavuzsuzlar: true });
      expect(hepsi.map((x) => [x.urun.slug, x.kilavuzsuz ?? false])).toEqual([["a-urun", false], ["b-urun", true]]);
      u.manuals = URUNLER[0].manuals;
      expect((await supabaseUyumGirdileri(sahteIstemci().db)).map((x) => [x.urun.slug, x.kilavuzsuz])).toEqual([["a-urun", undefined], ["b-urun", undefined]]);
    } finally {
      u.manuals = eski;
      delete u.showroom_approvals;
    }
  });

  it("isteğe bağlı üç sütunun hiçbiri yoksa (eski veritabanı) her birini ayrı denemede çıkarıp veriyi yine okur", async () => {
    const eksikler = ["target_locales", "declaration_url", "gtin"];
    let deneme = 0;
    const db = {
      from: () => {
        let secim = "";
        const b = {
          select: (sutunlar: string) => ((secim = sutunlar), b),
          is: () => b,
          eq: () => b,
          order: () => b,
          then: (coz: (s: unknown) => unknown) => {
            deneme++;
            const eksik = eksikler.find((a) => secim.includes(a));
            const sonuc = eksik
              ? { data: null, error: { message: `column products.${eksik} does not exist` } }
              : { data: [URUNLER[1]], error: null };
            return Promise.resolve(sonuc).then(coz);
          },
        };
        return b;
      },
    } as unknown as SupabaseClient;
    const g = await supabaseUyumGirdileri(db);
    expect(g.map((x) => x.urun.slug)).toEqual(["b-urun"]);
    expect(deneme).toBe(4);
  });

  it("onay notu kılavuza taşınır (TEST onayı notta yazılmış olabilir)", async () => {
    const s = sahteIstemci();
    URUNLER[0].manuals[0].approvals = [{ approved_by: "X", note: "test onayı" } as { approved_by: string }];
    try {
      const g = await supabaseUyumGirdileri(s.db);
      expect(g[0].kilavuzlar.find((x) => x.revizyon === "r2")?.onayNotu).toBe("test onayı");
    } finally {
      URUNLER[0].manuals[0].approvals = [{ approved_by: "X" }];
    }
  });
});
