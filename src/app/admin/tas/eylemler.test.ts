import sharp from "sharp";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const s = vi.hoisted(() => ({ yetki: null as string | null, mevcut: null as null | Record<string, unknown>, liste: [] as unknown[], hata: {} as Record<string, unknown>, yazilan: [] as [string, string, Record<string, unknown>][], yuklenen: [] as { yol: string; bayt: Buffer }[] }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(s.yetki ? { authorization: s.yetki } : {}) }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/navigation", () => ({
  redirect: (y: string) => {
    throw new Error(`GIT ${y}`);
  },
}));
vi.mock("@/lib/supabase", () => ({
  getServiceSupabase: () => ({
    rpc: async (ad: string, v: Record<string, unknown>) => (s.yazilan.push([ad, "rpc", v]), s.hata[ad] ? { data: null, error: s.hata[ad] } : { data: null, error: null }),
    from: (t: string) => {
      const z = {
        select: () => z,
        eq: () => z,
        in: () => z,
        maybeSingle: async () => ({ data: t === "stone_companies" ? { id: "f1" } : s.mevcut, error: null }),
        yaz: false,
        update: (v: Record<string, unknown>) => (s.yazilan.push([t, "update", v]), (z.yaz = true), z),
        insert: (v: Record<string, unknown>) => (s.yazilan.push([t, "insert", v]), (z.yaz = true), z),
        then: (ok: (x: unknown) => unknown) =>
          Promise.resolve(s.hata[t] && z.yaz ? { data: null, error: s.hata[t] } : { data: z.yaz ? [{ id: t === "stone_evidence" ? "kanit-1" : "1" }] : s.liste, error: null }).then(ok),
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
import { bugunTr } from "@/lib/tarih";
import { AZAMI_ETIKET, etiketAdedi } from "./etiket";
import { eskiyenler, type PanelPlakasi } from "./veri";
import { tasDogrula, tasFirmaKaydet, tasPlakaKaydet, tasPlakaSil } from "./eylemler";

const fd = (o: Record<string, string | File>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const BOS = { adim: "bos" } as const;
const PLAKA = { firma: "tas-a", ad_tr: "Kar Damarı", tur: "mermer", yuzey: "cilali", lot: "KD 2041", en: "300", boy: "190", kalinlik: "20", stok: "24", fiyat: "", durum: "published" };
const KANIT = { kanit_secim: "yeni", bildiren: "Ali Veli, satış müdürü", kanitYolu: "E-posta", kanitTarihi: "2026-12-01", kanit: "Aralık fiyat listesi, satış klasörü" };
const KISA = { kanit_secim: "kisa", kaynak: "Ali Bey, WhatsApp", kaynakTarihi: "2026-12-02" };
/** Yayındaki plakanın veritabanındaki hâli; PLAKA formuyla aynı değerler. */
const YAYINDA = {
  code: "kd-2041", name_tr: "Kar Damarı", name_en: null, name_ar: null, kind: "mermer", finish: "cilali", lot: "KD 2041", width_cm: 300, height_cm: 190,
  thickness_mm: 20, stock: 24, m2_cents: null, bookmatch: false, photo_url: "https://x.test/a.webp", photo_small_url: "https://x.test/b.webp", status: "published",
};
const kaydet = (ek: Record<string, string | File>) => tasPlakaKaydet(BOS, fd({ ...PLAKA, kod: "kd-2041", ...ek }));
const foto = async () =>
  new File([new Uint8Array(await sharp({ create: { width: 2400, height: 1520, channels: 3, background: "#ccc" } }).withExif({ IFD3: { GPSLatitude: "41/1 0/1 0/1" } }).jpeg().toBuffer())], "p.jpg", { type: "image/jpeg" });

beforeEach(() => {
  vi.stubEnv("ADMIN_KULLANICI", "admin");
  vi.stubEnv("ADMIN_PAROLA", "parola");
  Object.assign(s, { yetki: `Basic ${btoa("admin:parola")}`, mevcut: null, liste: [], hata: {}, yazilan: [], yuklenen: [] });
});
afterEach(() => vi.unstubAllEnvs());

it("yetkisiz istek hiçbir şey yazmaz", async () => {
  s.yetki = null;
  for (const e of [tasDogrula, tasFirmaKaydet, tasPlakaKaydet, tasPlakaSil]) expect(await e(BOS, fd({ ...PLAKA, kod: "x", ad: "A", para: "USD" }))).toEqual({ adim: "hata", neden: "Yetkisiz." });
  expect(s.yazilan).toEqual([]);
});

it("yeni firma kapalı açılır, adresi adından yapılır; örnek firmanın adresi verilmez", async () => {
  await expect(tasFirmaKaydet(BOS, fd({ ad: "Ege Mermer A.Ş.", para: "USD", whatsapp: "+90 500 000 00 00", yayinda: "evet" }))).rejects.toThrow("GIT /admin/tas/ege-mermer-a-s");
  expect(s.yazilan).toEqual([["stone_companies", "insert", { name: "Ege Mermer A.Ş.", currency: "USD", whatsapp: "905000000000", email: null, published: false, slug: "ege-mermer-a-s" }]]);
  expect(await tasFirmaKaydet(BOS, fd({ ad: "Örnek Taş", para: "USD" }))).toMatchObject({ adim: "hata" });
});

it("fotoğraf küçültülüp iki boyda yüklenir, konum bilgisi silinir; adres lottan çıkar", async () => {
  await expect(tasPlakaKaydet(BOS, fd({ ...PLAKA, ...KANIT, foto: await foto() }))).rejects.toThrow("GIT /admin/tas/tas-a/kd-2041");
  expect(s.yuklenen.map((x) => x.yol.replace(/[0-9a-f]{12}/, "#")).sort()).toEqual(["tas-a/#-kd-2041-kucuk.webp", "tas-a/#-kd-2041.webp"]);
  // Buffer değil düz Uint8Array: paylaşımlı bellekteki Buffer yüklenirken bozulur (v0.1.117).
  for (const x of s.yuklenen) expect(Object.getPrototypeOf(x.bayt)).toBe(Uint8Array.prototype);
  const bilgi = await Promise.all(s.yuklenen.map((x) => sharp(x.bayt).metadata()));
  expect(bilgi.map((m) => [m.format, m.width, m.exif]).sort((a, b) => Number(a[1]) - Number(b[1]))).toEqual([["webp", 720, undefined], ["webp", 2000, undefined]]);
  // Kanıt ve plaka tek veritabanı işlemi: plaka yazılamazsa öksüz kanıt kalmaz.
  expect(s.yazilan).toHaveLength(1);
  expect(s.yazilan[0]).toMatchObject(["tas_plaka_kaydet", "rpc", {
    p_firma: "f1", p_kod: "kd-2041", p_yeni: true, p_plaka: { status: "published", m2_cents: null, photo_url: expect.any(String) }, p_baglar: ["evidence_id", "price_evidence_id", "stock_evidence_id"],
    p_kanit: { kind: "full", informant: "Ali Veli, satış müdürü", channel: "E-posta", stated_on: "2026-12-01", place: "Aralık fiyat listesi, satış klasörü" },
  }]);
});

it("fotoğrafsız yayın, görsel olmayan dosya ve var olan lot reddedilir", async () => {
  expect(await tasPlakaKaydet(BOS, fd(PLAKA))).toMatchObject({ adim: "hata", neden: expect.stringMatching(/fotoğrafını/) });
  expect(await tasPlakaKaydet(BOS, fd({ ...PLAKA, ...KANIT, foto: new File(["<script>"], "a.jpg", { type: "image/jpeg" }) }))).toMatchObject({ adim: "hata" });
  s.mevcut = YAYINDA;
  expect(await tasPlakaKaydet(BOS, fd(PLAKA))).toMatchObject({ adim: "hata", neden: expect.stringMatching(/Bu lot için plaka var/) });
  expect(s.yazilan).toEqual([]);
  // Fotoğrafı olan plaka fotoğraf yeniden seçilmeden güncellenir; eski fotoğraf korunur.
  expect(await tasPlakaKaydet(BOS, fd({ ...PLAKA, ...KISA, kod: "kd-2041", stok: "3" }))).toMatchObject({ adim: "tamam" });
  expect(s.yazilan[0][2]).toMatchObject({ p_yeni: false, p_plaka: { stock: 3 }, p_baglar: ["stock_evidence_id"] });
  expect(s.yazilan[0][2].p_plaka).not.toHaveProperty("photo_url");
});

it("kanıtsız yayın ve yayındaki fiyat, ölçü, ad, lot, fotoğraf değişikliği reddedilir; hiçbir şey yazılmaz", async () => {
  expect(await tasPlakaKaydet(BOS, fd({ ...PLAKA, foto: await foto() }))).toMatchObject({ adim: "hata", neden: expect.stringMatching(/ihracatçının bildirimiyle/) });
  s.mevcut = YAYINDA;
  for (const ek of [{ fiyat: "78,50" }, { en: "310" }, { ad_tr: "Kar" }, { lot: "KD 9" }, { kelebek: "evet" }, { foto: await foto() }] as Record<string, string | File>[])
    for (const k of [{}, KISA]) expect(await kaydet({ ...k, ...ek }), JSON.stringify(ek)).toMatchObject({ adim: "hata", neden: expect.stringMatching(/ihracatçının bildirimiyle/) });
  expect(await kaydet({ stok: "3" })).toMatchObject({ adim: "hata", neden: expect.stringMatching(/kaynağını ve tarihini/) });
  expect(await kaydet({ ...KISA, kaynak: "", stok: "3" })).toMatchObject({ adim: "hata", neden: expect.stringMatching(/kaynağını yazın/) });
  expect(await kaydet({ ...KANIT, kanitTarihi: "2999-01-01", fiyat: "78,50" })).toMatchObject({ adim: "hata", neden: expect.stringMatching(/ileride olamaz/) });
  expect(await kaydet({ ...KANIT, bildiren: "", fiyat: "78,50" })).toMatchObject({ adim: "hata", neden: expect.stringMatching(/kimin verdiğini/) });
  expect([s.yazilan, s.yuklenen]).toEqual([[], []]);
});

it("taslak, satılmış plaka ve değişmeyen kayıt kanıt istemez", async () => {
  s.mevcut = YAYINDA;
  expect(await kaydet({})).toMatchObject({ adim: "tamam" });
  expect(await kaydet({ durum: "archived", stok: "0" })).toMatchObject({ adim: "tamam" });
  s.mevcut = { ...YAYINDA, status: "draft" };
  expect(await kaydet({ durum: "draft", fiyat: "10" })).toMatchObject({ adim: "tamam" });
  expect(s.yazilan.map((x) => x[0])).toEqual(["stone_slabs", "stone_slabs", "stone_slabs"]);
  for (const x of s.yazilan) expect(Object.keys(x[2]).filter((k) => k.includes("evidence"))).toEqual([]);
});

it("aynı liste yeniden yazılmaz; fiyat değişince stok doğrulanmış sayılmaz, kutu işaretlenirse sayılır", async () => {
  s.mevcut = YAYINDA;
  const id = "0b9f6c1e-0000-4000-8000-000000000001";
  expect(await kaydet({ kanit_secim: id, fiyat: "78,50" })).toMatchObject({ adim: "tamam" });
  expect(s.yazilan).toHaveLength(1);
  expect(s.yazilan[0][2]).toMatchObject({ p_kanit: { id }, p_plaka: { m2_cents: 7850 }, p_baglar: ["evidence_id", "price_evidence_id"] });
  await kaydet({ kanit_secim: id, fiyat: "78,50", dogrular_stok: "evet" });
  expect(s.yazilan[1][2].p_baglar).toEqual(["evidence_id", "price_evidence_id", "stock_evidence_id"]);
});

it("değişmeyen bilgiye girilen bildirim kanıt yazmadan reddedilir", async () => {
  s.mevcut = YAYINDA;
  for (const k of [KANIT, KISA]) expect(await kaydet(k)).toMatchObject({ adim: "hata", neden: expect.stringMatching(/Bilgi değişmedi/) });
  expect(s.yazilan).toEqual([]);
});

it("fiyatlı plaka varken para birimi değişikliğinin reddi açıklanır", async () => {
  s.hata = { stone_companies: { code: "P0001", hint: "para", message: "x" } };
  expect(await tasFirmaKaydet(BOS, fd({ firma: "tas-a", ad: "A", para: "EUR" }))).toMatchObject({ adim: "hata", neden: expect.stringMatching(/para birimi/i) });
});

it("kanıt tablosu kurulu değilse yayın sessizce geçmez; veritabanının reddi açıklanır", async () => {
  s.mevcut = YAYINDA;
  s.hata = { tas_plaka_kaydet: { code: "PGRST202", message: "yok" } };
  expect(await kaydet({ ...KANIT, fiyat: "78,50" })).toMatchObject({ adim: "hata", neden: expect.stringMatching(/20270110090000/) });
  expect(s.yazilan.map((x) => x[0])).toEqual(["tas_plaka_kaydet"]);
  s.hata = { tas_plaka_kaydet: { code: "P0001", hint: "kanit", message: "kanıt, plakanın şimdiki kanıtından eski tarihli" } };
  expect(await kaydet({ ...KANIT, fiyat: "78,50" })).toMatchObject({ adim: "hata", neden: expect.stringMatching(/eski tarihli\. .*yeni bildirim girin/) });
});

it("bugün doğrulandı: ekranda görülen değerler tek işlemde denetlenir; ekrandan sonra değişen plaka doğrulanmaz", async () => {
  const form = { firma: "tas-a", ne: "ikisi", kaynak: "Ali Bey, telefon", plaka: "kd-2041|24|7850" };
  expect(await tasDogrula(BOS, fd({ ...form, kaynak: "" }))).toMatchObject({ adim: "hata" });
  expect(await tasDogrula(BOS, fd({ firma: "tas-a", ne: "ikisi", kaynak: "Ali Bey" }))).toMatchObject({ adim: "hata", neden: "En az bir plaka seçin." });
  expect(await tasDogrula(BOS, fd({ ...form, plaka: "kd-2041|x|" }))).toMatchObject({ adim: "hata" });
  expect(await tasDogrula(BOS, fd({ ...form, ne: "fiyat", plaka: "kd-2041|24|" }))).toMatchObject({ adim: "hata", neden: expect.stringMatching(/fiyatı yok/) });
  expect(s.yazilan).toEqual([]);
  expect(await tasDogrula(BOS, fd(form))).toMatchObject({ adim: "tamam" });
  expect(s.yazilan).toEqual([
    ["tas_dogrula", "rpc", { p_firma: "f1", p_kanit: { kind: "stock", informant: null, channel: null, stated_on: bugunTr(), place: "Ali Bey, telefon" }, p_stok: true, p_fiyat: true, p_plakalar: [{ code: "kd-2041", stock: 24, m2_cents: 7850 }] }],
  ]);
  s.hata = { tas_dogrula: { code: "P0001", hint: "degisti", message: "x" } };
  expect(await tasDogrula(BOS, fd({ ...form, ne: "stok" }))).toMatchObject({ adim: "hata", neden: expect.stringMatching(/sonra değişti/) });
  expect(s.yazilan[1][2]).toMatchObject({ p_stok: true, p_fiyat: false });
});

it("eskiyen plaka listesi: 30 günü geçen ya da tarihi bilinmeyen yayındaki plaka; fiyatı olmayan fiyat beklemez", () => {
  const p = (ek: object) => ({ ...YAYINDA, ...ek }) as PanelPlakasi;
  const l = eskiyenler(
    [
      p({ code: "taze", m2_cents: 1, stock_verified_on: "2026-12-01", price_verified_on: "2026-12-01" }),
      p({ code: "eski", m2_cents: 1, stock_verified_on: "2026-11-30", price_verified_on: "2026-12-31" }),
      p({ code: "bilinmiyor" }),
      p({ code: "satildi", status: "archived" }),
    ],
    "2026-12-31",
  );
  expect(l.map((x) => [x.plaka.code, x.stok, x.fiyat])).toEqual([["eski", true, false], ["bilinmiyor", true, false]]);
});

it("etiket adedi: varsayılan stok, seçilebilir, üst sınırı aşamaz", () => {
  expect(etiketAdedi({}, "p1", 24)).toBe(24);
  expect(etiketAdedi({ a_p1: "3" }, "p1", 24)).toBe(3);
  expect(etiketAdedi({ a_p1: "0" }, "p1", 24)).toBe(0);
  expect(etiketAdedi({ a_p1: "99999" }, "p1", 24)).toBe(AZAMI_ETIKET);
  expect(etiketAdedi({}, "p1", 5000)).toBe(AZAMI_ETIKET);
  for (const kotu of ["-1", "2.5", "x", ""]) expect(etiketAdedi({ a_p1: kotu }, "p1", 24)).toBe(24);
});
