import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ istemci: null as unknown }));
vi.mock("@/lib/supabase", () => ({ getServiceSupabase: () => db.istemci }));

import { istekKaydet, talepEsle, talepKaydet, talepOku } from "./deposu";
import { kodAdaylari, numaraEkle, TALEP_NO, talepNo } from "./numara";

const GECERLI = { no: "T-7K3M9Q", tur: "servis", productSlug: "pk-200", sessionId: "abcdefgh12", locale: "pl", parca: "basinc_sensoru", kodlar: ["E-12"] };

describe("talep numarası ve mesaj", () => {
  it("biçim sabit, karışan karakter yok", () => {
    for (let i = 0; i < 200; i++) expect(talepNo()).toMatch(TALEP_NO);
  });
  it("WhatsApp ve e-posta metnine eklenir, eski metin ve konu korunur", () => {
    const w = new URL(numaraEkle(`https://wa.me/905?text=${encodeURIComponent("Merhaba & 100%")}`, "Talep no: T-7K3M9Q"));
    expect(w.searchParams.get("text")).toBe("Merhaba & 100%\nTalep no: T-7K3M9Q");
    const m = numaraEkle("mailto:a@b.co?subject=Konu%20%3F&body=Metin%3A%20", "Talep no: T-7K3M9Q");
    expect(m).toBe(`mailto:a@b.co?subject=Konu%20%3F&body=Metin%3A%20${encodeURIComponent("\r\nTalep no: T-7K3M9Q")}`);
    expect(numaraEkle("mailto:a@b.co", "x")).toBe("mailto:a@b.co?body=x");
    expect(numaraEkle("https://baska.com/?text=a", "x")).toBe("https://baska.com/?text=a");
  });
  it("yalnızca koda benzeyen sözcük çıkar; ad ve telefon çıkmaz", () => {
    expect(kodAdaylari(["Ben Ali, 0532 123 45 67. Ekranda E-12 ve e 071 var", "E-12"])).toEqual(["E-12", "e 071"]);
  });
});

describe("talep kaydı", () => {
  const upsert = vi.fn<(satir: Record<string, unknown>, s?: unknown) => Promise<{ error: null }>>(async () => ({ error: null }));
  const urun = { id: "u1", company_id: "f1", parts: [{ tag: "basinc_sensoru" }], manuals: [{ error_codes: [{ code: "E-12" }] }] };
  let bulunan: unknown = urun;
  beforeEach(() => {
    upsert.mockClear();
    bulunan = urun;
    const zincir = { select: () => zincir, eq: () => zincir, maybeSingle: async () => ({ data: bulunan, error: null }) };
    db.istemci = { from: (t: string) => (t === "requests" ? { upsert } : zincir) };
  });
  it("bozuk gövde reddedilir; dil 7 dilden biri olmalı", () => {
    expect(talepOku({ ...GECERLI })).toBeNull();
    for (const [a, v] of [["no", "T-1"], ["tur", "istek"], ["productSlug", "../x"], ["sessionId", "a"]]) expect(talepOku({ ...GECERLI, locale: "en", [a]: v })).toBeNull();
    expect(talepOku({ ...GECERLI, locale: "en", ad: "Ali" })).not.toHaveProperty("ad");
  });
  it("parça ve kod yalnızca ürünün kendi listesindeyse yazılır", async () => {
    const t = talepOku({ ...GECERLI, locale: "en", kodlar: ["A 4", "e12"] })!;
    expect(await talepKaydet(t, "PL")).toBe("kaydedildi");
    expect(upsert.mock.calls[0][0]).toEqual({ no: "T-7K3M9Q", company_id: "f1", product_id: "u1", kind: "servis", part_tag: "basinc_sensoru", error_code: "E-12", country: "PL", locale: "en" });
    await talepKaydet({ ...t, parca: "uydurma", kodlar: ["zz9"] }, null);
    expect(upsert.mock.calls[1][0]).toMatchObject({ part_tag: null, error_code: null });
  });
  it("yayında olmayan ürün (satış demosu) kaydedilmez", async () => {
    bulunan = null;
    expect(await talepKaydet(talepOku({ ...GECERLI, locale: "en" })!, null)).toBe("yok");
    expect(upsert).not.toHaveBeenCalled();
  });
  it("parçanın adı gösterilir; listede yoksa etiketi", () => {
    const h = { no: "T-7K3M9Q", kind: "parca" as const, created_at: "2026-12-25", part_tag: "x", error_code: "E-12", note: null, file_path: null, country: null, locale: null, closed_at: null, companies: { slug: "a", name: "A" } };
    expect(talepEsle({ ...h, products: { name: "M", model: null, parts: [{ tag: "x", label: "Sensör" }] } })).toMatchObject({ urun: "M", konu: "E-12 · Sensör" });
    expect(talepEsle({ ...h, products: { name: "M", model: "1", parts: [] } })).toMatchObject({ urun: "M 1", konu: "E-12 · x" });
  });
});

it("müşteri isteği: 20 açık istekten sonra reddedilir; dosya kendi firmasının klasörüne", async () => {
  let acik = 20;
  const insert = vi.fn<(satir: Record<string, unknown>) => Promise<{ error: null }>>(async () => ({ error: null }));
  const imza = vi.fn<(yol: string) => Promise<{ data: { signedUrl: string } }>>(async () => ({ data: { signedUrl: "https://depo/y" } }));
  const f = { select: () => f, eq: () => f, maybeSingle: async () => ({ data: { id: "f1" }, error: null }) };
  const s = { select: () => s, eq: () => s, is: async () => ({ count: acik, error: null }), insert };
  db.istemci = { from: (t: string) => (t === "companies" ? f : s), storage: { from: (k: string) => (k === "kaynak" ? { createSignedUploadUrl: imza } : null) } };
  expect(await istekKaydet("a", "Yeni revizyon", true)).toHaveProperty("hata");
  expect(insert).not.toHaveBeenCalled();
  acik = 0;
  const r = await istekKaydet("a", "Yeni revizyon", true);
  expect(r).toMatchObject({ yukleme: "https://depo/y" });
  expect(imza).toHaveBeenCalledWith(`a/istek/${(r as { no: string }).no}.pdf`);
  expect(insert.mock.calls[0][0]).toMatchObject({ kind: "istek", note: "Yeni revizyon", company_id: "f1" });
});
