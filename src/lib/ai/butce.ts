// Sahip: A. LLM harcama koruması: günlük çağrı tavanı + aynı girdiye bellek içi cevap önbelleği.
// Tavan aşılınca sağlayıcı hata fırlatır; answer.ts ve rewrite.ts bunu yakalayıp kılavuz alıntısına/boş sonuca düşer
// (uydurma yok, sürpriz fatura yok). Önbellek yalnızca bellekte, süreli; kişisel veri girdisi maskelidir (maskPersonal).
import { AsyncLocalStorage } from "node:async_hooks";
import type { LlmProvider } from "./provider";

/** Ölçüm kipinde (tani.ts taniAcik) önbellek atlanır: tekrarlı ölçüm aynı cevabı önbellekten okuyup kararlı görünmesin. */
const onbelleksiz = new AsyncLocalStorage<true>();
export const onbelleksizCalistir = <T>(fn: () => Promise<T>): Promise<T> => onbelleksiz.run(true, fn);

export const VARSAYILAN_GUNLUK_LIMIT = 2000;
const ONBELLEK_TAVAN = 500;
const ONBELLEK_OMUR_MS = 6 * 60 * 60_000;

export interface ButceDurumu {
  gun: string;
  sayac: number;
}

export interface ButceSecenek {
  /** Günlük (UTC) en çok gerçek sağlayıcı çağrısı. Önbellekten dönenler sayılmaz. */
  gunlukLimit: number;
  /** Aynı (system+user) girdiye cevabı bellekte tut. Varsayılan: açık. */
  onbellek?: boolean;
  now?: () => number;
}

/** Ortam değişkeninden günlük limit: LLM_GUNLUK_LIMIT (pozitif tam sayı), yoksa varsayılan. 0/bozuk -> varsayılan. */
export function gunlukLimitOku(env: Record<string, string | undefined> = process.env): number {
  const n = Number.parseInt(env.LLM_GUNLUK_LIMIT ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : VARSAYILAN_GUNLUK_LIMIT;
}

export class ButceAsildi extends Error {
  constructor(limit: number) {
    super(`LLM günlük çağrı tavanı doldu (${limit})`);
  }
}

/**
 * Sağlayıcıyı sarar. Durum (sayaç, önbellek) sarmalayıcıya özeldir; sunucuda tek örnek kullanın (bkz. provider.ts).
 * Eşzamanlı çağrılarda sayaç çağrıdan ÖNCE artar: tavan aşılamaz.
 */
export function withBudget(inner: LlmProvider, opt: ButceSecenek): LlmProvider & { durum(): ButceDurumu } {
  const now = opt.now ?? Date.now;
  const gunAnahtari = () => new Date(now()).toISOString().slice(0, 10);
  const durum: ButceDurumu = { gun: gunAnahtari(), sayac: 0 };
  const onbellek = new Map<string, { t: number; cevap: string }>();
  const onbellekAcik = opt.onbellek !== false;

  return {
    name: inner.name,
    durum: () => ({ ...durum }),
    async complete(input) {
      const anahtar = `${input.system}\u0000${input.user}\u0000${input.sema ? JSON.stringify(input.sema) : ""}`;
      // Fotoğraflı çağrı önbelleğe girmez: görüntü sunucuda saklanmaz (gizlilik).
      const onbellekKullan = onbellekAcik && !input.gorsel && !onbelleksiz.getStore();
      if (onbellekKullan) {
        const hit = onbellek.get(anahtar);
        if (hit && now() - hit.t < ONBELLEK_OMUR_MS) return hit.cevap;
        if (hit) onbellek.delete(anahtar);
      }
      const gun = gunAnahtari();
      if (gun !== durum.gun) {
        durum.gun = gun;
        durum.sayac = 0;
      }
      if (durum.sayac >= opt.gunlukLimit) throw new ButceAsildi(opt.gunlukLimit);
      durum.sayac++;
      const cevap = await inner.complete(input);
      if (onbellekKullan) {
        onbellek.set(anahtar, { t: now(), cevap });
        while (onbellek.size > ONBELLEK_TAVAN) {
          const eski = onbellek.keys().next().value;
          if (eski === undefined) break;
          onbellek.delete(eski);
        }
      }
      return cevap;
    },
  };
}
