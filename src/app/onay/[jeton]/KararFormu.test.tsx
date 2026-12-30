// @vitest-environment node
// Onay formu: gönderim React 19 <form action> ile yapılırsa her gönderimden sonra denetimsiz alanlar sıfırlanır;
// doğrulama hatasında üreticinin yazdığı ad, unvan ve not silinir. Tarayıcıda doğrulandı (Chromium, gerçek bileşen);
// burada yapı korunur: formda action özniteliği yok, hata alanları girişe bağlı, girişler 16px (iOS yakınlaştırmaz).
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./eylemler", () => ({ kararGonder: async () => ({}) }));
import { KararFormu } from "./KararFormu";

describe("onay formu", () => {
  const html = renderToStaticMarkup(createElement(KararFormu, { jeton: "a".repeat(43), ortamTest: false }));

  it("<form action> ile gönderilmez (React hata dönünce yazılanları silerdi)", () => {
    const form = html.match(/<form[^>]*>/)?.[0] ?? "";
    expect(form).not.toBe("");
    expect(form).not.toMatch(/\saction=/);
  });

  it("karar önceden seçili değil: üretici seçmeden gönderemez", () => {
    expect(html).not.toMatch(/<input[^>]*type="radio"[^>]*checked/);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Önce kararınızı seçin/);
  });

  it("odaklanılacak alanların id'leri var; girişler 16px", () => {
    for (const id of ["ad", "unvan", "not"]) expect(html).toContain(`id="${id}"`);
    expect(html).not.toContain("text-[15px] text-[#1a2430]");
    expect(html.match(/<input id="ad"[^>]*>/)?.[0]).toContain("text-base");
  });
});
