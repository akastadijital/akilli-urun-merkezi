import { beforeEach, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({ kapat: vi.fn(), kaydet: vi.fn(), durum: "draft" as string | null }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ authorization: `Basic ${btoa("admin:parola")}` }) }));
vi.mock("next/navigation", () => ({
  redirect: (y: string) => {
    throw new Error(`redirect:${y}`);
  },
}));
vi.mock("@/modules/kurulum/cekirdek", async (o) => ({
  ...(await o<typeof import("@/modules/kurulum/cekirdek")>()),
  servisVar: () => true,
  onayBaglantisiKapat: d.kapat,
  kilavuzDurumu: async () => ({ durum: "tamam", veri: d.durum }),
}));
const urun = { slug: "u", ad: "U", model: "1", adim: 7, kilitli: true, yeniRevizyon: true, kilavuz: { dil: "tr", revizyon: "r2", tarih: "2026-12-30" } };
vi.mock("@/modules/kurulum/taslak", async (o) => ({
  ...(await o<typeof import("@/modules/kurulum/taslak")>()),
  taslakOku: async () => ({ durum: "tamam", veri: { firmaSlug: "f", adim: 7, guncelleme: "g", veri: { firma: { slug: "f", ad: "F" }, firmaKilitli: true, urunEkleme: false, urunler: [urun] } } }),
  taslakKaydet: d.kaydet,
}));
import { yeniRevizyonVazgec } from "./eylemler";

const vazgec = () => {
  const fd = new FormData();
  for (const [k, v] of Object.entries({ firma: "f", urun: "u", guncelleme: "g" })) fd.set(k, v);
  return yeniRevizyonVazgec({ hatalar: {} }, fd);
};
beforeEach(() => {
  vi.stubEnv("ADMIN_KULLANICI", "admin");
  vi.stubEnv("ADMIN_PAROLA", "parola");
  d.durum = "draft";
  d.kapat.mockReset().mockResolvedValue(true);
  d.kaydet.mockReset().mockResolvedValue({ tamam: true });
});

it("vazgeçme onay bağlantısını kapatır, ürünü yayında bırakır", async () => {
  await expect(vazgec()).rejects.toThrow("redirect:/admin/firmalar/f");
  expect(d.kapat).toHaveBeenCalledWith("f", "u", "tr", "r2");
  expect(d.kaydet.mock.calls[0][0].veri.urunler).toMatchObject([{ slug: "u", yayinda: true }]);
});
it("üretici onayladıysa ya da bağlantı kapatılamadıysa vazgeçilmez", async () => {
  d.durum = "published";
  expect((await vazgec()).genel).toMatch(/vazgeçilemez/);
  d.durum = "draft";
  d.kapat.mockResolvedValue(false);
  expect((await vazgec()).genel).toMatch(/kapatılamadı/);
  expect(d.kaydet).not.toHaveBeenCalled();
});
