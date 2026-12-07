// Sahip: A. LLM sağlayıcı arayüzü. Sağlayıcı kararı (Claude/Gemini) docs/kararlar.md'de açık;
// kod sağlayıcıdan bağımsızdır, yeni sağlayıcı = bu arayüzü uygulayan bir fonksiyon.

export interface LlmProvider {
  name: string;
  /** Sistem + kullanıcı metni ver, ham metin cevabı al. Hata fırlatabilir. */
  complete(input: { system: string; user: string }): Promise<string>;
}

/** Anthropic Messages API (ham fetch; ek bağımlılık yok). Canlı anahtarla henüz denenmedi. */
export function createClaudeProvider(apiKey: string, model = "claude-haiku-5-5"): LlmProvider {
  return {
    name: `claude:${model}`,
    async complete({ system, user }) {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model,
          max_tokens: 700,
          temperature: 0,
          system,
          messages: [{ role: "user", content: user }],
        }),
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) throw new Error(`Anthropic API ${res.status}`);
      const data = (await res.json()) as { content?: { type: string; text?: string }[] };
      const text = data.content?.find((b) => b.type === "text")?.text;
      if (!text) throw new Error("Anthropic API boş cevap");
      return text;
    },
  };
}

/** Ortam değişkenlerinden sağlayıcı seç; yoksa null (cevap doğrudan kılavuz alıntısı olur). */
export function pickProvider(env: Record<string, string | undefined> = process.env): LlmProvider | null {
  if (env.ANTHROPIC_API_KEY) return createClaudeProvider(env.ANTHROPIC_API_KEY, env.ANTHROPIC_MODEL || undefined);
  return null;
}
