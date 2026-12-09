// @vitest-environment node
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { kaliteDegerlendir } from "@/lib/manual/kalite";
import { KaliteKutusu } from "./KaliteKutusu";

const ciz = (g: Parameters<typeof kaliteDegerlendir>[0]) => renderToStaticMarkup(createElement(KaliteKutusu, { kalite: kaliteDegerlendir(g) }));
const parca = (b: number, e: number, risk = false) => ({ baslik: `B${b}`, sayfaBaslangic: b, sayfaBitis: e, metin: "Filtreyi temizleyin ve yerine takın, kapağı kapatın.", parcaEtiketi: null, risk });

describe("KaliteKutusu", () => {
  it("puanı, derecesini ve bulguları gösterir; bilgi amaçlı olduğunu söyler", () => {
    const html = ciz({ parcalar: [parca(1, 2, true), parca(8, 9)], hataKodlari: [] });
    expect(html).toContain('data-testid="kalite-kutusu"');
    expect(html).toMatch(/\d+\/100/);
    expect(html).toContain("sayfa 3-7 hiçbir bölümde yok");
    expect(html).toContain("engellemez");
  });
  it("bulgu yoksa 'Bulgu yok'", () => {
    const html = ciz({
      parcalar: [{ ...parca(1, 2, true), parcaEtiketi: "motor" }, parca(3, 4)],
      hataKodlari: [{ kod: "E-1", anlam: "a", cozumAdimlari: "Bandı durdurun, temizleyin.", sayfa: 2 }],
    });
    expect(html).toContain("Bulgu yok");
  });
  it("metni kaçışlar (bölüm başlığı HTML olarak çizilmez)", () => {
    const html = ciz({ parcalar: [{ ...parca(1, 1, true), baslik: "<img src=x onerror=alert(1)>", metin: "kısa" }], hataKodlari: [] });
    expect(html).not.toContain("<img src=x");
  });
});
