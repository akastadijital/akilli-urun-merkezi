// @vitest-environment node
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { chatStrings } from "./chat-strings";
import { denenenOzeti, KontrolKarti } from "./KontrolKarti";

const kaynak = (pageStart: number) => ({ chunkId: `k${pageStart}`, pageStart, sectionTitle: "Sorun giderme" });
const CHECKS = {
  intro: "Makineyi kapatıp sırayla kontrol edin:",
  items: [
    { text: "İğneyi kontrol edin.", sources: [kaynak(41)] },
    { text: "İplik yolunu kontrol edin.", sources: [kaynak(40), kaynak(41)] },
    { text: "Masurayı kontrol edin.", sources: [kaynak(12)] },
  ],
};

describe("KontrolKarti", () => {
  it("ilk çizimde yalnızca giriş ve 1. kontrol görünür, sayfasıyla; iki düğme var", () => {
    const html = renderToStaticMarkup(createElement(KontrolKarti, { checks: CHECKS, t: chatStrings.tr, onTukendi: () => {}, servis: null }));
    expect(html).toContain("Makineyi kapatıp sırayla kontrol edin:");
    expect(html).toContain("Kontrol 1/3");
    expect(html).toContain("İğneyi kontrol edin.");
    expect(html).toContain("Kaynak: sayfa 41");
    expect(html).not.toContain("İplik yolunu");
    expect(html).not.toContain("Masurayı");
    expect(html).toContain("Düzeldi");
    expect(html).toContain("Hâlâ devam ediyor");
  });

  it("metni kaçışlar (kontrol metni HTML olarak çizilmez)", () => {
    const html = renderToStaticMarkup(
      createElement(KontrolKarti, {
        checks: { intro: "<b>x</b>", items: [{ text: "<img src=x onerror=alert(1)>", sources: [kaynak(1)] }, CHECKS.items[1]] },
        t: chatStrings.tr,
        onTukendi: () => {},
        servis: null,
      }),
    );
    expect(html).not.toContain("<img src=x");
    expect(html).not.toContain("<b>x</b>");
  });
});

describe("denenenOzeti (servis mesajı)", () => {
  it("kontrol sayısını ve kılavuz sayfalarını sıralı, tekrarsız verir; kişisel veri yok", () => {
    expect(denenenOzeti(CHECKS, chatStrings.tr)).toBe("kılavuzdaki 3 kontrol denendi (sayfa 12, 40, 41), sorun sürüyor");
    expect(denenenOzeti(CHECKS, chatStrings.en)).toBe("tried all 3 checks in the manual (page 12, 40, 41), problem continues");
    expect(denenenOzeti(CHECKS, chatStrings.de)).toBe(
      "alle 3 Prüfungen aus der Betriebsanleitung durchgeführt (Seite 12, 40, 41), Problem besteht weiterhin",
    );
  });
});
