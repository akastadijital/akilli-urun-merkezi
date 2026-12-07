import { describe, expect, it } from "vitest";
import { POST as chat } from "./chat/route";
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
});

describe("POST /api/chat (iskelet)", () => {
  it("uydurmaz: her soruyu servise aktarır, kaynak yok", async () => {
    const res = await chat(post("/api/chat", goodChat));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ answer: "", sources: [], risk: false, handoff: true });
  });
  it("geçersiz istekte 400", async () => {
    expect((await chat(post("/api/chat", { ...goodChat, question: "" }))).status).toBe(400);
    expect((await chat(post("/api/chat", "nope", true))).status).toBe(400);
  });
});
