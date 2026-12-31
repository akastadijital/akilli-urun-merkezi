import { beforeEach, describe, expect, it, vi } from "vitest";
import type { KurulumTaslagi, UrunTaslagi } from "@/modules/kurulum/taslak";

// onayBaglantisiOlustur: üreticiye bağlantı yalnızca kontrol bitmiş, yayında olmayan üründe ve güncel sayfadan üretilir.
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ authorization: `Basic ${btoa("admin:parola")}` }),
}));
vi.mock("next/navigation", () => ({ redirect: (y: string) => { throw new Error(`redirect:${y}`); } }));
vi.mock("@/modules/kurulum/cekirdek", async (o) => ({
  ...(await o<typeof import("@/modules/kurulum/cekirdek")>()),
  servisVar: () => true,
  kilavuzDurumu: async () => ({ durum: "var", veri: "draft" }),
  kilavuzYayinla: d.yayin,
}));
const d = vi.hoisted(() => ({ taslak: null as unknown, istek: vi.fn(), yayin: vi.fn(), durum: vi.fn() }));
vi.mock("@/modules/kurulum/taslak", async (o) => ({
  ...(await o<typeof import("@/modules/kurulum/taslak")>()),
  taslakOku: async () => ({ durum: "var", veri: d.taslak }),
}));
vi.mock("@/modules/onay/deposu", () => ({ istekOlustur: d.istek, istekDurumu: d.durum }));

import { onayBaglantisiOlustur, yayinla } from "./eylemler";

const DAMGA = "2026-12-08T10:00:00.000Z";
const urun = (o: Partial<UrunTaslagi> = {}): UrunTaslagi => ({
  slug: "pk-200",
  ad: "Paketleme",
  model: "PK-200",
  adim: 7,
  kilitli: true,
  kilavuz: { dil: "tr", revizyon: "Rev. 3", tarih: "2026-11-01", pdf: "https://y/k.pdf" },
  ...o,
});
const taslak = (u: UrunTaslagi): KurulumTaslagi => ({
  firmaSlug: "ornek-makine",
  adim: 7,
  guncelleme: DAMGA,
  veri: { firma: { slug: "ornek-makine", ad: "Örnek" }, firmaKilitli: true, urunEkleme: false, urunler: [u] },
});
const form = (guncelleme = DAMGA) => {
  const fd = new FormData();
  fd.set("firma", "ornek-makine");
  fd.set("urun", "pk-200");
  fd.set("guncelleme", guncelleme);
  return fd;
};

beforeEach(() => {
  vi.stubEnv("ADMIN_KULLANICI", "admin");
  vi.stubEnv("ADMIN_PAROLA", "parola");
  d.istek.mockReset();
  d.durum.mockResolvedValue({ tamam: true, veri: { durum: "yok", red: null } });
  d.istek.mockResolvedValue({ tamam: true, veri: { bitis: "2026-12-22T10:00:00.000Z" } });
});

describe("onayBaglantisiOlustur ön koşulları", () => {
  it("kontrol (5. adım) bitmeden bağlantı üretilmez", async () => {
    d.taslak = taslak(urun({ adim: 5 }));
    const r = (await onayBaglantisiOlustur({ hatalar: {} }, form())) as { genel?: string };
    expect(r.genel).toMatch(/kontrol|5\./i);
    expect(d.istek).not.toHaveBeenCalled();
  });
  it("yayındaki ürüne bağlantı üretilmez", async () => {
    d.taslak = taslak(urun({ adim: 8, yayinda: true }));
    const r = (await onayBaglantisiOlustur({ hatalar: {} }, form())) as { genel?: string };
    expect(r.genel).toBe("Bu ürün zaten yayında.");
    expect(d.istek).not.toHaveBeenCalled();
  });
  it("eski sayfadan (damga farklı) gelen istek reddedilir", async () => {
    d.taslak = taslak(urun());
    const r = (await onayBaglantisiOlustur({ hatalar: {} }, form("2026-12-01T00:00:00.000Z"))) as { genel?: string };
    expect(r.genel).toMatch(/yenileyin/);
    expect(d.istek).not.toHaveBeenCalled();
  });
  it("koşullar tamamsa bağlantı döner", async () => {
    d.taslak = taslak(urun());
    const r = (await onayBaglantisiOlustur({ hatalar: {} }, form())) as { baglanti?: string };
    expect(r.baglanti).toMatch(/\/onay\//);
    expect(d.istek).toHaveBeenCalledWith(expect.objectContaining({ urun: "pk-200", dil: "tr", revizyon: "Rev. 3" }));
  });
});

describe("yayinla: onay başka yoldan alındıysa kanıt zorunlu", () => {
  const onay = (ek: Record<string, string> = {}) => {
    const fd = form();
    for (const [k, v] of Object.entries({ ad: "Ali Veli", unvan: "Müdür", ...ek })) fd.set(k, v);
    return fd;
  };
  it("ad ve unvan yetmez; kanıt onay kaydına yazılır", async () => {
    d.taslak = taslak(urun());
    d.yayin.mockResolvedValue({ tamam: false, neden: "dur" });
    const r = await yayinla({ hatalar: {} }, onay());
    expect(Object.keys(r.hatalar).sort()).toEqual(["kanit", "kanitTarihi", "kanitYolu"]);
    expect(d.yayin).not.toHaveBeenCalled();
    await yayinla({ hatalar: {} }, onay({ kanitYolu: "Toplantı", kanitTarihi: "2026-12-01", kanit: "Tutanak firma klasöründe" }));
    expect(d.yayin).toHaveBeenCalledWith(expect.objectContaining({ not: "Kanıt: Toplantı, 2026-12-01. Tutanak firma klasöründe" }));
  });
  it("üretici bu içeriği reddettiyse ya da istek okunamıyorsa yayınlanmaz", async () => {
    d.taslak = taslak(urun());
    d.yayin.mockClear();
    const g = onay({ kanitYolu: "Toplantı", kanitTarihi: "2026-12-01", kanit: "Tutanak firma klasöründe" });
    d.durum.mockResolvedValue({ tamam: true, veri: { durum: "open", red: { not: "Bölüm 3 yanlış" } } });
    expect((await yayinla({ hatalar: {} }, g)).genel).toMatch(/reddetti.*Bölüm 3 yanlış/);
    d.durum.mockResolvedValue({ tamam: false, neden: "Veritabanına ulaşılamadı" });
    expect((await yayinla({ hatalar: {} }, g)).genel).toBe("Veritabanına ulaşılamadı");
    expect(d.yayin).not.toHaveBeenCalled();
  });
});
