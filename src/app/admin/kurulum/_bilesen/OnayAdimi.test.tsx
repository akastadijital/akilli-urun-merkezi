// @vitest-environment node
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { IstekOzeti } from "@/modules/onay/deposu";

vi.mock("../eylemler", () => ({ yayinla: async () => ({ hatalar: {} }), onayBaglantisiOlustur: async () => ({ hatalar: {} }) }));
import { OnayAdimi } from "./OnayAdimi";

const ciz = (istek: IstekOzeti | null) =>
  renderToStaticMarkup(createElement(OnayAdimi, { firma: "f", urun: "u", guncelleme: "x", ortam: "TEST", kunye: "TR · r1", geri: "/", istek, siteVar: true }));
const RED = { zaman: "2026-12-30T10:00:00Z", ad: "Ali", unvan: "Müdür", not: "Bölüm 3 yanlış", revizyon: "r1" };

it("reddedilen içerikte onay formu kapalıdır, nedeni ve üreticinin notu yazar; bağlantı bölümü durur", () => {
  for (const i of [{ durum: "rejected", red: RED }, { durum: "open", red: RED }, { durum: "rejected", not: "Bölüm 3 yanlış" }] as IstekOzeti[]) {
    const h = ciz(i);
    expect(h).toContain("Onay buradan kaydedilemez");
    expect(h).toContain("Bölüm 3 yanlış");
    expect(h).not.toContain('name="unvan"');
    expect(h).toContain("Üretici onay bağlantısı");
  }
});
it("istek yoksa ya da içerik redden sonra düzeltildiyse form açıktır", () => {
  for (const i of [null, { durum: "yok", red: null }, { durum: "rejected", red: null }] as (IstekOzeti | null)[]) expect(ciz(i)).toContain('name="unvan"');
});
