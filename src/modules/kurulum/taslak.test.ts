import { beforeEach, describe, expect, it, vi } from "vitest";

const servis = vi.hoisted(() => ({ istemci: null as unknown }));
vi.mock("@/lib/supabase", () => ({ getServiceSupabase: () => servis.istemci }));

import { doluAdresler, taslakKaydet, taslakOku, taslaklar, type KurulumTaslagi, type KurulumVeri } from "./taslak";

type Satir = { firma_slug: string; adim: number; veri: KurulumVeri; guncelleme: string };

/** Küçük sahte istemci: tablo -> satırlar; eq filtreleri, insert/update/select/maybeSingle/single. */
function sahte(tablolar: Record<string, Record<string, unknown>[]>, hata: string | null = null) {
  const cagrilar: string[] = [];
  const from = (tablo: string) => {
    const satirlar = (tablolar[tablo] ??= []);
    const filtre: [string, unknown][] = [];
    let islem: "select" | "insert" | "update" = "select";
    let yeni: Record<string, unknown> = {};
    let aralik: [number, number] | null = null;
    const eslesen = () => satirlar.filter((s) => filtre.every(([k, v]) => s[k] === v));
    const calistir = (tek: "yok" | "maybe" | "single") => {
      if (hata) return { data: null, error: { message: hata } };
      let data: Record<string, unknown>[];
      if (islem === "insert") {
        if (tablo === "kurulum_taslagi" && satirlar.some((s) => s.firma_slug === yeni.firma_slug))
          return { data: null, error: { code: "23505", message: "duplicate key" } };
        satirlar.push(yeni);
        data = [yeni];
      } else if (islem === "update") {
        data = eslesen();
        for (const s of data) Object.assign(s, yeni);
      } else data = eslesen();
      cagrilar.push(`${islem}:${tablo}`);
      // PostgREST gibi: bir yanıtta en çok 1000 satır.
      if (tek === "yok") {
        const [bas, son] = aralik ?? [0, data.length - 1];
        return { data: data.slice(bas, Math.min(son + 1, bas + 1000)), error: null };
      }
      return { data: data[0] ?? null, error: null };
    };
    const q = {
      select: () => q,
      insert: (v: Record<string, unknown>) => ((islem = "insert"), (yeni = v), q),
      update: (v: Record<string, unknown>) => ((islem = "update"), (yeni = v), q),
      eq: (k: string, v: unknown) => (filtre.push([k, v]), q),
      order: () => q,
      range: (a: number, b: number) => ((aralik = [a, b]), q),
      maybeSingle: () => Promise.resolve(calistir("maybe")),
      single: () => Promise.resolve(calistir("single")),
      then: (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) =>
        Promise.resolve(calistir("yok")).then(res, rej),
    };
    return q;
  };
  return { from, cagrilar };
}

const veri = (firma = "ornek", urunler: string[] = []): KurulumVeri => ({
  firma: { slug: firma, ad: "Örnek" },
  firmaKilitli: false,
  urunEkleme: false,
  urunler: urunler.map((slug) => ({ slug, ad: slug, model: "M", adim: 3, kilitli: false })),
});
const taslak = (firma = "ornek", g = "2026-12-08T10:00:00.000Z"): KurulumTaslagi => ({
  firmaSlug: firma,
  adim: 2,
  veri: veri(firma),
  guncelleme: g,
});
const satir = (firma: string, urunler: string[] = [], g = "2026-12-08T10:00:00.000Z"): Satir => ({
  firma_slug: firma,
  adim: 3,
  veri: veri(firma, urunler),
  guncelleme: g,
});

beforeEach(() => {
  servis.istemci = null;
});

describe("taslakKaydet", () => {
  it("yeni taslak eklenir ve yeni damga döner", async () => {
    const t = { kurulum_taslagi: [] as Record<string, unknown>[] };
    servis.istemci = sahte(t);
    const s = await taslakKaydet(taslak(), null);
    expect(s.tamam).toBe(true);
    expect(t.kurulum_taslagi).toHaveLength(1);
  });
  it("aynı firma için ikinci ilk kayıt çakışma sayılır", async () => {
    servis.istemci = sahte({ kurulum_taslagi: [satir("ornek")] });
    expect(await taslakKaydet(taslak(), null)).toEqual({
      tamam: false,
      neden: "Bu kurulum başka bilgisayarda değişti; sayfayı yenileyin.",
    });
  });
  it("beklenen damga veritabanındakinden farklıysa reddeder, satır değişmez", async () => {
    const t = { kurulum_taslagi: [satir("ornek", [], "2026-12-08T11:00:00.000Z")] as Record<string, unknown>[] };
    servis.istemci = sahte(t);
    const s = await taslakKaydet(taslak(), "2026-12-08T10:00:00.000Z");
    expect(s).toEqual({ tamam: false, neden: "Bu kurulum başka bilgisayarda değişti; sayfayı yenileyin." });
    expect(t.kurulum_taslagi[0].adim).toBe(3);
  });
  it("damga uyuşunca günceller ve yeni damga verir", async () => {
    const t = { kurulum_taslagi: [satir("ornek")] as Record<string, unknown>[] };
    servis.istemci = sahte(t);
    const s = await taslakKaydet(taslak(), "2026-12-08T10:00:00.000Z");
    expect(s.tamam).toBe(true);
    if (s.tamam) expect(s.guncelleme).not.toBe("2026-12-08T10:00:00.000Z");
    expect(t.kurulum_taslagi[0].adim).toBe(2);
  });
  it("önceki adres verilince taslağın adresi değişir", async () => {
    const t = { kurulum_taslagi: [satir("ornek")] as Record<string, unknown>[] };
    servis.istemci = sahte(t);
    const s = await taslakKaydet(taslak("ornek-yeni"), "2026-12-08T10:00:00.000Z", "ornek");
    expect(s.tamam).toBe(true);
    expect(t.kurulum_taslagi[0].firma_slug).toBe("ornek-yeni");
  });
  it("adres değişikliği başka taslakla çakışırsa anlaşılır neden", async () => {
    const istemci = sahte({ kurulum_taslagi: [satir("ornek")] });
    servis.istemci = {
      from: (tablo: string) => {
        const q = istemci.from(tablo);
        return {
          ...q,
          update: () => ({
            eq: () => ({
              eq: () => ({ select: () => Promise.resolve({ data: null, error: { code: "23505", message: "dup" } }) }),
            }),
          }),
        };
      },
    };
    expect(await taslakKaydet(taslak("diger"), "2026-12-08T10:00:00.000Z", "ornek")).toEqual({
      tamam: false,
      neden: "Bu adres kullanılıyor.",
    });
  });
  it("anahtar yoksa ve veritabanı hatasında anlaşılır neden", async () => {
    expect(await taslakKaydet(taslak(), null)).toEqual({ tamam: false, neden: "Sunucu anahtarı yok" });
    servis.istemci = sahte({}, "boom");
    expect(await taslakKaydet(taslak(), null)).toEqual({ tamam: false, neden: "Veritabanına ulaşılamadı" });
  });
});

describe("taslakOku / taslaklar", () => {
  it("okur; yoksa null; anahtar yoksa 'yok'", async () => {
    expect(await taslakOku("ornek")).toEqual({ durum: "yok", neden: "Sunucu anahtarı yok" });
    servis.istemci = sahte({ kurulum_taslagi: [satir("ornek")] });
    const r = await taslakOku("ornek");
    expect(r.durum === "tamam" && r.veri?.firmaSlug).toBe("ornek");
    expect(await taslakOku("yok")).toEqual({ durum: "tamam", veri: null });
    const l = await taslaklar();
    expect(l.durum === "tamam" && l.veri.map((x) => x.firmaSlug)).toEqual(["ornek"]);
  });
});

describe("doluAdresler", () => {
  it("çekirdek ve diğer taslakların firma/ürün adreslerini birleştirir", async () => {
    servis.istemci = sahte({
      companies: [{ slug: "firma-a" }],
      products: [{ slug: "urun-a" }],
      kurulum_taslagi: [satir("firma-b", ["urun-b1", "urun-b2"])],
    });
    const r = await doluAdresler();
    expect(r.durum).toBe("tamam");
    if (r.durum !== "tamam") return;
    expect([...r.veri.firmalar].sort()).toEqual(["firma-a", "firma-b"]);
    expect([...r.veri.urunler].sort()).toEqual(["urun-a", "urun-b1", "urun-b2"]);
  });
  it("1000'den fazla satırı sayfa sayfa okur", async () => {
    servis.istemci = sahte({
      companies: Array.from({ length: 1500 }, (_, i) => ({ slug: `f${i}` })),
      products: Array.from({ length: 2001 }, (_, i) => ({ slug: `u${i}` })),
      kurulum_taslagi: Array.from({ length: 1100 }, (_, i) => satir(`t${i}`, [`tu${i}`])),
    });
    const r = await doluAdresler();
    expect(r.durum).toBe("tamam");
    if (r.durum !== "tamam") return;
    expect(r.veri.firmalar.size).toBe(1500 + 1100);
    expect(r.veri.urunler.size).toBe(2001 + 1100);
    expect(r.veri.urunler.has("u2000")).toBe(true);
  });
  it("okunamazsa boş küme yerine 'yok' (adres boş sanılmasın)", async () => {
    expect(await doluAdresler()).toEqual({ durum: "yok", neden: "Sunucu anahtarı yok" });
    servis.istemci = sahte({}, "boom");
    expect(await doluAdresler()).toEqual({ durum: "yok", neden: "Veritabanına ulaşılamadı" });
  });
});
