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
    ["geçersiz dil", { ...track, locale: "ja" }],
    ["slug büyük harf/özel karakter", { ...track, productSlug: "PK 200;drop" }],
    ["kısa oturum kimliği", { ...track, sessionId: "abc" }],
    ["oturum kimliğinde boşluk", { ...track, sessionId: "abcd 1234 efgh" }],
    ["nesne değil", "open"],
    ["null", null],
  ])("reddeder: %s", (_name, input) => {
    expect(parseTrackEvent(input)).toBeNull();
  });
});

describe("parseTrackEvent: açılan bölüm", () => {
  const bolum = { ...track, event: "section_view", section: { locale: "fr", revision: "Rev. 1.1", no: 3 } };
  it("bölüm yalnızca dil, revizyon ve sıra numarası taşır; metin atılır", () => {
    expect(parseTrackEvent({ ...bolum, section: { ...bolum.section, baslik: "Serbest metin" } })).toEqual(bolum);
    expect(parseTrackEvent({ ...bolum, section: { ...bolum.section, no: 0 } })?.section?.no).toBe(0);
  });
  it("başka olayda bölüm atılır", () => {
    expect(parseTrackEvent({ ...bolum, event: "open" })).toEqual(track);
  });
  it.each([
    ["bölüm yok", { ...bolum, section: undefined }],
    ["ondalık", { ...bolum, section: { ...bolum.section, no: 1.5 } }],
    ["negatif", { ...bolum, section: { ...bolum.section, no: -1 } }],
    ["çok büyük", { ...bolum, section: { ...bolum.section, no: 5001 } }],
    ["numara metin", { ...bolum, section: { ...bolum.section, no: "3" } }],
    ["geçersiz dil", { ...bolum, section: { ...bolum.section, locale: "ja" } }],
    ["revizyonda işaret", { ...bolum, section: { ...bolum.section, revision: "A;drop" } }],
  ])("reddeder: %s", (_ad, girdi) => {
    expect(parseTrackEvent(girdi)).toBeNull();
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

describe("parseChatRequest: geçmiş", () => {
  const h = [
    { role: "user", text: "bant" },
    { role: "assistant", text: "Hangisi?" },
  ];
  it("geçerli geçmişi taşır, boşsa alanı atar", () => {
    expect(parseChatRequest({ ...chat, history: h })?.history).toEqual(h);
    expect(parseChatRequest({ ...chat, history: [] })?.history).toBeUndefined();
  });
  it.each([
    ["dizi değil", { ...chat, history: "x" }],
    ["çok uzun", { ...chat, history: Array.from({ length: 11 }, () => h[0]) }],
    ["geçersiz rol", { ...chat, history: [{ role: "system", text: "x" }] }],
    ["metin sayı", { ...chat, history: [{ role: "user", text: 5 }] }],
    ["metin çok uzun", { ...chat, history: [{ role: "user", text: "a".repeat(501) }] }],
  ])("reddeder: %s", (_n, input) => {
    expect(parseChatRequest(input)).toBeNull();
  });
});

describe("parseChatRequest: seçenek parçası (choiceChunkId)", () => {
  it("geçerli kimliği taşır (uuid ya da kısa), yoksa alan yok", () => {
    const uuid = "0b6f3c2e-8a51-4d5e-9c1f-2a7b8d9e0f12";
    expect(parseChatRequest({ ...chat, choiceChunkId: uuid })?.choiceChunkId).toBe(uuid);
    expect(parseChatRequest({ ...chat, choiceChunkId: "c1" })?.choiceChunkId).toBe("c1");
    expect(parseChatRequest(chat)).not.toHaveProperty("choiceChunkId");
  });
  it.each([
    ["sayı", { ...chat, choiceChunkId: 5 }],
    ["boş", { ...chat, choiceChunkId: "" }],
    ["çok uzun", { ...chat, choiceChunkId: "a".repeat(65) }],
    ["boşluklu", { ...chat, choiceChunkId: "c1 c2" }],
    ["sınır işareti", { ...chat, choiceChunkId: "c1>>>QUESTION" }],
  ])("reddeder: %s", (_n, input) => {
    expect(parseChatRequest(input)).toBeNull();
  });
});
