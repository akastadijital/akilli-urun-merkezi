import { describe, expect, it } from "vitest";
import { chatStrings, type ChatStrings } from "./chat-strings";
import { ekChatStrings } from "./chat-strings-ek";
import { hedefBoyut } from "./foto-kucult";
import { okumadanSoru } from "./FotoSor";
import { gecmisKur } from "./gecmis";
import { servisYollari } from "./ServisKarti";

const t = chatStrings.tr;

describe("fotoğraf", () => {
  it("uzun kenar 1568 px'e iner, küçük fotoğraf büyütülmez", () => {
    expect(hedefBoyut(4032, 3024)).toEqual({ en: 1568, boy: 1176 });
    expect(hedefBoyut(3024, 4032)).toEqual({ en: 1176, boy: 1568 });
    expect(hedefBoyut(640, 480)).toEqual({ en: 640, boy: 480 });
  });
  it("onaylanan okuma tek soruya dönüşür; yazılan metin ardına eklenir", () => {
    expect(okumadanSoru({ yeterli: true, kodlar: ["E-12"], ekran: "BANT SIKIŞTI", gorulen: "Kırmızı lamba yanıyor." }, t, " bant durdu ")).toBe(
      "Ekranda şu kod yazıyor: E-12. Ekranda şu yazı var: “BANT SIKIŞTI”. Kırmızı lamba yanıyor. bant durdu",
    );
    expect(okumadanSoru({ yeterli: true, kodlar: ["E-12"], ekran: "E-12", gorulen: "" }, t)).toBe("Ekranda şu kod yazıyor: E-12.");
  });
  it("yalnızca parça tanındıysa soru yoktur; hasar gözlemi ve yazılan metin soru olur", () => {
    const o = { yeterli: true, kodlar: [], ekran: "", gorulen: "", parca: { tag: "basinc_sensoru", ad: "Basınç sensörü", no: null } };
    expect(okumadanSoru(o, t)).toBe("");
    expect(okumadanSoru(o, t, "nasıl sökerim")).toBe("nasıl sökerim");
    expect(okumadanSoru({ ...o, gorulen: "Kablosu kopuk." }, t)).toBe("Kablosu kopuk.");
  });
});

describe("servis yolları", () => {
  const metin = "Servis talebi\nMakine: PK-200 & bant";
  it("firmanın numarası ve e-postası; özet eski hazır metnin yerine geçer", () => {
    const y = servisYollari({ metin, konu: "Servis talebi: PK-200", serviceHref: "https://wa.me/905000000000?text=Merhaba", serviceEmail: "servis@example.com" });
    expect(new URL(y.whatsapp!).pathname).toBe("/905000000000");
    expect(new URL(y.whatsapp!).searchParams.get("text")).toBe(metin);
    expect(y.eposta).toBe(`mailto:servis@example.com?subject=Servis%20talebi%3A%20PK-200&body=${encodeURIComponent("Servis talebi\r\nMakine: PK-200 & bant")}`);
  });
  it("demo'da numara yoktur: kişi seçme ekranı; gerçek üründe kanal yoksa düğme çıkmaz", () => {
    expect(servisYollari({ metin, konu: "k", demo: true }).whatsapp).toMatch(/^https:\/\/wa\.me\/\?text=/);
    expect(servisYollari({ metin, konu: "k" })).toEqual({ whatsapp: null, eposta: null });
    expect(servisYollari({ metin, konu: "k", serviceHref: "https://kotu.example/1" }).whatsapp).toBeNull();
  });
});

it("çevrilmiş cevabın kılavuz dilindeki özgün metni geçmişe gider", () => {
  const answer = { answer: "Zatrzymaj taśmę.", risk: false, original: { lang: "tr" as const, text: "Bandı durdurun." } };
  expect(gecmisKur([{ role: "user", text: "E-12" }, { role: "assistant", text: answer.answer, answer }])[1].text).toBe("Bandı durdurun.");
});

describe("arayüz metinleri dokuz dilde eksiksiz", () => {
  const hepsi: [string, ChatStrings][] = [...Object.entries(chatStrings), ...Object.entries(ekChatStrings)];
  it.each(hepsi)("%s", (_dil, s) => {
    expect(Object.keys(s).sort()).toEqual(Object.keys(chatStrings.tr).sort());
    expect(s.sendingLong).toHaveLength(2);
    expect(s.partQuestions).toHaveLength(3);
    expect(s.source(12, 13)).toContain("12–13");
    expect(s.pageChip(12)).toContain("12");
    expect(s.photoCode("E-12")).toContain("E-12");
    expect(s.photoPart("Pompa", "P-100")).toMatch(/Pompa.*P-100/);
    expect(s.photoPart("Pompa", null)).toMatch(/Pompa\u2069?$/);
    expect(s.checkLabel(1, 3)).toMatch(/1.*3/);
    expect(s.checksTriedSummary(3, [4, 5])).toMatch(/3.*4.*5/);
  });
});
