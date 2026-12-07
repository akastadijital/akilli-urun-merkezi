import { describe, expect, it } from "vitest";
import {
  csvAlan,
  demoAdresi,
  denetleDemo,
  gonderimMesaji,
  gunEkle,
  suresiDolanlar,
  takipSatiri,
  TAKIP_BASLIK,
  tarihMs,
} from "./tanim";

const gecerli = () => ({
  surum: 1,
  firma: { slug: "ornek-makine", ad: "Örnek Makine A.Ş.", web: "https://ornek.com" },
  model: "pk-200",
  makine: "PK-200 paketleme makinesi",
  secimGerekcesi: "Katalogdaki en çok seçenekli model.",
  diller: ["tr", "de"],
  kaynaklar: [{ url: "https://ornek.com/katalog.pdf", aciklama: "Ürün kataloğu 2026" }],
  olusturma: "2026-12-07",
  silinme: "2027-01-06",
  yetkili: "Ayşe Hanım",
});

describe("denetleDemo", () => {
  it("geçerli tanımı kabul eder", () => {
    const d = denetleDemo(gecerli());
    expect(d.hatalar).toEqual([]);
    expect(d.tanim?.model).toBe("pk-200");
  });

  it("30 günden uzun ömrü ve geçersiz tarihi reddeder", () => {
    expect(denetleDemo({ ...gecerli(), silinme: "2027-01-07" }).hatalar.join(" ")).toMatch(/en fazla 30 gün.*2027-01-06/);
    expect(denetleDemo({ ...gecerli(), silinme: "2026-12-07" }).hatalar.join(" ")).toMatch(/sonra olmalı/);
    expect(denetleDemo({ ...gecerli(), olusturma: "2026-02-30" }).hatalar.join(" ")).toMatch(/olusturma/);
  });

  it("https olmayan veya eksik kaynağı reddeder (yalnızca herkese açık kaynak)", () => {
    expect(denetleDemo({ ...gecerli(), kaynaklar: [] }).tanim).toBeNull();
    expect(denetleDemo({ ...gecerli(), kaynaklar: [{ url: "file:///c:/gizli.pdf", aciklama: "x" }] }).tanim).toBeNull();
    expect(denetleDemo({ ...gecerli(), firma: { slug: "x", ad: "X", web: "http://x.com" } }).tanim).toBeNull();
  });

  it("slug, dil ve yetkili kurallarını uygular", () => {
    expect(denetleDemo({ ...gecerli(), model: "PK 200" }).tanim).toBeNull();
    expect(denetleDemo({ ...gecerli(), diller: ["fr"] }).tanim).toBeNull();
    expect(denetleDemo({ ...gecerli(), diller: ["tr", "tr"] }).tanim).toBeNull();
    expect(denetleDemo({ ...gecerli(), yetkili: "ayse@firma.com" }).hatalar.join(" ")).toMatch(/e-posta\/telefon/);
    expect(denetleDemo({ ...gecerli(), yetkili: "0532 123 45 67" }).tanim).toBeNull();
    expect(denetleDemo({ ...gecerli(), yetkili: "Mehmet Bey (Satış 2)" }).tanim).not.toBeNull();
    expect(denetleDemo({ ...gecerli(), yetkili: "05321234567" }).tanim).toBeNull();
    const bos = denetleDemo({ ...gecerli(), yetkili: null });
    expect(bos.tanim).not.toBeNull();
    expect(bos.uyarilar.join(" ")).toMatch(/yetkili boş/);
  });

  it("JSON nesnesi olmayanı reddeder", () => {
    expect(denetleDemo([]).hatalar).toHaveLength(1);
  });
});

describe("yardımcılar", () => {
  it("tarih: gün ekler, taşan tarihi reddeder", () => {
    expect(gunEkle("2026-12-07", 30)).toBe("2027-01-06");
    expect(tarihMs("2026-13-01")).toBeNull();
  });

  it("demoAdresi: https zorunlu, yerel http kabul, yol sabit", () => {
    const t = { firma: { slug: "ornek-makine" }, model: "pk-200" } as Parameters<typeof demoAdresi>[1];
    expect(demoAdresi("https://site.com/herhangi?x=1", t)).toBe("https://site.com/demo/ornek-makine/pk-200");
    expect(demoAdresi("http://localhost:3000", t)).toBe("http://localhost:3000/demo/ornek-makine/pk-200");
    expect(() => demoAdresi("http://site.com", t)).toThrow(/https/);
    expect(() => demoAdresi("site", t)).toThrow();
  });

  it("gönderim mesajı: en fazla 4 cümle, adı ve linki içerir, randevu istemez", () => {
    const t = gecerli();
    const m = gonderimMesaji(t, "https://site.com/demo/ornek-makine/pk-200");
    expect(m.startsWith("Merhaba Ayşe Hanım,")).toBe(true);
    expect(m).toContain("PK-200 paketleme makinesi");
    expect(m).toContain("https://site.com/demo/ornek-makine/pk-200");
    expect(m).not.toMatch(/randevu|toplantı|görüşme/i);
    const cumleler = m.replace(/https?:\/\/\S+/g, "LINK").split(/[.!?](\s|$)/).filter((s) => s.trim().length > 1);
    expect(cumleler.length).toBeLessThanOrEqual(4);
    expect(gonderimMesaji({ ...t, yetkili: null }, "https://x").startsWith("Merhaba, ")).toBe(true);
  });

  it("takip satırı başlıkla aynı sütun sayısında; virgül ve formül etkisiz", () => {
    const satir = takipSatiri({ ...gecerli(), firma: { slug: "a", ad: "A, B Ltd.", web: "https://a.com" } }, "https://x/demo/a/b", "pucrix");
    expect(satir).toBe('2026-12-07,"A, B Ltd.",Ayşe Hanım,whatsapp,demo_hazir,https://x/demo/a/b,satış bloğunda gönder,pucrix');
    expect(TAKIP_BASLIK.split(",")).toHaveLength(8);
    expect(csvAlan('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvAlan("satır\nsonu")).toBe("satır sonu");
  });

  it("süresi dolanları bulur (silinme günü dahil)", () => {
    const l = [{ silinme: "2027-01-06" }, { silinme: "2027-01-07" }];
    expect(suresiDolanlar(l, "2027-01-06")).toEqual([{ silinme: "2027-01-06" }]);
    expect(suresiDolanlar(l, "2027-01-05")).toEqual([]);
  });
});
