import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  servis: true,
  taslak: { durum: "tamam", veri: null } as unknown,
  sahip: { durum: "tamam", veri: null } as unknown,
  urun: { durum: "tamam", veri: null } as unknown,
}));
vi.mock("./cekirdek", () => ({ servisVar: () => d.servis, cekirdekUrun: async () => d.urun, cekirdekUrunFirmasi: async () => d.sahip }));
vi.mock("./taslak", () => ({ taslakOku: async () => d.taslak }));

import { qrYaniti } from "./qr-etiket";

const SITE = "https://ornek.com";
const taslak = (urunler: string[], yayinda = true) => ({
  durum: "tamam",
  veri: {
    firmaSlug: "ornek-makine",
    adim: 8,
    guncelleme: "x",
    veri: { firma: {}, urunler: urunler.map((slug) => ({ slug, yayinda })) },
  },
});

beforeEach(() => {
  d.servis = true;
  d.taslak = { durum: "tamam", veri: null };
  d.sahip = { durum: "tamam", veri: null };
});

describe("qrYaniti", () => {
  it("geçersiz adres: 400", async () => {
    expect((await qrYaniti("Ornek Makine", "pk-200", null)).status).toBe(400);
    expect((await qrYaniti("ornek-makine", "../x", null)).status).toBe(400);
  });
  it("anahtarsız: yalnızca kalıp denetlenir, PNG döner (indirme adıyla)", async () => {
    d.servis = false;
    const r = await qrYaniti("ornek-makine", "pk-200", SITE);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("image/png");
    expect(r.headers.get("content-disposition")).toBe('attachment; filename="TEST-BASMAYIN-pk-200-qr.png"');
    const b = Buffer.from(await r.arrayBuffer());
    expect(b.subarray(1, 4).toString("ascii")).toBe("PNG");
  });
  it("site adresi yoksa QR verilmez: 409", async () => {
    d.servis = false;
    expect((await qrYaniti("ornek-makine", "pk-200", null)).status).toBe(409);
  });
  it("canlıda dosya adı sade", async () => {
    d.servis = false;
    vi.stubEnv("UYGULAMA_ORTAMI", "canli");
    const r = await qrYaniti("ornek-makine", "pk-200", SITE);
    vi.unstubAllEnvs();
    expect(r.headers.get("content-disposition")).toBe('attachment; filename="pk-200-qr.png"');
  });
  it("taslaktaki ürün: PNG", async () => {
    d.taslak = taslak(["pk-200"]);
    expect((await qrYaniti("ornek-makine", "pk-200", "https://ornek.com")).status).toBe(200);
  });
  it("taslakta var ama yayında değil: 404", async () => {
    d.taslak = taslak(["pk-200"], false);
    expect((await qrYaniti("ornek-makine", "pk-200", SITE)).status).toBe(404);
  });
  it("yeni kılavuz sürümü sürerken yayındaki ürünün QR'ı iner", async () => {
    d.taslak = taslak(["pk-200"], false);
    d.urun = { durum: "tamam", veri: { slug: "pk-200", yayinda: true } };
    expect((await qrYaniti("ornek-makine", "pk-200", SITE)).status).toBe(200);
    d.urun = { durum: "yok", neden: "Veritabanına ulaşılamadı" };
    expect((await qrYaniti("ornek-makine", "pk-200", SITE)).status).toBe(503);
  });
  it("taslakta olmayan ama çekirdekte bu firmanın ürünü: PNG", async () => {
    d.taslak = taslak(["pk-300"]);
    d.sahip = { durum: "tamam", veri: "ornek-makine" };
    expect((await qrYaniti("ornek-makine", "pk-200", SITE)).status).toBe(200);
  });
  it("başka firmanın ürünü ya da hiç olmayan ürün: 404", async () => {
    d.sahip = { durum: "tamam", veri: "baska-firma" };
    expect((await qrYaniti("ornek-makine", "pk-200", SITE)).status).toBe(404);
    d.sahip = { durum: "tamam", veri: null };
    expect((await qrYaniti("ornek-makine", "pk-200", SITE)).status).toBe(404);
  });
  it("veritabanı okunamazsa 503", async () => {
    d.taslak = { durum: "yok", neden: "Veritabanına ulaşılamadı" };
    expect((await qrYaniti("ornek-makine", "pk-200", SITE)).status).toBe(503);
  });
});
