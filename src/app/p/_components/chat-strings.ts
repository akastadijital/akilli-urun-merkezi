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
  /** Netleştirici sorunun seçeneğinde kılavuz sayfası ipucu */
  choicePage: (page: number) => string;
  /** Adım adım kontrol: "Kontrol 2/3" */
  checkLabel: (n: number, total: number) => string;
  /** Daha önce gösterilmiş (denenmiş) kontrolün etiketi */
  checkTried: string;
  /** Düğme: bu kontrol sorunu çözdü */
  checkSolved: string;
  /** Düğme: sorun sürüyor, sıradaki kontrol */
  checkNext: string;
  /** Kontrol sorunu çözünce gösterilen sabit satır */
  checksSolved: string;
  /** Kontrollerin hepsi denendi, sorun sürüyor: servise yönlendirme */
  checksExhausted: string;
  /** Servis mesajına giden özet: kaç kontrol denendi, kılavuzun hangi sayfaları */
  checksTriedSummary: (n: number, pages: number[]) => string;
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
    choicePage: (p) => `s. ${p}`,
    checkLabel: (n, total) => `Kontrol ${n}/${total}`,
    checkTried: "denendi",
    checkSolved: "Düzeldi",
    checkNext: "Hâlâ devam ediyor",
    checksSolved: "Sevindim. Başka bir sorun olursa yazabilirsiniz.",
    checksExhausted: "Kılavuzdaki kontrollerin hepsini denediniz. Sorun sürüyorsa yetkili servise başvurun.",
    checksTriedSummary: (n, pages) => `kılavuzdaki ${n} kontrol denendi (sayfa ${pages.join(", ")}), sorun sürüyor`,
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
    choicePage: (p) => `p. ${p}`,
    checkLabel: (n, total) => `Check ${n} of ${total}`,
    checkTried: "tried",
    checkSolved: "That fixed it",
    checkNext: "Still not fixed",
    checksSolved: "Glad to hear it. If anything else comes up, just write.",
    checksExhausted: "You have tried all the checks in the manual. If the problem continues, contact an authorized service.",
    checksTriedSummary: (n, pages) => `tried all ${n} checks in the manual (page ${pages.join(", ")}), problem continues`,
  },
  de: {
    label: "Ihre Frage",
    placeholder: "z. B. Was bedeutet Fehler E-12?",
    send: "Senden",
    sending: "Betriebsanleitung wird durchsucht…",
    source: (p) => `Quelle: Seite ${p}`,
    selectedPart: "Ausgewähltes Teil",
    clearPart: "Teileauswahl entfernen",
    privacy: "Geben Sie keinen Namen, keine Telefonnummer und keine E-Mail ein. Antworten stammen nur aus der freigegebenen Betriebsanleitung des Herstellers.",
    error: "Ich kann gerade nicht antworten. Bitte kontaktieren Sie den Service.",
    rateLimited: "Zu viele Fragen. Versuchen Sie es gleich erneut oder kontaktieren Sie den Service.",
    offline: "Sie sind offline: der Assistent braucht eine Internetverbindung. Die auf diesem Gerät gespeicherte Anleitung können Sie oben öffnen; im Notfall kontaktieren Sie den Service.",
    unreachable: "Der Server ist gerade nicht erreichbar; versuchen Sie es etwas später erneut. Die Anleitung können Sie oben öffnen; im Notfall kontaktieren Sie den Service.",
    contactService: "Service kontaktieren",
    you: "Sie",
    assistant: "Assistent",
    summary: "Zusammenfassung für den Service",
    serviceLines: { soru: "Problem", ozet: "Zusammenfassung", adres: "Produktseite" },
    choicePage: (p) => `S. ${p}`,
    checkLabel: (n, total) => `Prüfung ${n}/${total}`,
    checkTried: "geprüft",
    checkSolved: "Behoben",
    checkNext: "Besteht weiterhin",
    checksSolved: "Das freut mich. Wenn noch etwas ist, schreiben Sie einfach.",
    checksExhausted: "Sie haben alle Prüfungen aus der Betriebsanleitung durchgeführt. Besteht das Problem weiterhin, wenden Sie sich an den autorisierten Service.",
    checksTriedSummary: (n, pages) => `alle ${n} Prüfungen aus der Betriebsanleitung durchgeführt (Seite ${pages.join(", ")}), Problem besteht weiterhin`,
  },
};
