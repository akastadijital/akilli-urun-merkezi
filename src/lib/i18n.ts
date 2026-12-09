import type { Locale } from "./types";

export const locales: Locale[] = ["tr", "en", "de"];
export const defaultLocale: Locale = "en";

/** Accept-Language başlığından desteklenen ilk dili seçer. */
export function pickLocale(acceptLanguage: string | null): Locale {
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
    const base = tag.split("-")[0] as Locale;
    if (locales.includes(base)) return base;
  }
  return defaultLocale;
}

type Dict = {
  model: string;
  serial: string;
  revision: string;
  downloadPdf: string;
  downloadHtml: string;
  safetySheet: string;
  previousRevisions: string;
  /** Kılavuz istenen dilde yoksa gösterilen dil için uyarı */
  manualOtherLanguage: (language: string) => string;
  printedCopy: string;
  declaration: string;
  privacy: string;
  manual: string;
  assistantTitle: string;
  assistantSoon: string;
  view3d: string;
  contactService: string;
  serviceMessage: (product: string, model: string) => string;
  chooseProduct: string;
  notFound: string;
  noManual: string;
};

export const dict: Record<Locale, Dict> = {
  tr: {
    model: "Model",
    serial: "Seri no",
    revision: "Kılavuz revizyonu",
    downloadPdf: "Kılavuzu indir (PDF)",
    downloadHtml: "Kılavuzu HTML olarak indir",
    safetySheet: "Güvenlik föyü (yazdır)",
    previousRevisions: "Önceki revizyonlar",
    manualOtherLanguage: (l) => `Bu dilde kılavuz henüz yok; ${l} dilindeki kılavuz gösteriliyor.`,
    printedCopy: "Basılı kopya iste",
    declaration: "AB uygunluk beyanı",
    privacy: "Gizlilik",
    manual: "Kullanım kılavuzu",
    assistantTitle: "Sorun mu var?",
    assistantSoon: "Kılavuzdan, sayfa numarasıyla cevap veren servis asistanı burada olacak.",
    view3d: "3D incele",
    contactService: "Servise ulaşın",
    serviceMessage: (p, m) => `Merhaba, ${p} (${m}) için servis desteği istiyorum.`,
    chooseProduct: "Ürününüzü seçin",
    notFound: "Ürün bulunamadı.",
    noManual: "Bu dil için kılavuz henüz yayında değil.",
  },
  en: {
    model: "Model",
    serial: "Serial",
    revision: "Manual revision",
    downloadPdf: "Download manual (PDF)",
    downloadHtml: "Download manual as HTML",
    safetySheet: "Safety sheet (print)",
    previousRevisions: "Previous revisions",
    manualOtherLanguage: (l) => `No manual in this language yet; showing the manual in ${l}.`,
    printedCopy: "Request a printed copy",
    declaration: "EU declaration of conformity",
    privacy: "Privacy",
    manual: "Operating instructions",
    assistantTitle: "Having a problem?",
    assistantSoon: "A service assistant that answers from the manual, with page numbers, will appear here.",
    view3d: "View in 3D",
    contactService: "Contact service",
    serviceMessage: (p, m) => `Hello, I need service support for ${p} (${m}).`,
    chooseProduct: "Choose your product",
    notFound: "Product not found.",
    noManual: "The manual is not yet published in this language.",
  },
  de: {
    model: "Modell",
    serial: "Seriennummer",
    revision: "Revision der Anleitung",
    downloadPdf: "Betriebsanleitung herunterladen (PDF)",
    downloadHtml: "Betriebsanleitung als HTML herunterladen",
    safetySheet: "Sicherheitsblatt (drucken)",
    previousRevisions: "Frühere Revisionen",
    manualOtherLanguage: (l) =>
      `Noch keine Betriebsanleitung in dieser Sprache; es wird die Anleitung auf ${l} angezeigt.`,
    printedCopy: "Gedrucktes Exemplar anfordern",
    declaration: "EU-Konformitätserklärung",
    privacy: "Datenschutz",
    manual: "Betriebsanleitung",
    assistantTitle: "Gibt es ein Problem?",
    assistantSoon: "Hier erscheint ein Service-Assistent, der mit Seitenangabe aus der Anleitung antwortet.",
    view3d: "In 3D ansehen",
    contactService: "Service kontaktieren",
    serviceMessage: (p, m) => `Hallo, ich benötige Service-Unterstützung für ${p} (${m}).`,
    chooseProduct: "Wählen Sie Ihr Produkt",
    notFound: "Produkt nicht gefunden.",
    noManual: "Die Anleitung ist in dieser Sprache noch nicht veröffentlicht.",
  },
};
