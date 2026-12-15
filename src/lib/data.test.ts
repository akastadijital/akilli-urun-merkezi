// Sahip: A. Kalıcı QR sayfalarının veri katmanı (src/lib/data.ts). Asıl değişmez: veritabanı HATASI "ürün yok"
// sayılmaz (kalıcı QR sayfası 404 + noindex yerine hata sayfası gösterir, yeniden denenebilir); taslak ürün görünmez.
import { beforeEach, describe, expect, it, vi } from "vitest";

type Sonuc = { data: unknown; error: { message: string } | null };

const durum: { anon: Sahte | null; servis: Sahte | null } = { anon: null, servis: null };

vi.mock("./supabase", () => ({
  getSupabase: () => durum.anon,
  getServiceSupabase: () => durum.servis,
}));

/** Zincirlenebilir sahte sorgu: her sorgu sıradaki sonucu alır; seçilen alanlar ve süzgeçler kaydedilir. */
class Sahte {
  sorgular: { tablo: string; alanlar: string; esit: [string, unknown][] }[] = [];
  constructor(private sonuclar: Sonuc[]) {}
  from(tablo: string) {
    const kayit = { tablo, alanlar: "", esit: [] as [string, unknown][] };
    this.sorgular.push(kayit);
    const sonuc = () => this.sonuclar.shift() ?? { data: null, error: null };
    const zincir = {
      select: (a: string) => ((kayit.alanlar = a), zincir),
      eq: (k: string, v: unknown) => (kayit.esit.push([k, v]), zincir),
      order: () => zincir,
      maybeSingle: async () => sonuc(),
      then: (ok: (s: Sonuc) => unknown, red?: (e: unknown) => unknown) => Promise.resolve(sonuc()).then(ok, red),
    };
    return zincir;
  }
}

const { getCompany, getCompanyProducts, getDemoPage, getDemoProduct, getProduct, getProductPage, getSlugByGtin } = await import("./data");

const urunSatiri = {
  slug: "x-1",
  name: "X",
  model: "X-1",
  serial_range: null,
  image_url: null,
  model_3d_url: null,
  declaration_url: "https://ornek.com/beyan.pdf",
  companies: { slug: "firma", name: "Firma A.Ş.", logo_url: null, service_whatsapp: "905000000000", service_email: null },
  manuals: [
    { locale: "tr", revision: "2", published_at: "2026-12-10", pdf_url: "p2", status: "published" },
    { locale: "tr", revision: "1.0", published_at: "2026-11-01", pdf_url: "p0", status: "superseded" },
    { locale: "tr", revision: "1.1", published_at: "2026-12-01", pdf_url: "p1", status: "superseded" },
    { locale: "tr", revision: "3", published_at: "2026-12-11", pdf_url: "p3", status: "draft" },
  ],
};

beforeEach(() => {
  durum.anon = null;
  durum.servis = null;
});

describe("getProduct", () => {
  it("yalnızca yayındaki ürünü sorar; yayındaki kılavuz, eski revizyonlar yeniden eskiye, taslak hiç", async () => {
    durum.anon = new Sahte([{ data: urunSatiri, error: null }]);
    const p = await getProduct("x-1");
    expect(durum.anon.sorgular[0].esit).toEqual([
      ["slug", "x-1"],
      ["status", "published"],
    ]);
    expect(p?.companySlug).toBe("firma");
    expect(p?.declarationUrl).toBe("https://ornek.com/beyan.pdf");
    expect(p?.manuals.map((m) => m.revision)).toEqual(["2"]);
    expect(p?.previousManuals?.map((m) => m.revision)).toEqual(["1.1", "1.0"]);
  });

  it("ürün sayfası: ürün ve firması tek sorguda (QR açılışında tek gidiş)", async () => {
    durum.anon = new Sahte([{ data: urunSatiri, error: null }]);
    const s = await getProductPage("x-1");
    expect(durum.anon.sorgular).toHaveLength(1);
    expect(durum.anon.sorgular[0].alanlar).toMatch(/companies\(slug, name, logo_url, service_whatsapp, service_email\)/);
    expect(s?.company).toEqual({ slug: "firma", name: "Firma A.Ş.", logoUrl: null, serviceWhatsapp: "905000000000", serviceEmail: null });
    expect(s?.product.slug).toBe("x-1");
  });

  it("ürün yoksa null (sayfa 404)", async () => {
    durum.anon = new Sahte([{ data: null, error: null }]);
    expect(await getProduct("yok")).toBeNull();
  });

  it("veritabanı hatası (zaman aşımı) null DEĞİL, fırlatır: kalıcı QR sayfası 'bulunamadı' demez", async () => {
    durum.anon = new Sahte([{ data: null, error: { message: "canceling statement due to statement timeout" } }]);
    await expect(getProduct("x-1")).rejects.toThrow(/products sorgusu başarısız/);
  });

  it("declaration_url migration'ı yoksa alan olmadan yeniden okur; başka hata yeniden denenmez", async () => {
    const eksikAlan = { data: null, error: { message: "column products.declaration_url does not exist" } };
    durum.anon = new Sahte([eksikAlan, { data: { ...urunSatiri, declaration_url: undefined }, error: null }]);
    const p = await getProduct("x-1");
    expect(durum.anon.sorgular).toHaveLength(2);
    expect(durum.anon.sorgular[1].alanlar).not.toMatch(/declaration_url/);
    expect(p?.declarationUrl).toBeNull();

    durum.anon = new Sahte([{ data: null, error: { message: "fetch failed" } }]);
    await expect(getProduct("x-1")).rejects.toThrow();
    expect(durum.anon.sorgular).toHaveLength(1);
  });

  it("Supabase ayarlı değilse örnek veri", async () => {
    expect((await getProduct("pk-200"))?.slug).toBe("pk-200");
    expect((await getProductPage("pk-200"))?.company?.slug).toBe("ornek-makine");
    expect(await getProduct("yok")).toBeNull();
  });
});

describe("getCompany / getCompanyProducts", () => {
  it("firma alanları eşlenir; hata fırlatır", async () => {
    durum.anon = new Sahte([
      { data: { slug: "f", name: "F", logo_url: null, service_whatsapp: "90500", service_email: null }, error: null },
    ]);
    expect(await getCompany("f")).toEqual({ slug: "f", name: "F", logoUrl: null, serviceWhatsapp: "90500", serviceEmail: null });
    durum.anon = new Sahte([{ data: null, error: { message: "timeout" } }]);
    await expect(getCompany("f")).rejects.toThrow(/companies/);
  });

  it("firma ürünleri yalnızca yayındakiler; hata boş liste DEĞİL, fırlatır", async () => {
    durum.anon = new Sahte([{ data: [{ slug: "a", name: "A", model: "A1", image_url: null }], error: null }]);
    const liste = await getCompanyProducts("f");
    expect(durum.anon.sorgular[0].esit).toContainEqual(["status", "published"]);
    expect(liste.map((p) => [p.slug, p.companySlug])).toEqual([["a", "f"]]);
    durum.anon = new Sahte([{ data: null, error: { message: "timeout" } }]);
    await expect(getCompanyProducts("f")).rejects.toThrow();
  });
});

describe("getDemoProduct", () => {
  const taslak = (demo_until: string | null, status = "draft") => ({
    data: { slug: "d", name: "D", model: "D1", serial_range: null, image_url: null, model_3d_url: null, demo_until, status, companies: { slug: "f" } },
    error: null,
  });

  it("süresi dolmamış satış demosu açılır, kılavuz listesi boş", async () => {
    durum.anon = new Sahte([{ data: null, error: null }]);
    durum.servis = new Sahte([taslak("2999-01-01")]);
    expect((await getDemoProduct("d"))?.manuals).toEqual([]);
  });

  it("taslak demo ürünün firması da servis rolüyle gelir (aday firmanın yayında ürünü yok, anon göremez)", async () => {
    durum.anon = new Sahte([{ data: null, error: null }]);
    const satir = taslak("2999-01-01");
    satir.data.companies = { slug: "f", name: "Aday A.Ş.", logo_url: null, service_whatsapp: "905000000001", service_email: null } as never;
    durum.servis = new Sahte([satir]);
    const s = await getDemoPage("d");
    expect(s?.product.companySlug).toBe("f");
    expect(s?.company).toEqual({ slug: "f", name: "Aday A.Ş.", logoUrl: null, serviceWhatsapp: "905000000001", serviceEmail: null });
  });

  it("süresi dolmuş, demo işareti olmayan ya da servis anahtarı yoksa açılmaz", async () => {
    durum.anon = new Sahte([{ data: null, error: null }]);
    durum.servis = new Sahte([taslak("2000-01-01")]);
    expect(await getDemoProduct("d")).toBeNull();
    durum.anon = new Sahte([{ data: null, error: null }]);
    durum.servis = new Sahte([taslak(null)]);
    expect(await getDemoProduct("d")).toBeNull();
    durum.anon = new Sahte([{ data: null, error: null }]);
    durum.servis = null;
    expect(await getDemoProduct("d")).toBeNull();
  });
});

describe("getSlugByGtin", () => {
  it("yayındaki ürünün adresi; gtin migration'ı yoksa null, başka hata fırlatır", async () => {
    durum.anon = new Sahte([{ data: { slug: "x-1" }, error: null }]);
    expect(await getSlugByGtin("04006381333931")).toBe("x-1");
    expect(durum.anon.sorgular[0].esit).toContainEqual(["status", "published"]);
    durum.anon = new Sahte([{ data: null, error: { message: "column products.gtin does not exist" } }]);
    expect(await getSlugByGtin("04006381333931")).toBeNull();
    durum.anon = new Sahte([{ data: null, error: { message: "timeout" } }]);
    await expect(getSlugByGtin("04006381333931")).rejects.toThrow();
  });
});
