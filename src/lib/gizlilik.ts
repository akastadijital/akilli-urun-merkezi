// Gizlilik sayfasının metni (7 sayfa dili). Yalnızca sistemin GERÇEKTEN yaptığını yazar; bir şey değişirse (yeni olay,
// yeni alan, sağlayıcı) bu metin aynı PR'da güncellenir. Hukuki görüş değildir: sözleşme öncesi avukata gösterilir.
import type { SayfaDili } from "./types";

export const GIZLILIK_TARIHI = "2027-01-01";

export interface GizlilikMetni {
  baslik: string;
  giris: string;
  bolumler: { baslik: string; maddeler: string[] }[];
  /** "Bu hizmeti işleten" (ardından ad ve adres gelir; src/app/(site)/site.ts ISLETICI) */
  isletici: string;
  iletisim: (adres: string) => string;
  iletisimYok: string;
  guncelleme: string;
}

export const gizlilik: Record<SayfaDili, GizlilikMetni> = {
  tr: {
    baslik: "Gizlilik",
    giris:
      "Bu sayfa, makinenin üzerindeki QR kodla açılan ürün sayfasında hangi bilgilerin işlendiğini anlatır. Kısaca: adınız, telefonunuz gibi sizi doğrudan tanıtan bilgi istemiyor ve saklamıyoruz. Kılavuzu onaylayan üretici yetkilileri için en alttaki bölüme bakın.",
    bolumler: [
      {
        baslik: "Toplamadıklarımız",
        maddeler: [
          "Adınız, telefonunuz, e-posta adresiniz, adresiniz ve konumunuz istenmez ve saklanmaz.",
          "Hesap ya da giriş yoktur. Çerez kullanılmaz.",
          "IP adresiniz olduğu gibi saklanmaz (yalnızca hız sınırı için geri çevrilemez özeti tutulur, aşağıya bakın).",
        ],
      },
      {
        baslik: "Tuttuklarımız",
        maddeler: [
          "Rastgele bir oturum numarası: tarayıcı sekmesinde durur ve sekme kapanınca tarayıcıdan silinir. Aynı numara aşağıdaki işlem kayıtlarıyla birlikte veritabanında da saklanır; adınızla ya da başka bir kimlik bilginizle ilişkilendirilmez.",
          "Hangi ürün sayfasının açıldığı, sayfanın dili (asistana sorduğunuz soruda, yazdığınız dil) ve iki harfli ülke kodu (IP adresinden o an türetilir, IP saklanmaz).",
          "Yapılan işlemin türü ve zamanı: sayfa açıldı, kılavuz indirildi, kılavuzun hangi bölümü açıldı, soru soruldu, servise aktarıldı, 3D görüntülendi, artırılmış gerçeklik düğmesine dokunuldu, teklif ya da yedek parça düğmesine dokunuldu.",
          "Artırılmış gerçeklik (AR), teklif ya da yedek parça düğmesine dokunursanız bu, ürün adı, ülke kodu ve sayfa diliyle birlikte üreticiye bildirilebilir; sayfayı bir bayinin bağlantısından açtıysanız o bayi kayda geçer ve ona da bildirilebilir. Kim olduğunuz bilinmez ve bildirimde yer almaz.",
          "Asistana sorulan sorularda sorunun metni değil, yalnızca konu özeti (örneğin bir hata kodu ya da kılavuzun bölüm başlığı) ve cevabın kılavuzdan gelip gelmediği, risk içerip içermediği, servise aktarılıp aktarılmadığı; yapay zekâ çağrısının sayısı ve boyutu (kullanılan jeton sayısı).",
        ],
      },
      {
        baslik: "Servis asistanı",
        maddeler: [
          "Sorunuz, yalnızca üreticinin onaylı kılavuzunda cevap aramak için işlenir; soru metni bu sistemde saklanmaz.",
          "Sistemde bir yapay zekâ hizmeti etkinse sorunuz ve aynı konuşmadaki önceki mesajlar, kılavuzda doğru bölümü bulmak ve cevabı yazmak için o hizmete iletilir; içindeki e-posta adresleri ve telefon numaraları maskelenir; ad ve adres gibi diğer bilgiler maskelenmez. Bu hizmet Avrupa Birliği dışındaki sunucularda çalışabilir ve iletilen metni kendi kurallarına göre işleyebilir.",
          "Kılavuzun dilinden farklı bir dilde yazarsanız sorunuz ve cevap aynı hizmette çevrilir.",
          "Fotoğraf gönderirseniz telefonunuzda küçültülür, konum gibi ek bilgileri silinir ve yalnızca ekrandaki yazıyı okumak ya da parçayı tanımak için aynı hizmete iletilir. Fotoğraf bu sistemde saklanmaz. Karede insan, belge ya da araç plakası olmasın.",
          "Lütfen sorunuza ad, telefon ya da e-posta yazmayın.",
        ],
      },
      {
        baslik: "Servise yazışma",
        maddeler: [
          "Asistan sizi servise yönlendirdiğinde ya da siz \"Servise aktar\"a dokunduğunuzda konuşmanızdan kısa bir Türkçe özet hazırlanır (yapay zekâ hizmeti etkinse onunla). Özet saklanmaz; size gösterilir ve yalnızca siz gönderirseniz servise gider.",
          "\"Servise ulaşın\" ve \"Basılı kopya iste\" düğmeleri kendi WhatsApp'ınızı ya da e-posta uygulamanızı açar. Yazışma doğrudan üretici firmayla olur, bu sistemden geçmez ve burada saklanmaz.",
          "Servis, yedek parça ya da basılı kopya mesajını göndermek için düğmeye dokunduğunuzda bir talep numarası oluşur; numara, ürün, talebin türü, seçili parça ya da arıza kodu, ülke kodu, sayfa dili ve zaman üreticinin talep listesine kaydedilir. Mesajınızın metni ve kim olduğunuz kaydedilmez.",
        ],
      },
      {
        baslik: "Amaç ve yer",
        maddeler: [
          "Bilgiler, üreticinin kılavuzunu ve servisini iyileştirmesi için kişiye bağlanamayan istatistik olarak kullanılır (sayfa kaç kez açıldı, hangi konular soruldu). AR, teklif ve yedek parça düğmesine dokunma, satış ekibinin haberi olsun diye üreticiye ve bayiye de bildirilebilir.",
          "Kötüye kullanımı önlemek için IP adresi, soru, fotoğraf, servis özeti, talep ve indirme sayısını sınırlamakta kısa süre kullanılır. IP adresinin kendisi kaydedilmez; soru, fotoğraf, servis özeti ve talep sayaçları ile taş showroom'u sayaçları için IP adresinin ve oturum numarasının gizli bir anahtarla oluşturulan, geri çevrilemez özetleri (ayrı ayrı) veritabanında tutulur. Bir günden eski sayaçlar, yeni istekler geldikçe ara sıra kendiliğinden silinir.",
          "Veriler Avrupa Birliği'ndeki sunucularda tutulur (yapay zekâ hizmetine iletilen soru için yukarıya bakın).",
          "Saklama süresi: işlem kayıtları ve soru özetleri en çok 13 ay; artırılmış gerçeklik, teklif ve yedek parça düğmesi kayıtları en çok 24 ay tutulur. Talep kaydı ve talebe eklenen PDF, talep kapandıktan 24 ay sonra silinir; açık talep silinmez. Süresi dolan kayıtlar kendiliğinden silinir; talepler yedek kopyalarımızda bir süre daha kalabilir.",
        ],
      },
      {
        baslik: "Doğal taş showroom'u",
        maddeler: [
          "Taş plakasının sayfası ya da teklif özeti açılınca, WhatsApp ya da e-posta düğmesine dokunulunca bu sayılır: hangi plaka, işlemin türü ve zamanı, sayfanın dili ve rastgele oturum numarası. Ülke ve IP adresi bu kayda girmez; örnek showroom sayılmaz.",
          "Yazdığınız ölçüler, hazırlanan mesaj ve kim olduğunuz kaydedilmez. Mesaj kendi uygulamanızda açılır ve doğrudan ihracatçıya gider. Teklif özetinin bağlantısı ölçülerinizi taşır; bağlantıyı paylaştığınız herkes onları görür.",
          "Bu sayımlar en çok 13 ay tutulur, sonra kendiliğinden silinir. Plakanın ölçü, stok ya da fiyatını bildiren ihracatçı yetkilisinin adı, bilgiyi nasıl ve ne zaman verdiği ve kanıtın yeri kaydedilir; kendiliğinden silinmez. Alıcıya yalnızca bildirim günü gösterilir; ad, yol ve kanıt gösterilmez.",
          "Plakayı kendi mekânınızda görmek için fotoğraf seçerseniz fotoğraf telefonunuzda küçültülür, konum gibi ek bilgileri silinir ve yalnızca dokunduğunuz yüzeyi bulmak için sunucumuza gider. Saklanmaz, başka hizmete iletilmez ve ihracatçıya gönderilmez; taşlı görüntü telefonunuzda oluşturulur. Karede insan ya da belge olmasın.",
        ],
      },
      {
        baslik: "Üretici yetkilileri (onay bağlantısı ve müşteri sayfası)",
        maddeler: [
          "Üreticinin yetkilisi kılavuzu onay bağlantısından onaylar ya da değişiklik isterse adı, unvanı, kararı, notu ve zamanı kaydedilir. Onay başka yoldan verildiyse aynı bilgileri, nasıl verildiğini ve kanıtının açıklamasını bu hizmeti işleten kaydeder. Amaç, kılavuzu kimin onayladığını kanıtlamaktır.",
          "Onaylayanın adı, unvanı ve onay tarihi kılavuzun HTML kopyasında ve güvenlik föyünde yazar; bunları ürün sayfasını açan herkes görebilir. Üreticinin müşteri sayfasında ve uyum dosyasında da yazar.",
          "Onay bağlantısının süresi dolunca bağlantı adı, unvanı ve notu göstermez. Onay kaydı kılavuzla birlikte saklanır, kendiliğinden silinmez.",
          "Üretici ürün sayfasındaki 3D modeli ve parça listesini onayladığında da onaylayanın adı, unvanı, onay tarihi ve kanıtın açıklaması kaydedilir. Bu ad ürün sayfasında gösterilmez; kayıt silinmez.",
          "Müşteri sayfasını açanın adı istenmez. O sayfadan gönderilen istek metni ve eklenen PDF saklanır.",
        ],
      },
    ],
    isletici: "Bu hizmeti işleten",
    iletisim: (a) => `Sorularınız için: ${a}`,
    iletisimYok: "Sorularınız için makinenin üreticisinin servis adresine yazabilirsiniz.",
    guncelleme: `Son güncelleme: ${GIZLILIK_TARIHI}`,
  },
  en: {
    baslik: "Privacy",
    giris:
      "This page explains what information is processed on the product page opened from the QR code on the machine. In short: we do not ask for or store information that directly identifies you, such as your name or phone number. If you approve manuals on behalf of a manufacturer, see the last section.",
    bolumler: [
      {
        baslik: "What we do not collect",
        maddeler: [
          "Your name, phone number, email address, postal address and location are not requested or stored.",
          "There is no account or login. No cookies are used.",
          "Your IP address is not stored as such (only an irreversible hash is kept for rate limiting, see below).",
        ],
      },
      {
        baslik: "What we keep",
        maddeler: [
          "A random session number: it stays in the browser tab and is deleted from the browser when the tab is closed. The same number is also stored in the database together with the action records below; it is not linked to your name or any other identifying information.",
          "Which product page was opened, the page language (for questions to the assistant, the language you write in) and a two-letter country code (derived from the IP address at that moment; the IP is not stored).",
          "The type and time of the action: page opened, manual downloaded, which manual section was opened, question asked, passed to service, 3D viewed, augmented reality button tapped, quote or spare part button tapped.",
          "If you tap the augmented reality (AR), quote or spare part button, the manufacturer may be notified with the product name, country code and page language; if you opened the page from a dealer’s link, that dealer is recorded and may be notified too. Who you are is not known and is not part of the notification.",
          "For questions to the assistant, not the question text but only a topic summary (for example an error code or a section title of the manual), and whether the answer came from the manual, involved a risk, or was passed to service; and the number and size of AI calls (tokens used).",
        ],
      },
      {
        baslik: "Service assistant",
        maddeler: [
          "Your question is processed only to look for an answer in the manufacturer's approved manual; the question text is not stored in this system.",
          "If an AI service is enabled in the system, your question and the earlier messages of the same conversation are sent to that service to find the right section of the manual and to write the answer; any email addresses and phone numbers in them are masked; other details such as names or addresses are not. This service may run on servers outside the European Union and may handle the text under its own rules.",
          "If you write in a language other than that of the manual, your question and the answer are translated by the same service.",
          "If you send a photo, it is reduced in size on your phone, additional data such as the location is removed, and it is sent to the same service only to read the text on the display or to recognise the part. The photo is not stored in this system. Keep people, documents and vehicle number plates out of the picture.",
          "Please do not include your name, phone number or email in your question.",
        ],
      },
      {
        baslik: "Contacting service",
        maddeler: [
          "When the assistant refers you to service, or you tap \"Hand over to service\", a short Turkish summary of your conversation is prepared (by the AI service, if enabled). The summary is not stored; it is shown to you and reaches the service only if you send it.",
          "The \"Contact service\" and \"Request a printed copy\" buttons open your own WhatsApp or email app. The conversation is directly with the manufacturer; it does not pass through or get stored in this system.",
          "When you tap a button to send a service, spare part or printed copy message, a request number is created; the number, product, type of request, selected part or error code, country code, page language and time are saved in the manufacturer's request list. The text of your message and your identity are not saved.",
        ],
      },
      {
        baslik: "Purpose and location",
        maddeler: [
          "The information is used as statistics that cannot be linked to a person, so the manufacturer can improve its manual and service (how often the page was opened, which topics were asked). Taps on the AR, quote and spare part buttons may also be reported to the manufacturer and the dealer to inform their sales team.",
          "To prevent abuse, the IP address is used briefly to limit the number of questions, photos, service summaries, requests and downloads. The IP address itself is not recorded; for the question, photo, service summary and request counters and the stone showroom counters, separate irreversible hashes of the IP address and of the session number, made with a secret key, are kept in the database. Counters older than one day are deleted automatically from time to time as new traffic comes in.",
          "Data is kept on servers in the European Union (for questions sent to the AI service, see above).",
          "Retention: activity records and question summaries are kept for up to 13 months; records of the augmented reality, quote and spare-part buttons for up to 24 months. A request record and any PDF attached to it are deleted 24 months after the request is closed; open requests are not deleted. Records are deleted automatically once their period ends; requests may remain in our backup copies for a further period.",
        ],
      },
      {
        baslik: "Natural stone showroom",
        maddeler: [
          "When the page of a stone slab or a quote summary is opened, or the WhatsApp or email button is tapped, this is counted: which slab, the type and time of the action, the page language and the random session number. Country and IP address are not part of this record; the sample showroom is not counted.",
          "The sizes you enter, the prepared message and who you are are not stored. The message opens in your own app and goes directly to the exporter. The link to a quote summary carries your sizes; anyone you share the link with can see them.",
          "These counts are kept for at most 13 months and then deleted automatically. The name of the exporter's representative who reported a slab's size, stock or price, how and when they reported it and where the evidence is kept are stored and not deleted automatically. Buyers only see the day it was reported; the name, the way it was reported and the evidence are not shown.",
          "If you choose a photo to see a slab in your own space, it is reduced in size on your phone, additional data such as the location is removed, and it is sent to our server only to find the surface you tap. It is not stored, not passed to another service and not sent to the exporter; the image with the stone is created on your phone. Keep people and documents out of the picture.",
        ],
      },
      {
        baslik: "Manufacturer representatives (approval link and customer page)",
        maddeler: [
          "When the manufacturer’s representative approves the manual or asks for changes through the approval link, their name, job title, decision, note and the time are recorded. If approval was given in another way, the operator of this service records the same information, how it was given and a description of the evidence. The purpose is to prove who approved the manual.",
          "The approver’s name, job title and approval date appear in the HTML copy of the manual and in the safety sheet; anyone who opens the product page can see them. They also appear on the manufacturer’s customer page and in the compliance file.",
          "Once the approval link has expired, it no longer shows the name, job title or note. The approval record is kept together with the manual and is not deleted automatically.",
          "When the manufacturer approves the 3D model and parts list on the product page, the approver’s name, job title, approval date and a description of the evidence are also recorded. This name is not shown on the product page; the record is not deleted.",
          "People who open the customer page are not asked for their name. The text of requests sent from that page and any attached PDF are stored.",
        ],
      },
    ],
    isletici: "This online service is operated by",
    iletisim: (a) => `Questions: ${a}`,
    iletisimYok: "For questions, please write to the service address of the machine's manufacturer.",
    guncelleme: `Last updated: ${GIZLILIK_TARIHI}`,
  },
  de: {
    baslik: "Datenschutz",
    giris:
      "Diese Seite erklärt, welche Informationen auf der Produktseite verarbeitet werden, die über den QR-Code an der Maschine geöffnet wird. Kurz: Wir fragen keine Daten ab und speichern keine, die Sie direkt identifizieren, etwa Name oder Telefonnummer. Wenn Sie Anleitungen für einen Hersteller freigeben, lesen Sie bitte den letzten Abschnitt.",
    bolumler: [
      {
        baslik: "Was wir nicht erheben",
        maddeler: [
          "Name, Telefonnummer, E-Mail-Adresse, Anschrift und Standort werden weder abgefragt noch gespeichert.",
          "Es gibt kein Konto und keine Anmeldung. Es werden keine Cookies verwendet.",
          "Ihre IP-Adresse wird nicht im Klartext gespeichert (nur ein nicht umkehrbarer Hashwert zur Anfragebegrenzung, siehe unten).",
        ],
      },
      {
        baslik: "Was wir speichern",
        maddeler: [
          "Eine zufällige Sitzungsnummer: Sie bleibt im Browser-Tab und wird beim Schließen des Tabs im Browser gelöscht. Dieselbe Nummer wird zusammen mit den unten genannten Aktionsdaten auch in der Datenbank gespeichert; sie wird nicht mit Ihrem Namen oder anderen Identifikationsmerkmalen verknüpft.",
          "Welche Produktseite geöffnet wurde, die Sprache der Seite (bei Fragen an den Assistenten die Sprache, in der Sie schreiben) und ein zweistelliger Ländercode (wird dabei aus der IP-Adresse abgeleitet; die IP wird nicht gespeichert).",
          "Art und Zeitpunkt der Aktion: Seite geöffnet, Anleitung heruntergeladen, welcher Abschnitt der Anleitung geöffnet wurde, Frage gestellt, an den Service übergeben, 3D angesehen, auf Augmented Reality getippt, auf Angebot oder Ersatzteil getippt.",
          "Wenn Sie auf die Schaltfläche für Augmented Reality (AR), Angebot oder Ersatzteil tippen, kann der Hersteller mit Produktname, Ländercode und Seitensprache benachrichtigt werden; haben Sie die Seite über den Link eines Händlers geöffnet, wird dieser Händler erfasst und kann ebenfalls benachrichtigt werden. Wer Sie sind, ist nicht bekannt und nicht Teil der Benachrichtigung.",
          "Bei Fragen an den Assistenten nicht der Fragetext, sondern nur eine Themenzusammenfassung (zum Beispiel ein Fehlercode oder eine Abschnittsüberschrift der Anleitung) sowie, ob die Antwort aus der Anleitung kam, ein Risiko betraf oder an den Service übergeben wurde; außerdem Anzahl und Umfang der KI-Aufrufe (verwendete Tokens).",
        ],
      },
      {
        baslik: "Service-Assistent",
        maddeler: [
          "Ihre Frage wird nur verarbeitet, um in der freigegebenen Betriebsanleitung des Herstellers nach einer Antwort zu suchen; der Fragetext wird in diesem System nicht gespeichert.",
          "Ist im System ein KI-Dienst aktiviert, werden Ihre Frage und die früheren Nachrichten desselben Gesprächs an diesen Dienst übermittelt, um den passenden Abschnitt der Anleitung zu finden und die Antwort zu formulieren; E-Mail-Adressen und Telefonnummern darin werden maskiert, andere Angaben wie Namen oder Anschriften nicht. Dieser Dienst kann auf Servern außerhalb der Europäischen Union laufen und den übermittelten Text nach eigenen Regeln verarbeiten.",
          "Schreiben Sie in einer anderen Sprache als der der Betriebsanleitung, werden Ihre Frage und die Antwort von demselben Dienst übersetzt.",
          "Senden Sie ein Foto, wird es auf Ihrem Telefon verkleinert, Zusatzdaten wie der Standort werden entfernt, und es wird nur zum Lesen der Anzeige oder zum Erkennen des Teils an denselben Dienst übermittelt. Das Foto wird in diesem System nicht gespeichert. Bitte keine Personen, Dokumente oder Kfz-Kennzeichen fotografieren.",
          "Bitte geben Sie in Ihrer Frage keinen Namen, keine Telefonnummer und keine E-Mail an.",
        ],
      },
      {
        baslik: "Kontakt zum Service",
        maddeler: [
          "Wenn der Assistent Sie an den Service verweist oder Sie \"An den Service übergeben\" antippen, wird aus Ihrem Gespräch eine kurze türkische Zusammenfassung erstellt (vom KI-Dienst, falls aktiviert). Sie wird nicht gespeichert, sondern Ihnen angezeigt, und erreicht den Service nur, wenn Sie sie senden.",
          "Die Schaltflächen \"Service kontaktieren\" und \"Gedrucktes Exemplar anfordern\" öffnen Ihr eigenes WhatsApp bzw. Ihre E-Mail-App. Die Kommunikation erfolgt direkt mit dem Hersteller; sie läuft nicht über dieses System und wird hier nicht gespeichert.",
          "Wenn Sie auf eine Schaltfläche tippen, um eine Nachricht an den Service zu senden oder ein Ersatzteil bzw. ein gedrucktes Exemplar anzufragen, wird eine Anfragenummer erzeugt; Nummer, Produkt, Art der Anfrage, ausgewähltes Teil oder Fehlercode, Ländercode, Seitensprache und Zeitpunkt werden in der Anfrageliste des Herstellers gespeichert. Der Text Ihrer Nachricht und Ihre Identität werden nicht gespeichert.",
        ],
      },
      {
        baslik: "Zweck und Speicherort",
        maddeler: [
          "Die Informationen dienen als nicht personenbeziehbare Statistik, damit der Hersteller Anleitung und Service verbessern kann (wie oft die Seite geöffnet wurde, welche Themen gefragt wurden). Das Tippen auf die Schaltflächen für AR, Angebot und Ersatzteil kann außerdem dem Hersteller und dem Händler gemeldet werden, um deren Vertrieb zu informieren.",
          "Zum Schutz vor Missbrauch wird die IP-Adresse kurzzeitig genutzt, um die Zahl der Fragen, Fotos, Service-Zusammenfassungen, Anfragen an den Service und Downloads zu begrenzen. Die IP-Adresse selbst wird nicht gespeichert; für die Zähler der Fragen, Fotos, Service-Zusammenfassungen und Anfragen sowie des Naturstein-Showrooms werden in der Datenbank getrennte, nicht umkehrbare Hashwerte der IP-Adresse und der Sitzungsnummer gespeichert, die mit einem geheimen Schlüssel gebildet werden. Zähler, die älter als einen Tag sind, werden bei neuen Zugriffen von Zeit zu Zeit automatisch gelöscht.",
          "Die Daten werden auf Servern in der Europäischen Union gespeichert (zu Fragen, die an den KI-Dienst übermittelt werden, siehe oben).",
          "Speicherdauer: Nutzungseinträge und Themenzusammenfassungen der Fragen werden höchstens 13 Monate gespeichert, Einträge zu den Schaltflächen für Augmented Reality, Angebot und Ersatzteile höchstens 24 Monate. Der Eintrag einer Anfrage und eine angehängte PDF-Datei werden 24 Monate nach Abschluss der Anfrage gelöscht; offene Anfragen werden nicht gelöscht. Nach Ablauf der Frist werden die Einträge automatisch gelöscht; Anfragen können in unseren Sicherungskopien noch einige Zeit erhalten bleiben.",
        ],
      },
      {
        baslik: "Naturstein-Showroom",
        maddeler: [
          "Wenn die Seite einer Steinplatte oder eine Angebotsübersicht geöffnet oder die WhatsApp- oder E-Mail-Schaltfläche angetippt wird, wird dies gezählt: welche Platte, Art und Zeitpunkt der Aktion, die Seitensprache und die zufällige Sitzungsnummer. Land und IP-Adresse gehören nicht zu diesem Eintrag; der Muster-Showroom wird nicht gezählt.",
          "Die eingegebenen Maße, die vorbereitete Nachricht und wer Sie sind, werden nicht gespeichert. Die Nachricht öffnet sich in Ihrer eigenen App und geht direkt an den Exporteur. Der Link zur Angebotsübersicht enthält Ihre Maße; jeder, mit dem Sie den Link teilen, kann sie sehen.",
          "Diese Zählungen werden höchstens 13 Monate aufbewahrt und dann automatisch gelöscht. Gespeichert werden der Name des Vertreters des Exporteurs, der Maße, Bestand oder Preis einer Platte mitgeteilt hat, wie und wann dies geschah und wo der Nachweis liegt; dies wird nicht automatisch gelöscht. Käufern wird nur der Tag der Mitteilung angezeigt, nicht der Name, der Weg oder der Nachweis.",
          "Wenn Sie ein Foto auswählen, um eine Platte in Ihren eigenen Räumen zu sehen, wird es auf Ihrem Telefon verkleinert, Zusatzdaten wie der Standort werden entfernt, und es wird nur an unseren Server übermittelt, um die angetippte Fläche zu finden. Es wird nicht gespeichert, nicht an einen anderen Dienst weitergegeben und nicht an den Exporteur gesendet; das Bild mit dem Stein entsteht auf Ihrem Telefon. Bitte keine Personen oder Dokumente fotografieren.",
        ],
      },
      {
        baslik: "Vertreter des Herstellers (Freigabelink und Kundenseite)",
        maddeler: [
          "Wenn ein Vertreter des Herstellers die Betriebsanleitung über den Freigabelink freigibt oder Änderungen verlangt, werden Name, Funktion, Entscheidung, Anmerkung und Zeitpunkt gespeichert. Wurde die Freigabe auf anderem Weg erteilt, speichert der Betreiber dieses Dienstes dieselben Angaben, die Art der Erteilung und eine Beschreibung des Nachweises. Zweck ist der Nachweis, wer die Betriebsanleitung freigegeben hat.",
          "Name und Funktion der freigebenden Person sowie das Freigabedatum stehen in der HTML-Fassung der Betriebsanleitung und im Sicherheitsblatt; beide kann jeder sehen, der die Produktseite öffnet. Sie stehen auch auf der Kundenseite des Herstellers und in der Konformitätsakte.",
          "Nach Ablauf des Freigabelinks werden darüber Name, Funktion und Anmerkung nicht mehr angezeigt. Der Freigabeeintrag wird zusammen mit der Betriebsanleitung aufbewahrt und nicht automatisch gelöscht.",
          "Auch bei der Freigabe des 3D-Modells und der Teileliste auf der Produktseite durch den Hersteller werden Name, Funktion, Freigabedatum und eine Beschreibung des Nachweises gespeichert. Dieser Name wird auf der Produktseite nicht angezeigt; der Eintrag wird nicht gelöscht.",
          "Wer die Kundenseite öffnet, wird nicht nach dem Namen gefragt. Der Text der von dort gesendeten Anliegen und angehängte PDF-Dateien werden gespeichert.",
        ],
      },
    ],
    isletici: "Betreiber dieses Dienstes",
    iletisim: (a) => `Fragen: ${a}`,
    iletisimYok: "Bei Fragen wenden Sie sich bitte an die Service-Adresse des Maschinenherstellers.",
    guncelleme: `Stand: ${GIZLILIK_TARIHI}`,
  },
  fr: {
    baslik: "Confidentialité",
    giris:
      "Cette page explique quelles informations sont traitées sur la page du produit ouverte avec le QR code de la machine. En bref : nous ne demandons et n’enregistrons aucune information qui vous identifie directement, comme votre nom ou votre numéro de téléphone. Si vous approuvez des notices pour un fabricant, consultez la dernière section.",
    bolumler: [
      {
        baslik: "Ce que nous ne collectons pas",
        maddeler: [
          "Votre nom, votre numéro de téléphone, votre adresse e-mail, votre adresse postale et votre position ne sont ni demandés ni enregistrés.",
          "Il n’y a ni compte ni connexion. Aucun cookie n’est utilisé.",
          "Votre adresse IP n’est pas enregistrée telle quelle (seule une empreinte irréversible est conservée pour limiter le nombre de demandes, voir ci-dessous).",
        ],
      },
      {
        baslik: "Ce que nous conservons",
        maddeler: [
          "Un numéro de session aléatoire : il reste dans l’onglet du navigateur et il est supprimé du navigateur à la fermeture de l’onglet. Le même numéro est aussi enregistré dans la base de données avec les actions ci-dessous ; il n’est associé ni à votre nom ni à une autre information d’identité.",
          "La page de produit ouverte, la langue de la page (pour les questions à l’assistant, la langue dans laquelle vous écrivez) et un code pays à deux lettres (déduit de l’adresse IP à cet instant ; l’IP n’est pas enregistrée).",
          "Le type et l’heure de l’action : page ouverte, notice téléchargée, quelle section de la notice a été ouverte, question posée, transmission au service, vue 3D, bouton de réalité augmentée touché, bouton de devis ou de pièce de rechange touché.",
          "Si vous touchez le bouton de réalité augmentée (RA), de devis ou de pièce de rechange, le fabricant peut en être informé avec le nom du produit, le code pays et la langue de la page ; si vous avez ouvert la page depuis le lien d’un revendeur, celui-ci est enregistré et peut aussi être informé. Votre identité n’est pas connue et ne figure pas dans la notification.",
          "Pour les questions posées à l’assistant, non pas le texte de la question mais seulement un résumé du sujet (par exemple un code d’erreur ou un titre de section de la notice), et si la réponse provenait de la notice, comportait un risque ou a été transmise au service ; ainsi que le nombre et le volume des appels à l’IA (jetons utilisés).",
        ],
      },
      {
        baslik: "Assistant de service",
        maddeler: [
          "Votre question est traitée uniquement pour chercher une réponse dans la notice approuvée par le fabricant ; le texte de la question n’est pas enregistré dans ce système.",
          "Si un service d’IA est activé dans le système, votre question et les messages précédents de la même conversation lui sont transmis pour trouver la bonne section de la notice et rédiger la réponse ; les adresses e-mail et les numéros de téléphone y sont masqués, mais pas les autres informations comme les noms ou les adresses. Ce service peut fonctionner sur des serveurs situés hors de l’Union européenne et traiter le texte selon ses propres règles.",
          "Si vous écrivez dans une autre langue que celle de la notice, votre question et la réponse sont traduites par le même service.",
          "Si vous envoyez une photo, elle est réduite sur votre téléphone, les données complémentaires comme la position sont supprimées, et elle est transmise au même service uniquement pour lire l’écran ou reconnaître la pièce. La photo n’est pas enregistrée dans ce système. Ne photographiez ni personnes, ni documents, ni plaques d’immatriculation.",
          "N’indiquez ni nom, ni numéro de téléphone, ni adresse e-mail dans votre question.",
        ],
      },
      {
        baslik: "Contact avec le service",
        maddeler: [
          "Lorsque l’assistant vous oriente vers le service, ou lorsque vous touchez « Transmettre au service », un court résumé en turc de votre conversation est préparé (par le service d’IA s’il est activé). Le résumé n’est pas enregistré ; il vous est montré et n’arrive au service que si vous l’envoyez.",
          "Les boutons « Contacter le service » et « Demander un exemplaire imprimé » ouvrent votre propre WhatsApp ou votre application e-mail. L’échange a lieu directement avec le fabricant ; il ne passe pas par ce système et n’y est pas enregistré.",
          "Lorsque vous touchez un bouton pour envoyer un message au service, demander une pièce de rechange ou un exemplaire imprimé, un numéro de demande est créé ; ce numéro, le produit, le type de demande, la pièce sélectionnée ou le code d’erreur, le code pays, la langue de la page et l’heure sont enregistrés dans la liste des demandes du fabricant. Le texte de votre message et votre identité ne sont pas enregistrés.",
        ],
      },
      {
        baslik: "Finalité et lieu",
        maddeler: [
          "Les informations servent de statistiques qui ne peuvent pas être reliées à une personne, afin que le fabricant améliore sa notice et son service (nombre d’ouvertures de la page, sujets des questions). L’appui sur les boutons RA, devis et pièce de rechange peut aussi être signalé au fabricant et au revendeur pour informer leur service commercial.",
          "Pour éviter les abus, l’adresse IP est utilisée brièvement afin de limiter le nombre de questions, de photos, de résumés pour le service, de demandes et de téléchargements. L’adresse IP elle-même n’est pas enregistrée ; pour les compteurs de questions, de photos, de résumés et de demandes ainsi que ceux du showroom de pierre, des empreintes irréversibles distinctes de l’adresse IP et du numéro de session, calculées avec une clé secrète, sont conservées dans la base de données. Les compteurs de plus d’un jour sont supprimés automatiquement de temps à autre, à mesure que de nouvelles requêtes arrivent.",
          "Les données sont conservées sur des serveurs situés dans l’Union européenne (pour les questions transmises au service d’IA, voir ci-dessus).",
          "Durée de conservation : les enregistrements d’activité et les résumés des questions sont conservés 13 mois au maximum ; ceux des boutons de réalité augmentée, de devis et de pièces de rechange, 24 mois au maximum. L’enregistrement d’une demande et le PDF qui y est joint sont supprimés 24 mois après la clôture de la demande ; les demandes ouvertes ne sont pas supprimées. Les enregistrements arrivés à échéance sont supprimés automatiquement ; les demandes peuvent subsister encore un certain temps dans nos copies de sauvegarde.",
        ],
      },
      {
        baslik: "Showroom de pierre naturelle",
        maddeler: [
          "Lorsque la page d’une tranche de pierre ou un récapitulatif de devis est ouvert, ou que le bouton WhatsApp ou e-mail est touché, cela est compté : la tranche concernée, le type et l’heure de l’action, la langue de la page et le numéro de session aléatoire. Le pays et l’adresse IP n’y figurent pas ; le showroom d’exemple n’est pas compté.",
          "Les dimensions que vous saisissez, le message préparé et votre identité ne sont pas enregistrés. Le message s’ouvre dans votre propre application et va directement à l’exportateur. Le lien du récapitulatif contient vos dimensions ; toute personne avec qui vous le partagez peut les voir.",
          "Ces comptages sont conservés 13 mois au maximum, puis supprimés automatiquement. Le nom du représentant de l’exportateur qui a communiqué les dimensions, le stock ou le prix d’une tranche, la manière et la date de cette communication et l’emplacement du justificatif sont enregistrés et ne sont pas supprimés automatiquement. Les acheteurs ne voient que le jour de la communication, pas le nom, ni le moyen, ni le justificatif.",
          "Si vous choisissez une photo pour voir une tranche chez vous, elle est réduite sur votre téléphone, les données complémentaires comme la position sont supprimées, et elle est envoyée à notre serveur uniquement pour trouver la surface que vous touchez. Elle n’est ni enregistrée, ni transmise à un autre service, ni envoyée à l’exportateur ; l’image avec la pierre est créée sur votre téléphone. Ne photographiez ni personnes ni documents.",
        ],
      },
      {
        baslik: "Représentants du fabricant (lien d’approbation et page client)",
        maddeler: [
          "Lorsque le représentant du fabricant approuve la notice ou demande des modifications via le lien d’approbation, son nom, sa fonction, sa décision, sa remarque et la date et l’heure sont enregistrés. Si l’approbation a été donnée par un autre moyen, l’exploitant de ce service enregistre les mêmes informations, la manière dont elle a été donnée et une description de la preuve. Le but est de prouver qui a approuvé la notice.",
          "Le nom et la fonction de la personne qui a approuvé la notice ainsi que la date d’approbation figurent dans la copie HTML de la notice et dans la fiche de sécurité, visibles par toute personne qui ouvre la page du produit. Ils figurent aussi sur la page client du fabricant et dans le dossier de conformité.",
          "Une fois le lien d’approbation expiré, il n’affiche plus le nom, la fonction ni la remarque. L’enregistrement de l’approbation est conservé avec la notice et n’est pas supprimé automatiquement.",
          "Lorsque le fabricant approuve le modèle 3D et la liste des pièces de la page du produit, le nom, la fonction, la date d’approbation et une description de la preuve sont aussi enregistrés. Ce nom n’est pas affiché sur la page du produit ; l’enregistrement n’est pas supprimé.",
          "Le nom des personnes qui ouvrent la page client n’est pas demandé. Le texte des demandes envoyées depuis cette page et les PDF joints sont conservés.",
        ],
      },
    ],
    isletici: "Ce service en ligne est exploité par\u00a0",
    iletisim: (a) => `Pour vos questions : ${a}`,
    iletisimYok: "Pour vos questions, écrivez à l’adresse de service du fabricant de la machine.",
    guncelleme: `Dernière mise à jour : ${GIZLILIK_TARIHI}`,
  },
  it: {
    baslik: "Privacy",
    giris:
      "Questa pagina spiega quali informazioni vengono trattate nella pagina del prodotto aperta con il codice QR sulla macchina. In breve: non chiediamo e non salviamo informazioni che La identificano direttamente, come il nome o il numero di telefono. Se approva manuali per conto di un fabbricante, consulti l’ultima sezione.",
    bolumler: [
      {
        baslik: "Che cosa non raccogliamo",
        maddeler: [
          "Nome, numero di telefono, indirizzo e-mail, indirizzo postale e posizione non vengono richiesti né salvati.",
          "Non esistono account né accesso. Non vengono usati cookie.",
          "Il Suo indirizzo IP non viene salvato in chiaro (si conserva solo un’impronta irreversibile per limitare il numero di richieste, vedi sotto).",
        ],
      },
      {
        baslik: "Che cosa conserviamo",
        maddeler: [
          "Un numero di sessione casuale: resta nella scheda del browser e viene eliminato dal browser alla chiusura della scheda. Lo stesso numero viene salvato anche nel database insieme alle azioni indicate sotto; non viene associato al Suo nome né ad altri dati identificativi.",
          "Quale pagina del prodotto è stata aperta, la lingua della pagina (per le domande all’assistente, la lingua in cui scrive) e un codice paese di due lettere (ricavato in quel momento dall’indirizzo IP; l’IP non viene salvato).",
          "Il tipo e l’ora dell’azione: pagina aperta, manuale scaricato, quale sezione del manuale è stata aperta, domanda posta, passaggio all’assistenza, vista 3D, pulsante della realtà aumentata toccato, pulsante del preventivo o del ricambio toccato.",
          "Se tocca il pulsante della realtà aumentata (AR), del preventivo o del ricambio, il fabbricante può esserne informato con nome del prodotto, codice del paese e lingua della pagina; se ha aperto la pagina dal link di un rivenditore, questo viene registrato e può essere informato a sua volta. La Sua identità non è nota e non compare nella notifica.",
          "Per le domande all’assistente, non il testo della domanda ma solo una sintesi dell’argomento (per esempio un codice di errore o il titolo di una sezione del manuale) e se la risposta proveniva dal manuale, comportava un rischio o è stata passata all’assistenza; inoltre il numero e la dimensione delle chiamate all’IA (token usati).",
        ],
      },
      {
        baslik: "Assistente di servizio",
        maddeler: [
          "La Sua domanda viene elaborata solo per cercare una risposta nel manuale approvato dal fabbricante; il testo della domanda non viene salvato in questo sistema.",
          "Se nel sistema è attivo un servizio di IA, la Sua domanda e i messaggi precedenti della stessa conversazione vengono trasmessi a quel servizio per trovare la sezione giusta del manuale e scrivere la risposta; gli indirizzi e-mail e i numeri di telefono vengono mascherati, mentre altri dati come nomi o indirizzi no. Questo servizio può funzionare su server fuori dall’Unione europea e trattare il testo secondo le proprie regole.",
          "Se scrive in una lingua diversa da quella del manuale, la domanda e la risposta vengono tradotte dallo stesso servizio.",
          "Se invia una foto, questa viene ridotta sul Suo telefono, i dati aggiuntivi come la posizione vengono rimossi ed è trasmessa allo stesso servizio solo per leggere il display o riconoscere la parte. La foto non viene salvata in questo sistema. Non fotografi persone, documenti o targhe di veicoli.",
          "Non inserisca nella domanda nome, numero di telefono o e-mail.",
        ],
      },
      {
        baslik: "Contatto con l’assistenza",
        maddeler: [
          "Quando l’assistente La indirizza all’assistenza, o quando tocca \"Passa all'assistenza\", viene preparata una breve sintesi in turco della conversazione (dal servizio di IA, se attivo). La sintesi non viene salvata; Le viene mostrata e arriva all’assistenza solo se la invia Lei.",
          "I pulsanti \"Contatta l'assistenza\" e \"Richiedi una copia stampata\" aprono il Suo WhatsApp o la Sua app di posta. Lo scambio avviene direttamente con il fabbricante; non passa da questo sistema e non viene salvato qui.",
          "Quando tocca un pulsante per inviare un messaggio all’assistenza, richiedere un ricambio o una copia stampata, viene creato un numero di richiesta; il numero, il prodotto, il tipo di richiesta, la parte selezionata o il codice di errore, il codice del paese, la lingua della pagina e l’ora vengono salvati nell’elenco delle richieste del fabbricante. Il testo del messaggio e la Sua identità non vengono salvati.",
        ],
      },
      {
        baslik: "Finalità e luogo",
        maddeler: [
          "Le informazioni servono come statistiche non riconducibili a una persona, affinché il fabbricante migliori il manuale e l’assistenza (quante volte è stata aperta la pagina, quali argomenti sono stati chiesti). Il tocco dei pulsanti AR, preventivo e ricambio può essere segnalato anche al fabbricante e al rivenditore per informare il loro reparto vendite.",
          "Per evitare abusi, l’indirizzo IP viene usato per breve tempo per limitare il numero di domande, foto, sintesi per l’assistenza, richieste e download. L’indirizzo IP in sé non viene registrato; per i contatori di domande, foto, sintesi e richieste e per quelli dello showroom di pietra si conservano nel database impronte irreversibili distinte dell’indirizzo IP e del numero di sessione, create con una chiave segreta. I contatori più vecchi di un giorno vengono eliminati automaticamente di tanto in tanto, con l’arrivo di nuovi accessi.",
          "I dati sono conservati su server nell’Unione europea (per le domande trasmesse al servizio di IA, vedi sopra).",
          "Periodo di conservazione: le registrazioni delle attività e le sintesi delle domande vengono conservate al massimo 13 mesi; quelle dei pulsanti di realtà aumentata, preventivo e ricambi al massimo 24 mesi. La registrazione di una richiesta e il PDF allegato vengono eliminati 24 mesi dopo la chiusura della richiesta; le richieste aperte non vengono eliminate. Alla scadenza le registrazioni vengono eliminate automaticamente; le richieste possono restare ancora per qualche tempo nelle nostre copie di backup.",
        ],
      },
      {
        baslik: "Showroom di pietra naturale",
        maddeler: [
          "Quando si apre la pagina di una lastra o il riepilogo di un preventivo, oppure si tocca il pulsante WhatsApp o e-mail, l’azione viene contata: quale lastra, tipo e ora dell’azione, lingua della pagina e numero di sessione casuale. Il Paese e l’indirizzo IP non fanno parte di questa registrazione; lo showroom di esempio non viene contato.",
          "Le misure inserite, il messaggio preparato e la Sua identità non vengono salvati. Il messaggio si apre nella Sua applicazione e va direttamente all’esportatore. Il link al riepilogo contiene le misure; chiunque riceva il link può vederle.",
          "Questi conteggi sono conservati al massimo per 13 mesi, poi vengono eliminati automaticamente. Vengono registrati il nome del rappresentante dell’esportatore che ha comunicato misure, disponibilità o prezzo di una lastra, come e quando li ha comunicati e dove si trova la prova; non vengono eliminati automaticamente. Agli acquirenti viene mostrato solo il giorno della comunicazione, non il nome, il mezzo o la prova.",
          "Se sceglie una foto per vedere una lastra nei Suoi ambienti, la foto viene ridotta sul telefono, i dati aggiuntivi come la posizione vengono eliminati e viene inviata al nostro server solo per trovare la superficie toccata. Non viene conservata, né trasmessa a un altro servizio, né inviata all’esportatore; l’immagine con la pietra viene creata sul telefono. Non fotografi persone o documenti.",
        ],
      },
      {
        baslik: "Rappresentanti del fabbricante (link di approvazione e pagina cliente)",
        maddeler: [
          "Quando il rappresentante del fabbricante approva il manuale o chiede modifiche tramite il link di approvazione, vengono registrati nome, funzione, decisione, nota, data e ora. Se l’approvazione è stata data in altro modo, il gestore di questo servizio registra le stesse informazioni, il modo in cui è stata data e una descrizione della prova. Lo scopo è dimostrare chi ha approvato il manuale.",
          "Il nome e la funzione di chi ha approvato e la data di approvazione compaiono nella copia HTML del manuale e nella scheda di sicurezza, visibili a chiunque apra la pagina del prodotto. Compaiono anche nella pagina cliente del fabbricante e nel fascicolo di conformità.",
          "Dopo la scadenza, il link di approvazione non mostra più il nome, la funzione e la nota. La registrazione dell’approvazione viene conservata insieme al manuale e non viene eliminata automaticamente.",
          "Anche per l’approvazione del modello 3D e dell’elenco dei pezzi della pagina del prodotto da parte del fabbricante vengono registrati nome, funzione, data di approvazione e una descrizione della prova. Questo nome non viene mostrato nella pagina del prodotto; la registrazione non viene eliminata.",
          "A chi apre la pagina cliente non viene chiesto il nome. Il testo delle richieste inviate da quella pagina e i PDF allegati vengono salvati.",
        ],
      },
    ],
    isletici: "Questo servizio online è gestito da",
    iletisim: (a) => `Per domande: ${a}`,
    iletisimYok: "Per domande, scriva all’indirizzo di assistenza del fabbricante della macchina.",
    guncelleme: `Ultimo aggiornamento: ${GIZLILIK_TARIHI}`,
  },
  es: {
    baslik: "Privacidad",
    giris:
      "Esta página explica qué información se trata en la página del producto que se abre con el código QR de la máquina. En resumen: no pedimos ni guardamos información que le identifique directamente, como su nombre o su número de teléfono. Si usted aprueba manuales en nombre de un fabricante, consulte el último apartado.",
    bolumler: [
      {
        baslik: "Lo que no recogemos",
        maddeler: [
          "No se piden ni se guardan su nombre, su teléfono, su correo electrónico, su dirección ni su ubicación.",
          "No hay cuenta ni inicio de sesión. No se usan cookies.",
          "Su dirección IP no se guarda tal cual (solo se conserva un resumen criptográfico irreversible para limitar el número de solicitudes, véase más abajo).",
        ],
      },
      {
        baslik: "Lo que guardamos",
        maddeler: [
          "Un número de sesión aleatorio: permanece en la pestaña del navegador y se borra del navegador al cerrarla. El mismo número se guarda también en la base de datos junto con las acciones indicadas más abajo; no se vincula a su nombre ni a otros datos de identidad.",
          "Qué página de producto se ha abierto, el idioma de la página (en las preguntas al asistente, el idioma en que escribe) y un código de país de dos letras (se deduce en ese momento de la dirección IP; la IP no se guarda).",
          "El tipo y la hora de la acción: página abierta, manual descargado, qué sección del manual se ha abierto, pregunta realizada, transferencia al servicio, vista 3D, botón de realidad aumentada pulsado, botón de presupuesto o de repuesto pulsado.",
          "Si toca el botón de realidad aumentada (RA), de presupuesto o de repuesto, se puede avisar al fabricante con el nombre del producto, el código del país y el idioma de la página; si abrió la página desde el enlace de un distribuidor, este queda registrado y también puede recibir el aviso. No se sabe quién es usted y no figura en el aviso.",
          "En las preguntas al asistente, no el texto de la pregunta, sino solo un resumen del tema (por ejemplo, un código de error o el título de un apartado del manual), y si la respuesta procedía del manual, implicaba un riesgo o se transfirió al servicio; además, el número y el tamaño de las llamadas a la IA (tokens usados).",
        ],
      },
      {
        baslik: "Asistente de servicio",
        maddeler: [
          "Su pregunta se trata únicamente para buscar una respuesta en el manual aprobado por el fabricante; el texto de la pregunta no se guarda en este sistema.",
          "Si en el sistema hay un servicio de IA activo, su pregunta y los mensajes anteriores de la misma conversación se envían a ese servicio para encontrar el apartado correcto del manual y redactar la respuesta; se ocultan las direcciones de correo y los números de teléfono, pero no otros datos como nombres o direcciones. Ese servicio puede funcionar en servidores fuera de la Unión Europea y tratar el texto según sus propias normas.",
          "Si escribe en un idioma distinto al del manual, el mismo servicio traduce su pregunta y la respuesta.",
          "Si envía una foto, se reduce en su teléfono, se eliminan los datos adicionales como la ubicación y se envía al mismo servicio solo para leer la pantalla o reconocer la pieza. La foto no se guarda en este sistema. No fotografíe personas, documentos ni matrículas de vehículos.",
          "No escriba en la pregunta su nombre, su teléfono ni su correo electrónico.",
        ],
      },
      {
        baslik: "Contacto con el servicio",
        maddeler: [
          "Cuando el asistente le remite al servicio, o cuando usted toca \"Pasar al servicio técnico\", se prepara un breve resumen en turco de la conversación (con el servicio de IA, si está activo). El resumen no se guarda; se le muestra a usted y solo llega al servicio si usted lo envía.",
          "Los botones \"Contactar con el servicio\" y \"Solicitar una copia impresa\" abren su propio WhatsApp o su aplicación de correo. La comunicación es directamente con el fabricante; no pasa por este sistema ni se guarda aquí.",
          "Cuando toca un botón para enviar un mensaje al servicio técnico, solicitar un repuesto o una copia impresa, se crea un número de solicitud; el número, el producto, el tipo de solicitud, la pieza seleccionada o el código de error, el código de país, el idioma de la página y la hora se guardan en la lista de solicitudes del fabricante. El texto de su mensaje y su identidad no se guardan.",
        ],
      },
      {
        baslik: "Finalidad y lugar",
        maddeler: [
          "La información se usa como estadística que no puede vincularse a una persona, para que el fabricante mejore su manual y su servicio (cuántas veces se ha abierto la página, qué temas se han preguntado). La pulsación de los botones de RA, presupuesto y repuesto también puede comunicarse al fabricante y al distribuidor para informar a su equipo de ventas.",
          "Para evitar abusos, la dirección IP se usa brevemente para limitar el número de preguntas, fotos, resúmenes para el servicio, solicitudes y descargas. La propia dirección IP no se registra; para los contadores de preguntas, fotos, resúmenes para el servicio y solicitudes y para los del showroom de piedra se guardan en la base de datos resúmenes criptográficos irreversibles e independientes de la dirección IP y del número de sesión, creados con una clave secreta. Los contadores de más de un día se borran automáticamente de vez en cuando, a medida que llegan nuevas peticiones.",
          "Los datos se guardan en servidores de la Unión Europea (para las preguntas enviadas al servicio de IA, véase más arriba).",
          "Plazo de conservación: los registros de actividad y los resúmenes de las preguntas se conservan 13 meses como máximo; los de los botones de realidad aumentada, presupuesto y repuestos, 24 meses como máximo. El registro de una solicitud y el PDF adjunto se borran 24 meses después de cerrarla; las solicitudes abiertas no se borran. Al vencer el plazo, los registros se borran automáticamente; las solicitudes pueden permanecer un tiempo más en nuestras copias de seguridad.",
        ],
      },
      {
        baslik: "Showroom de piedra natural",
        maddeler: [
          "Cuando se abre la página de una tabla de piedra o el resumen de un presupuesto, o se toca el botón de WhatsApp o de correo electrónico, se cuenta: qué tabla, el tipo y la hora de la acción, el idioma de la página y el número de sesión aleatorio. El país y la dirección IP no forman parte de este registro; el showroom de ejemplo no se cuenta.",
          "Las medidas que introduce, el mensaje preparado y su identidad no se guardan. El mensaje se abre en su propia aplicación y va directamente al exportador. El enlace del resumen contiene sus medidas; cualquier persona con quien lo comparta puede verlas.",
          "Estos recuentos se conservan como máximo 13 meses y después se eliminan automáticamente. Se guardan el nombre del representante del exportador que comunicó las medidas, las existencias o el precio de una tabla, cómo y cuándo los comunicó y dónde está la prueba; no se eliminan automáticamente. A los compradores solo se les muestra el día de la comunicación, no el nombre, el medio ni la prueba.",
          "Si elige una foto para ver una tabla en su propio espacio, se reduce en su teléfono, se eliminan datos adicionales como la ubicación y se envía a nuestro servidor solo para encontrar la superficie que toca. No se guarda, no se transmite a otro servicio ni se envía al exportador; la imagen con la piedra se crea en su teléfono. No fotografíe personas ni documentos.",
        ],
      },
      {
        baslik: "Representantes del fabricante (enlace de aprobación y página del cliente)",
        maddeler: [
          "Cuando el representante del fabricante aprueba el manual o solicita cambios mediante el enlace de aprobación, se registran su nombre, cargo, decisión, nota y la fecha y hora. Si la aprobación se dio por otra vía, quien opera este servicio registra los mismos datos, cómo se dio y una descripción de la prueba. El objetivo es demostrar quién aprobó el manual.",
          "El nombre y el cargo de quien aprobó el manual y la fecha de aprobación aparecen en la copia HTML del manual y en la hoja de seguridad, visibles para cualquiera que abra la página del producto. También aparecen en la página del cliente del fabricante y en el expediente de conformidad.",
          "Cuando caduca el enlace de aprobación, deja de mostrar el nombre, el cargo y la nota. El registro de aprobación se conserva junto con el manual y no se borra automáticamente.",
          "Cuando el fabricante aprueba el modelo 3D y la lista de piezas de la página del producto, también se registran el nombre, el cargo, la fecha de aprobación y una descripción de la prueba. Este nombre no se muestra en la página del producto; el registro no se borra.",
          "A quien abre la página del cliente no se le pide el nombre. Se guardan el texto de las solicitudes enviadas desde esa página y los PDF adjuntos.",
        ],
      },
    ],
    isletici: "Este servicio en línea está operado por",
    iletisim: (a) => `Para preguntas: ${a}`,
    iletisimYok: "Para preguntas, escriba a la dirección de servicio del fabricante de la máquina.",
    guncelleme: `Última actualización: ${GIZLILIK_TARIHI}`,
  },
  ar: {
    baslik: "الخصوصية",
    giris:
      "توضح هذه الصفحة المعلومات التي تُعالج في صفحة المنتج التي تُفتح برمز QR الموجود على الآلة. باختصار: لا نطلب ولا نحفظ معلومات تعرّف بك مباشرة، مثل اسمك أو رقم هاتفك. إذا كنت تعتمد أدلةً نيابةً عن شركة مصنّعة فراجع القسم الأخير.",
    bolumler: [
      {
        baslik: "ما لا نجمعه",
        maddeler: [
          "لا يُطلب ولا يُحفظ اسمك أو رقم هاتفك أو بريدك الإلكتروني أو عنوانك أو موقعك.",
          "لا يوجد حساب ولا تسجيل دخول. ولا تُستخدم ملفات تعريف الارتباط.",
          "لا يُحفظ عنوان IP الخاص بك كما هو (تُحفظ فقط بصمة لا يمكن عكسها للحد من عدد الطلبات، انظر أدناه).",
        ],
      },
      {
        baslik: "ما نحتفظ به",
        maddeler: [
          "رقم جلسة عشوائي: يبقى في علامة تبويب المتصفح ويُحذف من المتصفح عند إغلاقها. ويُحفظ الرقم نفسه أيضًا في قاعدة البيانات مع سجلات الإجراءات أدناه؛ ولا يُربط باسمك ولا بأي بيانات هوية أخرى.",
          "صفحة المنتج التي فُتحت، ولغة الصفحة (وفي الأسئلة الموجهة إلى المساعد: اللغة التي تكتب بها)، ورمز البلد المكوّن من حرفين (يُستنتج من عنوان IP في تلك اللحظة؛ ولا يُحفظ العنوان).",
          "نوع الإجراء ووقته: فتح الصفحة، تنزيل الدليل، أي قسم من الدليل فُتح، طرح سؤال، التحويل إلى الخدمة، العرض ثلاثي الأبعاد، لمس زر الواقع المعزز، لمس زر عرض السعر أو قطعة الغيار.",
          "إذا لمست زر الواقع المعزز (AR) أو عرض السعر أو قطعة الغيار فقد تُبلَّغ الشركة المصنّعة بذلك مع اسم المنتج ورمز البلد ولغة الصفحة؛ وإذا فتحت الصفحة من رابط موزّع فيُسجَّل ذلك الموزّع وقد يُبلَّغ هو أيضًا. هويتك غير معروفة ولا تظهر في الإشعار.",
          "في الأسئلة الموجهة إلى المساعد لا يُحفظ نص السؤال، بل ملخص الموضوع فقط (مثل رمز خطأ أو عنوان قسم في الدليل)، وما إذا كانت الإجابة من الدليل أو تتضمن خطرًا أو حُوّلت إلى الخدمة؛ وكذلك عدد استدعاءات الذكاء الاصطناعي وحجمها (عدد الرموز المستخدمة).",
        ],
      },
      {
        baslik: "مساعد الخدمة",
        maddeler: [
          "يُعالج سؤالك فقط للبحث عن إجابة في الدليل المعتمد من الشركة المصنّعة؛ ولا يُحفظ نص السؤال في هذا النظام.",
          "إذا كانت خدمة ذكاء اصطناعي مفعّلة في النظام، فيُرسل سؤالك والرسائل السابقة في المحادثة نفسها إلى تلك الخدمة لإيجاد القسم الصحيح في الدليل وكتابة الإجابة؛ وتُحجب عناوين البريد الإلكتروني وأرقام الهواتف، ولا تُحجب البيانات الأخرى مثل الأسماء والعناوين. وقد تعمل هذه الخدمة على خوادم خارج الاتحاد الأوروبي وتعالج النص وفق قواعدها الخاصة.",
          "إذا كتبت بلغة مختلفة عن لغة الدليل، فتترجم الخدمة نفسها سؤالك والإجابة.",
          "إذا أرسلت صورة، فتُصغَّر على هاتفك وتُحذف منها البيانات الإضافية مثل الموقع، ثم تُرسل إلى الخدمة نفسها فقط لقراءة الشاشة أو التعرف على الجزء. لا تُحفظ الصورة في هذا النظام. لا تصوّر أشخاصًا أو مستندات أو لوحات مركبات.",
          "يُرجى عدم كتابة اسمك أو رقم هاتفك أو بريدك الإلكتروني في السؤال.",
        ],
      },
      {
        baslik: "التواصل مع الخدمة",
        maddeler: [
          "عندما يوجّهك المساعد إلى الخدمة أو عندما تلمس \"تحويل إلى مركز الخدمة\"، يُعد ملخص قصير باللغة التركية لمحادثتك (بواسطة خدمة الذكاء الاصطناعي إن كانت مفعّلة). لا يُحفظ الملخص؛ بل يُعرض عليك ولا يصل إلى الخدمة إلا إذا أرسلته بنفسك.",
          "يفتح زرّا \"تواصل مع مركز الخدمة\" و\"طلب نسخة مطبوعة\" تطبيق واتساب أو البريد الإلكتروني الخاص بك. وتتم المراسلة مباشرة مع الشركة المصنّعة؛ ولا تمر عبر هذا النظام ولا تُحفظ فيه.",
          "عند لمس زر لإرسال رسالة إلى الخدمة أو لطلب قطعة غيار أو نسخة مطبوعة يُنشأ رقم طلب؛ ويُحفظ الرقم والمنتج ونوع الطلب والجزء المحدد أو رمز الخطأ ورمز البلد ولغة الصفحة والوقت في قائمة طلبات الشركة المصنّعة. لا يُحفظ نص رسالتك ولا هويتك.",
        ],
      },
      {
        baslik: "الغرض والمكان",
        maddeler: [
          "تُستخدم المعلومات كإحصاءات لا يمكن ربطها بشخص، كي تحسّن الشركة المصنّعة دليلها وخدمتها (عدد مرات فتح الصفحة والموضوعات التي سُئل عنها). وقد يُبلَّغ أيضًا كل من الشركة المصنّعة والموزّع بلمس أزرار الواقع المعزز وعرض السعر وقطعة الغيار لإعلام فريق المبيعات لديهما.",
          "لمنع إساءة الاستخدام، يُستخدم عنوان IP لفترة قصيرة للحد من عدد الأسئلة والصور وملخصات الخدمة والطلبات والتنزيلات. لا يُسجَّل عنوان IP نفسه؛ وتُحفظ في قاعدة البيانات لعدّادات الأسئلة والصور والملخصات والطلبات ومعرض الحجر بصمات منفصلة لا يمكن عكسها لعنوان IP ولرقم الجلسة، تُنشأ بمفتاح سري. وتُحذف العدّادات الأقدم من يوم واحد تلقائيًا من حين إلى آخر مع ورود اتصالات جديدة.",
          "تُحفظ البيانات على خوادم في الاتحاد الأوروبي (بالنسبة إلى الأسئلة المرسلة إلى خدمة الذكاء الاصطناعي، انظر أعلاه).",
          "مدة الحفظ: تُحفظ سجلات الاستخدام وملخصات الأسئلة 13 شهرًا كحد أقصى، وتُحفظ سجلات أزرار الواقع المعزز وعرض السعر وقطع الغيار 24 شهرًا كحد أقصى. ويُحذف سجل الطلب وملف PDF المرفق به بعد 24 شهرًا من إغلاق الطلب، ولا تُحذف الطلبات المفتوحة. وتُحذف السجلات تلقائيًا بعد انتهاء مدتها، وقد تبقى الطلبات في نسخنا الاحتياطية مدة إضافية.",
        ],
      },
      {
        baslik: "معرض الحجر الطبيعي",
        maddeler: [
          "عند فتح صفحة لوح حجري أو ملخص عرض سعر، أو عند الضغط على زر واتساب أو البريد الإلكتروني، يُحتسب ذلك: أي لوح، ونوع الإجراء ووقته، ولغة الصفحة، ورقم الجلسة العشوائي. لا يتضمن هذا السجل البلد ولا عنوان IP، ولا يُحتسب المعرض النموذجي.",
          "لا تُحفظ المقاسات التي تكتبها ولا الرسالة المُعدّة ولا هويتك. تُفتح الرسالة في تطبيقك وتذهب مباشرة إلى المصدّر. يحمل رابط ملخص العرض مقاساتك، ويمكن لكل من تشاركه الرابط أن يراها.",
          "تُحفظ هذه الأعداد مدة أقصاها 13 شهرًا ثم تُحذف تلقائيًا. ويُسجَّل اسم ممثل المصدّر الذي أبلغ عن مقاسات اللوح أو مخزونه أو سعره، وكيف ومتى أبلغ عنها، ومكان حفظ الدليل، ولا يُحذف ذلك تلقائيًا. لا يظهر للمشترين سوى يوم الإبلاغ، ولا يظهر الاسم ولا طريقة الإبلاغ ولا الدليل.",
          "إذا اخترت صورة لمشاهدة اللوح في مكانك، فتُصغَّر على هاتفك وتُحذف منها البيانات الإضافية مثل الموقع، ثم تُرسل إلى خادمنا فقط للعثور على السطح الذي تلمسه. لا تُحفظ الصورة ولا تُنقل إلى خدمة أخرى ولا تُرسل إلى المُصدِّر؛ وتُنشأ الصورة التي يظهر فيها الحجر على هاتفك. لا تصوّر أشخاصًا أو مستندات.",
        ],
      },
      {
        baslik: "ممثلو الشركة المصنّعة (رابط الاعتماد وصفحة العميل)",
        maddeler: [
          "عندما يعتمد ممثل الشركة المصنّعة الدليل أو يطلب تعديلات عبر رابط الاعتماد، يُسجَّل اسمه ومسمّاه الوظيفي وقراره وملاحظته والوقت. وإذا أُعطي الاعتماد بطريقة أخرى، تسجّل الجهة المشغّلة لهذه الخدمة المعلومات نفسها وطريقة إعطائه ووصفًا لما يُثبت ذلك. والغرض هو إثبات من اعتمد الدليل.",
          "يظهر اسم من اعتمد الدليل ومسمّاه الوظيفي وتاريخ الاعتماد في نسخة HTML من الدليل وفي ورقة السلامة، ويمكن لكل من يفتح صفحة المنتج رؤيتها. كما تظهر في صفحة العميل الخاصة بالشركة المصنّعة وفي ملف المطابقة.",
          "بعد انتهاء صلاحية رابط الاعتماد لا يعرض الرابط الاسم ولا المسمّى الوظيفي ولا الملاحظة. ويُحفظ سجل الاعتماد مع الدليل ولا يُحذف تلقائيًا.",
          "عند اعتماد الشركة المصنّعة للنموذج ثلاثي الأبعاد وقائمة القطع في صفحة المنتج يُسجَّل أيضًا اسم المعتمِد ومسمّاه الوظيفي وتاريخ الاعتماد ووصف الإثبات. لا يظهر هذا الاسم في صفحة المنتج، ولا يُحذف السجل.",
          "لا يُطلب اسم من يفتح صفحة العميل. ويُحفظ نص الطلبات المرسلة من تلك الصفحة وملفات PDF المرفقة بها.",
        ],
      },
    ],
    isletici: "الجهة المشغّلة لهذه الخدمة",
    iletisim: (a) => `للأسئلة: ${a}`,
    iletisimYok: "للأسئلة، راسل عنوان خدمة الشركة المصنّعة للآلة.",
    guncelleme: `آخر تحديث: ${GIZLILIK_TARIHI}`,
  },
};
