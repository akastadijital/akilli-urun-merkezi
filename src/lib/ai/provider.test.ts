// Sağlayıcı istek biçimi: canlı anahtar olmadan, ağı taklit ederek. Gerçek çağrıda 400 ya da kesik cevap çıkaracak
// parametreleri (Haiku/Sonnet 5.5'te varsayılan dışı temperature, dar max_tokens) burada sabitliyoruz.
import { afterEach, describe, expect, it, vi } from "vitest";
import { createClaudeProvider } from "./provider";

afterEach(() => vi.unstubAllGlobals());

function sahteAg(govde: unknown, ok = true) {
  const fetchMock = vi.fn(async () => ({ ok, status: ok ? 200 : 400, json: async () => govde }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("createClaudeProvider istek biçimi", () => {
  it("temperature/top_p/top_k göndermez, max_tokens düşünmeye yetecek kadar geniştir", async () => {
    const f = sahteAg({ content: [{ type: "text", text: '{"answer":"x","sourceIds":[]}' }] });
    await createClaudeProvider("anahtar").complete({ system: "s", user: "u" });
    const [, init] = f.mock.calls[0] as unknown as [string, { body: string; headers: Record<string, string> }];
    const govde = JSON.parse(init.body);
    expect(govde).not.toHaveProperty("temperature");
    expect(govde).not.toHaveProperty("top_p");
    expect(govde).not.toHaveProperty("top_k");
    expect(govde.max_tokens).toBeGreaterThanOrEqual(2000);
    expect(govde.model).toBe("claude-haiku-5-5");
    expect(init.headers["x-api-key"]).toBe("anahtar");
  });

  it("düşünme bloğunu atlar, metin bloklarını birleştirir", async () => {
    sahteAg({
      content: [
        { type: "thinking", thinking: "" },
        { type: "text", text: '{"answer":"a",' },
        { type: "text", text: '"sourceIds":["c1"]}' },
      ],
    });
    expect(await createClaudeProvider("k").complete({ system: "s", user: "u" })).toBe('{"answer":"a","sourceIds":["c1"]}');
  });

  it("yalnızca düşünme bloğu gelirse boş cevap hatası verir (çağıran kılavuz alıntısına düşer)", async () => {
    sahteAg({ content: [{ type: "thinking", thinking: "" }] });
    await expect(createClaudeProvider("k").complete({ system: "s", user: "u" })).rejects.toThrow("boş cevap");
  });

  it("HTTP hatasında anahtarı içermeyen hata fırlatır", async () => {
    sahteAg({}, false);
    await expect(createClaudeProvider("cok-gizli").complete({ system: "s", user: "u" })).rejects.toThrow(/^Anthropic API 400$/);
  });
});
