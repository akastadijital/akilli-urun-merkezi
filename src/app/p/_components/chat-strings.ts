// Sahip: A. Sohbet panelinin arayüz metinleri (tr/en/de). Cevap metinleri sunucudan gelir (src/lib/ai/messages.ts).
import type { Locale } from "@/lib/types";

export interface ChatStrings {
  label: string;
  placeholder: string;
  send: string;
  sending: string;
  source: (page: number) => string;
  selectedPart: string;
  clearPart: string;
  privacy: string;
  error: string;
  rateLimited: string;
  /** Cihaz çevrimdışı: asistan bağlantı ister, cevap uydurmaz */
  offline: string;
  /** Cihaz ağda ama sunucuya ulaşılamadı (istek ağ hatasıyla düştü). */
  unreachable: string;
  contactService: string;
  you: string;
  assistant: string;
  summary: string;
  /** WhatsApp servis mesajına eklenen satır etiketleri (servis baştan sormasın) */
  serviceLines: { soru: string; ozet: string; adres: string };
}

export const chatStrings: Record<Locale, ChatStrings> = {
  tr: {
    label: "Sorunuz",
    placeholder: "Örn. E-12 hatası ne demek?",
    send: "Gönder",
    sending: "Kılavuz taranıyor…",
    source: (p) => `Kaynak: sayfa ${p}`,
    selectedPart: "Seçili parça",
    clearPart: "Parça seçimini kaldır",
    privacy: "Ad, telefon veya e-posta yazmayın. Cevaplar yalnızca üreticinin onaylı kılavuzundan gelir.",
    error: "Şu an cevap veremiyorum. Lütfen servise ulaşın.",
    rateLimited: "Çok fazla soru sordunuz. Biraz sonra tekrar deneyin ya da servise ulaşın.",
    offline: "Çevrimdışısınız: asistan için internet gerekir. Cihaza kaydedilen kılavuzu yukarıdan açabilirsiniz; acil durumda servise ulaşın.",
    unreachable: "Sunucuya şu an ulaşılamıyor; biraz sonra tekrar deneyin. Kılavuzu yukarıdan açabilirsiniz; acil durumda servise ulaşın.",
    contactService: "Servise ulaşın",
    you: "Siz",
    assistant: "Asistan",
    summary: "Servise iletilecek özet",
    serviceLines: { soru: "Sorun", ozet: "Özet", adres: "Ürün sayfası" },
  },
  en: {
    label: "Your question",
    placeholder: "e.g. What does error E-12 mean?",
    send: "Send",
    sending: "Searching the manual…",
    source: (p) => `Source: page ${p}`,
    selectedPart: "Selected part",
    clearPart: "Clear part selection",
    privacy: "Do not enter your name, phone or email. Answers come only from the manufacturer's approved manual.",
    error: "I cannot answer right now. Please contact service.",
    rateLimited: "Too many questions. Try again shortly or contact service.",
    offline: "You are offline: the assistant needs an internet connection. You can open the manual saved on this device above; in an emergency contact service.",
    unreachable: "The server cannot be reached right now; try again a little later. You can open the manual above; in an emergency contact service.",
    contactService: "Contact service",
    you: "You",
    assistant: "Assistant",
    summary: "Summary for the service",
    serviceLines: { soru: "Problem", ozet: "Summary", adres: "Product page" },
  },
  de: {
    label: "Ihre Frage",
    placeholder: "z. B. Was bedeutet Fehler E-12?",
    send: "Senden",
    sending: "Betriebsanleitung wird durchsucht…",
    source: (p) => `Quelle: Seite ${p}`,
    selectedPart: "Ausgewähltes Teil",
    clearPart: "Teileauswahl entfernen",
    privacy: "Geben Sie keinen Namen, keine Telefonnummer und keine E-Mail ein. Antworten stammen nur aus dem freigegebenen Betriebsanleitung des Herstellers.",
    error: "Ich kann gerade nicht antworten. Bitte kontaktieren Sie den Service.",
    rateLimited: "Zu viele Fragen. Versuchen Sie es gleich erneut oder kontaktieren Sie den Service.",
    offline: "Sie sind offline: der Assistent braucht eine Internetverbindung. Die auf diesem Gerät gespeicherte Anleitung können Sie oben öffnen; im Notfall kontaktieren Sie den Service.",
    unreachable: "Der Server ist gerade nicht erreichbar; versuchen Sie es etwas später erneut. Die Anleitung können Sie oben öffnen; im Notfall kontaktieren Sie den Service.",
    contactService: "Service kontaktieren",
    you: "Sie",
    assistant: "Assistent",
    summary: "Zusammenfassung für den Service",
    serviceLines: { soru: "Problem", ozet: "Zusammenfassung", adres: "Produktseite" },
  },
};
