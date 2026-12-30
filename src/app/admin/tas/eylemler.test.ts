import sharp from "sharp";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const s = vi.hoisted(() => ({ yetki: null as string | null, mevcut: null as null | { photo_url: string | null }, yazilan: [] as [string, string, Record<string, unknown>][], yuklenen: [] as { yol: string; bayt: Buffer }[] }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(s.yetki ? { authorization: s.yetki } : {}) }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/navigation", () => ({
  redirect: (y: string) => {
    throw new Error(`GIT ${y}`);
  },
}));
vi.mock("@/lib/supabase", () => ({
  getServiceSupabase: () => ({
    from: (t: string) => {
      const z = {
        select: () => z,
        eq: () => z,
        maybeSingle: async () => ({ data: t === "stone_companies" ? { id: "f1" } : s.mevcut, error: null }),
        update: (v: Record<string, unknown>) => (s.yazilan.push([t, "update", v]), z),
        insert: (v: Record<string, unknown>) => (s.yazilan.push([t, "insert", v]), z),
        then: (ok: (x: unknown) => unknown) => Promise.resolve({ data: [{ id: "1" }], error: null }).then(ok),
      };
      return z;
    },
    storage: {
      from: () => ({
        upload: async (yol: string, bayt: Buffer) => (s.yuklenen.push({ yol, bayt }), { error: null }),
        getPublicUrl: (yol: string) => ({ data: { publicUrl: `https://x.test/${yol}` } }),
      }),
    },
  }),
}));
import { tasFirmaKaydet, tasPlakaKaydet, tasPlakaSil } from "./eylemler";

const fd = (o: Record<string, string | File>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const BOS = { adim: "bos" } as const;
const PLAKA = { firma: "tas-a", ad_tr: "Kar Damarı", tur: "mermer", yuzey: "cilali", lot: "KD 2041", en: "300", boy: "190", kalinlik: "20", stok: "24", fiyat: "", durum: "published" };
const foto = async () =>
  new File([new Uint8Array(await sharp({ create: { width: 2400, height: 1520, channels: 3, background: "#ccc" } }).withExif({ IFD3: { GPSLatitude: "41/1 0/1 0/1" } }).jpeg().toBuffer())], "p.jpg", { type: "image/jpeg" });

beforeEach(() => {
  vi.stubEnv("ADMIN_KULLANICI", "admin");
  vi.stubEnv("ADMIN_PAROLA", "parola");
  Object.assign(s, { yetki: `Basic ${btoa("admin:parola")}`, mevcut: null, yazilan: [], yuklenen: [] });
});
afterEach(() => vi.unstubAllEnvs());

it("yetkisiz istek hiçbir şey yazmaz", async () => {
  s.yetki = null;
  for (const e of [tasFirmaKaydet, tasPlakaKaydet, tasPlakaSil]) expect(await e(BOS, fd({ ...PLAKA, kod: "x", ad: "A", para: "USD" }))).toEqual({ adim: "hata", neden: "Yetkisiz." });
  expect(s.yazilan).toEqual([]);
});

it("yeni firma kapalı açılır, adresi adından yapılır; örnek firmanın adresi verilmez", async () => {
  await expect(tasFirmaKaydet(BOS, fd({ ad: "Ege Mermer A.Ş.", para: "USD", whatsapp: "+90 500 000 00 00", yayinda: "evet" }))).rejects.toThrow("GIT /admin/tas/ege-mermer-a-s");
  expect(s.yazilan).toEqual([["stone_companies", "insert", { name: "Ege Mermer A.Ş.", currency: "USD", whatsapp: "905000000000", email: null, published: false, slug: "ege-mermer-a-s" }]]);
  expect(await tasFirmaKaydet(BOS, fd({ ad: "Örnek Taş", para: "USD" }))).toMatchObject({ adim: "hata" });
});

it("fotoğraf küçültülüp iki boyda yüklenir, konum bilgisi silinir; adres lottan çıkar", async () => {
  await expect(tasPlakaKaydet(BOS, fd({ ...PLAKA, foto: await foto() }))).rejects.toThrow("GIT /admin/tas/tas-a/kd-2041");
  expect(s.yuklenen.map((x) => x.yol.replace(/[0-9a-f]{12}/, "#")).sort()).toEqual(["tas-a/#-kd-2041-kucuk.webp", "tas-a/#-kd-2041.webp"]);
  // Buffer değil düz Uint8Array: paylaşımlı bellekteki Buffer yüklenirken bozulur (v0.1.117).
  for (const x of s.yuklenen) expect(Object.getPrototypeOf(x.bayt)).toBe(Uint8Array.prototype);
  const bilgi = await Promise.all(s.yuklenen.map((x) => sharp(x.bayt).metadata()));
  expect(bilgi.map((m) => [m.format, m.width, m.exif]).sort((a, b) => Number(a[1]) - Number(b[1]))).toEqual([["webp", 720, undefined], ["webp", 2000, undefined]]);
  expect(s.yazilan[0]).toMatchObject(["stone_slabs", "insert", { code: "kd-2041", company_id: "f1", status: "published", m2_cents: null }]);
});

it("fotoğrafsız yayın, görsel olmayan dosya ve var olan lot reddedilir", async () => {
  expect(await tasPlakaKaydet(BOS, fd(PLAKA))).toMatchObject({ adim: "hata", neden: expect.stringMatching(/fotoğrafını/) });
  expect(await tasPlakaKaydet(BOS, fd({ ...PLAKA, foto: new File(["<script>"], "a.jpg", { type: "image/jpeg" }) }))).toMatchObject({ adim: "hata" });
  s.mevcut = { photo_url: "https://x.test/a.webp" };
  expect(await tasPlakaKaydet(BOS, fd(PLAKA))).toMatchObject({ adim: "hata", neden: expect.stringMatching(/Bu lot için plaka var/) });
  expect(s.yazilan).toEqual([]);
  // Fotoğrafı olan plaka fotoğraf yeniden seçilmeden güncellenir; eski fotoğraf korunur.
  expect(await tasPlakaKaydet(BOS, fd({ ...PLAKA, kod: "kd-2041", stok: "3" }))).toMatchObject({ adim: "tamam" });
  expect(s.yazilan[0][2]).toMatchObject({ stock: 3 });
  expect(s.yazilan[0][2]).not.toHaveProperty("photo_url");
});
