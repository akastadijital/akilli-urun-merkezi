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
    expect(html).toContain("Sorun sürüyor");
    expect(html).not.toContain(chatStrings.tr.checkRiskReminder);
  });

  it("riskli cevapta düğmelerin üstünde uyarı hatırlatması", () => {
    const html = renderToStaticMarkup(
      createElement(KontrolKarti, { checks: CHECKS, t: chatStrings.tr, onTukendi: () => {}, servis: null, risk: true }),
    );
    expect(html).toContain(chatStrings.tr.checkRiskReminder);
    expect(html.indexOf(chatStrings.tr.checkRiskReminder)).toBeLessThan(html.indexOf("Düzeldi"));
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
    expect(denenenOzeti(CHECKS, chatStrings.tr)).toBe(
      "kullanıcı kılavuzdaki 3 kontrolün hepsini denediğini bildirdi (sayfa 12, 40, 41); sorun sürüyor",
    );
    expect(denenenOzeti(CHECKS, chatStrings.en)).toBe(
      "user reports trying all 3 checks from the manual (pages 12, 40, 41); problem continues",
    );
    expect(denenenOzeti(CHECKS, chatStrings.de)).toBe(
      "Nutzer meldet, alle 3 Prüfschritte aus der Betriebsanleitung durchgeführt zu haben (Seiten 12, 40, 41); Problem besteht weiterhin",
    );
  });

  it("tek sayfa tekil, sayfasız özet parantezsiz", () => {
    const tek = { intro: "", items: [{ text: "a", sources: [kaynak(7)] }, { text: "b", sources: [kaynak(7)] }] };
    expect(denenenOzeti(tek, chatStrings.en)).toBe("user reports trying all 2 checks from the manual (page 7); problem continues");
    expect(denenenOzeti(tek, chatStrings.de)).toContain("(Seite 7)");
    const sayfasiz = { intro: "", items: [{ text: "a", sources: [] }, { text: "b", sources: [] }] };
    expect(denenenOzeti(sayfasiz, chatStrings.tr)).toBe("kullanıcı kılavuzdaki 2 kontrolün hepsini denediğini bildirdi; sorun sürüyor");
  });

  it("birden çok sayfaya yayılan kaynak: kartta aralık, özette aralığın bütün sayfaları", () => {
    const aralikli = {
      intro: "",
      items: [
        { text: "a", sources: [{ chunkId: "k59", pageStart: 59, pageEnd: 60, sectionTitle: "Hata kodları" }] },
        { text: "b", sources: [kaynak(12)] },
      ],
    };
    const html = renderToStaticMarkup(createElement(KontrolKarti, { checks: aralikli, t: chatStrings.en, onTukendi: () => {}, servis: null }));
    expect(html).toContain("Source: pages 59–60");
    expect(denenenOzeti(aralikli, chatStrings.en)).toBe("user reports trying all 2 checks from the manual (pages 12, 59, 60); problem continues");
  });
});

describe("kaynak satırı metinleri (sayfa aralığı)", () => {
  it("tr/en/de: tek sayfa ve aralık", () => {
    expect(chatStrings.tr.source(59, 60)).toBe("Kaynak: sayfa 59–60");
    expect(chatStrings.tr.source(59)).toBe("Kaynak: sayfa 59");
    expect(chatStrings.en.source(59, 60)).toBe("Source: pages 59–60");
    expect(chatStrings.en.source(59)).toBe("Source: page 59");
    expect(chatStrings.de.source(59, 60)).toBe("Quelle: Seiten 59–60");
    expect(chatStrings.de.source(59)).toBe("Quelle: Seite 59");
    expect(chatStrings.tr.choicePage(59, 60)).toBe("s. 59–60");
    expect(chatStrings.en.choicePage(59, 60)).toBe("pp. 59–60");
    expect(chatStrings.en.choicePage(59)).toBe("p. 59");
    expect(chatStrings.de.choicePage(59, 60)).toBe("S. 59–60");
    // Bozuk aralık (son sayfa ilk sayfadan büyük değil) tek sayfa yazılır.
    expect(chatStrings.en.source(59, 59)).toBe("Source: page 59");
  });
});
