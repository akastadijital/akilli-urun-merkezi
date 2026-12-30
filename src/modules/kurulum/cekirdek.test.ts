import { beforeEach, describe, expect, it, vi } from "vitest";

const servis = vi.hoisted(() => ({ istemci: null as unknown }));
vi.mock("@/lib/supabase", () => ({ getServiceSupabase: () => servis.istemci }));

import type { Paket } from "@/lib/manual/paket";
import { cekirdekFirma, cekirdekUrunFirmasi, firmaGuncelle, kilavuzAktar, kilavuzDurumu, kilavuzYayinla, taslakIcerik, urunFotografiYaz } from "./cekirdek";

type Yanit = { data: unknown; error: { code?: string; message: string } | null };

/**
 * Sahte istemci: rpc çağrılarını kaydeder; tablolar eq filtresi + order (çok anahtarlı) + range ile okunur.
 * PostgREST gibi bir yanıtta en çok 1000 satır döner. update eşleşen satırlara yazar.
 */
function sahte(o: { rpc?: (ad: string, arg: unknown) => Yanit | Promise<Yanit>; tablolar?: Record<string, Record<string, unknown>[]>; hata?: boolean }) {
  const cagrilar: { ad: string; arg: unknown }[] = [];
  return {
    cagrilar,
    rpc: async (ad: string, arg: unknown) => {
      cagrilar.push({ ad, arg });
      return o.rpc ? o.rpc(ad, arg) : { data: null, error: null };
    },
    from: (tablo: string) => {
      const filtre: [string, unknown][] = [];
      const sira: string[] = [];
      let aralik: [number, number] | null = null;
      let yeni: Record<string, unknown> | null = null;
      const calistir = (): Yanit => {
        if (o.hata) return { data: null, error: { message: "boom" } };
        const kaynak = (o.tablolar?.[tablo] ?? []).filter((s) => filtre.every(([k, v]) => s[k] === v));
        if (yeni) {
          for (const s of kaynak) Object.assign(s, yeni);
          return { data: kaynak, error: null };
        }
        const satirlar = [...kaynak];
        if (sira.length)
          satirlar.sort((a, b) => {
            for (const k of sira) {
              const x = a[k] as number | string;
              const y = b[k] as number | string;
              if (x !== y) return x < y ? -1 : 1;
            }
            return 0;
          });
        const [bas, son] = aralik ?? [0, satirlar.length - 1];
        return { data: satirlar.slice(bas, Math.min(son + 1, bas + 1000)), error: null };
      };
      const q = {
        select: () => q,
        update: (v: Record<string, unknown>) => ((yeni = v), q),
        eq: (k: string, v: unknown) => (filtre.push([k, v]), q),
        order: (k: string) => (sira.push(k), q),
        range: (a: number, b: number) => ((aralik = [a, b]), q),
        maybeSingle: async () => {
          const r = calistir();
          return r.error ? r : { data: (r.data as unknown[])[0] ?? null, error: null };
        },
        then: (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => Promise.resolve(calistir()).then(res, rej),
      };
      return q;
    },
  };
}

const paket = { surum: 1, firma: { slug: "f", ad: "F" } } as unknown as Paket;
const EKSIK = "Kılavuz fonksiyonları veritabanında yok: kilavuz_fonksiyonlari migration'ı uygulanmamış.";
const YAYINDA = "Bu revizyon zaten yayınlanmış/eskimiş; yeni revizyon numarasıyla aktarın.";

beforeEach(() => {
  servis.istemci = null;
});

describe("kilavuzAktar", () => {
  it("rpc('kilavuz_aktar', {paket, ek}) çağırır; parça ve hata kodu sayısı döner", async () => {
    const s = sahte({ rpc: () => ({ data: { urun_id: "u", kilavuz_id: "k", parca: 12, hata_kodu: 3 }, error: null }) });
    servis.istemci = s;
    const ek = { pdf_url: "https://y/k.pdf" };
    expect(await kilavuzAktar(paket, ek)).toEqual({ tamam: true, parca: 12, hataKodu: 3 });
    expect(s.cagrilar).toEqual([{ ad: "kilavuz_aktar", arg: { paket, ek } }]);
  });
  it("fonksiyon yoksa (PGRST202) migration uyarısı", async () => {
    servis.istemci = sahte({ rpc: () => ({ data: null, error: { code: "PGRST202", message: "Could not find" } }) });
    expect(await kilavuzAktar(paket, {})).toEqual({ tamam: false, neden: EKSIK });
  });
  it("raise exception mesajı olduğu gibi döner", async () => {
    servis.istemci = sahte({ rpc: () => ({ data: null, error: { code: "P0001", message: YAYINDA } }) });
    const r = await kilavuzAktar(paket, {});
    expect(r).toEqual({ tamam: false, neden: YAYINDA });
    expect(!r.tamam && r.neden).toMatch(/yayınlanmış/);
  });
  it("anahtar yok; başka hata ya da istisna", async () => {
    expect(await kilavuzAktar(paket, {})).toEqual({ tamam: false, neden: "Sunucu anahtarı yok" });
    servis.istemci = sahte({ rpc: () => ({ data: null, error: { code: "42501", message: "permission denied" } }) });
    expect(await kilavuzAktar(paket, {})).toEqual({ tamam: false, neden: "Veritabanına ulaşılamadı" });
    servis.istemci = sahte({ rpc: () => Promise.reject(new Error("ağ")) });
    expect(await kilavuzAktar(paket, {})).toEqual({ tamam: false, neden: "Veritabanına ulaşılamadı" });
  });
});

describe("kilavuzYayinla", () => {
  const g = { urun: "pk-200", dil: "tr", revizyon: "Rev. 3", onaylayan: "TEST — üretici onayı değildir", not: "n" };
  it("rpc('kilavuz_yayinla', {urun, dil, revizyon, onaylayan, not_})", async () => {
    const s = sahte({ rpc: () => ({ data: { kilavuz_id: "k", eskiyen: 0 }, error: null }) });
    servis.istemci = s;
    expect(await kilavuzYayinla(g)).toEqual({ tamam: true });
    expect(s.cagrilar).toEqual([
      { ad: "kilavuz_yayinla", arg: { urun: "pk-200", dil: "tr", revizyon: "Rev. 3", onaylayan: g.onaylayan, not_: "n" } },
    ]);
  });
  it("aynı hata kalıbı", async () => {
    expect(await kilavuzYayinla(g)).toEqual({ tamam: false, neden: "Sunucu anahtarı yok" });
    servis.istemci = sahte({ rpc: () => ({ data: null, error: { code: "PGRST202", message: "x" } }) });
    expect(await kilavuzYayinla(g)).toEqual({ tamam: false, neden: EKSIK });
    const m = "Taslak kılavuz bulunamadı (önce aktarın) ya da zaten yayında.";
    servis.istemci = sahte({ rpc: () => ({ data: null, error: { code: "P0001", message: m } }) });
    expect(await kilavuzYayinla(g)).toEqual({ tamam: false, neden: m });
  });
});

describe("taslakIcerik", () => {
  const tablolar = {
    companies: [
      { id: "c1", slug: "ornek-makine" },
      { id: "c2", slug: "baska" },
    ],
    products: [{ id: "p1", slug: "pk-200", company_id: "c1" }],
    manuals: [
      { id: "m1", product_id: "p1", locale: "tr", revision: "Rev. 3" },
      { id: "m2", product_id: "p1", locale: "en", revision: "Rev. 3" },
    ],
    manual_chunks: [
      { manual_id: "m1", section_title: "Temizlik", page_start: 9, page_end: 9, is_risk: false, content: "Bez." },
      { manual_id: "m1", section_title: "Güvenlik", page_start: 3, page_end: 4, is_risk: true, content: "Voltaj." },
      { manual_id: "m2", section_title: "Safety", page_start: 3, page_end: 3, is_risk: true, content: "x" },
    ],
    error_codes: [{ manual_id: "m1", code: "E-14", meaning: "Basınç düşük", page: 22 }],
  };
  it("kılavuzun parçalarını (sayfa sırasıyla) ve hata kodlarını okur", async () => {
    servis.istemci = sahte({ tablolar });
    expect(await taslakIcerik("ornek-makine", "pk-200", "tr", "Rev. 3")).toEqual({
      durum: "tamam",
      veri: {
        parcalar: [
          { baslik: "Güvenlik", sayfa: "3–4", risk: true, metin: "Voltaj.", sayfaBaslangic: 3, sayfaBitis: 4, parcaEtiketi: undefined },
          { baslik: "Temizlik", sayfa: "9", risk: false, metin: "Bez.", sayfaBaslangic: 9, sayfaBitis: 9, parcaEtiketi: undefined },
        ],
        hataKodlari: [{ kod: "E-14", anlam: "Basınç düşük", sayfa: 22, cozumAdimlari: undefined }],
      },
    });
  });
  it("kılavuz yoksa, anahtar yoksa, okuma düşerse 'yok'", async () => {
    expect(await taslakIcerik("ornek-makine", "pk-200", "tr", "Rev. 3")).toEqual({ durum: "yok", neden: "Sunucu anahtarı yok" });
    servis.istemci = sahte({ tablolar });
    const bulunamadi = { durum: "yok", neden: "Kılavuz veritabanında bulunamadı; 4. adımda paketi aktarın." };
    expect(await taslakIcerik("ornek-makine", "pk-200", "de", "Rev. 3")).toEqual(bulunamadi);
    // Ürün başka firmanınsa okunmaz.
    expect(await taslakIcerik("baska", "pk-200", "tr", "Rev. 3")).toEqual(bulunamadi);
    expect(await taslakIcerik("olmayan", "pk-200", "tr", "Rev. 3")).toEqual(bulunamadi);
    servis.istemci = sahte({ hata: true });
    expect(await taslakIcerik("ornek-makine", "pk-200", "tr", "Rev. 3")).toEqual({ durum: "yok", neden: "Veritabanına ulaşılamadı" });
  });
});

describe("cekirdekUrunFirmasi", () => {
  it("çekirdekteki ürünün firma adresi; ürün yoksa null; okunamazsa 'yok'", async () => {
    expect(await cekirdekUrunFirmasi("pk-200")).toEqual({ durum: "yok", neden: "Sunucu anahtarı yok" });
    servis.istemci = sahte({
      tablolar: { companies: [{ id: "c1", slug: "ornek-makine" }], products: [{ id: "p1", slug: "pk-200", company_id: "c1" }] },
    });
    expect(await cekirdekUrunFirmasi("pk-200")).toEqual({ durum: "tamam", veri: "ornek-makine" });
    expect(await cekirdekUrunFirmasi("yok")).toEqual({ durum: "tamam", veri: null });
    servis.istemci = sahte({ hata: true });
    expect(await cekirdekUrunFirmasi("pk-200")).toEqual({ durum: "yok", neden: "Veritabanına ulaşılamadı" });
  });
});

describe("cekirdekFirma", () => {
  it("var / yok / okunamadı ayrılır", async () => {
    expect(await cekirdekFirma("f")).toEqual({ durum: "yok", neden: "Sunucu anahtarı yok" });
    servis.istemci = sahte({ tablolar: { companies: [{ slug: "f", name: "F", logo_url: null }] } });
    expect(await cekirdekFirma("f")).toEqual({ durum: "tamam", veri: { slug: "f", ad: "F", logo: null } });
    expect(await cekirdekFirma("g")).toEqual({ durum: "tamam", veri: null });
    servis.istemci = sahte({ hata: true });
    expect(await cekirdekFirma("f")).toEqual({ durum: "yok", neden: "Veritabanına ulaşılamadı" });
  });
});

describe("kilavuzDurumu", () => {
  const tablolar = {
    companies: [
      { id: "c1", slug: "ornek-makine" },
      { id: "c2", slug: "baska" },
    ],
    products: [{ id: "p1", slug: "pk-200", company_id: "c1" }],
    manuals: [
      { id: "m1", product_id: "p1", locale: "tr", revision: "Rev. 3", status: "published" },
      { id: "m2", product_id: "p1", locale: "en", revision: "Rev. 3", status: "draft" },
    ],
  };
  it("anahtar yoksa yok", async () =>
    expect(await kilavuzDurumu("ornek-makine", "pk-200", "tr", "Rev. 3")).toEqual({ durum: "yok", neden: "Sunucu anahtarı yok" }));
  it("firmanın ürününün bu dil+revizyondaki kılavuzunun durumu", async () => {
    servis.istemci = sahte({ tablolar });
    expect(await kilavuzDurumu("ornek-makine", "pk-200", "tr", "Rev. 3")).toEqual({ durum: "tamam", veri: "published" });
    expect(await kilavuzDurumu("ornek-makine", "pk-200", "en", "Rev. 3")).toEqual({ durum: "tamam", veri: "draft" });
  });
  it("kılavuz yok, ürün başka firmanın ya da firma yok: null", async () => {
    servis.istemci = sahte({ tablolar });
    expect(await kilavuzDurumu("ornek-makine", "pk-200", "de", "Rev. 3")).toEqual({ durum: "tamam", veri: null });
    expect(await kilavuzDurumu("baska", "pk-200", "tr", "Rev. 3")).toEqual({ durum: "tamam", veri: null });
    expect(await kilavuzDurumu("olmayan", "pk-200", "tr", "Rev. 3")).toEqual({ durum: "tamam", veri: null });
  });
  it("okuma hatası: yok", async () => {
    servis.istemci = sahte({ hata: true });
    expect(await kilavuzDurumu("ornek-makine", "pk-200", "tr", "Rev. 3")).toEqual({
      durum: "yok",
      neden: "Veritabanına ulaşılamadı",
    });
  });
});

describe("taslakIcerik: sayfalama", () => {
  it("1000'den fazla parça ve hata kodunu eksiksiz okur", async () => {
    const parca = Array.from({ length: 2300 }, (_, i) => ({
      id: `p${String(i).padStart(5, "0")}`,
      manual_id: "m1",
      section_title: `B${i}`,
      page_start: i + 1,
      page_end: i + 1,
      is_risk: false,
      content: "x",
    }));
    const kod = Array.from({ length: 1200 }, (_, i) => ({ id: `k${String(i).padStart(5, "0")}`, manual_id: "m1", code: `E-${i}`, meaning: "m", page: i }));
    servis.istemci = sahte({
      tablolar: {
        companies: [{ id: "c1", slug: "f" }],
        products: [{ id: "u1", slug: "u", company_id: "c1" }],
        manuals: [{ id: "m1", product_id: "u1", locale: "tr", revision: "1" }],
        manual_chunks: parca,
        error_codes: kod,
      },
    });
    const r = await taslakIcerik("f", "u", "tr", "1");
    expect(r.durum).toBe("tamam");
    if (r.durum !== "tamam") return;
    expect(r.veri.parcalar).toHaveLength(2300);
    expect(r.veri.parcalar[2299].baslik).toBe("B2299");
    expect(r.veri.hataKodlari).toHaveLength(1200);
  });
});

describe("firmaGuncelle", () => {
  it("firmanın logo/servis kanallarını günceller", async () => {
    const companies = [{ slug: "f", logo_url: "a", service_whatsapp: "90", service_email: "e@f.com" }];
    servis.istemci = sahte({ tablolar: { companies } });
    expect(await firmaGuncelle("f", { logo_url: "b", service_whatsapp: null })).toEqual({ tamam: true });
    expect(companies[0]).toEqual({ slug: "f", logo_url: "b", service_whatsapp: null, service_email: "e@f.com" });
  });
  it("firma yoksa ya da okunamazsa hata", async () => {
    expect(await firmaGuncelle("f", { logo_url: "b" })).toEqual({ tamam: false, neden: "Sunucu anahtarı yok" });
    servis.istemci = sahte({ tablolar: { companies: [] } });
    expect((await firmaGuncelle("f", { logo_url: "b" })).tamam).toBe(false);
    servis.istemci = sahte({ hata: true });
    expect(await firmaGuncelle("f", { logo_url: "b" })).toEqual({ tamam: false, neden: "Veritabanına ulaşılamadı" });
  });
});

describe("urunFotografiYaz", () => {
  it("yalnızca kendi firmasının ürününe yazar", async () => {
    const urunler = [
      { slug: "u", company_id: "1", image_url: null as string | null },
      { slug: "baska", company_id: "2", image_url: null as string | null },
    ];
    servis.istemci = sahte({ tablolar: { companies: [{ id: "1", slug: "f" }], products: urunler } });
    expect(await urunFotografiYaz("f", "u", "https://y/a.jpg")).toEqual({ tamam: true });
    expect(await urunFotografiYaz("f", "baska", "https://y/a.jpg")).toMatchObject({ tamam: false });
    expect(await urunFotografiYaz("yok", "u", "https://y/b.jpg")).toMatchObject({ tamam: false });
    expect(urunler.map((u) => u.image_url)).toEqual(["https://y/a.jpg", null]);
  });
});
