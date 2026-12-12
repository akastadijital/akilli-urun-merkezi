// Sahip: A. Soru başına LLM jeton kullanımı (maliyet ölçümü, durum.md İstekler 2026-12-11 madde 1).
// Sağlayıcı paylaşılan tek örnektir (bütçe, önbellek); kullanım isteğe AsyncLocalStorage ile bağlanır.
// Cevabı etkilemez: yalnızca sayar. Önbellekten dönen cevap API çağrısı yapmaz, sayılmaz (doğru: para harcanmadı).

import { AsyncLocalStorage } from "node:async_hooks";

/** Bir isteğin toplam LLM kullanımı. */
export interface LlmToplam {
  /** Sağlayıcı adı (ör. "claude:claude-haiku-5-5"); fiyat modele göre hesaplanır. Birden çoksa sonuncusu. */
  model: string | null;
  calls: number;
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

const alan = new AsyncLocalStorage<LlmToplam>();

function bos(): LlmToplam {
  return { model: null, calls: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
}

/** fn içindeki bütün sağlayıcı çağrılarını bu isteğe sayar. İç içe çağrıda dıştaki alan kullanılır (çift sayım yok). */
export function kullanimAlani<T>(fn: () => Promise<T>): Promise<T> {
  if (alan.getStore()) return fn();
  return alan.run(bos(), fn);
}

/** Sağlayıcı her başarılı API cevabında çağırır. Alan dışında (ör. ai-test, betik) hiçbir şey yapmaz. */
export function kullanimEkle(model: string, k: { input: number; output: number; cacheRead: number; cacheWrite: number }) {
  const t = alan.getStore();
  if (!t) return;
  const sayi = (n: number) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
  t.model = model;
  t.calls += 1;
  t.input += sayi(k.input);
  t.output += sayi(k.output);
  t.cacheRead += sayi(k.cacheRead);
  t.cacheWrite += sayi(k.cacheWrite);
}

/** Bu isteğin şu ana kadarki kullanımı; hiç API çağrısı yoksa null. */
export function guncelKullanim(): LlmToplam | null {
  const t = alan.getStore();
  return t && t.calls > 0 ? { ...t } : null;
}
