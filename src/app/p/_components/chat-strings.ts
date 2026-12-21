// Sahip: A. Sohbet panelinin arayüz metinleri (tr/en/de). Cevap metinleri sunucudan gelir (src/lib/ai/messages.ts).
import type { Locale } from "@/lib/types";

export interface ChatStrings {
  label: string;
  placeholder: string;
  send: string;
  sending: string;
  /** Kaynak satırı; parça birden çok sayfaya yayılıyorsa `end` son sayfa ("sayfa 59–60"). */
  source: (page: number, end?: number) => string;
  selectedPart: string;
  clearPart: string;
  privacy: string;
  /** Satış demosunda: kılavuz firmanın herkese açık belgesi ya da kurgusal örnektir, üretici onayı yoktur. */
  privacyDemo: string;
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
  /** Servis özetinde seçili parçanın etiketi ("parça: Basınç sensörü"); görünen adı istemci bilir. */
  summaryPart: string;
  /** WhatsApp servis mesajına eklenen satır etiketleri (servis baştan sormasın) */
  serviceLines: { soru: string; ozet: string; adres: string };
  /** Netleştirici sorunun seçeneğinde kılavuz sayfası ipucu */
  choicePage: (page: number, end?: number) => string;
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
  /** Servis mesajına giden özet: kaç kontrol denendi, kılavuzun hangi sayfaları (kullanıcının bildirdiği) */
  checksTriedSummary: (n: number, pages: number[]) => string;
  /** Riskli cevapta kontrol düğmelerinin üstünde: her adımdan önce şeritteki kılavuz uyarısına uyulsun */
  checkRiskReminder: string;
}

/** Sayfa listesi: boşsa hiç, tek sayfa tekil, çoksa çoğul ad ("sayfa 3", "pages 3, 5"). */
/** "59" ya da birden çok sayfaya yayılan parçada "59–60". */
const aralik = (p: number, end?: number) => (end !== undefined && end > p ? `${p}–${end}` : String(p));
const cok = (p: number, end?: number) => end !== undefined && end > p;

const sayfaListesi = (pages: number[], tekil: string, cogul: string) =>
  pages.length === 0 ? "" : ` (${pages.length === 1 ? tekil : cogul} ${pages.join(", ")})`;

export const chatStrings: Record<Locale, ChatStrings> = {
  tr: {
    label: "Sorunuz",
    placeholder: "Örn. E-12 hatası ne demek?",
    send: "Gönder",
    sending: "Kılavuz taranıyor…",
    source: (p, end) => `Kaynak: sayfa ${aralik(p, end)}`,
    selectedPart: "Seçili parça",
    clearPart: "Parça seçimini kaldır",
    privacy: "Cevapları yapay zekâ, yalnızca üreticinin onaylı kılavuzundan hazırlar; hata yapabilir, kaynak sayfayı kontrol edin. Ad, telefon veya e-posta yazmayın.",
    privacyDemo: "Cevapları yapay zekâ, yalnızca bu demodaki kılavuzdan hazırlar; kılavuz bu demo için üreticiye onaylatılmamıştır. Yapay zekâ hata yapabilir, kaynak sayfayı kontrol edin. Ad, telefon veya e-posta yazmayın.",
    error: "Şu an cevap veremiyorum. Lütfen yetkili servise başvurun.",
    rateLimited: "Çok fazla soru sordunuz. Biraz sonra tekrar deneyin ya da yetkili servise başvurun.",
    offline: "Çevrimdışısınız: asistan için internet gerekir. Cihaza kaydedilen kılavuzu yukarıdan açabilirsiniz. Acil bir tehlike varsa makineyi acil durdurma butonuyla durdurun.",
    unreachable: "Sunucuya şu an ulaşılamıyor; biraz sonra tekrar deneyin. Kılavuzu yukarıdan açabilirsiniz. Acil bir tehlike varsa makineyi acil durdurma butonuyla durdurun.",
    contactService: "Servise ulaşın",
    you: "Siz",
    assistant: "Asistan",
    summary: "Servise iletilecek özet",
    summaryPart: "parça",
    serviceLines: { soru: "Sorun", ozet: "Özet", adres: "Ürün sayfası" },
    choicePage: (p, end) => `s. ${aralik(p, end)}`,
    checkLabel: (n, total) => `Kontrol ${n}/${total}`,
    checkTried: "denendi",
    checkSolved: "Düzeldi",
    checkNext: "Sorun sürüyor",
    checksSolved: "Güzel, sorun giderildi. Başka bir sorun olursa yazabilirsiniz.",
    checksExhausted: "Kılavuzdaki kontrollerin hepsini denediniz ve sorun sürüyor. Makineye kendiniz müdahale etmeyin; yetkili servise başvurun.",
    checksTriedSummary: (n, pages) =>
      `kullanıcı ${n === 1 ? "kılavuzdaki kontrolü" : `kılavuzdaki ${n} kontrolün hepsini`} denediğini bildirdi${sayfaListesi(pages, "sayfa", "sayfa")}; sorun sürüyor`,
    checkRiskReminder: "⚠ Her adımdan önce yukarıdaki güvenlik uyarısını okuyun ve uyun. Uyamıyorsanız adımı uygulamayın; yetkili servise başvurun.",
  },
  en: {
    label: "Your question",
    placeholder: "e.g. What does error E-12 mean?",
    send: "Send",
    sending: "Searching the manual…",
    source: (p, end) => `Source: ${cok(p, end) ? "pages" : "page"} ${aralik(p, end)}`,
    selectedPart: "Selected part",
    clearPart: "Clear part selection",
    privacy: "AI answers only from the manufacturer's approved manual. It can make mistakes; check the source page. Do not enter your name, phone or email.",
    privacyDemo: "AI answers only from the manual in this demo, which the manufacturer has not approved for this demo. AI can make mistakes; check the source page. Do not enter your name, phone or email.",
    error: "I cannot answer right now. Please contact an authorized service.",
    rateLimited: "Too many questions. Try again shortly or contact an authorized service.",
    offline: "You are offline: the assistant needs an internet connection. You can open the manual saved on this device above. If there is immediate danger, stop the machine with the emergency stop button.",
    unreachable: "The server cannot be reached right now; try again a little later. You can open the manual above. If there is immediate danger, stop the machine with the emergency stop button.",
    contactService: "Contact service",
    you: "You",
    assistant: "Assistant",
    summary: "Summary for the service",
    summaryPart: "part",
    serviceLines: { soru: "Problem", ozet: "Summary", adres: "Product page" },
    choicePage: (p, end) => `${cok(p, end) ? "pp." : "p."} ${aralik(p, end)}`,
    checkLabel: (n, total) => `Check ${n} of ${total}`,
    checkTried: "tried",
    checkSolved: "That fixed it",
    checkNext: "Still not fixed",
    checksSolved: "Good, the problem is fixed. If anything else comes up, just ask.",
    checksExhausted:
      "You have tried all the checks in the manual and the problem continues. Do not work on the machine yourself; contact an authorized service.",
    checksTriedSummary: (n, pages) =>
      `user reports trying ${n === 1 ? "the check" : `all ${n} checks`} from the manual${sayfaListesi(pages, "page", "pages")}; problem continues`,
    checkRiskReminder: "⚠ Read and follow the safety warning above before each step. If you cannot, do not perform the step; contact an authorized service.",
  },
  de: {
    label: "Ihre Frage",
    placeholder: "z. B. Was bedeutet Fehler E-12?",
    send: "Senden",
    sending: "Betriebsanleitung wird durchsucht…",
    source: (p, end) => `Quelle: ${cok(p, end) ? "Seiten" : "Seite"} ${aralik(p, end)}`,
    selectedPart: "Ausgewähltes Teil",
    clearPart: "Teileauswahl entfernen",
    privacy: "Eine KI antwortet nur anhand der freigegebenen Betriebsanleitung des Herstellers. Sie kann Fehler machen; prüfen Sie die Quellseite. Geben Sie weder Namen noch Telefonnummer oder E-Mail ein.",
    privacyDemo: "Eine KI antwortet nur anhand der Betriebsanleitung in dieser Demo, die der Hersteller dafür nicht freigegeben hat. Die KI kann Fehler machen; prüfen Sie die Quellseite. Geben Sie weder Namen noch Telefonnummer oder E-Mail ein.",
    error: "Ich kann gerade nicht antworten. Bitte wenden Sie sich an den autorisierten Service.",
    rateLimited: "Zu viele Fragen. Versuchen Sie es gleich erneut oder wenden Sie sich an den autorisierten Service.",
    offline: "Sie sind offline: der Assistent braucht eine Internetverbindung. Die auf diesem Gerät gespeicherte Betriebsanleitung können Sie oben öffnen. Bei unmittelbarer Gefahr stoppen Sie die Maschine mit dem Not-Halt-Taster.",
    unreachable: "Der Server ist gerade nicht erreichbar; versuchen Sie es etwas später erneut. Die Betriebsanleitung können Sie oben öffnen. Bei unmittelbarer Gefahr stoppen Sie die Maschine mit dem Not-Halt-Taster.",
    contactService: "Service kontaktieren",
    you: "Sie",
    assistant: "Assistent",
    summary: "Zusammenfassung für den Service",
    summaryPart: "Teil",
    serviceLines: { soru: "Problem", ozet: "Zusammenfassung", adres: "Produktseite" },
    choicePage: (p, end) => `S. ${aralik(p, end)}`,
    checkLabel: (n, total) => `Prüfschritt ${n}/${total}`,
    checkTried: "durchgeführt",
    checkSolved: "Behoben",
    checkNext: "Problem besteht weiterhin",
    checksSolved: "Gut, das Problem ist behoben. Wenn noch etwas ist, schreiben Sie einfach.",
    checksExhausted:
      "Sie haben alle Prüfschritte aus der Betriebsanleitung durchgeführt, das Problem besteht weiterhin. Greifen Sie nicht selbst in die Maschine ein; wenden Sie sich an den autorisierten Service.",
    checksTriedSummary: (n, pages) =>
      `Nutzer meldet, ${n === 1 ? "den Prüfschritt" : `alle ${n} Prüfschritte`} aus der Betriebsanleitung durchgeführt zu haben${sayfaListesi(pages, "Seite", "Seiten")}; Problem besteht weiterhin`,
    checkRiskReminder: "⚠ Lesen und beachten Sie vor jedem Schritt die Sicherheitswarnung oben. Können Sie sie nicht einhalten, führen Sie den Schritt nicht aus; wenden Sie sich an den autorisierten Service.",
  },
};
