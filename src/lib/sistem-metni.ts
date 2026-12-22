// Sahip: A. Ürün sayfası açılamadığında görünen kısa metinler (bulunamadı, geçici hata, export hata sayfaları).
import type { SayfaDili } from "./types";

export interface SistemMetni {
  yok: string;
  gecici: string;
  tekrar: string;
  /** Hata sayfasında kılavuza erişim yok: acil durumda ilk iş makineyi durdurmaktır, servisi aramak değil (çeviri denetimi). */
  acil: string;
}

export const SISTEM_METNI: Record<SayfaDili, SistemMetni> = {
  tr: {
    yok: "Sayfa bulunamadı. Lütfen QR kodu ya da bağlantıyı kontrol edin.",
    gecici: "Geçici bir sorun oluştu.",
    tekrar: "Tekrar dene",
    acil: "Acil bir tehlike varsa makineyi acil durdurma butonuyla durdurun.",
  },
  en: {
    yok: "Page not found. Please check the QR code or the link.",
    gecici: "A temporary problem occurred.",
    tekrar: "Try again",
    acil: "If there is immediate danger, stop the machine with the emergency stop button.",
  },
  de: {
    yok: "Seite nicht gefunden. Bitte prüfen Sie den QR-Code oder den Link.",
    gecici: "Es ist ein vorübergehendes Problem aufgetreten.",
    tekrar: "Erneut versuchen",
    acil: "Bei unmittelbarer Gefahr stoppen Sie die Maschine mit dem Not-Halt-Taster.",
  },
  fr: {
    yok: "Page introuvable. Vérifiez le code QR ou le lien.",
    gecici: "Un problème temporaire est survenu.",
    tekrar: "Réessayer",
    acil: "En cas de danger immédiat, arrêtez la machine avec le bouton d’arrêt d’urgence.",
  },
  it: {
    yok: "Pagina non trovata. Controlli il codice QR o il link.",
    gecici: "Si è verificato un problema temporaneo.",
    tekrar: "Riprova",
    acil: "In caso di pericolo immediato, arresti la macchina con il pulsante di arresto di emergenza.",
  },
  es: {
    yok: "No se ha encontrado la página. Compruebe el código QR o el enlace.",
    gecici: "Se ha producido un problema temporal.",
    tekrar: "Intentar de nuevo",
    acil: "Si hay peligro inmediato, pare la máquina con el botón de parada de emergencia.",
  },
  ar: {
    yok: "لم يتم العثور على الصفحة. تحقق من رمز QR أو الرابط.",
    gecici: "حدثت مشكلة مؤقتة.",
    tekrar: "إعادة المحاولة",
    acil: "في حالة وجود خطر مباشر، أوقف الآلة بزر التوقف الطارئ.",
  },
};
