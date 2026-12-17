// @vitest-environment node
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ServisDugmesi } from "./ChatPanel";

describe("ServisDugmesi", () => {
  it("dokunma hedefi en az 44 px (min-h-11), metin dikeyde ortalı (A'nın denetimi 2026-12-15)", () => {
    const html = renderToStaticMarkup(createElement(ServisDugmesi, { href: "https://wa.me/905551112233", etiket: "Servise ulaşın" }));
    expect(html).toContain('href="https://wa.me/905551112233"');
    expect(html).toContain("Servise ulaşın");
    expect(html).toMatch(/class="[^"]*\bmin-h-11\b[^"]*"/);
    expect(html).toMatch(/class="[^"]*\binline-flex\b[^"]*\bitems-center\b[^"]*"/);
  });
});
