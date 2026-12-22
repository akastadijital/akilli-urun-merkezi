// Sahip: A. Kılavuz çevirisinin zorunlu terimleri (docs/terim-sozlugu.md ile aynı) ve uyarı sözcükleri. Uyarı düzeyi
// (TEHLİKE > UYARI > DİKKAT) çeviride değişemez: ISO 3864-2 / ANSI Z535.6 karşılıkları.
import type { Locale, SayfaDili } from "@/lib/types";

type Terim = Record<SayfaDili, string>;

export const TERIMLER: Terim[] = [
  { tr: "Acil durdurma butonu", en: "Emergency stop button", de: "Not-Halt-Taster", fr: "Bouton d’arrêt d’urgence", it: "Pulsante di arresto di emergenza", es: "Pulsador de parada de emergencia", ar: "زر الإيقاف في حالات الطوارئ" },
  { tr: "Yetkili servis", en: "Authorized service", de: "Autorisierter Service", fr: "Service agréé", it: "Assistenza autorizzata", es: "Servicio técnico autorizado", ar: "مركز الخدمة المعتمد" },
  { tr: "Kilitleme / etiketleme", en: "Lockout/tagout (LOTO)", de: "Lockout/Tagout (LOTO)", fr: "Consignation / étiquetage (LOTO)", it: "Lockout/tagout (LOTO)", es: "Bloqueo y etiquetado (LOTO)", ar: "القفل ووضع البطاقات (LOTO)" },
  { tr: "Koruyucu kapak", en: "Guard", de: "Schutzeinrichtung", fr: "Protecteur", it: "Riparo", es: "Resguardo", ar: "غطاء واقٍ" },
  { tr: "Basınç sensörü", en: "Pressure sensor", de: "Drucksensor", fr: "Capteur de pression", it: "Sensore di pressione", es: "Sensor de presión", ar: "مستشعر الضغط" },
  { tr: "Hata kodu", en: "Error code", de: "Fehlercode", fr: "Code d’erreur", it: "Codice di errore", es: "Código de error", ar: "رمز الخطأ" },
  { tr: "Bakım", en: "Maintenance", de: "Wartung", fr: "Maintenance", it: "Manutenzione", es: "Mantenimiento", ar: "صيانة" },
  { tr: "Yetkili teknisyen", en: "Qualified technician", de: "Fachkraft", fr: "Technicien qualifié", it: "Tecnico qualificato", es: "Técnico cualificado", ar: "فني مؤهل" },
  { tr: "Kullanım kılavuzu", en: "Operating instructions", de: "Betriebsanleitung", fr: "Notice d’instructions", it: "Istruzioni per l’uso", es: "Manual de instrucciones", ar: "دليل التشغيل" },
];

/** Uyarı sözcükleri: ilk yazılış kullanılacak olan; diğerleri de aynı düzey sayılır. */
export const UYARI_SOZCUKLERI: Record<"tehlike" | "uyari" | "dikkat", Record<SayfaDili, string[]>> = {
  tehlike: { tr: ["TEHLİKE"], en: ["DANGER"], de: ["GEFAHR"], fr: ["DANGER"], it: ["PERICOLO"], es: ["PELIGRO"], ar: ["خطر"] },
  uyari: { tr: ["UYARI"], en: ["WARNING"], de: ["WARNUNG"], fr: ["AVERTISSEMENT"], it: ["AVVERTENZA"], es: ["ADVERTENCIA"], ar: ["تحذير"] },
  dikkat: { tr: ["DİKKAT"], en: ["CAUTION"], de: ["VORSICHT", "ACHTUNG"], fr: ["ATTENTION"], it: ["ATTENZIONE"], es: ["ATENCIÓN", "PRECAUCIÓN"], ar: ["تنبيه", "احترس"] },
};

/** Kılavuzun çeviri olduğunu bildiren yerleşik ifade, çevirinin kendi dilinde. */
export const CEVIRI_IBARESI: Record<SayfaDili, string> = {
  tr: "Orijinal talimatların çevirisi",
  en: "Translation of the original instructions",
  de: "Übersetzung der Originalbetriebsanleitung",
  fr: "Traduction de la notice originale",
  it: "Traduzione delle istruzioni originali",
  es: "Traducción del manual original",
  ar: "ترجمة التعليمات الأصلية",
};

const kucuk = (s: string, dil: SayfaDili) => s.toLocaleLowerCase(dil === "tr" ? "tr" : "en");

/** Satır başındaki uyarı sözcüğünün düzeyi ("WARNING: …", "⚠ DANGER …", "Caution: …"); düz cümlede ("Danger of …") yok. */
export function uyariDuzeyi(satir: string, dil: Locale): keyof typeof UYARI_SOZCUKLERI | null {
  const bas = satir.replace(/^\P{L}+/u, "");
  for (const duzey of ["tehlike", "uyari", "dikkat"] as const)
    for (const s of UYARI_SOZCUKLERI[duzey][dil]) {
      const devam = bas.slice(s.length);
      if (bas.startsWith(s) && !/^\p{L}/u.test(devam)) return duzey;
      if (kucuk(bas, dil).startsWith(kucuk(s, dil)) && /^\s*[:!–—]/.test(devam)) return duzey;
    }
  return null;
}

/** Uyarı düzeyi çeviride korunmuş mu; değilse neden (düzeltme turuna gider). */
export function duzeyKusuru(kaynak: string, hedef: string, kaynakDili: Locale, dil: SayfaDili): string | null {
  const duzey = uyariDuzeyi(kaynak, kaynakDili);
  if (!duzey) return null;
  const bas = kucuk(hedef.replace(/^\P{L}+/u, ""), dil);
  return UYARI_SOZCUKLERI[duzey][dil].some((s) => bas.startsWith(kucuk(s, dil))) ? null : `the signal word must stay at the start as "${UYARI_SOZCUKLERI[duzey][dil][0]}"`;
}

/** İsteme eklenecek terim listesi: tüm terimler ve uyarı sözcükleri. */
export function terimMetni(kaynakDili: Locale, dil: SayfaDili): string {
  return [
    ...TERIMLER.map((t) => `${t[kaynakDili]} = ${t[dil]}`),
    ...Object.values(UYARI_SOZCUKLERI).map((u) => `${u[kaynakDili][0]} = ${u[dil][0]}`),
  ].join("\n");
}
