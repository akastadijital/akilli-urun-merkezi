// Sohbet geçmişi: yalnızca tarayıcıda tutulur, her istekte sunucuya gider (sunucu saklamaz; docs/sozlesmeler.md).
import type { ChatAnswer } from "@/lib/contracts";
import { cevapGovdesi } from "./uyari";

/** Sunucunun kabul ettiği sınırlar (src/lib/validate.ts MAX_HISTORY, MAX_TURN_LENGTH). */
export const GECMIS_TUR = 10;
export const GECMIS_UZUNLUK = 500;

export type GecmisMesaj =
  | { role: "user"; text: string }
  | { role: "assistant"; text: string; answer?: Pick<ChatAnswer, "answer" | "risk" | "warning">; failed?: boolean };

/**
 * Sunucuya giden konuşma geçmişi: son 10 tur, her biri en çok 500 karakter; başarısız (ağ hatası) cevaplar girmez.
 * Güvenlik incelemesi 2026-12-14 (Ö3):
 *  - Asistan turu uyarı şeridi olmadan gider: uzun uyarı 500 karakterlik kesimde netleştirici soru/teşhis izini silmesin
 *    (sunucu konuşmada ikinci kez soru sormaz, izi bu metinden tanır).
 *  - Konuşmanın ilk riskli cevabının sorusu pencerenin dışında kaldıysa başa eklenir: sunucu riski her kullanıcı turunda arar,
 *    uzun konuşmada risk unutulup uyarısız cevap verilmesin.
 */
export function gecmisKur(mesajlar: GecmisMesaj[]): { role: "user" | "assistant"; text: string }[] {
  const gecerli = mesajlar.filter((m) => !(m.role === "assistant" && m.failed));
  let pencere = gecerli.slice(-GECMIS_TUR);
  const ilkRiskli = gecerli.findIndex((m) => m.role === "assistant" && m.answer?.risk);
  if (ilkRiskli > 0) {
    const soru = gecerli
      .slice(0, ilkRiskli)
      .reverse()
      .find((m) => m.role === "user");
    if (soru && !pencere.includes(soru)) pencere = [soru, ...pencere.slice(-(GECMIS_TUR - 1))];
  }
  return pencere.map((m) => ({
    role: m.role,
    text: (m.role === "assistant" && m.answer ? cevapGovdesi(m.answer, m.text) : m.text).slice(0, GECMIS_UZUNLUK),
  }));
}
