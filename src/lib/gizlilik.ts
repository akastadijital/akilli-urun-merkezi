// Gizlilik sayfasının metni (TR/EN/DE). Yalnızca sistemin GERÇEKTEN yaptığını yazar; bir şey değişirse (yeni olay,
// yeni alan, sağlayıcı) bu metin aynı PR'da güncellenir. Hukuki görüş değildir: sözleşme öncesi avukata gösterilir.
import type { Locale } from "./types";

export const GIZLILIK_TARIHI = "2026-12-12";

export interface GizlilikMetni {
  baslik: string;
  giris: string;
  bolumler: { baslik: string; maddeler: string[] }[];
  iletisim: (adres: string) => string;
  iletisimYok: string;
  guncelleme: string;
}

export const gizlilik: Record<Locale, GizlilikMetni> = {
  tr: {
    baslik: "Gizlilik",
    giris:
      "Bu sayfa, makinenin üzerindeki QR kodla açılan ürün sayfasında hangi bilgilerin işlendiğini anlatır. Kısaca: sizi tanıyan hiçbir bilgi istemiyor ve saklamıyoruz.",
    bolumler: [
      {
        baslik: "Toplamadıklarımız",
        maddeler: [
          "Adınız, telefonunuz, e-posta adresiniz, adresiniz ve konumunuz istenmez ve saklanmaz.",
          "Hesap ya da giriş yoktur. Çerez kullanılmaz.",
          "IP adresiniz saklanmaz.",
        ],
      },
      {
        baslik: "Tuttuklarımız",
        maddeler: [
          "Rastgele bir oturum numarası: tarayıcı sekmesinde durur, sekme kapanınca silinir; size bağlanamaz.",
          "Hangi ürün sayfasının açıldığı, sayfanın dili ve iki harfli ülke kodu (IP adresinden o an türetilir, IP saklanmaz).",
          "Yapılan işlemin türü ve zamanı: sayfa açıldı, kılavuz indirildi, soru soruldu, servise aktarıldı, 3D görüntülendi, teklif istendi.",
          "Asistana sorulan sorularda sorunun metni değil, yalnızca konu özeti (örneğin bir hata kodu ya da kılavuzun bölüm başlığı) ve cevabın kılavuzdan gelip gelmediği, risk içerip içermediği, servise aktarılıp aktarılmadığı.",
        ],
      },
      {
        baslik: "Servis asistanı",
        maddeler: [
          "Sorunuz, yalnızca üreticinin onaylı kılavuzunda cevap aramak için işlenir; soru metni saklanmaz.",
          "Cevap bir yapay zekâ hizmetiyle yazılıyorsa soru, içindeki e-posta adresleri ve telefon numaraları maskelenerek o hizmete iletilir.",
          "Lütfen sorunuza ad, telefon ya da e-posta yazmayın.",
        ],
      },
      {
        baslik: "Servise yazışma",
        maddeler: [
          "\"Servise ulaşın\" ve \"Basılı kopya iste\" düğmeleri kendi WhatsApp'ınızı ya da e-posta uygulamanızı açar. Yazışma doğrudan üretici firmayla olur, bu sistemden geçmez ve burada saklanmaz.",
        ],
      },
      {
        baslik: "Amaç ve yer",
        maddeler: [
          "Bilgiler, üreticinin kılavuzunu ve servisini iyileştirmesi için kişiye bağlanamayan istatistik olarak kullanılır (sayfa kaç kez açıldı, hangi konular soruldu).",
          "Kötüye kullanımı önlemek için IP adresi, soru ve indirme sayısını sınırlamakta kısa süre kullanılır. IP adresinin kendisi kaydedilmez; soru sayacı için IP adresinin ve oturum numarasının gizli bir anahtarla oluşturulan, geri çevrilemez özeti veritabanında tutulur. Bir günden eski sayaçlar düzenli olarak silinir.",
          "Veriler Avrupa Birliği'ndeki sunucularda tutulur.",
        ],
      },
    ],
    iletisim: (a) => `Sorularınız için: ${a}`,
    iletisimYok: "Sorularınız için makinenin üreticisinin servis adresine yazabilirsiniz.",
    guncelleme: `Son güncelleme: ${GIZLILIK_TARIHI}`,
  },
  en: {
    baslik: "Privacy",
    giris:
      "This page explains what information is processed on the product page opened from the QR code on the machine. In short: we do not ask for or store anything that identifies you.",
    bolumler: [
      {
        baslik: "What we do not collect",
        maddeler: [
          "Your name, phone number, email address, postal address and location are not requested or stored.",
          "There is no account or login. No cookies are used.",
          "Your IP address is not stored.",
        ],
      },
      {
        baslik: "What we keep",
        maddeler: [
          "A random session number: it stays in the browser tab and is deleted when the tab is closed; it cannot be linked to you.",
          "Which product page was opened, the page language and a two-letter country code (derived from the IP address at that moment; the IP is not stored).",
          "The type and time of the action: page opened, manual downloaded, question asked, passed to service, 3D viewed, quote requested.",
          "For questions to the assistant, not the question text but only a topic summary (for example an error code or a section title of the manual), and whether the answer came from the manual, involved a risk, or was passed to service.",
        ],
      },
      {
        baslik: "Service assistant",
        maddeler: [
          "Your question is processed only to look for an answer in the manufacturer's approved manual; the question text is not stored.",
          "If the answer is written by an AI service, the question is sent to that service with any email addresses and phone numbers masked.",
          "Please do not include your name, phone number or email in your question.",
        ],
      },
      {
        baslik: "Contacting service",
        maddeler: [
          "The \"Contact service\" and \"Request a printed copy\" buttons open your own WhatsApp or email app. The conversation is directly with the manufacturer; it does not pass through or get stored in this system.",
        ],
      },
      {
        baslik: "Purpose and location",
        maddeler: [
          "The information is used as statistics that cannot be linked to a person, so the manufacturer can improve its manual and service (how often the page was opened, which topics were asked).",
          "To prevent abuse, the IP address is used briefly to limit the number of questions and downloads. The IP address itself is not recorded; for the question counter, an irreversible hash of the IP address and of the session number, made with a secret key, is kept in the database. Counters older than one day are deleted regularly.",
          "Data is kept on servers in the European Union.",
        ],
      },
    ],
    iletisim: (a) => `Questions: ${a}`,
    iletisimYok: "For questions, please write to the service address of the machine's manufacturer.",
    guncelleme: `Last updated: ${GIZLILIK_TARIHI}`,
  },
  de: {
    baslik: "Datenschutz",
    giris:
      "Diese Seite erklärt, welche Informationen auf der Produktseite verarbeitet werden, die über den QR-Code an der Maschine geöffnet wird. Kurz: Wir fragen nichts ab und speichern nichts, was Sie identifiziert.",
    bolumler: [
      {
        baslik: "Was wir nicht erheben",
        maddeler: [
          "Name, Telefonnummer, E-Mail-Adresse, Anschrift und Standort werden weder abgefragt noch gespeichert.",
          "Es gibt kein Konto und keine Anmeldung. Es werden keine Cookies verwendet.",
          "Ihre IP-Adresse wird nicht gespeichert.",
        ],
      },
      {
        baslik: "Was wir speichern",
        maddeler: [
          "Eine zufällige Sitzungsnummer: Sie bleibt im Browser-Tab und wird beim Schließen des Tabs gelöscht; sie kann Ihnen nicht zugeordnet werden.",
          "Welche Produktseite geöffnet wurde, die Sprache der Seite und ein zweistelliger Ländercode (im Moment aus der IP-Adresse abgeleitet; die IP wird nicht gespeichert).",
          "Art und Zeitpunkt der Aktion: Seite geöffnet, Anleitung heruntergeladen, Frage gestellt, an den Service übergeben, 3D angesehen, Angebot angefragt.",
          "Bei Fragen an den Assistenten nicht der Fragetext, sondern nur eine Themenzusammenfassung (zum Beispiel ein Fehlercode oder eine Abschnittsüberschrift der Anleitung) sowie, ob die Antwort aus der Anleitung kam, ein Risiko betraf oder an den Service übergeben wurde.",
        ],
      },
      {
        baslik: "Service-Assistent",
        maddeler: [
          "Ihre Frage wird nur verarbeitet, um in der freigegebenen Betriebsanleitung des Herstellers nach einer Antwort zu suchen; der Fragetext wird nicht gespeichert.",
          "Wird die Antwort von einem KI-Dienst formuliert, wird die Frage mit maskierten E-Mail-Adressen und Telefonnummern an diesen Dienst übermittelt.",
          "Bitte geben Sie in Ihrer Frage keinen Namen, keine Telefonnummer und keine E-Mail an.",
        ],
      },
      {
        baslik: "Kontakt zum Service",
        maddeler: [
          "Die Schaltflächen \"Service kontaktieren\" und \"Gedrucktes Exemplar anfordern\" öffnen Ihr eigenes WhatsApp bzw. Ihre E-Mail-App. Die Kommunikation erfolgt direkt mit dem Hersteller; sie läuft nicht über dieses System und wird hier nicht gespeichert.",
        ],
      },
      {
        baslik: "Zweck und Speicherort",
        maddeler: [
          "Die Informationen dienen als nicht personenbeziehbare Statistik, damit der Hersteller Anleitung und Service verbessern kann (wie oft die Seite geöffnet wurde, welche Themen gefragt wurden).",
          "Zum Schutz vor Missbrauch wird die IP-Adresse kurzzeitig genutzt, um die Zahl der Fragen und Downloads zu begrenzen. Die IP-Adresse selbst wird nicht gespeichert; für den Fragenzähler wird ein mit einem geheimen Schlüssel gebildeter, nicht umkehrbarer Hashwert der IP-Adresse und der Sitzungsnummer in der Datenbank gehalten. Zähler, die älter als einen Tag sind, werden regelmäßig gelöscht.",
          "Die Daten werden auf Servern in der Europäischen Union gespeichert.",
        ],
      },
    ],
    iletisim: (a) => `Fragen: ${a}`,
    iletisimYok: "Bei Fragen wenden Sie sich bitte an die Service-Adresse des Maschinenherstellers.",
    guncelleme: `Stand: ${GIZLILIK_TARIHI}`,
  },
};
