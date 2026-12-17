import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { farkHesapla, farkMarkdown } from "./fark";
import { denetle, type Paket } from "./paket";

const yukle = (): Paket => {
  const d = denetle(
    JSON.parse(readFileSync(join(process.cwd(), "musteriler/ornek-makine/pk-200/islenmis/paket.tr.json"), "utf8")),
  );
  if (!d.paket) throw new Error("örnek paket geçersiz");
  return d.paket;
};
const yeniRev = (p: Paket, rev = "Rev. 2.0"): Paket => ({
  ...structuredClone(p),
  kilavuz: { ...p.kilavuz, revizyon: rev },
});

describe("revizyon farkı", () => {
  it("aynı içerik: değişiklik yok, kritik yok", () => {
    const e = yukle();
    const f = farkHesapla(e, yeniRev(e));
    expect(f.parcalar).toEqual([]);
    expect(f.hataKodlari).toEqual([]);
    expect(f.kritik).toEqual([]);
    expect(f.degismeyen).toBe(e.parcalar.length);
  });

  it("eklenen, silinen, değişen bölüm ve yalnızca taşınan bölüm ayrı raporlanır", () => {
    const e = yukle();
    const y = yeniRev(e);
    y.parcalar[2].metin += " Yeni cümle.";
    y.parcalar[3].sayfaBaslangic += 10;
    y.parcalar[3].sayfaBitis += 10;
    const silinen = y.parcalar.pop()!;
    y.parcalar.push({ ...silinen, baslik: "Tamamen yeni bölüm", risk: false });
    const f = farkHesapla(e, y);
    const tur = (t: string) => f.parcalar.filter((p) => p.tur === t).map((p) => p.baslik);
    expect(tur("degisti")).toContain(y.parcalar[2].baslik);
    expect(tur("tasindi")).toContain(y.parcalar[3].baslik);
    expect(tur("eklendi")).toEqual(["Tamamen yeni bölüm"]);
    expect(tur("silindi")).toEqual([silinen.baslik]);
  });

  it("risk işaretinin kaldırılması ve riskli bölümün silinmesi KRİTİK olarak öne çıkar", () => {
    const e = yukle();
    const i = e.parcalar.findIndex((p) => p.risk);
    expect(i).toBeGreaterThanOrEqual(0);
    const y1 = yeniRev(e);
    y1.parcalar[i].risk = false;
    expect(farkHesapla(e, y1).kritik.join("\n")).toMatch(/RİSK İŞARETİ KALDIRILDI/);
    const y2 = yeniRev(e);
    y2.parcalar.splice(i, 1);
    expect(farkHesapla(e, y2).kritik.join("\n")).toMatch(/RİSKLİ BÖLÜM SİLİNDİ/);
  });

  it("risk işareti kalsa da kılavuzun uyarı cümlesi kaldırılırsa KRİTİK; başka bölüme taşınırsa değil", () => {
    const e = yukle();
    e.parcalar[0].metin += "\n\nWARNING: Disconnect power before opening the cover.";
    const y = yeniRev(e);
    y.parcalar[0].metin = y.parcalar[0].metin.replace("WARNING: Disconnect power before opening the cover.", "");
    const k = farkHesapla(e, y).kritik.join("\n");
    expect(k).toMatch(/UYARI CÜMLESİ KALDIRILDI/);
    expect(k).toContain("Disconnect power");
    const t = yeniRev(e);
    t.parcalar[0].metin = t.parcalar[0].metin.replace("WARNING: Disconnect power before opening the cover.", "");
    t.parcalar[1].metin += "\n\nWARNING: Disconnect power before opening the cover.";
    expect(farkHesapla(e, t).kritik.join("\n")).not.toMatch(/UYARI CÜMLESİ/);
  });

  it("hata kodları: eklenen, silinen, alanı değişen", () => {
    const e = yukle();
    expect(e.hataKodlari.length).toBeGreaterThan(1);
    const y = yeniRev(e);
    y.hataKodlari[0].anlam += " (güncellendi)";
    const silinen = y.hataKodlari.pop()!;
    y.hataKodlari.push({ ...silinen, kod: "E-99" });
    const f = farkHesapla(e, y);
    expect(f.hataKodlari).toContainEqual({ kod: e.hataKodlari[0].kod, tur: "degisti", alanlar: ["anlam"] });
    expect(f.hataKodlari).toContainEqual({ kod: "E-99", tur: "eklendi" });
    expect(f.hataKodlari).toContainEqual({ kod: silinen.kod, tur: "silindi" });
  });

  it("aynı revizyon numarası ve farklı ürün/dil kritik uyarı verir", () => {
    const e = yukle();
    expect(farkHesapla(e, e).kritik.join("\n")).toMatch(/Revizyon numarası aynı/);
    const y = yeniRev(e);
    y.kilavuz = { ...y.kilavuz, dil: "en" };
    y.urun = { ...y.urun, slug: "baska" };
    const k = farkHesapla(e, y).kritik.join("\n");
    expect(k).toMatch(/Ürün farklı/);
    expect(k).toMatch(/Dil farklı/);
  });

  it("markdown özeti: başlık, kritik bölüm, tablo kaçışı", () => {
    const e = yukle();
    const y = yeniRev(e);
    y.parcalar[0].baslik = "A | B";
    y.parcalar[1].risk = false;
    const md = farkMarkdown(farkHesapla(e, y));
    expect(md).toContain("# Revizyon farkı:");
    expect(md).toContain("Onaydan önce mutlaka bakın");
    expect(md).toContain("A \\| B");
    expect(farkMarkdown(farkHesapla(e, yeniRev(e)))).toContain("Kritik (emniyet) değişikliği yok.");
  });
});
