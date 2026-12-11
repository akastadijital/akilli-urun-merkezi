import { describe, expect, it } from "vitest";
import { AZAMI_SOHBET_GOVDE } from "@/lib/govde";
import { POST as chat } from "./chat/route";
import { GET as disaAktar } from "./export/route";
import { POST as track } from "./track/route";

const post = (url: string, body: unknown, raw = false) =>
  new Request(`http://localhost${url}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: raw ? (body as string) : JSON.stringify(body),
  });

const goodTrack = { event: "open", productSlug: "pk-200", locale: "en", sessionId: "abcd1234-ef" };
const goodChat = { productSlug: "pk-200", locale: "en", sessionId: "abcd1234-ef", question: "Why E-12?" };

describe("POST /api/track", () => {
  it("geçerli olayda 204 döner (Supabase yokken örnek veri modunda yazmadan)", async () => {
    expect((await track(post("/api/track", goodTrack))).status).toBe(204);
  });
  it("geçersiz olayda 400", async () => {
    expect((await track(post("/api/track", { ...goodTrack, event: "x" }))).status).toBe(400);
  });
  it("bozuk JSON'da 400", async () => {
    expect((await track(post("/api/track", "{not json", true))).status).toBe(400);
  });
  it("Content-Length'siz (chunked) büyük gövdede 413", async () => {
    const parca = new TextEncoder().encode("x".repeat(1024));
    let n = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(c) {
        if (n++ < 100) c.enqueue(parca);
        else c.close();
      },
    });
    const r = new Request("http://localhost/api/track", { method: "POST", body, duplex: "half" } as RequestInit);
    expect(r.headers.get("content-length")).toBeNull();
    expect((await track(r)).status).toBe(413);
    expect(n).toBeLessThan(10);
  });
});

describe("POST /api/chat", () => {
  it("kılavuzda olmayan soruyu uydurmadan servise aktarır, kaynak yok", async () => {
    const res = await chat(post("/api/chat", goodChat));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ sources: [], risk: false, handoff: true });
    expect(body.answer.length).toBeGreaterThan(0);
  });
  it("geçersiz istekte 400", async () => {
    expect((await chat(post("/api/chat", { ...goodChat, question: "" }))).status).toBe(400);
    expect((await chat(post("/api/chat", "nope", true))).status).toBe(400);
  });
  it("örnek kılavuzdan riskli cevap: uyarı, yetkili teknisyen, kaynak sayfa 12", async () => {
    const res = await chat(post("/api/chat", { ...goodChat, locale: "tr", sessionId: "risk-session-01", question: "basınç sensörünü nasıl değiştiririm" }));
    const body = await res.json();
    expect(body).toMatchObject({ risk: true, handoff: false });
    expect(body.sources[0]).toMatchObject({ pageStart: 12 });
    expect(body.answer).toMatch(/yetkili teknisyen/i);
  });
  it("sınırı aşan gövdede 413, ayrıştırmadan", async () => {
    const buyuk = JSON.stringify({ ...goodChat, sessionId: "big-session-001", question: "x".repeat(AZAMI_SOHBET_GOVDE) });
    const res = await chat(post("/api/chat", buyuk, true));
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: "too_large" });
  });
  it("bilinmeyen üründe 404 (Supabase yokken örnek veri modunda)", async () => {
    const res = await chat(post("/api/chat", { ...goodChat, productSlug: "yok-urun", sessionId: "nf-session-0001" }));
    expect(res.status).toBe(404);
  });
});

describe("GET /api/export hız sınırı", () => {
  const iste = (ip: string) =>
    disaAktar(new Request("http://localhost/api/export?slug=pk-200&locale=tr&format=html", { headers: { "cf-connecting-ip": ip } }));

  it("IP başına 10 dakikada 600 istek; sonra 429 + Retry-After, başka IP etkilenmez", async () => {
    for (let i = 0; i < 600; i++) expect((await iste("198.51.100.7")).status).toBe(200);
    const r = await iste("198.51.100.7");
    expect(r.status).toBe(429);
    expect(r.headers.get("retry-after")).toBe("600");
    expect((await iste("198.51.100.8")).status).toBe(200);
  });

  it("geçersiz istek sayaca girmeden 400", async () => {
    const r = await disaAktar(new Request("http://localhost/api/export?slug=../x&locale=tr", { headers: { "cf-connecting-ip": "198.51.100.7" } }));
    expect(r.status).toBe(400);
  });
});
