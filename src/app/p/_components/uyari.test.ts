import { describe, expect, it } from "vitest";
import { cevapGovdesi, uyariMetni } from "./uyari";

const U =
  "⚠ GÜVENLİK UYARISI: Bu konu risk içerir: sıcak yüzey. Yetkili teknisyen olmadan uygulamayın.";

describe("sohbet uyarı şeridi", () => {
  it("riskli cevapta uyarı şeride gider, gövdeden çıkar", () => {
    const a = {
      answer: `${U}\n\nNozulu soğumaya bırakın.`,
      risk: true,
      warning: U,
    };
    expect(uyariMetni(a)).toBe(U);
    expect(cevapGovdesi(a)).toBe("Nozulu soğumaya bırakın.");
  });

  it("warning alanı olmayan (eski) sunucu: ilk paragraf uyarıdır", () => {
    const a = { answer: `${U}\n\nNozulu soğumaya bırakın.`, risk: true };
    expect(uyariMetni(a)).toBe(U);
    expect(cevapGovdesi(a)).toBe("Nozulu soğumaya bırakın.");
  });

  it("uyarı başta değilse metin kaybolmaz", () => {
    const a = { answer: "Önce bu.\n\nSonra şu.", risk: true, warning: U };
    expect(uyariMetni(a)).toBe(U);
    expect(cevapGovdesi(a)).toBe("Önce bu.\n\nSonra şu.");
  });

  it("riskli değilse şerit yok, metin aynen", () => {
    const a = { answer: "Kayışı gerin.\n\nSonra deneyin.", risk: false };
    expect(uyariMetni(a)).toBe("");
    expect(cevapGovdesi(a)).toBe("Kayışı gerin.\n\nSonra deneyin.");
  });
});
