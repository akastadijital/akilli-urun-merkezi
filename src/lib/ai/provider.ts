// Sahip: A. LLM sağlayıcı arayüzü. Sağlayıcı kararı (Claude/Gemini) docs/kararlar.md'de açık;
// kod sağlayıcıdan bağımsızdır, yeni sağlayıcı = bu arayüzü uygulayan bir fonksiyon.

import { gunlukLimitOku, withBudget } from "./butce";
import { kullanimEkle } from "./kullanim";

export interface LlmIstek {
  system: string;
  user: string;
  /** Sistem metni uzun ve istekler arasında aynıysa (tam kılavuz) sağlayıcı önbelleğe alır (Claude prompt caching). */
  onbellek?: boolean;
  /**
   * JSON şeması (yapılandırılmış çıktı): sağlayıcı destekliyorsa cevap bu şemaya uyan JSON olur, bozuk/eksik JSON yüzünden
   * cevap kaybolmaz. Desteklemeyen sağlayıcı yok sayar; ayrıştırıcılar yine hoşgörülüdür (şemasız cevap da okunur).
   */
  sema?: Record<string, unknown>;
}

export interface LlmProvider {
  name: string;
  /** Sistem + kullanıcı metni ver, ham metin cevabı al. Hata fırlatabilir. */
  complete(input: LlmIstek): Promise<string>;
}

/** Bir çağrının jeton kullanımı (maliyet ölçümü için; ai-test toplar). */
export interface LlmKullanim {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

/** Yapılandırılmış çıktı reddedilince şemasız geçen süre; sonra yeniden denenir. */
export const SEMA_ARA_MS = 10 * 60_000;

/** Anthropic Messages API (ham fetch; ek bağımlılık yok). Canlı anahtarla henüz denenmedi. */
export function createClaudeProvider(
  apiKey: string,
  model = "claude-haiku-5-5",
  onKullanim?: (k: LlmKullanim) => void,
): LlmProvider {
  // Yapılandırılmış çıktı (output_config.format) reddedilirse (400 ve hata metni şemadan söz ediyor: model/hesap desteklemiyor)
  // şemasız yeniden denenir ve SEMA_ARA süresince bu sağlayıcı örneğinde gönderilmez: özellik yokken her soru iki çağrı
  // harcamasın. Süre dolunca yeniden denenir: geçici bir red şemayı süreç boyunca kapatmasın (güvenlik incelemesi 2026-12-14,
  // Ü2; şemasız cevap da aynı denetimden geçer, yalnızca biçim hatası artar). Başka nedenli 400 (örn. istek fazla uzun) şemayı
  // kapatmaz.
  let semaKapaliBitis = 0;
  const istek = (system: string, user: string, onbellek: boolean | undefined, sema: Record<string, unknown> | undefined) =>
    fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      // Haiku 5.5 / Sonnet 5.5: varsayılan dışı temperature/top_p/top_k 400 verir (gönderilmez). Düşünme varsayılan açıktır ve
      // max_tokens'tan harcar; 700 düşünmeyle bitip cevap metnini kesebilirdi, bu yüzden pay geniş tutulur (cevap kısa kalır).
      body: JSON.stringify({
        model,
        max_tokens: 4000,
        // Tam kılavuz: kılavuz sistem metnindedir ve her soruda aynıdır; önbellekten okunur (~%10 fiyat, daha hızlı).
        system: onbellek ? [{ type: "text", text: system, cache_control: { type: "ephemeral" } }] : system,
        messages: [{ role: "user", content: user }],
        ...(sema ? { output_config: { format: { type: "json_schema", schema: sema } } } : {}),
      }),
      signal: AbortSignal.timeout(onbellek ? 90_000 : 30_000),
    });
  return {
    name: `claude:${model}`,
    async complete({ system, user, onbellek, sema }) {
      const semali = sema && Date.now() >= semaKapaliBitis ? sema : undefined;
      let res = await istek(system, user, onbellek, semali);
      if (!res.ok && res.status === 400 && semali) {
        const hata = await res.text().catch(() => "");
        if (!/output_config|json_schema|schema|format/i.test(hata)) throw new Error("Anthropic API 400");
        semaKapaliBitis = Date.now() + SEMA_ARA_MS;
        console.warn("Anthropic API yapılandırılmış çıktıyı reddetti (400); 10 dakika şemasız devam ediliyor.");
        res = await istek(system, user, onbellek, undefined);
      }
      if (!res.ok) throw new Error(`Anthropic API ${res.status}`);
      const data = (await res.json()) as {
        content?: { type: string; text?: string }[];
        usage?: {
          input_tokens?: number;
          output_tokens?: number;
          cache_read_input_tokens?: number;
          cache_creation_input_tokens?: number;
        };
      };
      const kullanim = {
        input: data.usage?.input_tokens ?? 0,
        output: data.usage?.output_tokens ?? 0,
        cacheRead: data.usage?.cache_read_input_tokens ?? 0,
        cacheWrite: data.usage?.cache_creation_input_tokens ?? 0,
      };
      onKullanim?.(kullanim);
      // Üretimde soru başına kayıt (chat_logs); istek alanı dışında etkisiz.
      kullanimEkle(`claude:${model}`, kullanim);
      // Düşünme blokları (boş olabilir) atlanır; tüm metin blokları birleşir.
      const text = (data.content ?? [])
        .filter((b) => b.type === "text")
        .map((b) => b.text ?? "")
        .join("");
      if (!text.trim()) throw new Error("Anthropic API boş cevap");
      return text;
    },
  };
}

/** Gemini generateContent REST (ham fetch). Canlı anahtarla henüz denenmedi; model adını GEMINI_MODEL ile geçersiz kıl. */
export function createGeminiProvider(apiKey: string, model = "gemini-3.8-flash"): LlmProvider {
  return {
    name: `gemini:${model}`,
    async complete({ system, user }) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: "user", parts: [{ text: user }] }],
            generationConfig: { temperature: 0, maxOutputTokens: 700, responseMimeType: "application/json" },
          }),
          signal: AbortSignal.timeout(20_000),
        },
      );
      if (!res.ok) throw new Error(`Gemini API ${res.status}`);
      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
        usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; cachedContentTokenCount?: number };
      };
      // promptTokenCount önbellekten okunanı da içerir; giriş = önbelleksiz kısım (Claude'daki input_tokens ile aynı anlam).
      kullanimEkle(`gemini:${model}`, {
        input: Math.max(0, (data.usageMetadata?.promptTokenCount ?? 0) - (data.usageMetadata?.cachedContentTokenCount ?? 0)),
        output: data.usageMetadata?.candidatesTokenCount ?? 0,
        cacheRead: data.usageMetadata?.cachedContentTokenCount ?? 0,
        cacheWrite: 0,
      });
      const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("");
      if (!text) throw new Error("Gemini API boş cevap");
      return text;
    },
  };
}

/**
 * Ortam değişkenlerinden sağlayıcı seç; yoksa null (cevap doğrudan kılavuz alıntısı olur).
 * LLM_PROVIDER=claude|gemini açıkça seçer; verilmezse ANTHROPIC_API_KEY, sonra GEMINI_API_KEY.
 */
export function pickProvider(env: Record<string, string | undefined> = process.env): LlmProvider | null {
  const claude = () =>
    env.ANTHROPIC_API_KEY ? createClaudeProvider(env.ANTHROPIC_API_KEY, env.ANTHROPIC_MODEL || undefined) : null;
  const gemini = () =>
    env.GEMINI_API_KEY ? createGeminiProvider(env.GEMINI_API_KEY, env.GEMINI_MODEL || undefined) : null;
  const secilen =
    env.LLM_PROVIDER === "gemini" ? gemini() : env.LLM_PROVIDER === "claude" ? claude() : (claude() ?? gemini());
  return secilen ? korunmus(secilen, env) : null;
}

// Sunucuda her istek pickProvider çağırır; günlük sayaç ve önbellek istekler arasında kalıcı olmalı (örnek başına).
let korunmusSaglayici: { anahtar: string; saglayici: LlmProvider } | null = null;
function korunmus(p: LlmProvider, env: Record<string, string | undefined>): LlmProvider {
  const limit = gunlukLimitOku(env);
  const anahtar = `${p.name}|${limit}|${env.ANTHROPIC_API_KEY ?? ""}|${env.GEMINI_API_KEY ?? ""}`;
  if (korunmusSaglayici?.anahtar !== anahtar) korunmusSaglayici = { anahtar, saglayici: withBudget(p, { gunlukLimit: limit }) };
  return korunmusSaglayici.saglayici;
}
