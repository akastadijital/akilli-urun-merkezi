import { zipSync } from "fflate";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Paket } from "@/lib/manual/paket";
import { YEDEK_BICIMI, YEDEK_SURUMU, type Yedek, type YedekKilavuz } from "./bicim";
import { yedegiYukle } from "./ice-aktar";

const paket = (rev: string, dil: "tr" | "en" = "tr"): Paket => ({
  surum: 1,
  firma: { slug: "f", ad: "F" },
  urun: { slug: "u", ad: "U", model: "M" },
  kilavuz: { dil, revizyon: rev, yayinTarihi: "2026-01-01", pdfUrl: "https://x/y.pdf" },
  parcalar: [{ baslik: "B", sayfaBaslangic: 1, sayfaBitis: 1, metin: "Filtreyi temizleyin ve yerine takın.", parcaEtiketi: null, risk: false }],
  hataKodlari: [],
});
const kil = (durum: YedekKilavuz["durum"], rev: string, onaylayan = "Üretici A.Ş."): YedekKilavuz => ({
  durum,
  onay: durum === "draft" ? null : { onaylayan, not: null, tarih: "2026-01-01T00:00:00Z" },
  paket: paket(rev),
});
const yedek = (kilavuzlar: YedekKilavuz[], durum: "published" | "archived" | "draft" = "published"): Yedek => ({
  bicim: YEDEK_BICIMI,
  surum: YEDEK_SURUMU,
  olusturma: "2026-12-08T00:00:00Z",
  yayinOnek: "https://a.supabase.co/storage/v1/object/public/yayin/",
  firmalar: [
    {
      slug: "f",
      ad: "F",
      logo: null,
      whatsapp: null,
      eposta: null,
      alanAdi: null,
      urunler: [
        {
          slug: "u",
          ad: "U",
          model: "M",
          seriAraligi: null,
          gorsel: null,
          model3d: null,
          durum,
          parcalar: [],
          varliklar3d: [],
          kilavuzlar,
        },
      ],
    },
  ],
  taslaklar: [],
  dosyalar: [],
});
const ziple = (y: Yedek) => zipSync({ "yedek.json": new TextEncoder().encode(JSON.stringify(y)) });

/** Boş hedef: hiçbir şey yok; yazmalar başarılı. rpc çağrıları kaydedilir. */
function sahteIstemci(mevcutKilavuz: { status: string } | null = null, mevcutUrun: { status: string } | null = null, rpcHatasi: string | null = null, yayinHatasi: string | null = null) {
  const silinen: string[] = [];
  const rpcler: string[] = [];
  const argumanlar: Record<string, unknown>[] = [];
  const guncellemeler: string[] = [];
  const teslimler: unknown[] = [];
  const builder = (tablo: string) => {
    const b: Record<string, unknown> = {};
    const zincir = () => b;
    for (const m of ["select", "eq", "order", "limit", "upsert"]) b[m] = zincir;
    b.insert = zincir;
    b.delete = () => (silinen.push(tablo), b);
    if (tablo === "deliveries" || tablo === "handovers" || tablo === "stone_slabs" || tablo === "stone_evidence") b.upsert = (v: unknown[]) => (teslimler.push(...v), b);
    b.update = (v: unknown) => {
      guncellemeler.push(`${tablo}:${JSON.stringify(v)}`);
      return b;
    };
    b.single = async () => ({ data: { id: `${tablo}-id` }, error: null });
    b.maybeSingle = async () => ({
      data:
        tablo === "manuals"
          ? mevcutKilavuz
          : tablo === "products" && mevcutUrun
            ? { id: "products-id", company_id: "companies-id", image_url: null, model_3d_url: null, ...mevcutUrun }
            : null,
      error: null,
    });
    b.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok);
    return b;
  };
  const sb = {
    from: builder,
    rpc: async (ad: string, arg: Record<string, unknown>) => {
      if (arg.urun === "-") return { data: null, error: { code: rpcHatasi ?? "P0001", message: "urunSlug geçersiz." } };
      if (yayinHatasi && ad !== "kilavuz_aktar") return { data: null, error: { code: "P0001", message: yayinHatasi } };
      rpcler.push(ad);
      argumanlar.push(arg);
      if (rpcHatasi && ad !== "kilavuz_aktar") return { data: null, error: { code: rpcHatasi, message: "x" } };
      return { data: { kilavuz_id: "k1" }, error: null };
    },
    storage: {
      from: () => ({
        getPublicUrl: () => ({ data: { publicUrl: "https://a.supabase.co/storage/v1/object/public/yayin/x" } }),
      }),
    },
  } as unknown as SupabaseClient;
  return { sb, silinen, rpcler, argumanlar, guncellemeler, teslimler };
}

afterEach(() => vi.unstubAllEnvs());

describe("yedegiYukle", () => {
  it("yayınlı kılavuz kilavuz_aktar + kilavuz_yayinla ile girer; eski sürüm kilavuz_eskit ile", async () => {
    const { sb, rpcler } = sahteIstemci();
    const s = await yedegiYukle(sb, ziple(yedek([kil("published", "r2"), kil("superseded", "r1")])));
    expect(s.tamam).toBe(true);
    expect(rpcler).toContain("kilavuz_yayinla");
    expect(rpcler).toContain("kilavuz_eskit");
    expect(rpcler.filter((x) => x === "kilavuz_aktar")).toHaveLength(2);
  });

  it("onayın asıl tarihi ve kanıtı veritabanına gider; migration yoksa yayınlanmaz ve nedeni yazar", async () => {
    const k = kil("published", "r1");
    k.onay = { ...k.onay!, baglanti: true };
    const { sb, argumanlar } = sahteIstemci();
    await yedegiYukle(sb, ziple(yedek([k])));
    expect(argumanlar.at(-1)).toMatchObject({ asil_tarih: "2026-01-01T00:00:00Z", not_: expect.stringMatching(/^Kanıt: üretici onay bağlantısı/) });
    const eski = sahteIstemci(null, null, "PGRST202");
    const s = await yedegiYukle(eski.sb, ziple(yedek([kil("published", "r1")])));
    expect(!s.tamam && s.neden).toMatch(/Hiçbir şey yüklenmedi: migration uygulanmamış/);
    expect(eski.rpcler).toEqual([]);
    expect((await yedegiYukle(eski.sb, ziple(yedek([kil("draft", "r1")])))).tamam).toBe(true);
  });

  it("onay adımı düşerse eklenen taslak geri alınır; yeniden yükleme onu atlamaz", async () => {
    const x = sahteIstemci(null, null, null, "Üretici bu içeriği reddetti");
    const s = await yedegiYukle(x.sb, ziple(yedek([kil("published", "r1")])));
    expect(x.silinen).toEqual(["manuals"]);
    expect(s.tamam && [s.rapor.kilavuzYeni, s.rapor.sorunlar.join()]).toEqual([0, expect.stringMatching(/alınmadı: Üretici bu içeriği reddetti/)]);
  });

  it("firmaya teslim kayıtları firmaya eklenir", async () => {
    const { sb, teslimler } = sahteIstemci();
    const y = yedek([]);
    y.firmalar[0].teslimler = [{ zaman: "2026-12-30T10:00:00Z", icerik: ["u · TR · r1"] }];
    expect((await yedegiYukle(sb, ziple(y))).tamam).toBe(true);
    expect(teslimler).toEqual([{ company_id: "companies-id", handed_at: "2026-12-30T10:00:00Z", contents: ["u · TR · r1"] }]);
  });

  const K = "0b9f6c1e-0000-4000-8000-000000000001";
  const K2 = "0b9f6c1e-0000-4000-8000-000000000002";
  it("taş showroom'u eklenir; tanınmayan alan yazılmaz", async () => {
    const { sb, teslimler } = sahteIstemci();
    const y = yedek([]);
    y.taslar = [{ slug: "tas-a", name: "Taş A", currency: "USD", whatsapp: null, email: "a@b.example", published: true, plakalar: [{ code: "p1", status: "published", stock: 3, id: "sizinti", evidence_id: K, stock_evidence_id: K }], kanitlar: [{ id: K, kind: "full", stated_on: "2026-12-01", place: "Satış klasörü", sizinti: 1 }] }];
    expect(await yedegiYukle(sb, ziple(y))).toMatchObject({ tamam: true, rapor: { sorunlar: [] } });
    expect(teslimler).toHaveLength(2);
    // Kanıt plakadan önce yazılır: plaka onu gösterir.
    expect(teslimler[0]).toMatchObject({ company_id: "stone_companies-id", id: K, kind: "full" });
    expect(teslimler[0]).not.toHaveProperty("sizinti");
    expect(teslimler[1]).toMatchObject({ company_id: "stone_companies-id", code: "p1", stock: 3, m2_cents: null, status: "published", evidence_id: K });
    expect(teslimler[1]).not.toHaveProperty("id");
  });

  it("TEST kanıtlı taş plaka TEST dışında yayına çıkmaz; TEST ortamında çıkar", async () => {
    const kur = () => {
      const y = yedek([]);
      const p = (code: string, k: string) => ({ code, status: "published", stock: 3, evidence_id: K, stock_evidence_id: k });
      y.taslar = [{ slug: "tas-a", name: "Taş A", currency: "USD", whatsapp: null, email: "a@b.example", published: true, plakalar: [p("p1", K), p("p2", K2), { ...p("p3", K2), status: "archived" }], kanitlar: [{ id: K, kind: "full", informant: "Ali Veli", stated_on: "2026-12-01", place: "Satış klasörü" }, { id: K2, kind: "stock", stated_on: "2026-12-01", place: "TEST — üretici onayı değildir" }] }];
      return ziple(y);
    };
    vi.stubEnv("UYGULAMA_ORTAMI", "canli");
    const a = sahteIstemci();
    expect(await yedegiYukle(a.sb, kur())).toMatchObject({ rapor: { sorunlar: [expect.stringMatching(/TEST kanıtlı 2 plaka .*\(p2, p3\)/)] } });
    expect(a.teslimler.slice(-3)).toMatchObject([{ code: "p1", status: "published" }, { code: "p2", status: "draft", stock_evidence_id: null }, { code: "p3", status: "draft", stock_evidence_id: null }]);
    expect(JSON.stringify(a.teslimler)).not.toContain("TEST — üretici onayı değildir");
    vi.stubEnv("UYGULAMA_ORTAMI", "test");
    const b = sahteIstemci();
    await yedegiYukle(b.sb, kur());
    expect(b.teslimler.slice(-2)).toMatchObject([{ code: "p2", status: "published" }, { code: "p3", status: "archived" }]);
    vi.unstubAllEnvs();
  });

  it("kanıtı olmayan eski yedekteki yayındaki plaka taslak eklenir ve raporda yazar", async () => {
    const { sb, teslimler } = sahteIstemci();
    const y = yedek([]);
    y.taslar = [{ slug: "tas-a", name: "Taş A", currency: "USD", whatsapp: null, email: "a@b.example", published: true, plakalar: [{ code: "p1", status: "published", stock: 3 }, { code: "p2", status: "archived", stock: 0 }] }];
    expect(await yedegiYukle(sb, ziple(y))).toMatchObject({ tamam: true, rapor: { sorunlar: [expect.stringMatching(/kanıtı olmayan 1 plaka taslak eklendi \(p1\)/)] } });
    expect(teslimler).toMatchObject([{ code: "p1", status: "draft" }, { code: "p2", status: "archived" }]);
  });

  it("seri numarası kayıtları yayınlanmış revizyona eklenir (hedefte varsa ona); taslağa eklenmez ve rapora yazılır", async () => {
    const k = { ...kil("published", "r1"), teslimler: [{ seri: "M-1", tarih: "2026-02-01", musteri: null }] };
    const satir = (id: string) => [{ manual_id: id, serial: "M-1", delivered_on: "2026-02-01", customer: null }];
    const yeni = sahteIstemci();
    await yedegiYukle(yeni.sb, ziple(yedek([k])));
    expect(yeni.teslimler).toEqual(satir("k1"));
    const var_ = sahteIstemci({ status: "superseded", id: "m9" } as { status: string });
    await yedegiYukle(var_.sb, ziple(yedek([k])));
    expect(var_.teslimler).toEqual(satir("m9"));
    const taslak = sahteIstemci({ status: "draft" });
    const s = await yedegiYukle(taslak.sb, ziple(yedek([k])));
    expect(taslak.teslimler).toEqual([]);
    expect(s.tamam && s.rapor.sorunlar.join()).toMatch(/seri numarası kayıtları alınmadı/);
  });

  it("CANLI ortama TEST onaylı kılavuz yayınlanmaz: taslak kalır ve rapora yazılır", async () => {
    vi.stubEnv("UYGULAMA_ORTAMI", "canli");
    const { sb, rpcler } = sahteIstemci();
    const s = await yedegiYukle(sb, ziple(yedek([kil("published", "r1", "TEST — üretici onayı değildir")])));
    expect(s.tamam).toBe(true);
    expect(rpcler).toEqual(["kilavuz_aktar"]);
    if (s.tamam) expect(s.rapor.sorunlar.join(" ")).toMatch(/TEST onaylı kılavuz yalnızca TEST ortamında/);
  });

  it.each(["", "gelistirme"])("ortam açıkça TEST değilse (UYGULAMA_ORTAMI=%j) TEST onayı yayınlanmaz", async (ortam) => {
    vi.stubEnv("UYGULAMA_ORTAMI", ortam);
    const { sb, rpcler } = sahteIstemci();
    const s = await yedegiYukle(sb, ziple(yedek([kil("published", "r1", "TEST — üretici onayı değildir")])));
    expect(rpcler).toEqual(["kilavuz_aktar"]);
    if (s.tamam) expect(s.rapor.sorunlar.join(" ")).toMatch(/taslak olarak eklendi/);
  });

  it("küçük harfli ya da yalnızca notta geçen TEST onayı da tanınır", async () => {
    vi.stubEnv("UYGULAMA_ORTAMI", "canli");
    const a = sahteIstemci();
    await yedegiYukle(a.sb, ziple(yedek([kil("published", "r1", "Test onayı")])));
    expect(a.rpcler).toEqual(["kilavuz_aktar"]);
    const b = sahteIstemci();
    const k = kil("published", "r1", "Ali Veli");
    k.onay!.not = "deneme: test onayı";
    await yedegiYukle(b.sb, ziple(yedek([k])));
    expect(b.rpcler).toEqual(["kilavuz_aktar"]);
  });

  it("TEST ortamında TEST onayı yayınlanır", async () => {
    vi.stubEnv("UYGULAMA_ORTAMI", "test");
    const { sb, rpcler } = sahteIstemci();
    await yedegiYukle(sb, ziple(yedek([kil("published", "r1", "TEST — üretici onayı değildir")])));
    expect(rpcler).toContain("kilavuz_yayinla");
  });

  it("hedefte aynı revizyon (taslak dahil) varsa dokunulmaz", async () => {
    const { sb, rpcler } = sahteIstemci({ status: "draft" });
    const s = await yedegiYukle(sb, ziple(yedek([kil("published", "r1")])));
    expect(rpcler).toEqual([]);
    if (s.tamam) expect(s.rapor.kilavuzVar).toBe(1);
  });

  it("yedekte onaylı, hedefte taslak kılavuz sessizce 'vardı' sayılmaz: rapora yazılır", async () => {
    const { sb } = sahteIstemci({ status: "draft" });
    const s = await yedegiYukle(sb, ziple(yedek([kil("published", "r1")])));
    if (s.tamam) expect(s.rapor.sorunlar.join(" ")).toMatch(/hedefte taslak olarak var, yayınlanmadı/);
    const t = sahteIstemci({ status: "draft" });
    const s2 = await yedegiYukle(t.sb, ziple(yedek([kil("draft", "r1")])));
    if (s2.tamam) expect(s2.rapor.sorunlar).toEqual([]);
  });

  it.each(["archived", "draft"])(
    "hedefte %s olan ürün, yedekten kılavuz yayınlanınca o durumuna geri yazılır (yeniden açılmaz)",
    async (durum) => {
      const { sb, rpcler, guncellemeler } = sahteIstemci(null, { status: durum });
      await yedegiYukle(sb, ziple(yedek([kil("published", "r2")])));
      expect(rpcler).toContain("kilavuz_yayinla");
      expect(guncellemeler.at(-1)).toBe(`products:{"status":"${durum}"}`);
    },
  );

  it("hedefte yayındaki ürünün durumu değişmez", async () => {
    const { sb, guncellemeler } = sahteIstemci(null, { status: "published" });
    await yedegiYukle(sb, ziple(yedek([kil("published", "r2")], "archived")));
    expect(guncellemeler.some((g) => g.includes('"status"'))).toBe(false);
  });

  it("yedekte taslak olan yeni ürün, kılavuzu yayınlansa da taslak kalır", async () => {
    const { sb, guncellemeler } = sahteIstemci();
    await yedegiYukle(sb, ziple(yedek([kil("published", "r1")], "draft")));
    expect(guncellemeler.at(-1)).toBe('products:{"status":"draft"}');
  });

  it("paketin ürün adresi yedek kaydıyla uyuşmazsa reddedilir", async () => {
    const { sb, rpcler } = sahteIstemci();
    const k = kil("draft", "r1");
    k.paket.urun.slug = "baska";
    const s = await yedegiYukle(sb, ziple(yedek([k])));
    expect(rpcler).toEqual([]);
    if (s.tamam) expect(s.rapor.sorunlar.join(" ")).toMatch(/uyuşmuyor/);
  });

  it("yeni ürün 'archived' olarak girer; var olan ürünün durumu değişmez", async () => {
    const yeni = sahteIstemci();
    await yedegiYukle(yeni.sb, ziple(yedek([kil("draft", "r1")], "archived")));
    expect(yeni.guncellemeler.some((g) => g.includes("archived"))).toBe(true);
  });
});

describe("yedek: uygunluk beyanı", () => {
  const ileBeyan = (beyan: unknown) => {
    const y = yedek([kil("draft", "r1")]);
    (y.firmalar[0].urunler[0] as unknown as Record<string, unknown>).beyan = beyan;
    return y;
  };
  it("https adres yazılır (yalnızca hedefte boşsa); alan yoksa yazılmaz", async () => {
    const a = sahteIstemci();
    expect((await yedegiYukle(a.sb, ziple(ileBeyan("https://cdn.test/doc.pdf")))).tamam).toBe(true);
    expect(a.guncellemeler).toContain('products:{"declaration_url":"https://cdn.test/doc.pdf"}');
    const b = sahteIstemci();
    await yedegiYukle(b.sb, ziple(yedek([kil("draft", "r1")])));
    expect(b.guncellemeler.some((g) => g.includes("declaration_url"))).toBe(false);
  });
  it.each(["http://x.test/a.pdf", "javascript:alert(1)", 5])("geçersiz beyan adresi yedeği reddeder: %j", async (b) => {
    const { sb } = sahteIstemci();
    expect((await yedegiYukle(sb, ziple(ileBeyan(b)))).tamam).toBe(false);
  });
});

describe("yedek: hedef pazar dilleri", () => {
  const ileDil = (diller: unknown) => {
    const y = yedek([kil("draft", "r1")]);
    (y.firmalar[0].urunler[0] as unknown as Record<string, unknown>).hedefDiller = diller;
    return y;
  };
  it("geçerli diller yazılır (yalnızca hedefte boşsa)", async () => {
    const { sb, guncellemeler } = sahteIstemci();
    const s = await yedegiYukle(sb, ziple(ileDil(["tr", "de"])));
    expect(s.tamam).toBe(true);
    expect(guncellemeler).toContain('products:{"target_locales":["tr","de"]}');
  });
  it("alan yoksa (eski yedek) hiç yazılmaz", async () => {
    const { sb, guncellemeler } = sahteIstemci();
    await yedegiYukle(sb, ziple(yedek([kil("draft", "r1")])));
    expect(guncellemeler.some((g) => g.includes("target_locales"))).toBe(false);
  });
  it.each([[["TR"]], [["tur"]], ["tr"], [[1]]])("geçersiz diller yedeği reddeder: %j", async (d) => {
    const { sb } = sahteIstemci();
    const s = await yedegiYukle(sb, ziple(ileDil(d)));
    expect(s.tamam).toBe(false);
  });
});

describe("yedek: GTIN", () => {
  const ileGtin = (gtin: unknown) => {
    const y = yedek([kil("draft", "r1")]);
    (y.firmalar[0].urunler[0] as unknown as Record<string, unknown>).gtin = gtin;
    return y;
  };
  it("geçerli GTIN yazılır (yalnızca hedefte boşsa); alan yoksa yazılmaz", async () => {
    const a = sahteIstemci();
    expect((await yedegiYukle(a.sb, ziple(ileGtin("00012345678905")))).tamam).toBe(true);
    expect(a.guncellemeler).toContain('products:{"gtin":"00012345678905"}');
    const b = sahteIstemci();
    await yedegiYukle(b.sb, ziple(yedek([kil("draft", "r1")])));
    expect(b.guncellemeler.some((g) => g.includes("gtin"))).toBe(false);
  });
  it.each(["00012345678906", "12345678905", 12345678905, "abc"])("geçersiz GTIN yedeği reddeder: %j", async (g) => {
    const { sb } = sahteIstemci();
    expect((await yedegiYukle(sb, ziple(ileGtin(g)))).tamam).toBe(false);
  });
});

describe("yedek: parça çevirileri ve stok", () => {
  const ek = { labels: { en: "Filter" }, stok: { durum: "stokta", gun: 2, tarih: "2026-12-10" } };
  const calistir = async (parca: Record<string, unknown>, eskiHedef: boolean) => {
    const y = yedek([kil("draft", "r1")]);
    (y.firmalar[0].urunler[0] as unknown as Record<string, unknown>).parcalar = [{ tag: "filtre", label: "Filtre", sku: "F-10", ...parca }];
    const { sb } = sahteIstemci();
    const yazilan: Record<string, unknown>[][] = [];
    const from = sb.from.bind(sb);
    (sb as unknown as { from: unknown }).from = (tablo: string) =>
      tablo !== "parts"
        ? from(tablo)
        : {
            upsert: async (v: Record<string, unknown>[]) => {
              yazilan.push(v);
              return { error: eskiHedef && "labels" in v[0] ? { message: "column labels does not exist" } : null };
            },
          };
    return { s: await yedegiYukle(sb, ziple(y)), yazilan };
  };
  it("yedekteyse yazılır; eski yedekte yalnızca temel alanlar", async () => {
    const a = await calistir(ek, false);
    expect(a.yazilan).toEqual([[expect.objectContaining({ sku: "F-10", labels: { en: "Filter" }, stock_status: "stokta", lead_days: 2, stock_date: "2026-12-10" })]]);
    const b = await calistir({}, false);
    expect(Object.keys(b.yazilan[0][0]).sort()).toEqual(["label", "product_id", "sku", "tag"]);
  });
  it("migration'sız hedefte parça temel alanlarıyla yine gelir, eksik rapora yazılır", async () => {
    const { s, yazilan } = await calistir(ek, true);
    expect(yazilan).toHaveLength(2);
    expect(JSON.stringify(s)).toContain("parça çevirileri ve stok yazılamadı");
  });
});
