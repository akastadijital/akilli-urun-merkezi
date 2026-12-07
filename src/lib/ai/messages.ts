// Sahip: A. Kullanıcıya gösterilen sabit metinler (tr/en/de). AI üretmez; sabit ve onaylı.
import type { Locale } from "@/lib/types";

interface Messages {
  risk: string;
  handoff: string;
  quote: (page: number) => string;
}

export const messages: Record<Locale, Messages> = {
  tr: {
    risk: "⚠ GÜVENLİK UYARISI: Bu konu risk içerir (elektrik, basınç, emniyet donanımı, enerji kilitleme vb.). Yetkili teknisyen olmadan uygulamayın.",
    handoff:
      "Bu sorunun cevabını kılavuzda bulamadım. Yanlış yönlendirmemek için tahmin yürütmüyorum; lütfen yetkili servise başvurun.",
    quote: (page) => `Kılavuzdan (sayfa ${page}):`,
  },
  en: {
    risk: "⚠ SAFETY WARNING: This topic involves risk (electricity, pressure, safety devices, lockout/tagout, etc.). Do not proceed without a qualified technician.",
    handoff:
      "I could not find the answer in the manual. To avoid misleading you I will not guess; please contact authorized service.",
    quote: (page) => `From the manual (page ${page}):`,
  },
  de: {
    risk: "⚠ SICHERHEITSHINWEIS: Dieses Thema ist risikobehaftet (Elektrik, Druck, Sicherheitseinrichtungen, Lockout/Tagout usw.). Nicht ohne qualifizierten Techniker ausführen.",
    handoff:
      "Ich konnte die Antwort im Handbuch nicht finden. Um Sie nicht falsch zu leiten, rate ich nicht; bitte wenden Sie sich an den autorisierten Service.",
    quote: (page) => `Aus dem Handbuch (Seite ${page}):`,
  },
};
