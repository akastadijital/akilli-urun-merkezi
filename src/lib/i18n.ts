import type { Locale, SayfaDili } from "./types";

/** Asistanın kaynak kılavuz dilleri (bkz. types.ts `Locale`). */
export const locales: Locale[] = ["tr", "en", "de"];
/** Sayfa dilleri, dil seçicideki sırayla. */
export const sayfaDilleri: SayfaDili[] = ["tr", "en", "de", "fr", "it", "es", "ar"];
export const defaultLocale: Locale = "en";

export const kaynakDiliMi = (d: string): d is Locale => (locales as string[]).includes(d);
export const sayfaDiliMi = (d: string | null | undefined): d is SayfaDili => (sayfaDilleri as string[]).includes(d ?? "");
export const yon = (d: string): "rtl" | "ltr" => (d === "ar" ? "rtl" : "ltr");

/** Accept-Language başlığından desteklenen ilk sayfa dilini seçer. */
export function pickLocale(acceptLanguage: string | null): SayfaDili {
  if (!acceptLanguage) return defaultLocale;
  const tags = acceptLanguage
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.split(";").map((x) => x.trim());
      const qParam = params.find((p) => /^q\s*=/i.test(p));
      const q = qParam ? Number(qParam.split("=")[1]) : 1;
      return { tag: tag.toLowerCase(), q: Number.isFinite(q) ? q : 0 };
    })
    .filter((t) => t.tag && t.q > 0) // q=0: "kabul etmiyorum"
    .sort((a, b) => b.q - a.q); // kararlı sıralama: eşit q'da başlıktaki sıra korunur
  for (const { tag } of tags) {
    const base = tag.split("-")[0];
    if (sayfaDiliMi(base)) return base;
  }
  return defaultLocale;
}

/** Sayfanın dili: kullanıcı dil seçiciden seçtiyse (`?dil=fr`) o, yoksa telefonun dili. */
export function sayfaDiliSec(secilen: string | string[] | undefined, acceptLanguage: string | null): { dil: SayfaDili; elle: boolean } {
  const s = Array.isArray(secilen) ? secilen[0] : secilen;
  return sayfaDiliMi(s) ? { dil: s, elle: true } : { dil: pickLocale(acceptLanguage), elle: false };
}

/** Bir dilin adı başka bir dilde ("Almanca", "German", "Allemand"). */
export const dilAdi = (kod: SayfaDili, hangiDilde: SayfaDili): string => DIL_ADI[hangiDilde][kod];

// Intl.DisplayNames yerine sabit tablo: sunucu ve telefon aynı metni üretir (hidrasyon farkı olmaz).
const DIL_ADI: Record<SayfaDili, Record<SayfaDili, string>> = {
  tr: { tr: "Türkçe", en: "İngilizce", de: "Almanca", fr: "Fransızca", it: "İtalyanca", es: "İspanyolca", ar: "Arapça" },
  en: { tr: "Turkish", en: "English", de: "German", fr: "French", it: "Italian", es: "Spanish", ar: "Arabic" },
  de: { tr: "Türkisch", en: "Englisch", de: "Deutsch", fr: "Französisch", it: "Italienisch", es: "Spanisch", ar: "Arabisch" },
  fr: { tr: "turc", en: "anglais", de: "allemand", fr: "français", it: "italien", es: "espagnol", ar: "arabe" },
  it: { tr: "turco", en: "inglese", de: "tedesco", fr: "francese", it: "italiano", es: "spagnolo", ar: "arabo" },
  es: { tr: "turco", en: "inglés", de: "alemán", fr: "francés", it: "italiano", es: "español", ar: "árabe" },
  ar: { tr: "التركية", en: "الإنجليزية", de: "الألمانية", fr: "الفرنسية", it: "الإيطالية", es: "الإسبانية", ar: "العربية" },
};

type Dict = {
  passport: string;
  tabs: { kilavuz: string; asistan: string; uc: string };
  tabsLabel: string;
  language: string;
  detected: string;
  chosen: string;
  model: string;
  serial: string;
  revision: string;
  downloadPdf: string;
  downloadHtml: string;
  safetySheet: string;
  safetyHead: string;
  safetyGeneral: string;
  previousRevisions: string;
  documents: string;
  /** Kılavuz istenen dilde yoksa gösterilen dil için uyarı */
  manualOtherLanguage: (language: string) => string;
  printedCopy: string;
  printedMessage: (product: string, model: string, dil: string, revizyon: string) => string;
  declaration: string;
  privacy: string;
  manual: string;
  assistantTitle: string;
  contactService: string;
  serviceMessage: (product: string, model: string) => string;
  chooseProduct: string;
  /** Kılavuzu bizde olmayan ya da henüz yayınlanmamış ürün */
  noManual: string;
  requestManual: string;
  requestManualMessage: (product: string, model: string) => string;
  /** Sayfa içi kılavuz okuyucu */
  contents: string;
  page: string;
  errorCodes: string;
  riskSection: string;
  manualLoading: string;
  manualFailed: string;
  view3dFailed: string;
  /** Sayfa çeviri kılavuzu gösterirken: asistanın sayfa numaraları hangi kılavuza ait */
  assistantManualLanguage: (dil: string) => string;
};

export const dict: Record<SayfaDili, Dict> = {
  tr: {
    passport: "Dijital ürün pasaportu",
    tabs: { kilavuz: "Kılavuz", asistan: "AI Destek", uc: "3D & AR" },
    tabsLabel: "Ürün merkezi",
    language: "Dil",
    detected: "Telefon dili algılandı: Türkçe",
    chosen: "Dil elle seçildi: Türkçe",
    model: "Model",
    serial: "Seri no",
    revision: "Kılavuz revizyonu",
    downloadPdf: "Kılavuzu indir (PDF)",
    downloadHtml: "Kılavuzu HTML olarak indir",
    safetySheet: "Güvenlik föyü (yazdır)",
    safetyHead: "Güvenlik uyarısı",
    safetyGeneral:
      "Bakım, temizlik veya arıza gidermeden önce makineyi durdurun ve enerjisini kilitleyin (LOTO). Elektrik, basınç, sıcak yüzey, hareketli parça ve emniyet donanımı işlerini yalnızca yetkili teknisyen yapar. Emniyet donanımını devre dışı bırakmayın.",
    previousRevisions: "Önceki revizyonlar",
    documents: "Belgeler",
    manualOtherLanguage: (l) => `Bu dilde kılavuz henüz yok; kılavuzun dili: ${l}.`,
    printedCopy: "Basılı kopya iste",
    printedMessage: (p, m, d, r) => `Merhaba, ${p} (${m}) kılavuzunun basılı kopyasını istiyorum. Dil: ${d}, revizyon: ${r}. Teslimat adresi: `,
    declaration: "AB uygunluk beyanı",
    privacy: "Gizlilik",
    manual: "Kullanım kılavuzu",
    assistantTitle: "Sorun mu var?",
    contactService: "Servise ulaşın",
    serviceMessage: (p, m) => `Merhaba, ${p} (${m}) için servis desteği istiyorum.`,
    chooseProduct: "Ürününüzü seçin",
    noManual: "Bu sayfada kullanım kılavuzu yok. Makineyi kullanmadan önce üreticinin kılavuzunu okuyun.",
    requestManual: "Kılavuzu iste",
    requestManualMessage: (p, m) => `Merhaba, ${p} (${m}) için kullanım kılavuzunu istiyorum.`,
    contents: "İçindekiler",
    page: "Sayfa",
    errorCodes: "Hata kodları",
    riskSection: "RİSK: Yetkili teknisyen olmadan işlem yapmayın.",
    manualLoading: "Kılavuz açılıyor…",
    manualFailed: "Kılavuz metni şu an açılamadı. Aşağıdaki bağlantılardan indirebilirsiniz.",
    view3dFailed: "3D görünüm yüklenemedi. Kılavuz ve asistan çalışmaya devam ediyor.",
    assistantManualLanguage: (dil) => `Asistan, ${dil} kılavuza göre cevap verir; sayfa numaraları o kılavuza aittir.`,
  },
  en: {
    passport: "Digital product passport",
    tabs: { kilavuz: "Manual", asistan: "AI Support", uc: "3D & AR" },
    tabsLabel: "Product hub",
    language: "Language",
    detected: "Phone language detected: English",
    chosen: "Language chosen manually: English",
    model: "Model",
    serial: "Serial",
    revision: "Manual revision",
    downloadPdf: "Download manual (PDF)",
    downloadHtml: "Download manual as HTML",
    safetySheet: "Safety sheet (print)",
    safetyHead: "Safety warning",
    safetyGeneral:
      "Before maintenance, cleaning or troubleshooting, stop the machine and lock out its energy (LOTO). Work on electricity, pressure, hot surfaces, moving parts and safety devices must only be done by a qualified technician. Do not disable safety devices.",
    previousRevisions: "Previous revisions",
    documents: "Documents",
    manualOtherLanguage: (l) => `No manual in this language yet; the manual is in ${l}.`,
    printedCopy: "Request a printed copy",
    printedMessage: (p, m, d, r) => `Hello, I would like a printed copy of the manual for ${p} (${m}). Language: ${d}, revision: ${r}. Delivery address: `,
    declaration: "EU declaration of conformity",
    privacy: "Privacy",
    manual: "Operating instructions",
    assistantTitle: "Having a problem?",
    contactService: "Contact service",
    serviceMessage: (p, m) => `Hello, I need service support for ${p} (${m}).`,
    chooseProduct: "Choose your product",
    noManual: "There are no operating instructions on this page. Read the manufacturer’s operating instructions before using the machine.",
    requestManual: "Request the manual",
    requestManualMessage: (p, m) => `Hello, I would like to request the operating instructions for ${p} (${m}).`,
    contents: "Contents",
    page: "Page",
    errorCodes: "Error codes",
    riskSection: "RISK: Do not proceed without a qualified technician.",
    manualLoading: "Opening the manual…",
    manualFailed: "The manual text could not be opened right now. You can download it from the links below.",
    view3dFailed: "The 3D view could not be loaded. The manual and the assistant still work.",
    assistantManualLanguage: (dil) => `The assistant answers from the ${dil} manual; page numbers refer to that manual.`,
  },
  de: {
    passport: "Digitaler Produktpass",
    tabs: { kilavuz: "Anleitung", asistan: "KI-Support", uc: "3D & AR" },
    tabsLabel: "Produktzentrale",
    language: "Sprache",
    detected: "Telefonsprache erkannt: Deutsch",
    chosen: "Sprache manuell gewählt: Deutsch",
    model: "Modell",
    serial: "Seriennummer",
    revision: "Revision der Anleitung",
    downloadPdf: "Betriebsanleitung herunterladen (PDF)",
    downloadHtml: "Betriebsanleitung als HTML herunterladen",
    safetySheet: "Sicherheitsblatt (drucken)",
    safetyHead: "Sicherheitshinweis",
    safetyGeneral:
      "Vor Wartung, Reinigung oder Störungsbehebung die Maschine stoppen und die Energie sperren (LOTO). Arbeiten an Elektrik, Druck, heißen Oberflächen, beweglichen Teilen und Sicherheitseinrichtungen nur durch eine Fachkraft. Sicherheitseinrichtungen nicht außer Kraft setzen.",
    previousRevisions: "Frühere Revisionen",
    documents: "Dokumente",
    manualOtherLanguage: (l) => `Noch keine Betriebsanleitung in dieser Sprache; Sprache der Anleitung: ${l}.`,
    printedCopy: "Gedrucktes Exemplar anfordern",
    printedMessage: (p, m, d, r) => `Guten Tag, ich möchte ein gedrucktes Exemplar der Betriebsanleitung für ${p} (${m}) anfordern. Sprache: ${d}, Revision: ${r}. Lieferadresse: `,
    declaration: "EU-Konformitätserklärung",
    privacy: "Datenschutz",
    manual: "Betriebsanleitung",
    assistantTitle: "Gibt es ein Problem?",
    contactService: "Service kontaktieren",
    serviceMessage: (p, m) => `Hallo, ich benötige Service-Unterstützung für ${p} (${m}).`,
    chooseProduct: "Wählen Sie Ihr Produkt",
    noManual: "Auf dieser Seite gibt es keine Betriebsanleitung. Lesen Sie vor der Benutzung der Maschine die Betriebsanleitung des Herstellers.",
    requestManual: "Betriebsanleitung anfordern",
    requestManualMessage: (p, m) => `Hallo, ich möchte die Betriebsanleitung für ${p} (${m}) anfordern.`,
    contents: "Inhalt",
    page: "Seite",
    errorCodes: "Fehlercodes",
    riskSection: "RISIKO: Nicht ohne Fachkraft fortfahren.",
    manualLoading: "Anleitung wird geöffnet…",
    manualFailed: "Der Text der Anleitung konnte gerade nicht geöffnet werden. Sie können sie über die Links unten herunterladen.",
    view3dFailed: "Die 3D-Ansicht konnte nicht geladen werden. Anleitung und Assistent funktionieren weiterhin.",
    assistantManualLanguage: (dil) => `Der Assistent antwortet auf Grundlage der Anleitung auf ${dil}; die Seitenzahlen beziehen sich auf diese Anleitung.`,
  },
  fr: {
    passport: "Passeport numérique du produit",
    tabs: { kilavuz: "Notice", asistan: "Support IA", uc: "3D & RA" },
    tabsLabel: "Espace produit",
    language: "Langue",
    detected: "Langue du téléphone détectée : français",
    chosen: "Langue choisie manuellement : français",
    model: "Modèle",
    serial: "N° de série",
    revision: "Révision de la notice",
    downloadPdf: "Télécharger la notice (PDF)",
    downloadHtml: "Télécharger la notice en HTML",
    safetySheet: "Fiche de sécurité (à imprimer)",
    safetyHead: "Avertissement de sécurité",
    safetyGeneral:
      "Avant toute maintenance, tout nettoyage ou tout dépannage, arrêtez la machine et consignez ses énergies (LOTO). Les interventions sur l’électricité, la pression, les surfaces chaudes, les pièces en mouvement et les dispositifs de sécurité sont réservées à un technicien qualifié. Ne neutralisez pas les dispositifs de sécurité.",
    previousRevisions: "Révisions précédentes",
    documents: "Documents",
    manualOtherLanguage: (l) => `Pas encore de notice dans cette langue ; langue de la notice : ${l}.`,
    printedCopy: "Demander un exemplaire imprimé",
    printedMessage: (p, m, d, r) => `Bonjour, je souhaite recevoir un exemplaire imprimé de la notice de ${p} (${m}). Langue : ${d}, révision : ${r}. Adresse de livraison : `,
    declaration: "Déclaration UE de conformité",
    privacy: "Confidentialité",
    manual: "Notice d’instructions",
    assistantTitle: "Un problème ?",
    contactService: "Contacter le service",
    serviceMessage: (p, m) => `Bonjour, j’ai besoin d’une assistance technique pour ${p} (${m}).`,
    chooseProduct: "Choisissez votre produit",
    noManual: "Cette page ne contient pas de notice d’instructions. Lisez la notice du fabricant avant d’utiliser la machine.",
    requestManual: "Demander la notice",
    requestManualMessage: (p, m) => `Bonjour, je souhaite recevoir la notice d’instructions pour ${p} (${m}).`,
    contents: "Sommaire",
    page: "Page",
    errorCodes: "Codes d’erreur",
    riskSection: "RISQUE : n’intervenez pas sans technicien qualifié.",
    manualLoading: "Ouverture de la notice…",
    manualFailed: "Le texte de la notice ne peut pas être ouvert pour le moment. Vous pouvez la télécharger avec les liens ci-dessous.",
    view3dFailed: "La vue 3D n’a pas pu être chargée. La notice et l’assistant restent disponibles.",
    assistantManualLanguage: (dil) => `L’assistant répond à partir de la notice en ${dil} ; les numéros de page renvoient à cette notice.`,
  },
  it: {
    passport: "Passaporto digitale del prodotto",
    tabs: { kilavuz: "Manuale", asistan: "Supporto IA", uc: "3D & AR" },
    tabsLabel: "Centro prodotto",
    language: "Lingua",
    detected: "Lingua del telefono rilevata: italiano",
    chosen: "Lingua scelta manualmente: italiano",
    model: "Modello",
    serial: "N. di serie",
    revision: "Revisione del manuale",
    downloadPdf: "Scarica il manuale (PDF)",
    downloadHtml: "Scarica il manuale in HTML",
    safetySheet: "Scheda di sicurezza (da stampare)",
    safetyHead: "Avvertenza di sicurezza",
    safetyGeneral:
      "Prima di manutenzione, pulizia o ricerca guasti, arrestare la macchina e bloccarne le fonti di energia (LOTO). Gli interventi su elettricità, pressione, superfici calde, parti in movimento e dispositivi di sicurezza sono riservati a un tecnico qualificato. Non disattivare i dispositivi di sicurezza.",
    previousRevisions: "Revisioni precedenti",
    documents: "Documenti",
    manualOtherLanguage: (l) => `Manuale non ancora disponibile in questa lingua; lingua del manuale: ${l}.`,
    printedCopy: "Richiedi una copia stampata",
    printedMessage: (p, m, d, r) => `Buongiorno, vorrei ricevere una copia stampata del manuale di ${p} (${m}). Lingua: ${d}, revisione: ${r}. Indirizzo di consegna: `,
    declaration: "Dichiarazione di conformità UE",
    privacy: "Privacy",
    manual: "Istruzioni per l’uso",
    assistantTitle: "C’è un problema?",
    contactService: "Contatta l’assistenza",
    serviceMessage: (p, m) => `Buongiorno, ho bisogno di assistenza per ${p} (${m}).`,
    chooseProduct: "Scelga il prodotto",
    noManual: "In questa pagina non sono presenti le istruzioni per l’uso. Leggere le istruzioni del costruttore prima di utilizzare la macchina.",
    requestManual: "Richiedi le istruzioni",
    requestManualMessage: (p, m) => `Buongiorno, vorrei ricevere le istruzioni per l’uso di ${p} (${m}).`,
    contents: "Indice",
    page: "Pagina",
    errorCodes: "Codici di errore",
    riskSection: "RISCHIO: non procedere senza un tecnico qualificato.",
    manualLoading: "Apertura del manuale…",
    manualFailed: "Al momento non è possibile aprire il testo del manuale. Può scaricarlo dai link qui sotto.",
    view3dFailed: "Non è stato possibile caricare la vista 3D. Il manuale e l’assistente restano disponibili.",
    assistantManualLanguage: (dil) => `L’assistente risponde in base al manuale in ${dil}; i numeri di pagina si riferiscono a tale manuale.`,
  },
  es: {
    passport: "Pasaporte digital del producto",
    tabs: { kilavuz: "Manual", asistan: "Soporte IA", uc: "3D y RA" },
    tabsLabel: "Centro de producto",
    language: "Idioma",
    detected: "Idioma del teléfono detectado: español",
    chosen: "Idioma elegido manualmente: español",
    model: "Modelo",
    serial: "N.º de serie",
    revision: "Revisión del manual",
    downloadPdf: "Descargar el manual (PDF)",
    downloadHtml: "Descargar el manual en HTML",
    safetySheet: "Hoja de seguridad (para imprimir)",
    safetyHead: "Advertencia de seguridad",
    safetyGeneral:
      "Antes del mantenimiento, la limpieza o la solución de averías, pare la máquina y bloquee sus fuentes de energía (LOTO). Los trabajos en electricidad, presión, superficies calientes, piezas en movimiento y dispositivos de seguridad solo debe realizarlos un técnico cualificado. No anule los dispositivos de seguridad.",
    previousRevisions: "Revisiones anteriores",
    documents: "Documentos",
    manualOtherLanguage: (l) => `Todavía no hay manual en este idioma; idioma del manual: ${l}.`,
    printedCopy: "Solicitar una copia impresa",
    printedMessage: (p, m, d, r) => `Hola, quisiera recibir una copia impresa del manual de ${p} (${m}). Idioma: ${d}, revisión: ${r}. Dirección de entrega: `,
    declaration: "Declaración UE de conformidad",
    privacy: "Privacidad",
    manual: "Manual de instrucciones",
    assistantTitle: "¿Tiene un problema?",
    contactService: "Contactar con el servicio",
    serviceMessage: (p, m) => `Hola, necesito asistencia técnica para ${p} (${m}).`,
    chooseProduct: "Elija su producto",
    noManual: "En esta página no hay manual de instrucciones. Lea el manual del fabricante antes de utilizar la máquina.",
    requestManual: "Solicitar el manual",
    requestManualMessage: (p, m) => `Hola, quisiera solicitar el manual de instrucciones de ${p} (${m}).`,
    contents: "Índice",
    page: "Página",
    errorCodes: "Códigos de error",
    riskSection: "RIESGO: no continúe sin un técnico cualificado.",
    manualLoading: "Abriendo el manual…",
    manualFailed: "Ahora mismo no se puede abrir el texto del manual. Puede descargarlo con los enlaces de abajo.",
    view3dFailed: "No se ha podido cargar la vista 3D. El manual y el asistente siguen disponibles.",
    assistantManualLanguage: (dil) => `El asistente responde a partir del manual en ${dil}; los números de página se refieren a ese manual.`,
  },
  ar: {
    passport: "جواز المنتج الرقمي",
    tabs: { kilavuz: "الدليل", asistan: "دعم AI", uc: "3D وAR" },
    tabsLabel: "مركز المنتج",
    language: "اللغة",
    detected: "تم اكتشاف لغة الهاتف: العربية",
    chosen: "تم اختيار اللغة يدويًا: العربية",
    model: "الطراز",
    serial: "الرقم التسلسلي",
    revision: "مراجعة الدليل",
    downloadPdf: "تنزيل الدليل (PDF)",
    downloadHtml: "تنزيل الدليل بصيغة HTML",
    safetySheet: "ورقة السلامة (للطباعة)",
    safetyHead: "تحذير السلامة",
    safetyGeneral:
      "قبل الصيانة أو التنظيف أو إصلاح الأعطال، أوقف الآلة واعزل مصادر طاقتها مع القفل (LOTO). يجب ألا يقوم بأعمال الكهرباء والضغط والأسطح الساخنة والأجزاء المتحركة وتجهيزات السلامة إلا فني مؤهل. لا تعطّل تجهيزات السلامة.",
    previousRevisions: "المراجعات السابقة",
    documents: "المستندات",
    manualOtherLanguage: (l) => `لا يوجد دليل بهذه اللغة بعد؛ لغة الدليل: ${l}.`,
    printedCopy: "طلب نسخة مطبوعة",
    printedMessage: (p, m, d, r) => `مرحبًا، أود الحصول على نسخة مطبوعة من دليل ${p} (${m}). اللغة: ${d}، المراجعة: ${r}. عنوان التسليم: `,
    declaration: "إعلان المطابقة للاتحاد الأوروبي",
    privacy: "الخصوصية",
    manual: "دليل التشغيل",
    assistantTitle: "هل توجد مشكلة؟",
    contactService: "تواصل مع مركز الخدمة",
    serviceMessage: (p, m) => `مرحبًا، أحتاج إلى دعم فني للمنتج ${p} (${m}).`,
    chooseProduct: "اختر منتجك",
    noManual: "لا يوجد دليل تشغيل في هذه الصفحة. اقرأ دليل الشركة المصنّعة قبل استخدام الآلة.",
    requestManual: "اطلب الدليل",
    requestManualMessage: (p, m) => `مرحبًا، أود الحصول على دليل التشغيل للمنتج ${p} (${m}).`,
    contents: "المحتويات",
    page: "صفحة",
    errorCodes: "رموز الخطأ",
    riskSection: "مخاطر: لا تنفّذ أي عمل من دون فني مؤهل.",
    manualLoading: "جارٍ فتح الدليل…",
    manualFailed: "تعذّر فتح نص الدليل الآن. يمكنك تنزيله من الروابط أدناه.",
    view3dFailed: "تعذّر تحميل العرض ثلاثي الأبعاد. لا يزال الدليل والمساعد يعملان.",
    assistantManualLanguage: (dil) => `يجيب المساعد استنادًا إلى الدليل باللغة ${dil}؛ وأرقام الصفحات تشير إلى ذلك الدليل.`,
  },
};
