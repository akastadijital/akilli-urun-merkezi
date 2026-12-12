// Soru başına LLM jeton kaydı: cevabı değiştirmez, yalnızca sayar; istekler birbirine karışmaz.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ChatRequest } from "@/lib/contracts";
import { answerQuestion } from "./answer";
import { guncelKullanim, kullanimAlani, kullanimEkle } from "./kullanim";
import { createClaudeProvider, createGeminiProvider } from "./provider";
import { createDemoStore, createSupabaseLogger, type ChatLogEntry } from "./store";

afterEach(() => vi.unstubAllGlobals());

const req = (question: string, sessionId = "s-kullanim-01"): ChatRequest => ({
  productSlug: "pk-200",
  locale: "tr",
  sessionId,
  question,
});

function sahteClaude(usage: Record<string, number>) {
  const f = vi.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ content: [{ type: "text", text: '{"answer":"","sourceIds":[]}' }], usage }),
  }));
  vi.stubGlobal("fetch", f);
  return f;
}

describe("kullanım alanı", () => {
  it("alan dışında kullanimEkle etkisizdir (ai-test, betikler)", () => {
    kullanimEkle("claude:x", { input: 5, output: 5, cacheRead: 0, cacheWrite: 0 });
    expect(guncelKullanim()).toBeNull();
  });

  it("eşzamanlı iki istek birbirinin jetonunu saymaz; bozuk sayı 0 sayılır", async () => {
    const bekle = () => new Promise((r) => setTimeout(r, 5));
    const [a, b] = await Promise.all([
      kullanimAlani(async () => {
        kullanimEkle("claude:x", { input: 10, output: 1, cacheRead: 0, cacheWrite: 0 });
        await bekle();
        kullanimEkle("claude:x", { input: 10, output: 1, cacheRead: Number.NaN, cacheWrite: -3 });
        return guncelKullanim();
      }),
      kullanimAlani(async () => {
        await bekle();
        kullanimEkle("gemini:y", { input: 7, output: 2, cacheRead: 0, cacheWrite: 0 });
        return guncelKullanim();
      }),
    ]);
    expect(a).toEqual({ model: "claude:x", calls: 2, input: 20, output: 2, cacheRead: 0, cacheWrite: 0 });
    expect(b).toEqual({ model: "gemini:y", calls: 1, input: 7, output: 2, cacheRead: 0, cacheWrite: 0 });
  });
});

describe("answerQuestion jeton kaydı", () => {
  it("sağlayıcı çağrılarının toplamı kayda yazılır, cevap kaydı aynı kalır", async () => {
    const f = sahteClaude({ input_tokens: 400, output_tokens: 50, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 });
    const logs: ChatLogEntry[] = [];
    const cevap = await answerQuestion(req("bant sıkıştı ne yapayım"), {
      store: createDemoStore(),
      provider: createClaudeProvider("anahtar"),
      log: async (e) => void logs.push(e),
    });
    expect(cevap).not.toBeNull();
    expect(logs).toHaveLength(1);
    const cagri = f.mock.calls.length;
    expect(cagri).toBeGreaterThan(0);
    expect(logs[0].llm).toEqual({ model: "claude:claude-haiku-5-5", calls: cagri, input: 400 * cagri, output: 50 * cagri, cacheRead: 0, cacheWrite: 0 });
    expect(JSON.stringify(logs[0])).not.toContain("sıkıştı");
  });

  it("Gemini: önbellekten okunan giriş jetonu iki kez sayılmaz", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: "{}" }] } }],
          usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 40, cachedContentTokenCount: 600 },
        }),
      })),
    );
    const k = await kullanimAlani(async () => {
      await createGeminiProvider("anahtar", "m").complete({ system: "s", user: "u" });
      return guncelKullanim();
    });
    expect(k).toEqual({ model: "gemini:m", calls: 1, input: 400, output: 40, cacheRead: 600, cacheWrite: 0 });
  });

  it("sağlayıcı yoksa jeton alanı yazılmaz", async () => {
    const logs: ChatLogEntry[] = [];
    await answerQuestion(req("E-12 hatası ne demek"), { store: createDemoStore(), log: async (e) => void logs.push(e) });
    expect(logs).toHaveLength(1);
    expect(logs[0]).not.toHaveProperty("llm");
  });
});

describe("createSupabaseLogger jeton sütunları", () => {
  function sahteDb(hata?: (satir: Record<string, unknown>) => string | null) {
    const yazilan: Record<string, unknown>[] = [];
    const db = {
      from: () => ({
        insert: async (satir: Record<string, unknown>) => {
          yazilan.push(satir);
          const m = hata?.(satir);
          return { error: m ? { message: m } : null };
        },
      }),
    };
    return { db: db as never, yazilan };
  }
  const giris: ChatLogEntry = {
    productId: null,
    sessionId: "s-kullanim-02",
    locale: "tr",
    topic: "Bant",
    grounded: true,
    risk: false,
    handoff: false,
    llm: { model: "claude:claude-haiku-5-5", calls: 2, input: 900, output: 80, cacheRead: 0, cacheWrite: 0 },
  };

  it("jeton sütunları yazılır", async () => {
    const { db, yazilan } = sahteDb();
    await createSupabaseLogger(db)(giris);
    expect(yazilan).toHaveLength(1);
    expect(yazilan[0]).toMatchObject({ llm_model: "claude:claude-haiku-5-5", llm_calls: 2, input_tokens: 900, output_tokens: 80 });
  });

  it("migration'sız ortamda jeton sütunları atılır, kayıt (eksik uyarı dahil) yine yazılır", async () => {
    const { db, yazilan } = sahteDb((s) => ("input_tokens" in s ? 'column "input_tokens" of relation "chat_logs" does not exist' : null));
    await createSupabaseLogger(db)({ ...giris, missingWarning: true });
    expect(yazilan).toHaveLength(2);
    expect(yazilan[1]).not.toHaveProperty("input_tokens");
    expect(yazilan[1]).toMatchObject({ missing_warning: true, topic: "Bant" });
  });
});
