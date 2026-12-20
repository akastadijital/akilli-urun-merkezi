// Sağlayıcı istek biçimi: canlı anahtar olmadan, ağı taklit ederek. Gerçek çağrıda 400 ya da kesik cevap çıkaracak
// parametreleri (Haiku/Sonnet 5.5'te varsayılan dışı temperature, dar max_tokens) burada sabitliyoruz.
import { afterEach, describe, expect, it, vi } from "vitest";
import { createClaudeProvider, SEMA_ARA_MS } from "./provider";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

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
    expect(govde.max_tokens).toBeGreaterThanOrEqual(16000);
    expect(govde.model).toBe("claude-haiku-5-5");
    expect(init.headers["x-api-key"]).toBe("anahtar");
  });

  it("onbellek: sistem metni önbellek işaretli blok olur, jeton kullanımı bildirilir; yoksa düz metin", async () => {
    const f = sahteAg({
      content: [{ type: "text", text: "{}" }],
      usage: { input_tokens: 5, output_tokens: 7, cache_read_input_tokens: 900, cache_creation_input_tokens: 0 },
    });
    const kullanimlar: unknown[] = [];
    const p = createClaudeProvider("k", undefined, (k) => kullanimlar.push(k));
    await p.complete({ system: "kılavuz", user: "u", onbellek: true });
    await p.complete({ system: "kısa", user: "u" });
    const govde = (i: number) => JSON.parse((f.mock.calls[i] as unknown as [string, { body: string }])[1].body);
    expect(govde(0).system).toEqual([{ type: "text", text: "kılavuz", cache_control: { type: "ephemeral" } }]);
    expect(govde(1).system).toBe("kısa");
    expect(kullanimlar[0]).toEqual({ input: 5, output: 7, cacheRead: 900, cacheWrite: 0 });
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

  it("sema: yapılandırılmış çıktı output_config.format ile istenir; şemasız çağrıda alan yok", async () => {
    const f = sahteAg({ content: [{ type: "text", text: "{}" }] });
    const p = createClaudeProvider("k");
    const sema = { type: "object", properties: { a: { type: "string" } }, required: ["a"], additionalProperties: false };
    await p.complete({ system: "s", user: "u", sema });
    await p.complete({ system: "s", user: "u" });
    const govde = (i: number) => JSON.parse((f.mock.calls[i] as unknown as [string, { body: string }])[1].body);
    expect(govde(0).output_config).toEqual({ format: { type: "json_schema", schema: sema } });
    expect(govde(1)).not.toHaveProperty("output_config");
  });

  it("sema reddedilirse (400) şemasız yeniden dener; 10 dakika göndermez, sonra yeniden dener", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-14T10:00:00Z"));
    let n = 0;
    const f = vi.fn(async (_u: string, init: { body: string }) => {
      n++;
      const semali = "output_config" in JSON.parse(init.body);
      return semali
        ? {
            ok: false,
            status: 400,
            json: async () => ({}),
            text: async () => '{"type":"error","error":{"message":"output_config.format.schema: not supported"}}',
          }
        : { ok: true, status: 200, json: async () => ({ content: [{ type: "text", text: '{"ok":1}' }] }) };
    });
    vi.stubGlobal("fetch", f);
    const p = createClaudeProvider("k");
    const sema = { type: "object" };
    expect(await p.complete({ system: "s", user: "u", sema })).toBe('{"ok":1}');
    expect(n).toBe(2);
    expect(await p.complete({ system: "s", user: "u2", sema })).toBe('{"ok":1}');
    expect(n).toBe(3);
    const semaliMi = (i: number) => "output_config" in JSON.parse((f.mock.calls[i] as unknown as [string, { body: string }])[1].body);
    expect(semaliMi(2)).toBe(false);
    // Süre dolmadan yine şemasız; dolunca şema yeniden denenir (geçici red süreç boyunca kapatmaz).
    vi.setSystemTime(new Date(Date.now() + SEMA_ARA_MS - 1000));
    await p.complete({ system: "s", user: "u3", sema });
    expect(semaliMi(3)).toBe(false);
    vi.setSystemTime(new Date(Date.now() + 2000));
    await p.complete({ system: "s", user: "u4", sema });
    expect(semaliMi(4)).toBe(true);
  });

  it("şemayla ilgisiz 400 şemayı kapatmaz: hata fırlatır, sonraki istek yine şemalı", async () => {
    const f = vi.fn(async () => ({
      ok: false,
      status: 400,
      json: async () => ({}),
      text: async () => '{"type":"error","error":{"message":"prompt is too long"}}',
    }));
    vi.stubGlobal("fetch", f);
    const p = createClaudeProvider("k");
    const sema = { type: "object" };
    await expect(p.complete({ system: "s", user: "u", sema })).rejects.toThrow(/^Anthropic API 400$/);
    await expect(p.complete({ system: "s", user: "u", sema })).rejects.toThrow(/^Anthropic API 400$/);
    expect(f).toHaveBeenCalledTimes(2);
    expect("output_config" in JSON.parse((f.mock.calls[1] as unknown as [string, { body: string }])[1].body)).toBe(true);
  });

  it("HTTP hatasında anahtarı içermeyen hata fırlatır; kalıcı hata (400) yeniden denenmez", async () => {
    const f = sahteAg({}, false);
    await expect(createClaudeProvider("cok-gizli").complete({ system: "s", user: "u" })).rejects.toThrow(/^Anthropic API 400$/);
    expect(f).toHaveBeenCalledTimes(1);
  });
});

describe("createClaudeProvider geçici hatada tek yeniden deneme (aynı süre payında)", () => {
  const cevap = (govde: unknown, status = 200) => ({ ok: status === 200, status, json: async () => govde, text: async () => "" });
  const metin = { content: [{ type: "text", text: '{"parts":[]}' }] };

  it("aşırı yük (529) sonrası bir kez daha dener ve cevabı döndürür", async () => {
    const f = vi.fn().mockResolvedValueOnce(cevap({}, 529)).mockResolvedValueOnce(cevap(metin));
    vi.stubGlobal("fetch", f);
    expect(await createClaudeProvider("k").complete({ system: "s", user: "u" })).toBe('{"parts":[]}');
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("boş cevapta bekleme olmadan bir kez daha dener; ikisi de boşsa stop_reason hata metnindedir", async () => {
    const bos = { content: [{ type: "thinking", thinking: "" }], stop_reason: "max_tokens" };
    const f = vi.fn().mockResolvedValueOnce(cevap(bos)).mockResolvedValueOnce(cevap(metin));
    vi.stubGlobal("fetch", f);
    expect(await createClaudeProvider("k").complete({ system: "s", user: "u" })).toBe('{"parts":[]}');
    expect(f).toHaveBeenCalledTimes(2);

    const g = vi.fn(async () => cevap(bos));
    vi.stubGlobal("fetch", g);
    await expect(createClaudeProvider("k").complete({ system: "s", user: "u" })).rejects.toThrow(
      "Anthropic API boş cevap (stop_reason: max_tokens)",
    );
    expect(g).toHaveBeenCalledTimes(2);
  });

  it("max_tokens'ta kesilen metin cevap sayılmaz, yeniden denenmez", async () => {
    const kesik = { content: [{ type: "text", text: '{"mode":"answer","parts":[{"text":"1. Schritt' }], stop_reason: "max_tokens" };
    const f = vi.fn(async () => cevap(kesik));
    vi.stubGlobal("fetch", f);
    await expect(createClaudeProvider("k").complete({ system: "s", user: "u" })).rejects.toThrow("cevabı kesildi");
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("ağ kopması (fetch TypeError) geçicidir, zaman aşımı değildir", async () => {
    const f = vi.fn().mockRejectedValueOnce(new TypeError("fetch failed")).mockResolvedValueOnce(cevap(metin));
    vi.stubGlobal("fetch", f);
    expect(await createClaudeProvider("k").complete({ system: "s", user: "u" })).toBe('{"parts":[]}');
    expect(f).toHaveBeenCalledTimes(2);

    const zaman = vi.fn(async () => {
      throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
    });
    vi.stubGlobal("fetch", zaman);
    await expect(createClaudeProvider("k").complete({ system: "s", user: "u" })).rejects.toThrow(/timeout/);
    expect(zaman).toHaveBeenCalledTimes(1);
  });

  it("süre payının çoğu harcandıysa yeniden denemez (sohbetin en uzun süresi değişmez); ikinci deneme kalan payla sınırlı", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-15T10:00:00Z"));
    const gec = vi.fn(async () => {
      vi.setSystemTime(Date.now() + 25_000);
      return cevap({}, 529);
    });
    vi.stubGlobal("fetch", gec);
    await expect(createClaudeProvider("k").complete({ system: "s", user: "u" })).rejects.toThrow(/^Anthropic API 529$/);
    expect(gec).toHaveBeenCalledTimes(1);

    const sureler: number[] = [];
    const timeout = vi.spyOn(AbortSignal, "timeout").mockImplementation((ms: number) => {
      sureler.push(ms);
      return new AbortController().signal;
    });
    const bos = { content: [{ type: "thinking", thinking: "" }], stop_reason: "max_tokens" };
    const yavas = vi
      .fn()
      .mockImplementationOnce(async () => {
        vi.setSystemTime(Date.now() + 10_000);
        return cevap(bos);
      })
      .mockResolvedValueOnce(cevap(metin));
    vi.stubGlobal("fetch", yavas);
    expect(await createClaudeProvider("k").complete({ system: "s", user: "u" })).toBe('{"parts":[]}');
    expect(sureler).toEqual([30_000, 20_000]);
    timeout.mockRestore();
  });
});
