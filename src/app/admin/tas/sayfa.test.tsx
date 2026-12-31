import { prerender } from "react-dom/static.edge";
import { beforeEach, expect, it, vi } from "vitest";

// Panel sayfaları sahte veriyle gerçekten çizilir: eskiyen plakalar, dönem sayımı, kanıt alanları.
const v = vi.hoisted(() => ({ gun: 0, kanitlar: [] as unknown[] | null }));
const plaka = (code: string, ek: object = {}) => ({
  code, stock: 3, lot: code.toUpperCase(), name_tr: `Taş ${code}`, name_en: null, name_ar: null, kind: "mermer", finish: "cilali", width_cm: 300, height_cm: 190,
  thickness_mm: 20, m2_cents: 7850, bookmatch: false, photo_url: "https://x.test/a.webp", photo_small_url: "https://x.test/b.webp", status: "published", ...ek,
});
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next/navigation", () => ({ notFound: () => null, useRouter: () => ({ refresh: () => undefined }) }));
vi.mock("./eylemler", () => ({ tasDogrula: vi.fn(), tasFirmaKaydet: vi.fn(), tasPlakaKaydet: vi.fn(), tasPlakaSil: vi.fn() }));
vi.mock("./veri", async (asil) => ({
  ...(await asil<object>()),
  tasFirmasi: async () => ({
    tamam: true,
    veri: {
      id: "f", slug: "tas-a", name: "Taş A", currency: "USD", whatsapp: null, email: "a@b.example", published: true,
      stone_slabs: [plaka("p1", { stock_verified_on: "2026-01-02", price_verified_on: null, evidence_id: "k1" }), plaka("p2", { status: "draft" })],
    },
  }),
  tasKanitlari: async () => v.kanitlar,
  tasSayimi: async (_f: string, gun: number) => ((v.gun = gun), { tamam: true, veri: [{ code: null, open: 41, summary: 5, whatsapp: 2, email: 1, ziyaret: 17 }, { code: "p1", open: 41, summary: 5, whatsapp: 2, email: 1, ziyaret: 17 }] }),
}));
import FirmaSayfasi from "./[firma]/page";
import PlakaSayfasi from "./[firma]/[plaka]/page";

const ciz = async (Sayfa: (p: never) => unknown, params: object, q: object = {}) => {
  const el = (await Sayfa({ params: Promise.resolve(params), searchParams: Promise.resolve(q) } as never)) as React.ReactNode;
  return (await new Response((await prerender(el)).prelude).text()).replaceAll("<!-- -->", "");
};
beforeEach(() => {
  v.kanitlar = [
    { id: "k1", kind: "full", informant: "Ali Veli", channel: "E-posta", stated_on: "2026-01-02", place: "Ocak listesi" },
    { id: "k2", kind: "stock", informant: null, channel: null, stated_on: "2026-01-03", place: "Telefon" },
  ];
});

it("firma sayfası eskiyen plakayı, tarihini ve 'Bugün doğrulandı'yı gösterir; taslak listeye girmez", async () => {
  const h = await ciz(FirmaSayfasi, { firma: "tas-a" });
  expect(h).toContain("Doğrulama bekleyen plakalar (1)");
  expect(h).toContain("Stok: 02.01.2026 · Fiyat: tarihi bilinmiyor");
  expect(h).toContain("Bugün doğrulandı");
  expect(h).toContain('value="p1|3|7850"');
});
it("dönem sayımı firma ve plaka satırıyla çıkar; dokunma 'teklif geldi' diye sunulmaz", async () => {
  const h = await ciz(FirmaSayfasi, { firma: "tas-a" }, { gun: "90" });
  expect(v.gun).toBe(90);
  for (const x of ["Bütün plakalar", "Sayfa açılışı", "WhatsApp dokunuşu", "E-posta dokunuşu", "son 90 gün"]) expect(h).toContain(x);
  expect(h).not.toMatch(/teklif geldi/i);
  await ciz(FirmaSayfasi, { firma: "tas-a" }, { gun: "99999" });
  expect(v.gun).toBe(30);
});
it("yayındaki plakada kanıt isteğe bağlı açılır, taslakta sorulmaz; tablo kurulu değilse nedeni yazar", async () => {
  const h = await ciz(PlakaSayfasi, { firma: "tas-a", plaka: "p1" });
  expect(h).toContain("Şimdiki kayıt: 02.01.2026 · Ali Veli · E-posta · Ocak listesi");
  expect(h).toContain("Aynı liste: 03.01.2026 · Telefon");
  expect(await ciz(PlakaSayfasi, { firma: "tas-a", plaka: "p2" })).not.toContain("kanit_secim");
  v.kanitlar = null;
  expect(await ciz(PlakaSayfasi, { firma: "tas-a", plaka: "p1" })).toContain("20270110090000_core_tas_kanit_olcum");
});
