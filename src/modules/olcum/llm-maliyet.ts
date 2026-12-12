// Sahip: A. /admin "Ölçüm" ekranındaki yapay zekâ maliyeti kartı. YALNIZCA sunucuda: servis rolüyle
// llm_kullanim_gunluk() çağırır (migration 20261218090000_core_llm_kullanim). Kişisel veri yok, yalnızca jeton sayısı.
// Fiyat TAHMİNDİR: kesin fatura Console → Usage'tadır. Fiyat değişirse yalnızca FIYATLAR güncellenir.

import { getServiceSupabase } from "@/lib/supabase";

/** Dolar / 1M jeton. Önbellek okuma = girişin 0,1 katı, önbelleğe yazma (5 dk) = 1,25 katı. */
export interface Fiyat {
  giris: number;
  cikis: number;
  onbellekOkuma: number;
  onbellekYazma: number;
}

/**
 * Model → fiyat (Anthropic birinci taraf API, 2026-11 fiyat listesi). Haiku 5.5'te 100K jetonu aşan istek 5 katıdır;
 * bizim istekler bunun altında kalır (tam kılavuz üst sınırı ~80K, answer.ts), bu yüzden alt kademe kullanılır.
 */
export const FIYATLAR: Record<string, Fiyat> = {
  "claude:claude-haiku-5-5": { giris: 0.1, cikis: 0.5, onbellekOkuma: 0.01, onbellekYazma: 0.125 },
  "claude:claude-sonnet-5-5": { giris: 2, cikis: 10, onbellekOkuma: 0.1, onbellekYazma: 2.5 },
  "claude:claude-opus-5-5": { giris: 4, cikis: 20, onbellekOkuma: 0.2, onbellekYazma: 5 },
};

export interface MaliyetSatiri {
  model: string;
  cevap: number;
  cagri: number;
  giris: number;
  cikis: number;
  onbellekOkuma: number;
  onbellekYazma: number;
  /** Tahmini dolar; model fiyat tablosunda yoksa null. */
  dolar: number | null;
}

export type MaliyetVerisi =
  | { durum: "anahtar-yok" }
  | { durum: "hata"; mesaj: string }
  | {
      durum: "tamam";
      ornek: boolean;
      satirlar: MaliyetSatiri[];
      /** Fiyatı bilinen modellerin toplamı. */
      dolar: number;
      cevap: number;
      /** Cevap başına ortalama dolar (fiyatı bilinen cevaplar); cevap yoksa null. */
      cevapBasina: number | null;
      fiyatsizModel: boolean;
    };

const sayiOku = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export function dolarHesapla(model: string, j: Pick<MaliyetSatiri, "giris" | "cikis" | "onbellekOkuma" | "onbellekYazma">): number | null {
  const f = FIYATLAR[model];
  if (!f) return null;
  return (j.giris * f.giris + j.cikis * f.cikis + j.onbellekOkuma * f.onbellekOkuma + j.onbellekYazma * f.onbellekYazma) / 1_000_000;
}

/** Günlük satırları (gün × model) model başına toplar, dolar ekler, pahalıdan ucuza sıralar. */
export function maliyetTopla(gunluk: Record<string, unknown>[]): Omit<Extract<MaliyetVerisi, { durum: "tamam" }>, "durum" | "ornek"> {
  const harita = new Map<string, MaliyetSatiri>();
  for (const r of gunluk) {
    const model = typeof r.llm_model === "string" && r.llm_model ? r.llm_model : "bilinmiyor";
    const s = harita.get(model) ?? { model, cevap: 0, cagri: 0, giris: 0, cikis: 0, onbellekOkuma: 0, onbellekYazma: 0, dolar: null };
    s.cevap += sayiOku(r.cevap);
    s.cagri += sayiOku(r.cagri);
    s.giris += sayiOku(r.giris);
    s.cikis += sayiOku(r.cikis);
    s.onbellekOkuma += sayiOku(r.onbellek_okuma);
    s.onbellekYazma += sayiOku(r.onbellek_yazma);
    harita.set(model, s);
  }
  const satirlar = [...harita.values()].map((s) => ({ ...s, dolar: dolarHesapla(s.model, s) }));
  satirlar.sort((a, b) => (b.dolar ?? -1) - (a.dolar ?? -1) || b.cevap - a.cevap);
  const fiyatli = satirlar.filter((s) => s.dolar !== null);
  const dolar = fiyatli.reduce((t, s) => t + (s.dolar ?? 0), 0);
  const fiyatliCevap = fiyatli.reduce((t, s) => t + s.cevap, 0);
  return {
    satirlar,
    dolar,
    cevap: satirlar.reduce((t, s) => t + s.cevap, 0),
    cevapBasina: fiyatliCevap > 0 ? dolar / fiyatliCevap : null,
    fiyatsizModel: satirlar.some((s) => s.dolar === null),
  };
}

export async function llmMaliyetVerisi(gun: number): Promise<MaliyetVerisi> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    // Supabase bağlı değil (yerel/e2e): huni gibi örnek sayı. Ölçüm değildir.
    return {
      durum: "tamam",
      ornek: true,
      ...maliyetTopla([{ llm_model: "claude:claude-haiku-5-5", cevap: 120, cagri: 250, giris: 610_000, cikis: 98_000, onbellek_okuma: 0, onbellek_yazma: 0 }]),
    };
  }
  const db = getServiceSupabase();
  if (!db) return { durum: "anahtar-yok" };
  const { data, error } = await db.rpc("llm_kullanim_gunluk", { gun_sayisi: gun });
  if (error) return { durum: "hata", mesaj: error.message };
  return { durum: "tamam", ornek: false, ...maliyetTopla((data ?? []) as Record<string, unknown>[]) };
}
