import { describe, expect, it } from "vitest";
import type { Paket } from "@/lib/manual/paket";
import { paketUyumu } from "./paket-uyum";
import type { KurulumVeri, UrunTaslagi } from "./taslak";

const paket = (o: { firma?: string; urun?: string; dil?: "tr" | "en" | "de"; revizyon?: string } = {}): Paket => ({
  surum: 1,
  firma: { slug: o.firma ?? "ornek-makine", ad: "Örnek Makine" },
  urun: { slug: o.urun ?? "pk-200", ad: "Paketleme", model: "PK-200" },
  kilavuz: { dil: o.dil ?? "tr", revizyon: o.revizyon ?? "Rev. 3", yayinTarihi: "2026-11-01", pdfUrl: "https://x/k.pdf" },
  parcalar: [],
  hataKodlari: [],
});
const firma: KurulumVeri["firma"] = { slug: "ornek-makine", ad: "Örnek Makine" };
const urun: UrunTaslagi = {
  slug: "pk-200",
  ad: "Paketleme",
  model: "PK-200",
  adim: 4,
  kilitli: false,
  kilavuz: { dil: "tr", revizyon: "Rev. 3", tarih: "2026-11-01", pdf: "https://y/k.pdf" },
};

describe("paketUyumu", () => {
  it("hepsi aynıysa boş", () => {
    expect(paketUyumu(paket(), firma, urun)).toEqual([]);
  });
  it("firma adresi farklı", () => {
    expect(paketUyumu(paket({ firma: "baska" }), firma, urun)).toEqual([
      "Firma adresi farklı: pakette baska, sihirbazda ornek-makine",
    ]);
  });
  it("ürün adresi, dil ve revizyon ayrı satırlar", () => {
    expect(paketUyumu(paket({ urun: "pk-300", dil: "en", revizyon: "Rev. 4" }), firma, urun)).toEqual([
      "Ürün adresi farklı: pakette pk-300, sihirbazda pk-200",
      "Kılavuz dili farklı: pakette en, sihirbazda tr",
      "Revizyon farklı: pakette Rev. 4, sihirbazda Rev. 3",
    ]);
  });
  it("firma adı, ürün adı, model, seri aralığı ve yayın tarihi de karşılaştırılır", () => {
    const p = paket();
    const farkli: Paket = {
      ...p,
      firma: { ...p.firma, ad: "Başka Firma" },
      urun: { ...p.urun, ad: "Dolum", model: "PK-300", seriAraligi: "2026-0001…" },
      kilavuz: { ...p.kilavuz, yayinTarihi: "2026-12-01" },
    };
    expect(paketUyumu(farkli, firma, urun)).toEqual([
      "Firma adı farklı: pakette Başka Firma, sihirbazda Örnek Makine",
      "Ürün adı farklı: pakette Dolum, sihirbazda Paketleme",
      "Model farklı: pakette PK-300, sihirbazda PK-200",
      "Seri aralığı farklı: pakette 2026-0001…, sihirbazda (yok)",
      "Yayın tarihi farklı: pakette 2026-12-01, sihirbazda 2026-11-01",
    ]);
  });
  it("seri aralığı ikisinde de aynıysa uyumlu", () => {
    const p = paket();
    expect(paketUyumu({ ...p, urun: { ...p.urun, seriAraligi: "A-1" } }, firma, { ...urun, seri: "A-1" })).toEqual([]);
  });
  it("3. adım eksikse söyler", () => {
    expect(paketUyumu(paket(), firma, { ...urun, kilavuz: undefined })).toEqual([
      "Kılavuz bilgisi yok: önce 3. adımı tamamlayın.",
    ]);
  });
});
