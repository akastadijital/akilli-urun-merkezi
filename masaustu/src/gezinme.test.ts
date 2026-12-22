import { describe, expect, it } from "vitest";
import { PANELE_DON_EKLE, PANELE_DON_ID, PANELE_DON_KALDIR, panelDisiSayfa, pdfYolu, yerelAdres } from "./gezinme";

const adres = "http://127.0.0.1:4321";

describe("gezinme", () => {
  it("panel penceresi yalnızca yerel sunucuyu yükler; dış site, başka port ve önek benzeri adres dışarıda açılır", () => {
    expect(yerelAdres(adres, adres)).toBe(true);
    expect(yerelAdres(`${adres}/admin/firmalar`, adres)).toBe(true);
    expect(yerelAdres(`${adres}/api/export?slug=x&format=pdf`, adres)).toBe(true);
    expect(yerelAdres("https://uretici.example/k.pdf", adres)).toBe(false);
    expect(yerelAdres("http://127.0.0.1:43210/p/x", adres)).toBe(false);
    expect(yerelAdres("http://127.0.0.1:4321.evil.example/", adres)).toBe(false);
    expect(yerelAdres("bozuk", adres)).toBe(false);
  });
  it("ürün, firma ve demo sayfaları panel dışıdır", () => {
    expect(panelDisiSayfa(`${adres}/p/pk-200`, adres)).toBe(true);
    expect(panelDisiSayfa(`${adres}/c/ornek-makine?x=1`, adres)).toBe(true);
    expect(panelDisiSayfa(`${adres}/demo/ornek-makine/pk-200`, adres)).toBe(true);
  });
  it("panel sayfaları, başka adresler ve bozuk adresler düğme almaz", () => {
    expect(panelDisiSayfa(`${adres}/admin`, adres)).toBe(false);
    expect(panelDisiSayfa(`${adres}/admin/firmalar/ornek-makine`, adres)).toBe(false);
    expect(panelDisiSayfa("https://example.com/p/pk-200", adres)).toBe(false);
    expect(panelDisiSayfa("http://127.0.0.1:9999/p/pk-200", adres)).toBe(false);
    expect(panelDisiSayfa("bozuk", adres)).toBe(false);
    // "/administrator" gibi bir yol panel sayılmaz
    expect(panelDisiSayfa(`${adres}/administrator`, adres)).toBe(true);
  });
  it("PDF'e yalnızca panelin çeviri baskı sayfası dökülür", () => {
    expect(pdfYolu("/admin/firmalar/ornek-makine/ceviri/pk-200/baski?kaynak=tr&dil=ar")).toBe(true);
    for (const y of [
      "/admin/veri",
      "//kotu.test/admin/firmalar/a/ceviri/b/baski?kaynak=tr&dil=fr",
      "https://kotu.test/admin/firmalar/a/ceviri/b/baski?kaynak=tr&dil=fr",
      "/admin/firmalar/../ceviri/b/baski?kaynak=tr&dil=fr",
      "/admin/firmalar/a/ceviri/b/baski?kaynak=tr&dil=fr&x=1",
      "/admin/firmalar/a/ceviri/b/baski",
      5,
      null,
    ]) expect(pdfYolu(y), String(y)).toBe(false);
  });
  it("betikler geçerli JS ve aynı kimliği kullanır", () => {
    expect(() => new Function(PANELE_DON_EKLE)).not.toThrow();
    expect(() => new Function(PANELE_DON_KALDIR)).not.toThrow();
    expect(PANELE_DON_EKLE).toContain(PANELE_DON_ID);
    expect(PANELE_DON_KALDIR).toContain(PANELE_DON_ID);
  });
  it("düğme bir kez eklenir ve geri yoksa Firmalar'a gider", () => {
    const eklenen: { id: string; tiklat?: () => void }[] = [];
    let gidilen = "";
    const belge = {
      getElementById: (id: string) => eklenen.find((e) => e.id === id) ?? null,
      createElement: () => {
        const e = { id: "", type: "", textContent: "", title: "", style: { cssText: "" }, tiklat: undefined as undefined | (() => void),
          addEventListener: (_: string, f: () => void) => { e.tiklat = f; } };
        return e;
      },
      body: { appendChild: (e: { id: string }) => eklenen.push(e) },
    };
    const calistir = new Function("document", "history", "location", PANELE_DON_EKLE);
    const tarihce = { length: 1, back: () => { throw new Error("geri yok"); } };
    const konum = { assign: (u: string) => { gidilen = u; } };
    calistir(belge, tarihce, konum);
    calistir(belge, tarihce, konum);
    expect(eklenen).toHaveLength(1);
    eklenen[0].tiklat?.();
    expect(gidilen).toBe("/admin/firmalar");
  });
});
