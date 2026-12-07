import { describe, expect, it } from "vitest";
import { parseChatRequest, parseTrackEvent, MAX_QUESTION_LENGTH } from "./validate";

const track = { event: "open", productSlug: "pk-200", locale: "de", sessionId: "abcd1234-ef" };
const chat = { productSlug: "pk-200", locale: "tr", sessionId: "abcd1234-ef", question: "E-12 hatası ne demek?" };

describe("parseTrackEvent", () => {
  it("geçerli olayı kabul eder", () => {
    expect(parseTrackEvent(track)).toEqual(track);
  });
  it("bilinmeyen alanları atar (serbest metin geçmez)", () => {
    const out = parseTrackEvent({ ...track, name: "Ali", phone: "555", meta: { x: 1 } });
    expect(out).toEqual(track);
    expect(JSON.stringify(out)).not.toContain("Ali");
  });
  it.each([
    ["bilinmeyen olay", { ...track, event: "login" }],
    ["geçersiz dil", { ...track, locale: "fr" }],
    ["slug büyük harf/özel karakter", { ...track, productSlug: "PK 200;drop" }],
    ["kısa oturum kimliği", { ...track, sessionId: "abc" }],
    ["oturum kimliğinde boşluk", { ...track, sessionId: "abcd 1234 efgh" }],
    ["nesne değil", "open"],
    ["null", null],
  ])("reddeder: %s", (_name, input) => {
    expect(parseTrackEvent(input)).toBeNull();
  });
});

describe("parseChatRequest", () => {
  it("geçerli isteği kabul eder ve soruyu kırpar", () => {
    expect(parseChatRequest({ ...chat, question: "  merhaba  " })?.question).toBe("merhaba");
  });
  it("partContext'i (parça etiketi) taşır", () => {
    expect(parseChatRequest({ ...chat, partContext: "basinc_sensoru" })?.partContext).toBe("basinc_sensoru");
  });
  it.each([
    ["boş soru", { ...chat, question: "   " }],
    ["çok uzun soru", { ...chat, question: "a".repeat(MAX_QUESTION_LENGTH + 1) }],
    ["geçersiz parça etiketi", { ...chat, partContext: "Basınç Sensörü" }],
    ["geçersiz dil", { ...chat, locale: "xx" }],
    ["soru sayı", { ...chat, question: 5 }],
  ])("reddeder: %s", (_name, input) => {
    expect(parseChatRequest(input)).toBeNull();
  });
});
