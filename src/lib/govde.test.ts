import { describe, expect, it } from "vitest";
import { AZAMI_SOHBET_GOVDE, sinirliGovdeOku } from "./govde";
import { MAX_HISTORY, MAX_QUESTION_LENGTH, MAX_TURN_LENGTH, parseChatRequest } from "./validate";

/** Content-Length bildirmeyen (chunked) istek; okunan parça sayısını ve iptali kaydeder. */
function akisIstegi(parcalar: Uint8Array[]) {
  const kayit = { okunan: 0, iptal: false };
  const body = new ReadableStream<Uint8Array>({
    pull(c) {
      if (kayit.okunan < parcalar.length) c.enqueue(parcalar[kayit.okunan++]);
      else c.close();
    },
    cancel() {
      kayit.iptal = true;
    },
  }, { highWaterMark: 0 });
  const request = new Request("http://localhost/x", { method: "POST", body, duplex: "half" } as RequestInit);
  return { request, kayit };
}

describe("sinirliGovdeOku", () => {
  it("sınır içindeki gövdeyi UTF-8 metin olarak döndürür", async () => {
    const r = new Request("http://localhost/x", { method: "POST", body: '{"q":"şçğ"}' });
    expect(await sinirliGovdeOku(r, 100)).toEqual({ tur: "tamam", metin: '{"q":"şçğ"}' });
  });

  it("sınır bayt sayar, karakter değil", async () => {
    // "ş" UTF-8'de 2 bayt: 6 karakter = 12 bayt.
    const r = new Request("http://localhost/x", { method: "POST", body: "şşşşşş" });
    expect((await sinirliGovdeOku(r, 11)).tur).toBe("buyuk");
  });

  it("Content-Length sınırı aşıyorsa gövdeye bakmadan reddeder", async () => {
    // Bildirilen uzunluk yalan (gövde küçük) olsa da başlık yeter: okunmadan 413.
    const r = new Request("http://localhost/x", { method: "POST", body: "{}", headers: { "content-length": "1000" } });
    expect(await sinirliGovdeOku(r, 100)).toEqual({ tur: "buyuk" });
    expect(r.bodyUsed).toBe(false);
  });

  it("Content-Length yokken akışı sınırda keser, gerisini okumaz", async () => {
    const { request, kayit } = akisIstegi(Array.from({ length: 50 }, () => new Uint8Array(1024)));
    expect(await sinirliGovdeOku(request, 4096)).toEqual({ tur: "buyuk" });
    expect(kayit.okunan).toBeLessThan(10);
    expect(kayit.iptal).toBe(true);
  });

  it("geçersiz UTF-8'de hata", async () => {
    const { request } = akisIstegi([new Uint8Array([0x7b, 0xff, 0xfe, 0x7d])]);
    expect(await sinirliGovdeOku(request, 100)).toEqual({ tur: "hata" });
  });

  it("gövdesiz istekte boş metin", async () => {
    expect(await sinirliGovdeOku(new Request("http://localhost/x", { method: "POST" }), 100)).toEqual({ tur: "tamam", metin: "" });
  });
});

describe("AZAMI_SOHBET_GOVDE", () => {
  it("en büyük geçerli sohbet isteği, her karakteri \\uXXXX kaçışlı yazılsa da sığar", () => {
    const istek = {
      productSlug: "pk-200",
      locale: "tr",
      sessionId: "abcd1234-ef",
      question: "ğ".repeat(MAX_QUESTION_LENGTH),
      history: Array.from({ length: MAX_HISTORY }, (_, i) => ({ role: i % 2 ? "assistant" : "user", text: "ş".repeat(MAX_TURN_LENGTH) })),
    };
    const kacisli = JSON.stringify(istek).replace(/[^\x00-\x7f]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
    expect(parseChatRequest(JSON.parse(kacisli))).not.toBeNull();
    expect(new TextEncoder().encode(kacisli).byteLength).toBeLessThan(AZAMI_SOHBET_GOVDE);
  });
});
