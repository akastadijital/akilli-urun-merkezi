import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { KilavuzsuzUrunler } from "./KilavuzsuzUrunler";

it("kılavuzu bizde olmayan ürün 'denetlenmedi' yazar, uygun ya da tamam denmez", () => {
  const g = { urun: { slug: "u", ad: "Pres", model: "P-1", seriAraligi: null, durum: "published" }, firma: { ad: "Firma", servisEposta: null, servisWhatsapp: null }, kilavuzlar: [], kilavuzsuz: true };
  const h = renderToStaticMarkup(createElement(KilavuzsuzUrunler, { girdiler: [g] }));
  expect(h).toMatch(/Kılavuz bizde değil, denetlenmedi \(1\)/);
  expect(h).toContain("Firma · Pres P-1");
  expect(h).not.toMatch(/tamam|uygun\b/i);
});
