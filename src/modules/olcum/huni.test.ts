import { describe, expect, it } from "vitest";
import { gunlukDoldur, huniHesapla, istanbulBugun, sayiyaCevir } from "./huni";

const satir = (id: string, acilis: number, a3d: number, at: number, ekstra: Record<string, number> = {}) =>
  sayiyaCevir({ product_id: id, acilis, acilis_3d: a3d, acilis_3d_teklif: at, goruntu_3d: a3d, teklif: at, ...ekstra });

describe("huniHesapla", () => {
  const urunler = [
    { id: "u1", slug: "pk-200", name: "Paketleme Makinesi", model: "PK-200" },
    { id: "u2", slug: "dk-10", name: "Dolum Makinesi", model: "DK-10" },
  ];

  it("ürün adlarını ekler, oranları hesaplar, açılışa göre sıralar", () => {
    const { satirlar } = huniHesapla([satir("u2", 4, 1, 0), satir("u1", 10, 4, 1)], urunler);
    expect(satirlar.map((s) => s.slug)).toEqual(["pk-200", "dk-10"]);
    expect(satirlar[0]).toMatchObject({ ad: "Paketleme Makinesi (PK-200)", oran3d: 40, oranTeklif: 25 });
    expect(satirlar[1]).toMatchObject({ oran3d: 25, oranTeklif: 0 });
  });

  it("payda sıfırsa oran null (0 değil); adı bilinmeyen ürün kimliğiyle görünür", () => {
    const { satirlar } = huniHesapla([satir("u9", 0, 0, 0, { teklif: 2 })], urunler);
    expect(satirlar[0]).toMatchObject({ slug: "u9", oran3d: null, oranTeklif: null, teklif: 2 });
  });

  it("toplam tüm ürünlerin toplamıdır ve oranı toplamdan hesaplanır", () => {
    const { toplam } = huniHesapla([satir("u1", 10, 4, 1), satir("u2", 10, 0, 0)], urunler);
    expect(toplam).toMatchObject({ acilis: 20, acilis_3d: 4, acilis_3d_teklif: 1, oran3d: 20, oranTeklif: 25 });
  });

  it("bigint metinlerini sayıya çevirir", () => {
    expect(sayiyaCevir({ product_id: "u1", acilis: "12", soru: null }).acilis).toBe(12);
  });
});

describe("gunlukDoldur", () => {
  it("aralığın her gününü eskiden yeniye verir, boş günler 0, yalnızca açılış sayılır", () => {
    const g = gunlukDoldur(
      [
        { gun: "2026-12-06", event: "open", oturum: 3 },
        { gun: "2026-12-06", event: "view_3d", oturum: 9 },
        { gun: "2026-12-08", event: "open", oturum: 1 },
      ],
      "2026-12-08",
      3,
    );
    expect(g).toEqual([
      { gun: "2026-12-06", acilis: 3 },
      { gun: "2026-12-07", acilis: 0 },
      { gun: "2026-12-08", acilis: 1 },
    ]);
  });
});

describe("istanbulBugun", () => {
  it("UTC gece 22:30 İstanbul'da ertesi gündür", () => {
    expect(istanbulBugun(new Date("2026-12-07T22:30:00Z"))).toBe("2026-12-08");
  });
});
