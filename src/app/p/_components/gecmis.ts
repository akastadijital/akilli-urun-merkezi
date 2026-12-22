// Sohbet geçmişi: yalnızca tarayıcıda tutulur, her istekte sunucuya gider (sunucu saklamaz; docs/sozlesmeler.md).
import type { ChatAnswer } from "@/lib/contracts";
import { cevapGovdesi } from "./uyari";

/** Sunucunun kabul ettiği sınırlar (src/lib/validate.ts MAX_HISTORY, MAX_TURN_LENGTH). */
export const GECMIS_TUR = 10;
export const GECMIS_UZUNLUK = 500;

export type GecmisMesaj =
  | { role: "user"; text: string }
  | { role: "assistant"; text: string; answer?: Pick<ChatAnswer, "answer" | "risk" | "warning" | "original">; failed?: boolean };

/**
 * Sunucuya giden konuşma geçmişi: son 10 tur, her biri en çok 500 karakter; başarısız (ağ hatası) cevaplar girmez.
 * Güvenlik incelemesi 2026-12-14 (Ö3):
 *  - Asistan turu uyarı şeridi olmadan gider: uzun uyarı 500 karakterlik kesimde netleştirici soru/teşhis izini silmesin
 *    (sunucu konuşmada ikinci kez soru sormaz, izi bu metinden tanır).
 *  - Çevrilmiş cevabın kılavuz dilindeki özgün metni gider: sunucu denetimleri o dilde koşar, çeviri yeniden çevrilmez.
 *  - Riskli cevap almış soruların (en son 3) pencerenin dışında kalanları başa eklenir, toplam yine 10 tur: sunucu riski her
 *    kullanıcı turunda arar, uzun konuşmada risk unutulup uyarısız cevap verilmesin. İstemci riskin nedenini bilmez (soru mu,
 *    kılavuz uyarısı mı), bu yüzden yalnızca ilkini değil son riskli soruları taşır (güvenlik incelemesi 2026-12-14, K-c).
 */
export const TASINAN_RISKLI = 3;

export function gecmisKur(mesajlar: GecmisMesaj[]): { role: "user" | "assistant"; text: string }[] {
  const gecerli = mesajlar.filter((m) => !(m.role === "assistant" && m.failed));
  // Riskli cevabın sorusu: cevaptan önceki son kullanıcı turu (yinelenmez, kronolojik).
  const riskliSorular: GecmisMesaj[] = [];
  gecerli.forEach((m, i) => {
    if (m.role !== "assistant" || !m.answer?.risk) return;
    const soru = gecerli
      .slice(0, i)
      .reverse()
      .find((x) => x.role === "user");
    if (soru && !riskliSorular.includes(soru)) riskliSorular.push(soru);
  });
  const secilen = riskliSorular.slice(-TASINAN_RISKLI);
  let kuyruk = GECMIS_TUR;
  let disarida = secilen.filter((s) => !gecerli.slice(-kuyruk).includes(s));
  // Taşınanlara yer açmak için kuyruk kısalır; kısalınca dışarıda kalan riskli soru da taşınır (en çok 3, toplam ≤ 10).
  while (disarida.length > 0 && kuyruk + disarida.length > GECMIS_TUR) {
    kuyruk = GECMIS_TUR - disarida.length;
    disarida = secilen.filter((s) => !gecerli.slice(-kuyruk).includes(s));
  }
  const pencere = [...disarida, ...gecerli.slice(-kuyruk)];
  return pencere.map((m) => ({
    role: m.role,
    text: (m.role === "assistant" && m.answer
        ? m.answer.original
          ? cevapGovdesi({ answer: m.answer.original.text, risk: m.answer.risk })
          : cevapGovdesi(m.answer, m.text)
        : m.text).slice(0, GECMIS_UZUNLUK),
  }));
}
