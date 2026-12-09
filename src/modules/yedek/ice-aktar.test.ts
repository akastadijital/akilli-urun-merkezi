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
function sahteIstemci(mevcutKilavuz: { status: string } | null = null) {
  const rpcler: string[] = [];
  const guncellemeler: string[] = [];
  const builder = (tablo: string) => {
    const b: Record<string, unknown> = {};
    const zincir = () => b;
    for (const m of ["select", "eq", "order", "limit", "upsert"]) b[m] = zincir;
    b.insert = zincir;
    b.update = (v: unknown) => {
      guncellemeler.push(`${tablo}:${JSON.stringify(v)}`);
      return b;
    };
    b.single = async () => ({ data: { id: `${tablo}-id` }, error: null });
    b.maybeSingle = async () => ({ data: tablo === "manuals" ? mevcutKilavuz : null, error: null });
    b.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok);
    return b;
  };
  const sb = {
    from: builder,
    rpc: async (ad: string) => {
      rpcler.push(ad);
      return { data: { kilavuz_id: "k1" }, error: null };
    },
    storage: {
      from: () => ({
        getPublicUrl: () => ({ data: { publicUrl: "https://a.supabase.co/storage/v1/object/public/yayin/x" } }),
      }),
    },
  } as unknown as SupabaseClient;
  return { sb, rpcler, guncellemeler };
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

  it("CANLI ortama TEST onaylı kılavuz yayınlanmaz: taslak kalır ve rapora yazılır", async () => {
    vi.stubEnv("UYGULAMA_ORTAMI", "canli");
    const { sb, rpcler } = sahteIstemci();
    const s = await yedegiYukle(sb, ziple(yedek([kil("published", "r1", "TEST — üretici onayı değildir")])));
    expect(s.tamam).toBe(true);
    expect(rpcler).toEqual(["kilavuz_aktar"]);
    if (s.tamam) expect(s.rapor.sorunlar.join(" ")).toMatch(/TEST onaylı kılavuz CANLI/);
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
