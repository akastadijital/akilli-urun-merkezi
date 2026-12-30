import type { SayfaDili } from "../../lib/types";

/** 3D kontrol çubuğu metinleri. "yan" sağ yandır; "derinlik" önden arkaya ölçüdür. */
export const KONTROL_METNI: Record<
  SayfaDili,
  {
    cubuk: string;
    izo: string;
    on: string;
    yan: string;
    ust: string;
    /** Düğmede görünen kısa ad; tam adı "Görünümü sıfırla" (aynı sözcüğü içerir) */
    sifirla: string;
    olculer: string;
    en: string;
    derinlik: string;
    yukseklik: string;
    tamEkran: string;
    kapat: string;
    tamEkranKapat: string;
  }
> = {
  tr: { cubuk: "3D görünüm denetimleri", izo: "İzometrik", on: "Ön", yan: "Yan", ust: "Üst", sifirla: "Sıfırla", olculer: "Ölçüler", en: "En", derinlik: "Boy", yukseklik: "Yükseklik", tamEkran: "Tam ekran", kapat: "Kapat", tamEkranKapat: "Tam ekranı kapat" },
  en: { cubuk: "3D view controls", izo: "Isometric", on: "Front", yan: "Side", ust: "Top", sifirla: "Reset", olculer: "Dimensions", en: "Width", derinlik: "Depth", yukseklik: "Height", tamEkran: "Full screen", kapat: "Close", tamEkranKapat: "Close full screen" },
  de: { cubuk: "Steuerung der 3D-Ansicht", izo: "Isometrisch", on: "Vorn", yan: "Seitlich", ust: "Oben", sifirla: "Zurücksetzen", olculer: "Maße", en: "Breite", derinlik: "Tiefe", yukseklik: "Höhe", tamEkran: "Vollbild", kapat: "Schließen", tamEkranKapat: "Vollbild schließen" },
  fr: { cubuk: "Commandes de la vue 3D", izo: "Isométrique", on: "Face", yan: "Côté", ust: "Dessus", sifirla: "Réinitialiser", olculer: "Dimensions", en: "Largeur", derinlik: "Profondeur", yukseklik: "Hauteur", tamEkran: "Plein écran", kapat: "Fermer", tamEkranKapat: "Fermer le plein écran" },
  it: { cubuk: "Comandi della vista 3D", izo: "Isometrica", on: "Fronte", yan: "Lato", ust: "Alto", sifirla: "Ripristina", olculer: "Dimensioni", en: "Larghezza", derinlik: "Profondità", yukseklik: "Altezza", tamEkran: "Schermo intero", kapat: "Chiudi", tamEkranKapat: "Chiudi schermo intero" },
  es: { cubuk: "Controles de la vista 3D", izo: "Isométrica", on: "Frontal", yan: "Lateral", ust: "Superior", sifirla: "Restablecer", olculer: "Medidas", en: "Ancho", derinlik: "Fondo", yukseklik: "Alto", tamEkran: "Pantalla completa", kapat: "Cerrar", tamEkranKapat: "Cerrar pantalla completa" },
  ar: { cubuk: "أدوات العرض ثلاثي الأبعاد", izo: "أيزومتري", on: "أمامي", yan: "جانبي", ust: "علوي", sifirla: "إعادة ضبط", olculer: "الأبعاد", en: "العرض", derinlik: "العمق", yukseklik: "الارتفاع", tamEkran: "ملء الشاشة", kapat: "إغلاق", tamEkranKapat: "إغلاق ملء الشاشة" },
};
