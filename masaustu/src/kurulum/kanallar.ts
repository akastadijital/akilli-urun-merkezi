/** Kurulum penceresi ile ana süreç arasındaki IPC kanal adları. */
export const KANAL_KAYDET = "kurulum:kaydet";
export const KANAL_MEVCUT = "kurulum:mevcut";

/** KANAL_MEVCUT yanıtı. `hata`: açılışta kayıtlı anahtar reddedildiyse, ilgili alanın altında gösterilir. */
export interface KurulumMevcut {
  kim?: "A" | "B";
  githubVar: boolean;
  anthropicVar: boolean;
  hata?: { alan: "supabaseServis" | "githubBelirteci" | "anthropic"; mesaj: string };
}
