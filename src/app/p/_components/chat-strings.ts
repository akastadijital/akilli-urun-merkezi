// Sahip: A. Sohbet panelinin arayüz metinleri (tr/en/de). Cevap metinleri sunucudan gelir (src/lib/ai/messages.ts).
import type { FotoSorunu } from "@/lib/contracts";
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
  /** Uzun bekleyişte sırayla gösterilen durum satırları (ilk satır `sending`) */
  sendingLong: string[];
  /** Cümlenin yanındaki kısa kaynak ("s. 12") */
  pageChip: (page: number, end?: number) => string;
  /** Çevrilmiş cevabın altında kılavuz dilindeki özgün metni açan başlık */
  original: string;
  /** Konuşmanın her anında servise aktarma düğmesi */
  toService: string;
  summaryPreparing: string;
  summaryTitle: string;
  sendWhatsapp: string;
  sendEmail: string;
  copy: string;
  copied: string;
  photo: string;
  photoReading: string;
  photoRead: string;
  /** Okunan kodu kullanıcı ekranla karşılaştırır; onaysız soru olmaz */
  photoCheck: string;
  photoConfirm: string;
  photoWrong: string;
  /** Fotoğraf okunamadı: kullanıcı yazarak anlatır */
  photoWrite: string;
  /** Onaylanan okuma soruya dönüşür (kullanıcının dilinde) */
  photoCode: (kodlar: string) => string;
  photoText: (metin: string) => string;
  /** Ürünün parça listesi varsa `photo` yerine: parça da çekilebilir */
  photoWithPart: string;
  /** Fotoğraftaki parça (ürünün parça listesinden); kullanıcı parçanın kendisiyle karşılaştırır */
  photoPart: (ad: string, no: string | null) => string;
  photoPartCheck: string;
  /** En çok benzeyen parçalar gösterilirken */
  photoPick: string;
  photoPickNone: string;
  photoNotListed: string;
  photoNumberUnknown: string;
  photoPrivacy: string;
  photoFailed: string;
  /** Güvenle okunamayan fotoğrafta: neden ve nasıl yeniden çekileceği */
  photoProblem: Record<FotoSorunu, string>;
  /** 3D'de parça seçilince tek dokunuşla sorulan sorular (asistan parçayı bağlamdan bilir) */
  partQuestions: string[];
}

/** Sayfa listesi: boşsa hiç, tek sayfa tekil, çoksa çoğul ad ("sayfa 3", "pages 3, 5"). */
/** "59" ya da birden çok sayfaya yayılan parçada "59–60". */
export const aralik = (p: number, end?: number) => (end !== undefined && end > p ? `${p}–${end}` : String(p));
export const cok = (p: number, end?: number) => end !== undefined && end > p;

export const sayfaListesi = (pages: number[], tekil: string, cogul: string) =>
  pages.length === 0 ? "" : ` (${pages.length === 1 ? tekil : cogul} ${pages.join(", ")})`;

export const chatStrings: Record<Locale, ChatStrings> = {
  tr: {
    label: "Sorunuz",
    placeholder: "Nasıl temizlenir?",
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
    sendingLong: ["Kılavuzun tamamı okunuyor…", "Cevap kılavuz sayfalarıyla karşılaştırılıyor…"],
    pageChip: (p, end) => `s. ${aralik(p, end)}`,
    original: "Kılavuz dilindeki özgün metin",
    toService: "Servise aktar",
    summaryPreparing: "Servis için Türkçe özet hazırlanıyor…",
    summaryTitle: "Servise gidecek Türkçe özet",
    sendWhatsapp: "WhatsApp ile gönder",
    sendEmail: "E-posta ile gönder",
    copy: "Kopyala",
    copied: "Kopyalandı",
    photo: "Fotoğraf çek",
    photoReading: "Fotoğraf okunuyor…",
    photoRead: "Fotoğrafta okuduğum:",
    photoCheck: "Makinenin ekranıyla karşılaştırın. Tek bir harf ya da rakam farklıysa onaylamayın, doğrusunu yazın.",
    photoConfirm: "Doğru, devam et",
    photoWrong: "Yanlış, yazacağım",
    photoWrite: "Yazarak anlatacağım",
    photoCode: (k) => `Ekranda şu kod yazıyor: ${k}.`,
    photoText: (m) => `Ekranda şu yazı var: “${m}”.`,
    photoWithPart: "Ekranın ya da parçanın fotoğrafını çek",
    photoPart: (ad, no) => `Bu parçaya benziyor: ${ad}${no ? `, parça no ${no}` : ""}`,
    photoPartCheck: "Parçanın kendisiyle karşılaştırın. Başka bir parçaysa ya da üzerindeki numara farklıysa onaylamayın.",
    photoPick: "Parçanız bunlardan biri mi? Elinizdeki parçayla karşılaştırıp eşleşen resme dokunun. Emin değilseniz seçmeyin.",
    photoPickNone: "Hiçbiri değil",
    photoNotListed: "Bu parça listede görünmüyor. Parçayı ortaya alıp yakından yeniden çekin ya da üzerindeki numarayı yazın.",
    photoNumberUnknown: "Parçanın üzerinde okuduğum numara listedeki benzer parçaların hiçbirine uymuyor. Numarayı kontrol edip yazın; başka bir parça olabilir.",
    photoPrivacy: "Fotoğraf yalnızca okunur, saklanmaz. Karede insan ya da belge olmasın.",
    photoFailed: "Fotoğrafı şu an okuyamıyorum. Hata kodunu ya da gördüğünüz belirtiyi yazın.",
    photoProblem: {
      blurry: "Fotoğraf bulanık, kodu kesin okuyamıyorum. Telefonu iki elle sabit tutun, telefonun ekranına dokunup netleyin ve yeniden çekin.",
      dark: "Fotoğraf çok karanlık. Flaşı ya da bir lambayı açın ve yeniden çekin.",
      glare: "Ekranda ışık yansıması var. Flaşı kapatın, telefonu biraz yana eğin ve yeniden çekin.",
      far: "Yazı çok küçük kalmış. Yalnızca ekranı ya da lambayı kadraja alacak kadar yaklaşın ve yeniden çekin.",
      cut: "Kodun bir kısmı kadraj dışında. Ekranın tamamı görünecek şekilde yeniden çekin.",
      unrelated: "Fotoğrafta hata ekranı, uyarı lambası ya da makine parçası seçemiyorum. Ekranı ya da arızalı parçayı yakından çekin.",
    },
    partQuestions: ["Bu parça ne işe yarar?", "Bu parça arızalı mı, nasıl anlarım?", "Bu parçanın bakımı nasıl yapılır?"],
  },
  en: {
    label: "Your question",
    placeholder: "How do I clean it?",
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
    sendingLong: ["Reading the whole manual…", "Checking the answer against the manual pages…"],
    pageChip: (p, end) => `${cok(p, end) ? "pp." : "p."} ${aralik(p, end)}`,
    original: "Original text in the language of the manual",
    toService: "Hand over to service",
    summaryPreparing: "Preparing a Turkish summary for the service team…",
    summaryTitle: "Turkish summary for the service team",
    sendWhatsapp: "Send via WhatsApp",
    sendEmail: "Send by email",
    copy: "Copy",
    copied: "Copied",
    photo: "Take a photo",
    photoReading: "Reading the photo…",
    photoRead: "What I can read in the photo:",
    photoCheck: "Compare it with the display. If even one letter or digit is different, do not confirm; type the correct one.",
    photoConfirm: "Correct, continue",
    photoWrong: "Wrong, I will type it",
    photoWrite: "I will type it",
    photoCode: (k) => `The display shows this code: ${k}.`,
    photoText: (m) => `The display shows this text: “${m}”.`,
    photoWithPart: "Photograph the display or a part",
    photoPart: (ad, no) => `This looks like: ${ad}${no ? `, part no. ${no}` : ""}`,
    photoPartCheck: "Compare it with the actual part. If it is a different part or the number on it is different, do not confirm.",
    photoPick: "Is your part one of these? Compare them with the part in front of you and tap the matching picture. If you are not sure, do not choose.",
    photoPickNone: "None of these",
    photoNotListed: "This part does not appear in the list. Take the photo again from closer with the part in the center, or type the number on the part.",
    photoNumberUnknown: "The number I read on the part does not match any similar part in the list. Check the number and type it; it may be a different part.",
    photoPrivacy: "The photo is only read, not stored. Keep people and documents out of the picture.",
    photoFailed: "I cannot read the photo right now. Type the error code or what you see.",
    photoProblem: {
      blurry: "The photo is blurred and I cannot read the code with certainty. Hold the phone still with both hands, tap your phone screen to focus and take it again.",
      dark: "The photo is too dark. Turn on the flash or a lamp and take it again.",
      glare: "There is a reflection on the display. Turn the flash off, tilt the phone slightly and take it again.",
      far: "The text is too small. Move closer until only the display or the lamp fills the picture and take it again.",
      cut: "Part of the code is outside the picture. Take it again with the whole display visible.",
      unrelated: "I cannot make out an error display, a warning light or a machine part. Take a close-up of the display or the faulty part.",
    },
    partQuestions: ["What does this part do?", "How can I tell if this part is faulty?", "How do I maintain this part?"],
  },
  de: {
    label: "Ihre Frage",
    placeholder: "Wie reinigen?",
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
    sendingLong: ["Die gesamte Betriebsanleitung wird gelesen…", "Die Antwort wird mit den Seiten der Betriebsanleitung abgeglichen…"],
    pageChip: (p, end) => `S. ${aralik(p, end)}`,
    original: "Originaltext in der Sprache der Betriebsanleitung",
    toService: "An den Service übergeben",
    summaryPreparing: "Türkische Zusammenfassung für den Service wird erstellt…",
    summaryTitle: "Türkische Zusammenfassung für den Service",
    sendWhatsapp: "Per WhatsApp senden",
    sendEmail: "Per E-Mail senden",
    copy: "Kopieren",
    copied: "Kopiert",
    photo: "Foto aufnehmen",
    photoReading: "Foto wird gelesen…",
    photoRead: "Das lese ich auf dem Foto:",
    photoCheck: "Vergleichen Sie es mit dem Display. Weicht auch nur ein Zeichen ab, bestätigen Sie nicht, sondern tippen Sie es richtig ein.",
    photoConfirm: "Stimmt, weiter",
    photoWrong: "Falsch, ich tippe es ein",
    photoWrite: "Ich tippe es ein",
    photoCode: (k) => `Auf dem Display steht dieser Code: ${k}.`,
    photoText: (m) => `Auf dem Display steht dieser Text: „${m}“.`,
    photoWithPart: "Display oder Teil fotografieren",
    photoPart: (ad, no) => `Das sieht aus wie: ${ad}${no ? `, Teile-Nr. ${no}` : ""}`,
    photoPartCheck: "Vergleichen Sie die Angabe mit dem Teil selbst. Ist es ein anderes Teil oder steht eine andere Nummer darauf, bestätigen Sie nicht.",
    photoPick: "Ist Ihr Teil dabei? Vergleichen Sie die Bilder mit dem Teil vor Ihnen und tippen Sie das passende Bild an. Wenn Sie nicht sicher sind, wählen Sie nichts aus.",
    photoPickNone: "Keines davon",
    photoNotListed: "Dieses Teil ist in der Liste nicht zu finden. Fotografieren Sie es noch einmal aus der Nähe und in der Bildmitte oder geben Sie die Nummer auf dem Teil ein.",
    photoNumberUnknown: "Die Nummer, die ich auf dem Teil lese, passt zu keinem ähnlichen Teil in der Liste. Prüfen Sie die Nummer und geben Sie sie ein; es kann ein anderes Teil sein.",
    photoPrivacy: "Das Foto wird nur gelesen, nicht gespeichert. Bitte keine Personen oder Dokumente fotografieren.",
    photoFailed: "Ich kann das Foto gerade nicht lesen. Geben Sie den Fehlercode oder das ein, was Sie sehen.",
    photoProblem: {
      blurry: "Das Foto ist unscharf, ich kann den Code nicht sicher lesen. Halten Sie das Telefon mit beiden Händen ruhig, tippen Sie zum Scharfstellen auf den Handybildschirm und nehmen Sie es neu auf.",
      dark: "Das Foto ist zu dunkel. Schalten Sie den Blitz oder eine Lampe ein und nehmen Sie es neu auf.",
      glare: "Das Display spiegelt. Schalten Sie den Blitz aus, halten Sie das Telefon etwas schräg und nehmen Sie es neu auf.",
      far: "Die Schrift ist zu klein. Gehen Sie so nah heran, dass nur das Display oder die Lampe im Bild ist, und nehmen Sie es neu auf.",
      cut: "Ein Teil des Codes liegt außerhalb des Bildes. Nehmen Sie das ganze Display neu auf.",
      unrelated: "Ich erkenne weder eine Fehleranzeige noch eine Warnleuchte oder ein Maschinenteil. Fotografieren Sie das Display oder das defekte Teil aus der Nähe.",
    },
    partQuestions: ["Wozu dient dieses Teil?", "Woran erkenne ich, ob dieses Teil defekt ist?", "Wie wird dieses Teil gewartet?"],
  },
};
