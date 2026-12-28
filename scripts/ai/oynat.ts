// Kayıtlı canlı cevabı (ai-test --ham) LLM'e yeniden sormadan bugünkü kodla üretir: para harcamaz.
import { readFileSync } from "node:fs";
import type { ChatAnswer } from "../../src/lib/contracts";
import { answerQuestion, type AnswerDeps } from "../../src/lib/ai/answer";
import type { LlmProvider } from "../../src/lib/ai/provider";
import { cevapDili } from "../../src/lib/ai/soru-dili";
import type { ChunkRecord, ChunkStore } from "../../src/lib/ai/store";
import { denetle } from "../../src/lib/manual/paket";
import type { Locale } from "../../src/lib/types";

export interface Kayit {
  paket: string;
  soru: string;
  dil: Locale;
  gecmis?: { role: "user" | "assistant"; text: string }[];
  kosu: number;
  beklenenRisk: boolean;
  risk: boolean;
  warning: string | null;
  handoff: boolean;
  tani: string[];
  /** Canlıda gösterilen cevap (2026-12-28 öncesi kayıtlarda yok). */
  cevap?: ChatAnswer;
}

export const kayitOku = (dosya: string): Kayit[] =>
  readFileSync(dosya, "utf8")
    .split("\n")
    .filter((x) => x.trim())
    .map((x) => JSON.parse(x));

const paketler = new Map<string, ReturnType<typeof denetle>["paket"]>();
export const paketAl = (yol: string) => {
  if (!paketler.has(yol)) paketler.set(yol, denetle(JSON.parse(readFileSync(yol, "utf8"))).paket);
  return paketler.get(yol);
};

/** `uyusmaz`: paket kayıttan sonra değişmiş ya da bugünkü kod kayıtta olmayan bir LLM çağrısı yapıyor. */
export async function kayitOynat(k: Kayit, ek: Partial<AnswerDeps> = {}): Promise<{ cevap: ChatAnswer; chunks: ChunkRecord[] } | null | "uyusmaz"> {
  const paket = paketAl(k.paket);
  const kimlik = k.tani.find((t) => t.startsWith("kimlikler: "));
  if (!paket || !kimlik) return "uyusmaz";
  const ids = kimlik.slice("kimlikler: ".length).split(",");
  if (ids.length !== paket.parcalar.length) return "uyusmaz";
  const chunks: ChunkRecord[] = paket.parcalar.map((c, i) => ({
    id: ids[i],
    pageStart: c.sayfaBaslangic,
    ...(c.sayfaBitis > c.sayfaBaslangic ? { pageEnd: c.sayfaBitis } : {}),
    sectionTitle: c.baslik,
    partTag: c.parcaEtiketi,
    isRisk: c.risk,
    content: c.metin,
  }));
  const store: ChunkStore = { load: async () => ({ productId: null, manualLocale: paket.kilavuz.dil as Locale, chunks }) };
  const cevaplar = k.tani.filter((t) => t.startsWith("llm_cevabi: ")).map((t) => t.slice("llm_cevabi: ".length));
  let i = 0;
  let tasti = false;
  const provider: LlmProvider = {
    name: "kayit",
    async complete() {
      if (i >= cevaplar.length) {
        tasti = true;
        throw new Error("kayıtta bu çağrı yok");
      }
      return cevaplar[i++];
    },
  };
  const gelen = { productSlug: paket.urun.slug, locale: k.dil, sessionId: "uyari-yeniden", question: k.soru, ...(k.gecmis?.length ? { history: k.gecmis } : {}) };
  const a = await answerQuestion({ ...gelen, locale: cevapDili(gelen) }, { store, provider, mod: "tam", sayfaDili: k.dil, ...ek });
  return tasti ? "uyusmaz" : a && { cevap: a, chunks };
}
