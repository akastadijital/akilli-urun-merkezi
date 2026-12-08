// Sahip: A. Kullanıcıya gösterilen sabit metinler (tr/en/de). AI üretmez; sabit ve onaylı.
import type { Locale } from "@/lib/types";

interface Messages {
  risk: string;
  handoff: string;
  quote: (page: number) => string;
  clarify: string;
}

export const messages: Record<Locale, Messages> = {
  tr: {
    risk: "⚠ GÜVENLİK UYARISI: Bu konu risk içerir (elektrik, basınç, emniyet donanımı, kilitleme/etiketleme (LOTO) vb.). Yetkili teknisyen olmadan uygulamayın.",
    handoff:
      "Bu sorunun cevabını kılavuzda bulamadım. Yanlış yönlendirmemek için tahmin yürütmüyorum; lütfen yetkili servise başvurun.",
    quote: (page) => `Kılavuzdan (sayfa ${page}):`,
    clarify: "Kılavuzda buna benzeyen birkaç bölüm var. Hangisi durumunuza en yakın?",
  },
  en: {
    risk: "⚠ SAFETY WARNING: This topic involves risk (electricity, pressure, safety devices, lockout/tagout, etc.). Do not proceed without a qualified technician.",
    handoff:
      "I could not find the answer in the manual. To avoid misleading you, I will not guess; please contact an authorized service.",
    quote: (page) => `From the manual (page ${page}):`,
    clarify: "The manual has a few sections that could fit. Which one is closest to your situation?",
  },
  de: {
    risk: "⚠ SICHERHEITSWARNUNG: Dieses Thema ist risikobehaftet (Elektrik, Druck, Sicherheitseinrichtungen, Lockout/Tagout usw.). Nicht ohne Fachkraft ausführen.",
    handoff:
      "Ich konnte die Antwort in der Betriebsanleitung nicht finden. Um Sie nicht in die Irre zu führen, spekuliere ich nicht; bitte wenden Sie sich an den autorisierten Service.",
    quote: (page) => `Aus der Betriebsanleitung (Seite ${page}):`,
    clarify: "In der Betriebsanleitung gibt es mehrere passende Abschnitte. Welcher trifft Ihre Situation am besten?",
  },
};
