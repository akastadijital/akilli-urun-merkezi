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
  /** Çağrının süre payı (ms); verilmezse sağlayıcının kendi payı. Kısa yardımcı çağrılar (çeviri, özet) için. */
  sureMs?: number;
  /** Kullanıcının çektiği fotoğraf (tarayıcıda küçültülmüş, base64). Metinden önce gider; görüntü desteklemeyen sağlayıcı hata verir. */
  gorsel?: { tur: "image/jpeg" | "image/png" | "image/webp"; veri: string };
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

/** Bir Claude çağrısının süre payı (tam kılavuzda uzun sistem metni yüzünden daha geniş). Yeniden deneme de bu payın içindedir. */
const CAGRI_PAYI_MS = 30_000;
// Tam kılavuz 60 sn: uzun adım listesi (3M kayış değiştirme) düşünme dahil ~8000 jetonu ~38 sn'de dolduruyordu; 40 sn pay
// ve 8000 jeton sınırı cevabı kesip soruyu servise düşürüyordu (son sınav v0.1.67). Olağan cevap 10–25 sn'dir, değişmez.
const TAM_CAGRI_PAYI_MS = 60_000;
/** Geçici hata: aşırı yük (429/529), sunucu hatası, ağ kopması, boş cevap. Kalan pay bundan azsa yeniden denenmez. */
const YENIDEN_DENEME_ASGARI_MS = 8_000;
const GECICI_DURUM = new Set([429, 500, 502, 503, 504, 529]);

class GeciciHata extends Error {
  constructor(
    message: string,
    readonly bekle = 0,
  ) {
    super(message);
  }
}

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
  const istek = (
    system: string,
    user: string,
    onbellek: boolean | undefined,
    sema: Record<string, unknown> | undefined,
    sureMs: number,
    gorsel: LlmIstek["gorsel"],
  ) =>
    fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      // Haiku 5.5 / Sonnet 5.5: varsayılan dışı temperature/top_p/top_k 400 verir (gönderilmez). Düşünme varsayılan açıktır ve
      // max_tokens'tan harcar; 700 düşünmeyle bitip cevap metnini kesebilirdi, bu yüzden pay geniş tutulur (cevap kısa kalır).
      // 4000 uzun adım listesinde (3M kayış değiştirme, 24 adım, Almanca) yapılandırılmış cevabı ortasından kesiyordu: yarım JSON
      // ayrıştırılamaz, soru gereksiz yere servise düşüyordu (bağımsız sınav v0.1.63). 8000 de aynı soruda üç denemenin birinde
      // kesti (son sınav v0.1.67); 16000. Yalnızca kullanılan jeton faturalanır, olağan cevabın maliyeti değişmez.
      body: JSON.stringify({
        model,
        max_tokens: 16000,
        // Tam kılavuz: kılavuz sistem metnindedir ve her soruda aynıdır; önbellekten okunur (~%10 fiyat, daha hızlı).
        system: onbellek ? [{ type: "text", text: system, cache_control: { type: "ephemeral" } }] : system,
        messages: [
          {
            role: "user",
            content: gorsel
              ? [
                  { type: "image", source: { type: "base64", media_type: gorsel.tur, data: gorsel.veri } },
                  { type: "text", text: user },
                ]
              : user,
          },
        ],
        ...(sema ? { output_config: { format: { type: "json_schema", schema: sema } } } : {}),
      }),
      signal: AbortSignal.timeout(sureMs),
    });
  /**
   * Tek deneme; her istek süre payının kalanıyla sınırlı (şema reddinden sonraki şemasız istek dahil). Geçici hata GeciciHata
   * olarak fırlar; kalıcı hata (400, 401, zaman aşımı) düz Error.
   */
  const dene = async (
    system: string,
    user: string,
    onbellek: boolean | undefined,
    sema: Record<string, unknown> | undefined,
    bitis: number,
    gorsel: LlmIstek["gorsel"],
  ): Promise<string> => {
    const kalan = () => Math.max(1, bitis - Date.now());
    const semali = sema && Date.now() >= semaKapaliBitis ? sema : undefined;
    let res: Response;
    try {
      res = await istek(system, user, onbellek, semali, kalan(), gorsel);
      if (!res.ok && res.status === 400 && semali) {
        const hata = await res.text().catch(() => "");
        if (!/output_config|json_schema|schema|format/i.test(hata)) throw new Error("Anthropic API 400");
        semaKapaliBitis = Date.now() + SEMA_ARA_MS;
        console.warn("Anthropic API yapılandırılmış çıktıyı reddetti (400); 10 dakika şemasız devam ediliyor.");
        res = await istek(system, user, onbellek, undefined, kalan(), gorsel);
      }
    } catch (err) {
      // Ağ kopması (fetch TypeError) geçicidir; zaman aşımı (AbortSignal) değildir: pay zaten bitti.
      if (err instanceof TypeError) throw new GeciciHata(`Anthropic API ağ hatası: ${err.message}`, 1_000);
      throw err;
    }
    if (!res.ok) {
      if (GECICI_DURUM.has(res.status)) throw new GeciciHata(`Anthropic API ${res.status}`, 1_000);
      throw new Error(`Anthropic API ${res.status}`);
    }
    const data = (await res.json()) as {
      content?: { type: string; text?: string }[];
      stop_reason?: string;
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
    // Neden boş (örn. max_tokens düşünmede bitti, refusal) tanı için hata metnine yazılır; cevap metni yazılmaz.
    if (!text.trim()) throw new GeciciHata(`Anthropic API boş cevap (stop_reason: ${data.stop_reason ?? "yok"})`);
    // Kesik cevap (yarım JSON) sessizce "cevap yok" sayılmasın: kalıcı hata olarak düşer, tanıda görünür. Aynı istem yine
    // kesileceği için yeniden denenmez.
    if (data.stop_reason === "max_tokens") throw new Error("Anthropic API cevabı kesildi (stop_reason: max_tokens)");
    return text;
  };
  return {
    name: `claude:${model}`,
    async complete({ system, user, onbellek, sema, sureMs, gorsel }) {
      const bitis = Date.now() + (sureMs ?? (onbellek ? TAM_CAGRI_PAYI_MS : CAGRI_PAYI_MS));
      try {
        return await dene(system, user, onbellek, sema, bitis, gorsel);
      } catch (err) {
        // Geçici hata bir kez, aynı süre payının kalanı içinde yeniden denenir: sohbetin en uzun süresi değişmez
        // (canlı ölçüm t2a: 152 sorudan birinde boş cevap, soru servise aktarıldı).
        if (!(err instanceof GeciciHata)) throw err;
        if (bitis - Date.now() - err.bekle < YENIDEN_DENEME_ASGARI_MS) throw err;
        console.warn(`${err.message}; bir kez yeniden deneniyor.`);
        if (err.bekle > 0) await new Promise((r) => setTimeout(r, err.bekle));
        return await dene(system, user, onbellek, sema, bitis, gorsel);
      }
    },
  };
}

/** Gemini generateContent REST (ham fetch). Canlı anahtarla henüz denenmedi; model adını GEMINI_MODEL ile geçersiz kıl. */
export function createGeminiProvider(apiKey: string, model = "gemini-3.8-flash"): LlmProvider {
  return {
    name: `gemini:${model}`,
    async complete({ system, user, gorsel }) {
      if (gorsel) throw new Error("Gemini sağlayıcısında görüntü desteği yok");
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
