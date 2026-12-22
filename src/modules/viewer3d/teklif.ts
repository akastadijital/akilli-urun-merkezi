// Sahip: B. "Bu parça için teklif iste" bağlantısı. Kişisel veri toplamaz: kullanıcı kendi WhatsApp'ı ya da
// e-postasıyla doğrudan üreticinin servisine yazar; biz yalnızca quote_click olayını sayarız.
import type { SayfaDili } from "../../lib/types";

export interface Iletisim {
  whatsapp: string | null;
  email: string | null;
}

const MESAJ: Record<SayfaDili, { konu: (model: string, parca: string) => string; govde: (urun: string, model: string, parca: string) => string }> = {
  tr: {
    konu: (m, p) => `Teklif talebi: ${m} – ${p}`,
    govde: (u, m, p) => `Merhaba, ${u} (${m}) makinesindeki "${p}" parçası için teklif almak istiyorum.`,
  },
  en: {
    konu: (m, p) => `Quote request: ${m} – ${p}`,
    govde: (u, m, p) => `Hello, I would like a quote for the "${p}" part of the ${u} (${m}).`,
  },
  de: {
    konu: (m, p) => `Angebotsanfrage: ${m} – ${p}`,
    govde: (u, m, p) => `Hallo, ich hätte gerne ein Angebot für das Teil „${p}“ der Maschine ${u} (${m}).`,
  },
  fr: {
    konu: (m, p) => `Demande de devis : ${m} – ${p}`,
    govde: (u, m, p) => `Bonjour, je souhaite un devis pour la pièce « ${p} » de la machine ${u} (${m}).`,
  },
  it: {
    konu: (m, p) => `Richiesta di preventivo: ${m} – ${p}`,
    govde: (u, m, p) => `Buongiorno, vorrei un preventivo per la parte "${p}" della macchina ${u} (${m}).`,
  },
  es: {
    konu: (m, p) => `Solicitud de presupuesto: ${m} – ${p}`,
    govde: (u, m, p) => `Hola, quisiera un presupuesto para la pieza "${p}" de la máquina ${u} (${m}).`,
  },
  ar: {
    konu: (m, p) => `طلب عرض سعر: ${m} – ${p}`,
    govde: (u, m, p) => `مرحبًا، أود الحصول على عرض سعر للجزء "${p}" في الآلة ${u} (${m}).`,
  },
};

/**
 * Teklif bağlantısı: WhatsApp varsa wa.me (mesaj hazır), yoksa mailto (konu + metin hazır), ikisi de yoksa null.
 */
export function teklifBaglantisi(
  iletisim: Iletisim | null,
  locale: SayfaDili,
  urun: { name: string; model: string },
  parca: string,
): string | null {
  if (!iletisim) return null;
  const m = MESAJ[locale];
  const govde = m.govde(urun.name, urun.model, parca);
  const numara = iletisim.whatsapp?.replace(/\D/g, "");
  if (numara) return `https://wa.me/${numara}?text=${encodeURIComponent(govde)}`;
  const eposta = iletisim.email?.trim();
  if (eposta) {
    return `mailto:${eposta}?subject=${encodeURIComponent(m.konu(urun.model, parca))}&body=${encodeURIComponent(govde)}`;
  }
  return null;
}
