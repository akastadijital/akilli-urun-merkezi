// Sahip: A. Panel "Firma ayrıntısı": servis iletişim bilgisi (companies.service_whatsapp / service_email) denetimi (saf).
// Ürün sayfasındaki "Servise ulaşın" (WhatsApp) ve "basılı kopya iste" (e-posta, yoksa WhatsApp) bu alanlardan çıkar; 2023/1230 uyum
// denetiminde basılı kopya maddesi ikisinden birini arar. Biçim firma kur sihirbazıyla aynı (src/modules/kurulum/form.ts).

export const WHATSAPP_KALIBI = /^[1-9][0-9]{7,14}$/;
export const EPOSTA_KALIBI = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EN_COK = 200;

export type IletisimSonucu =
  | { tamam: true; whatsapp: string | null; eposta: string | null }
  | { tamam: false; hatalar: { whatsapp?: string; eposta?: string } };

/**
 * Girdiyi temizler ve denetler. WhatsApp'ta boşluk, +, -, nokta ve parantez atılır ("+90 532 123 45 67" kabul).
 * Yayında ürünü olan firmada iki kanal birden boşaltılamaz (sihirbazdaki "canlıda en az bir servis kanalı" kuralı).
 */
export function iletisimDenetle(g: { whatsapp?: unknown; eposta?: unknown; yayindaUrunVar: boolean }): IletisimSonucu {
  const hatalar: { whatsapp?: string; eposta?: string } = {};
  const hamW = typeof g.whatsapp === "string" ? g.whatsapp.trim() : "";
  const hamE = typeof g.eposta === "string" ? g.eposta.trim() : "";
  const whatsapp = hamW.replace(/[\s+\-.()]/g, "");
  const eposta = hamE.toLowerCase();
  if (hamW.length > EN_COK || (whatsapp && !WHATSAPP_KALIBI.test(whatsapp)))
    hatalar.whatsapp = "Ülke koduyla, yalnızca rakam yazın (ör. 905321234567).";
  if (hamE.length > EN_COK || (eposta && !EPOSTA_KALIBI.test(eposta)))
    hatalar.eposta = "E-posta biçimi geçersiz (ör. servis@firma.com).";
  if (!hatalar.whatsapp && !hatalar.eposta && g.yayindaUrunVar && !whatsapp && !eposta)
    hatalar.whatsapp = "Yayında ürünü olan firmada en az bir servis kanalı gerekli.";
  if (hatalar.whatsapp || hatalar.eposta) return { tamam: false, hatalar };
  return { tamam: true, whatsapp: whatsapp || null, eposta: eposta || null };
}
