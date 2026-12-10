// @vitest-environment node
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { eksikAnahtari, kontrolMaddeleri } from "@/modules/kurulum/akis";

vi.mock("../eylemler", () => ({ kontrolKaydet: vi.fn(), eksikUyariEkle: vi.fn(), eksikUyariOner: vi.fn() }));
const { KontrolAdimi } = await import("./KontrolAdimi");

const cumle = "Elektronik kutusunun kapağını açın.";
const icerik = {
  parcalar: [{ id: "c1", baslik: "Sigorta", sayfa: "34", risk: false, metin: `${cumle} Sigortayı değiştirin.` }],
  hataKodlari: [{ kod: "E-1", anlam: "a", sayfa: 2 }],
};
const ciz = (oneriler = {}) =>
  renderToStaticMarkup(
    createElement(KontrolAdimi, {
      firma: "f",
      urun: "u",
      guncelleme: "g",
      maddeler: kontrolMaddeleri(icerik, [], { dil: "tr", oneriler }),
      isaretli: [],
      geri: "/geri",
    }),
  );

describe("KontrolAdimi: uyarısız tehlikeli adımlar", () => {
  it("talimatı, uyarı ekleme alanını ve ana forma bağlı 'Gerek yok' kutusunu gösterir", () => {
    const html = ciz();
    expect(html).toContain("Uyarısız tehlikeli adımlar");
    expect(html).toContain(cumle);
    expect(html).toContain("Uyarıyı kılavuza ekle");
    expect(html).toContain("Yapay zekâdan uyarı önerisi al");
    const formId = /<form id="([^"]+)"/.exec(html)?.[1];
    expect(formId).toBeTruthy();
    expect(html).toMatch(new RegExp(`form="${formId}"[^>]*name="kontrol" value="${eksikAnahtari(34, cumle)}"`));
    expect(html).toContain("Gerek yok (gözden geçirildi)");
  });
  it("yapay zekâ önerisi kutuya dolar, gerekçesi görünür; gerekmez dediğinde kutu boş kalır", () => {
    const k = eksikAnahtari(34, cumle);
    const html = ciz({ [k]: { uyari: "Fişi çekin.", gerekli: true, gerekce: "elektrik" } });
    expect(html).toMatch(/<textarea[^>]*>Fişi çekin\.<\/textarea>/);
    expect(html).toContain("uyarı gerekli (elektrik)");
    expect(html).toContain("Önerileri yenile");
    const yok = ciz({ [k]: { uyari: "", gerekli: false, gerekce: "zararsız" } });
    expect(yok).toContain("uyarı gerekmez (zararsız)");
    expect(yok).toMatch(/<textarea[^>]*><\/textarea>/);
  });
});
