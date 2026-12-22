// Sahip: B. "Yedek parça talebi" bağlantısı. Kişisel veri toplamaz: kullanıcı kendi WhatsApp'ı ya da
// e-postasıyla doğrudan üreticinin servisine yazar; biz yalnızca quote_click olayını sayarız.
import type { SayfaDili } from "../../lib/types";

export interface Iletisim {
  whatsapp: string | null;
  email: string | null;
}

const MESAJ: Record<SayfaDili, { konu: string; giris: (urun: string, model: string) => string; parca: string; no: string; seri: string }> = {
  tr: {
    konu: "Yedek parça talebi",
    giris: (u, m) => `Merhaba, ${u} (${m}) için yedek parça talep ediyorum.`,
    parca: "Parça",
    no: "Parça no",
    seri: "Makine seri no",
  },
  en: {
    konu: "Spare part request",
    giris: (u, m) => `Hello, I would like to request a spare part for the ${u} (${m}).`,
    parca: "Part",
    no: "Part no.",
    seri: "Machine serial no.",
  },
  de: {
    konu: "Ersatzteilanfrage",
    giris: (u, m) => `Guten Tag, ich möchte ein Ersatzteil für ${u} (${m}) anfragen.`,
    parca: "Teil",
    no: "Teile-Nr.",
    seri: "Seriennummer der Maschine",
  },
  fr: {
    konu: "Demande de pièce de rechange",
    giris: (u, m) => `Bonjour, je souhaite demander une pièce de rechange pour ${u} (${m}).`,
    parca: "Pièce",
    no: "Réf. pièce",
    seri: "N° de série de la machine",
  },
  it: {
    konu: "Richiesta di ricambio",
    giris: (u, m) => `Buongiorno, vorrei richiedere un ricambio per ${u} (${m}).`,
    parca: "Parte",
    no: "Codice parte",
    seri: "N. di serie della macchina",
  },
  es: {
    konu: "Solicitud de repuesto",
    giris: (u, m) => `Hola, quisiera solicitar un repuesto para ${u} (${m}).`,
    parca: "Pieza",
    no: "N.º de pieza",
    seri: "N.º de serie de la máquina",
  },
  ar: {
    konu: "طلب قطعة غيار",
    giris: (u, m) => `مرحبًا، أود طلب قطعة غيار للآلة ${u} (${m}).`,
    parca: "الجزء",
    no: "رقم الجزء",
    seri: "الرقم التسلسلي للآلة",
  },
};

/**
 * Yedek parça talebi bağlantısı: WhatsApp varsa wa.me (mesaj hazır), yoksa mailto (konu + metin hazır), ikisi de yoksa null.
 */
export function teklifBaglantisi(
  iletisim: Iletisim | null,
  locale: SayfaDili,
  urun: { name: string; model: string },
  parca: { ad: string; no?: string | null },
): string | null {
  if (!iletisim) return null;
  const m = MESAJ[locale];
  // Seri no satırı boş bırakılır: kullanıcı makinenin etiketinden kendisi yazar.
  const govde = [m.giris(urun.name, urun.model), `${m.parca}: ${parca.ad}`, ...(parca.no ? [`${m.no}: ${parca.no}`] : []), `${m.seri}: `].join("\n");
  const numara = iletisim.whatsapp?.replace(/\D/g, "");
  if (numara) return `https://wa.me/${numara}?text=${encodeURIComponent(govde)}`;
  const eposta = iletisim.email?.trim();
  if (eposta) {
    return `mailto:${eposta}?subject=${encodeURIComponent(`${m.konu}: ${urun.model} – ${parca.no ? `${parca.no} ` : ""}${parca.ad}`)}&body=${encodeURIComponent(govde)}`;
  }
  return null;
}
