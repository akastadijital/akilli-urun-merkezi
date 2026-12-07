import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";

export interface Anahtarlar {
  supabaseServis: string;
  githubBelirteci: string;
  anthropic?: string;
}

export interface Sifreleyici {
  kullanilabilir(): boolean;
  sifrele(d: string): Buffer;
  coz(b: Buffer): string;
}

/** app.getPath("userData") altında durur. */
export const ANAHTAR_DOSYASI = "anahtarlar.bin";

export function anahtarKasasi(dosya: string, s: Sifreleyici) {
  return {
    oku(): Anahtarlar | null {
      try {
        if (!existsSync(dosya)) return null;
        const a = JSON.parse(s.coz(readFileSync(dosya)));
        if (!a || typeof a.supabaseServis !== "string" || typeof a.githubBelirteci !== "string") return null;
        // Eski sürümlerin yazdığı "kim" (A/B) alanı yok sayılır: panel iki ortak için tektir.
        const sonuc: Anahtarlar = { supabaseServis: a.supabaseServis, githubBelirteci: a.githubBelirteci };
        if (typeof a.anthropic === "string" && a.anthropic) sonuc.anthropic = a.anthropic;
        return sonuc;
      } catch {
        return null;
      }
    },
    yaz(a: Anahtarlar): void {
      if (!s.kullanilabilir()) throw new Error("Windows şifreleme kullanılamıyor");
      const gecici = `${dosya}.tmp`;
      writeFileSync(gecici, s.sifrele(JSON.stringify(a)));
      renameSync(gecici, dosya);
    },
    sil(): void {
      rmSync(dosya, { force: true });
    },
  };
}
