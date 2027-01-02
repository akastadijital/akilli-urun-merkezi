"use client";
// Sahip: B. <model-viewer> ile 3D görünüm + parça seçici. AR yalnızca yerleştirme içindir.
// Parça seçimi iki yoldan: modelde parçaya dokunmak (malzeme adı = parts.tag) ya da alttaki parça listesi.
import { useEffect, useRef, useState, type CSSProperties, type HTMLAttributes, type Ref } from "react";
import type { PartTag, ProductSlug } from "../../lib/contracts";
import type { StokDurumu } from "../../lib/parca";
import type { SayfaDili } from "../../lib/types";
import { track } from "../olcum";
import { TalepBaglantisi } from "../talep/TalepBaglantisi";
import { yuzeyleriIsle } from "./yuzey-dokusu";
import { ayirmaUygula, gorunurlukUygula, parcaCercevesi, sahneBul } from "./gorunurluk";
import { KontrolCubugu } from "./KontrolCubugu";
import type { Model3D } from "./katalog";
import { ACILAR, olcuKoseleri, type Aci, type Olculer } from "./olcu";
import { OlcuCizgileri } from "./OlcuCizgileri";
import { STUDYO_FON, studyoIsigi } from "./studyo";
import { teklifBaglantisi } from "./teklif";
import { camdanGecerek, vurguUygula } from "./vurgu";

type RGB = [number, number, number];
type MvMaterial = { name: string; readonly emissiveFactor: RGB; setEmissiveFactor(rgb: RGB): void };
type MvElement = HTMLElement & {
  materialFromPoint(x: number, y: number): MvMaterial | null;
  positionAndNormalFromPoint(x: number, y: number): { position: { x: number; y: number; z: number } } | null;
  cameraOrbit: string;
  cameraTarget: string;
  fieldOfView: string;
  jumpCameraToGoal(): void;
  getCameraOrbit(): { theta: number; phi: number; radius: number };
  updateComplete: Promise<boolean>;
  requestUpdate(name: string, oldValue: unknown): void;
  model?: { materials: MvMaterial[] };
  autoRotate: boolean;
  turntableRotation: number;
  resetTurntableRotation(theta?: number): void;
  getDimensions(): { x: number; y: number; z: number };
  getBoundingBoxCenter(): { x: number; y: number; z: number };
  updateHotspot(h: { name: string; position: string }): void;
};

declare module "react" {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      "model-viewer": HTMLAttributes<HTMLElement> & {
        src: string;
        alt: string;
        ar?: boolean;
        "ar-modes"?: string;
        "camera-controls"?: boolean;
        "touch-action"?: string;
        "shadow-intensity"?: string;
        "shadow-softness"?: string;
        "environment-image"?: string;
        "tone-mapping"?: string;
        exposure?: string;
        "auto-rotate-delay"?: string;
        "rotation-per-second"?: string;
        "interaction-prompt"?: string;
        "camera-orbit"?: string;
        "min-camera-orbit"?: string;
        "max-camera-orbit"?: string;
        "ar-scale"?: string;
        "xr-environment"?: boolean;
        a11y?: string;
        ref?: Ref<HTMLElement>;
      };
    }
  }
}

const METIN: Record<
  SayfaDili,
  {
    baslik: string;
    ipucu: string;
    secili: string;
    parcalar: string;
    alt: string;
    teklif: string;
    yuklenemedi: string;
    ar: string;
    etkilesim: string;
    sifirla: string;
    gizle: string;
    goster: string;
    yalniz: string;
    tumu: (n: number) => string;
    ac: string;
    asistan: string;
    acNot: string;
    ayir: string;
    parcaNo: string;
    stok: Record<StokDurumu, string>;
    gun: (n: number) => string;
    stokTarihi: (tarih: string) => string;
  }
> = {
  tr: {
    baslik: "3D görünüm",
    ipucu: "Döndürmek için sürükleyin, parçayı seçmek için dokunun ya da tıklayın.",
    secili: "Seçili parça",
    parcalar: "Parçalar",
    alt: "3D modeli",
    teklif: "Yedek parça talebi",
    yuklenemedi: "3D görünüm yüklenemedi. Parçayı aşağıdaki listeden seçebilirsiniz.",
    ar: "Ortamınızda görün (AR)",
    etkilesim: "Döndürmek için fareyi ya da dokunmatik ekranı kullanın veya ok tuşlarına basın.",
    sifirla: "Görünümü sıfırla",
    gizle: "Gizle",
    goster: "Göster",
    yalniz: "Yalnız bunu göster",
    tumu: (n) => `Tümünü göster (${n} gizli)`,
    ac: "3D modeli aç",
    asistan: "Bu parçayı asistana sor",
    ayir: "Patlatılmış görünüm",
    acNot: "Veri kullanımını ve bekleme süresini azaltmak için 3D görünüm otomatik açılmadı. Parçayı aşağıdaki listeden de seçebilirsiniz.",
    parcaNo: "Parça no",
    stok: { stokta: "Stokta", tedarik: "Tedarik edilir" },
    gun: (n) => `${n} iş günü`,
    stokTarihi: (x) => `stok bilgisi: ${x}`,
  },
  en: {
    baslik: "3D view",
    ipucu: "Drag to rotate, tap or click a part to select it.",
    secili: "Selected part",
    parcalar: "Parts",
    alt: "3D model",
    teklif: "Request spare part",
    yuklenemedi: "The 3D view could not be loaded. You can select the part from the list below.",
    ar: "View in your space (AR)",
    etkilesim: "Use the mouse, touch or arrow keys to rotate.",
    sifirla: "Reset view",
    gizle: "Hide",
    goster: "Show",
    yalniz: "Show only this part",
    tumu: (n) => `Show all (${n} hidden)`,
    ac: "Open 3D model",
    asistan: "Ask the assistant about this part",
    ayir: "Exploded view",
    acNot: "The 3D view was not opened automatically to save data and loading time. You can also select the part from the list below.",
    parcaNo: "Part no.",
    stok: { stokta: "In stock", tedarik: "Available to order" },
    gun: (n) => n === 1 ? "1 business day" : `${n} business days`,
    stokTarihi: (x) => `stock information: ${x}`,
  },
  de: {
    baslik: "3D-Ansicht",
    ipucu: "Ziehen Sie zum Drehen, tippen oder klicken Sie zum Auswählen auf ein Teil.",
    secili: "Ausgewähltes Teil",
    parcalar: "Teile",
    alt: "3D-Modell",
    teklif: "Ersatzteil anfragen",
    yuklenemedi: "Die 3D-Ansicht konnte nicht geladen werden. Sie können das Teil in der Liste unten auswählen.",
    ar: "In Ihrer Umgebung ansehen (AR)",
    etkilesim: "Drehen Sie das Modell mit der Maus, per Touch oder mit den Pfeiltasten.",
    sifirla: "Ansicht zurücksetzen",
    gizle: "Ausblenden",
    goster: "Einblenden",
    yalniz: "Nur dieses Teil anzeigen",
    tumu: (n) => `Alle einblenden (${n} ausgeblendet)`,
    ac: "3D-Modell öffnen",
    asistan: "Assistenten zu diesem Teil fragen",
    ayir: "Explosionsansicht",
    acNot: "Die 3D-Ansicht wurde nicht automatisch geöffnet, um Datenvolumen und Ladezeit zu sparen. Sie können das Teil auch in der Liste unten auswählen.",
    parcaNo: "Teile-Nr.",
    stok: { stokta: "Auf Lager", tedarik: "Auf Bestellung" },
    gun: (n) => n === 1 ? "1 Arbeitstag" : `${n} Arbeitstage`,
    stokTarihi: (x) => `Stand: ${x}`,
  },
  fr: {
    baslik: "Vue 3D",
    ipucu: "Faites glisser pour tourner, touchez une pièce ou cliquez dessus pour la sélectionner.",
    secili: "Pièce sélectionnée",
    parcalar: "Pièces",
    alt: "modèle 3D",
    teklif: "Demander une pièce de rechange",
    yuklenemedi: "La vue 3D n’a pas pu être chargée. Vous pouvez choisir la pièce dans la liste ci-dessous.",
    ar: "Voir dans votre espace (RA 1:1)",
    etkilesim: "Pour tourner, utilisez la souris, l’écran tactile ou les flèches du clavier.",
    sifirla: "Réinitialiser la vue",
    gizle: "Masquer",
    goster: "Afficher",
    yalniz: "Afficher seulement cette pièce",
    tumu: (n) => `Tout afficher (masquées : ${n})`,
    ac: "Ouvrir le modèle 3D",
    asistan: "Interroger l’assistant sur cette pièce",
    ayir: "Vue éclatée",
    acNot: "La vue 3D ne s’est pas ouverte automatiquement, pour économiser les données et le temps de chargement. Vous pouvez aussi choisir la pièce dans la liste ci-dessous.",
    parcaNo: "Réf. pièce",
    stok: { stokta: "En stock", tedarik: "Sur commande" },
    gun: (n) => n === 1 ? "1 jour ouvré" : `${n} jours ouvrés`,
    stokTarihi: (x) => `stock au ${x}`,
  },
  it: {
    baslik: "Vista 3D",
    ipucu: "Trascini per ruotare, tocchi o faccia clic su una parte per selezionarla.",
    secili: "Parte selezionata",
    parcalar: "Parti",
    alt: "modello 3D",
    teklif: "Richiedi ricambio",
    yuklenemedi: "Non è stato possibile caricare la vista 3D. Può scegliere la parte dall’elenco qui sotto.",
    ar: "Nel Suo spazio (AR 1:1)",
    etkilesim: "Per ruotare usi il mouse, il touch o i tasti freccia.",
    sifirla: "Ripristina vista",
    gizle: "Nascondi",
    goster: "Mostra",
    yalniz: "Mostra solo questa parte",
    tumu: (n) => `Mostra tutto (nascoste: ${n})`,
    ac: "Apri il modello 3D",
    asistan: "Chiedi all’assistente di questa parte",
    ayir: "Vista esplosa",
    acNot: "La vista 3D non si è aperta automaticamente per risparmiare dati e tempo di caricamento. Può scegliere la parte anche dall’elenco qui sotto.",
    parcaNo: "Codice parte",
    stok: { stokta: "Disponibile", tedarik: "Su ordinazione" },
    gun: (n) => n === 1 ? "1 giorno lavorativo" : `${n} giorni lavorativi`,
    stokTarihi: (x) => `disponibilità al ${x}`,
  },
  es: {
    baslik: "Vista 3D",
    ipucu: "Arrastre para girar; toque una pieza o haga clic en ella para seleccionarla.",
    secili: "Pieza seleccionada",
    parcalar: "Piezas",
    alt: "modelo 3D",
    teklif: "Solicitar repuesto",
    yuklenemedi: "No se ha podido cargar la vista 3D. Puede elegir la pieza en la lista de abajo.",
    ar: "Ver en su espacio (RA 1:1)",
    etkilesim: "Para girar, use el ratón, la pantalla táctil o las teclas de flecha.",
    sifirla: "Restablecer vista",
    gizle: "Ocultar",
    goster: "Mostrar",
    yalniz: "Mostrar solo esta pieza",
    tumu: (n) => `Mostrar todo (ocultas: ${n})`,
    ac: "Abrir el modelo 3D",
    asistan: "Preguntar al asistente por esta pieza",
    ayir: "Vista explosionada",
    acNot: "La vista 3D no se ha abierto automáticamente para ahorrar datos y tiempo de carga. También puede elegir la pieza en la lista de abajo.",
    parcaNo: "N.º de pieza",
    stok: { stokta: "En stock", tedarik: "Bajo pedido" },
    gun: (n) => n === 1 ? "1 día laborable" : `${n} días laborables`,
    stokTarihi: (x) => `stock a fecha de ${x}`,
  },
  ar: {
    baslik: "عرض ثلاثي الأبعاد",
    ipucu: "اسحب للتدوير، والمس جزءًا أو انقر عليه لاختياره.",
    secili: "الجزء المحدد",
    parcalar: "الأجزاء",
    alt: "نموذج ثلاثي الأبعاد",
    teklif: "طلب قطعة غيار",
    yuklenemedi: "تعذّر تحميل العرض ثلاثي الأبعاد. يمكنك اختيار الجزء من القائمة أدناه.",
    ar: "شاهدها في مكانك بالواقع المعزز",
    etkilesim: "للتدوير استخدم الفأرة أو اللمس أو مفاتيح الأسهم.",
    sifirla: "إعادة ضبط العرض",
    gizle: "إخفاء",
    goster: "إظهار",
    yalniz: "إظهار هذا الجزء فقط",
    tumu: (n) => `إظهار الكل (المخفي: ${n})`,
    ac: "فتح النموذج ثلاثي الأبعاد",
    asistan: "اسأل المساعد عن هذا الجزء",
    ayir: "عرض مفكك",
    acNot: "لم يُفتح العرض ثلاثي الأبعاد تلقائيًا لتوفير البيانات ووقت التحميل. يمكنك أيضًا اختيار الجزء من القائمة أدناه.",
    parcaNo: "رقم الجزء",
    stok: { stokta: "متوفر في المخزون", tedarik: "متوفر عند الطلب" },
    gun: (n) => `المدة (أيام عمل): ${n}`,
    stokTarihi: (x) => `معلومات المخزون بتاريخ ${x}`,
  },
};

/**
 * Model bilgisi gelene kadar aynı yerde aynı boyutta duran yer tutucu: 3D bölümü sonradan eklenince sohbet ve
 * alttaki her şey aşağı kaymasın (CLS). Başlık ve kutu gerçek bölümle aynı; parça listesi tek satır yer ayırır.
 */
export function Viewer3DIskelet({ locale }: { locale: SayfaDili }) {
  const t = METIN[locale];
  return (
    <section
      aria-labelledby="viewer3d"
      aria-busy="true"
      data-testid="3d-yer-tutucu"
      className="bg-ink p-4 text-white"
    >
      <h2 id="viewer3d" className="font-semibold">
        {t.baslik}
      </h2>
      <p className="mt-1 text-sm text-white/75">{t.ipucu}</p>
      <div className={`mt-3 aspect-square w-full animate-pulse rounded-lg motion-reduce:animate-none ${STUDYO_FON}`} />
      <div className="mt-2 h-[106px] rounded-lg bg-ink-card sm:h-[54px]" />
      <p className="mt-3 min-h-6" />
      <h3 className="etiket mt-3 text-white/75">{t.parcalar}</h3>
      <div className="mt-2 min-h-11" />
    </section>
  );
}

const IKINCIL =
  "min-h-11 rounded-md border border-white/25 px-3 text-sm font-medium hover:border-white/50";
/** iPhone AR dosyası bu sürede üretilir (151 bin üçgenli CAD, yavaş işlemcide ~0,5 sn). */
const AR_HAZIRLIK_MS = 6000;
const VURGU: RGB = [0, 0.05, 0.22];
const SIFIR: RGB = [0, 0, 0];
const ILK_YORUNGE = ACILAR.izo;
/** Model merkezli koordinat → model-viewer bağlantı noktası biçimi. */
const konum = (v: { x: number; y: number; z: number }) => `${v.x}m ${v.y}m ${v.z}m`;
/** Bu kadar pikselden fazla kayan basış sürüklemedir (döndürme): bıraktıktan sonra gelen click parça seçmez. */
const SURUKLEME_PX = 8;

/** Bu boyutun üstündeki model hücresel bağlantıda kendiliğinden indirilmez, dokununca yüklenir (QR okutan herkes 3D istemez). */
export const OTOMATIK_BAYT = 2 * 1024 * 1024;
/** 3G tahmininde bu boyuta kadar model kendiliğinden yüklenir (tarayıcının bağlantı tahmini masaüstünde de "3g" diyebilir). */
export const UCG_BAYT = 512 * 1024;
type Baglanti = { saveData?: boolean; effectiveType?: string; type?: string };

/**
 * 3D kendiliğinden yüklensin mi: veri tasarrufu açıksa ya da bağlantı 2G ise hayır; 3G'de yalnızca boyutu bilinen küçük
 * model (≤ 512 KB); 2 MB üstü model yalnızca Wi-Fi/kabloda (bağlantı türü bilinmiyorsa hayır). `navigator.connection`
 * olmayan tarayıcıda yalnızca boyuta bakılır.
 */
export function otomatikYuklensinMi(boyut: number | null | undefined, b: Baglanti | undefined): boolean {
  if (b?.saveData) return false;
  if (b?.effectiveType === "slow-2g" || b?.effectiveType === "2g") return false;
  if (b?.effectiveType === "3g" && (boyut == null || boyut > UCG_BAYT)) return false;
  if (boyut != null && boyut > OTOMATIK_BAYT && b?.type !== "wifi" && b?.type !== "ethernet") return false;
  return true;
}

/** Dosya boyutu kullanıcının dilinde: "4,5 MB", "850 KB". */
const tarihMetni = (t: string, dil: SayfaDili) => new Date(`${t}T00:00:00Z`).toLocaleDateString(dil === "ar" ? "ar-u-nu-latn" : dil === "en" ? "en-GB" : dil, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function boyutMetni(bayt: number, locale: SayfaDili): string {
  const f = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  return bayt >= 1048576 ? `${f.format(bayt / 1048576)} MB` : `${f.format(Math.max(1, Math.round(bayt / 1024)))} KB`;
}

/** Tarayıcı WebGL çizebiliyor mu. Yoksa model-viewer boş kutu çizer ve hata vermez; liste yedeğine düşülür. */
export function webglVar(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") ?? c.getContext("webgl"));
  } catch {
    return false;
  }
}

export function ModelViewer3D({
  model,
  productSlug,
  locale,
  onPartSelect,
  selectedPart,
  olcum = true,
  hemenYukle = false,
  onAsistan,
  onSecimKalkti,
}: {
  model: Model3D;
  productSlug: ProductSlug;
  locale: SayfaDili;
  onPartSelect?: (tag: PartTag) => void;
  /** Verilirse seçim dışarıdan denetlenir (null = seçim yok); sohbetteki "kaldır" 3D'yi de temizler. */
  selectedPart?: PartTag | null;
  /** false: ölçüm olayı gönderilmez (panel önizlemesi gerçek ziyaret sayılmasın). */
  olcum?: boolean;
  /** true: bağlantıya bakmadan hemen yüklenir (panel önizlemesi: yöneticinin işi modeli görmek). */
  hemenYukle?: boolean;
  /** Verilirse seçili parçada "asistana sor" düğmesi çıkar (sohbet başka sekmede). */
  onAsistan?: () => void;
  /** Seçim dışarıdan denetleniyorsa boşluğa dokununca çağrılır; verilmezse denetimli seçim 3D'den kaldırılamaz. */
  onSecimKalkti?: () => void;
}) {
  const t = METIN[locale];
  const ref = useRef<MvElement | null>(null);
  const [hazir, setHazir] = useState(false);
  // null: henüz karar yok (sunucu ve ilk çizim aynı); false: dokununca yüklenecek.
  const [yukle, setYukle] = useState<boolean | null>(null);
  // Kütüphane ya da model dosyası yüklenemezse (ağ, 404) boş kutu yerine kısa açıklama; parça listesi çalışır.
  const [yuklenemedi, setYuklenemedi] = useState(false);
  const [modelYuklendi, setModelYuklendi] = useState(false);
  const [iceSecili, setSecili] = useState<PartTag | null>(null);
  // Denetimli kullanım: selectedPart verilirse seçim odur (ör. sohbette "kaldır" -> null, vurgu ve teklif kalkar).
  const secili = selectedPart !== undefined ? selectedPart : iceSecili;
  const etiketler = new Map(model.parts.map((p) => [p.tag, p.label]));
  const etiketlerListesi = model.parts.map((p) => p.tag);
  // Malzemelerin modeldeki özgün parlaklığı (ekran, LED): vurgu kalkınca buna dönülür, sıfıra değil.
  const ozgun = useRef<Map<string, RGB> | null>(null);
  const basma = useRef<{ x: number; y: number } | null>(null);
  const arSayildi = useRef(false);
  const dokunuldu = useRef(false);
  // Gizlenen parçalar: kapalı gövdeli makinede panel gizlenince içteki parçaya dokunulabilir.
  const [gizli, setGizli] = useState<ReadonlySet<PartTag>>(new Set());
  const [gizlemeVar, setGizlemeVar] = useState(false);
  // Patlatılmış görünüm: 0 özgün model, 100 en çok ayrılmış.
  const [ayirma, setAyirma] = useState(0);
  const ayrildi = useRef(false);
  const [isik, setIsik] = useState("neutral");
  // Hazır açılardan hangisinde (kullanıcı döndürünce hiçbiri).
  const [aci, setAci] = useState<Aci | null>("izo");
  const [olculer, setOlculer] = useState<Olculer | null>(null);
  const [olcuAcik, setOlcuAcik] = useState(false);
  const [tam, setTam] = useState(false);
  const [adYeri, setAdYeri] = useState<string | null>(null);
  const cerceve = useRef<HTMLDivElement | null>(null);

  // Karar tarayıcıda (bağlantı bilgisi orada); ilk çizimden sonra.
  useEffect(() => {
    const b = (navigator as Navigator & { connection?: Baglanti }).connection;
    const karar = hemenYukle || otomatikYuklensinMi(model.boyut, b);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tarayıcıya özgü bilgi, sunucu çiziminden sonra okunur
    setYukle(karar);
  }, [model.boyut, hemenYukle]);

  // Web bileşeni yalnızca tarayıcıda yüklenir (sunucuda window yok).
  useEffect(() => {
    if (!yukle) return;
    let iptal = false;
    // WebGL yoksa kütüphane hiç indirilmez; açıklama ve liste gösterilir.
    (webglVar() ? Promise.all([import("@google/model-viewer"), studyoIsigi()]) : Promise.reject(new Error("WebGL yok")))
      .then(([, harita]) => {
        if (iptal) return;
        setIsik(harita);
        setHazir(true);
      })
      .catch(() => !iptal && setYuklenemedi(true));
    return () => {
      iptal = true;
    };
  }, [yukle]);

  // Ölçüm: model yüklenince view_3d (bir kez). view_ar AR düğmesine dokununca sayılır (aşağıda): iOS Quick Look ve
  // Scene Viewer "ar-status" olayı göndermez, yalnızca WebXR gönderir.
  useEffect(() => {
    const el = ref.current;
    if (!hazir || !el) return;
    let sayildi = false;
    const yuklendi = () => {
      setModelYuklendi(true);
      setGizlemeVar(sahneBul(el) !== null);
      yuzeyleriIsle(el);
      // Kopya alınır: patlatılmış görünümde model-viewer kutuyu yeniden hesaplar, makinenin ölçüsü değişmez.
      const [b, m] = [el.getDimensions(), el.getBoundingBoxCenter()];
      setOlculer({ boyut: { x: b.x, y: b.y, z: b.z }, merkez: { x: m.x, y: m.y, z: m.z } });
      // Kendiliğinden yavaş dönüş ilk dokunuşa kadar sürer; hareket azaltma açıksa hiç başlamaz.
      el.autoRotate = !dokunuldu.current && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (sayildi) return;
      sayildi = true;
      if (olcum) track({ event: "view_3d", productSlug, locale });
    };
    // Model, dinleyici bağlanmadan önce yüklenmişse olay bir daha gelmez.
    if ((el as MvElement & { loaded?: boolean }).loaded) yuklendi();
    // Yalnızca model dosyası yüklenemezse hata. WebGL bağlamı kaybı (telefonda uygulama değiştirme, bellek baskısı)
    // da "error" olarak gelir; model-viewer bağlamı kendisi yeniden kurar, 3D kapatılmaz.
    const hata = (e: Event) => {
      if ((e as CustomEvent<{ type?: string }>).detail?.type === "loadfailure") setYuklenemedi(true);
    };
    el.addEventListener("load", yuklendi);
    el.addEventListener("error", hata);
    return () => {
      el.removeEventListener("load", yuklendi);
      el.removeEventListener("error", hata);
    };
  }, [hazir, productSlug, locale, olcum]);

  // Seçili parçanın malzemesini vurgula. Model yüklenince de uygulanır: model gelmeden (listeden ya da sohbetten)
  // seçilen parça aksi halde vurgusuz kalırdı.
  useEffect(() => {
    const mats = ref.current?.model?.materials ?? [];
    if (mats.length === 0) return;
    if (!ozgun.current) ozgun.current = new Map(mats.map((m) => [m.name, [...m.emissiveFactor] as RGB]));
    for (const m of mats) m.setEmissiveFactor(m.name === secili ? VURGU : (ozgun.current.get(m.name) ?? SIFIR));
    const sahne = ref.current && sahneBul(ref.current);
    if (sahne) vurguUygula(sahne, new Set(etiketlerListesi), secili);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- etiket listesi modelle sabit
  }, [secili, modelYuklendi]);

  // Gizli parçalar model yüklenince de uygulanır (model yeniden yüklenirse görünürlük sıfırlanır).
  useEffect(() => {
    const el = ref.current;
    const sahne = el && modelYuklendi ? sahneBul(el) : null;
    if (sahne) gorunurlukUygula(sahne, new Set(etiketlerListesi), gizli);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- etiket listesi modelle sabit
  }, [gizli, modelYuklendi]);

  // Ayırma model yüklenince de uygulanır (model yeniden yüklenirse konumlar özgüne döner).
  useEffect(() => {
    const el = ref.current;
    const sahne = el && modelYuklendi ? sahneBul(el) : null;
    if (!el || !sahne) return;
    ayirmaUygula(sahne, new Set(etiketlerListesi), ayirma / 100);
    // Kadraj ayrılmış boyuta göre yeniden hesaplanır (yakınlaştırma oranı ve açı korunur): ayrılan parça kadraj dışına
    // taşmasın. Hiç ayrılmamışsa (ilk yükleme) dokunulmaz.
    if (ayirma > 0 || ayrildi.current) void (el as { updateFraming?: () => Promise<void> }).updateFraming?.();
    ayrildi.current = ayirma > 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- etiket listesi modelle sabit
  }, [ayirma, modelYuklendi]);

  // Seçili parçanın adı 3D üzerinde parçanın üst ortasında durur; patlatılmış görünümde parçayla birlikte kayar.
  const adGorunur = modelYuklendi && gizlemeVar && secili !== null && etiketler.has(secili) && !gizli.has(secili);
  useEffect(() => {
    const el = ref.current;
    const sahne = el && adGorunur ? sahneBul(el) : null;
    const c = sahne && secili ? parcaCercevesi(sahne, new Set(etiketlerListesi), secili) : null;
    const yer = c && konum({ ...c.merkez, y: c.ust });
    // İlk gösterimde konum özniteliktendir (nokta henüz kayıtlı değil), sonraki değişiklikte güncellenir.
    if (el && yer) el.updateHotspot({ name: "hotspot-secili", position: yer });
    setAdYeri(yer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- etiket listesi modelle sabit
  }, [adGorunur, secili, ayirma]);

  // Tam ekran: tarayıcı izin verirse gerçek tam ekran, vermezse (iPhone) görüntüleyici sayfayı kaplar.
  useEffect(() => {
    if (!tam) return;
    const kapat = () => !document.fullscreenElement && setTam(false);
    const tus = (e: KeyboardEvent) => {
      if (e.key === "Escape") return setTam(false);
      // Odak kaplanan sayfanın görünmeyen yerine kaçmasın.
      const odaklar = [...(cerceve.current?.querySelectorAll<HTMLElement>("button:not(:disabled), input") ?? [])].filter((x) => x.offsetParent !== null);
      if (e.key !== "Tab" || odaklar.length === 0) return;
      const [ilk, son] = [odaklar[0], odaklar[odaklar.length - 1]];
      const disarida = !cerceve.current?.contains(document.activeElement);
      if (disarida || document.activeElement === (e.shiftKey ? ilk : son)) {
        e.preventDefault();
        (e.shiftKey ? son : ilk).focus();
      }
    };
    const kaydirma = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("fullscreenchange", kapat);
    document.addEventListener("keydown", tus);
    return () => {
      document.body.style.overflow = kaydirma;
      document.removeEventListener("fullscreenchange", kapat);
      document.removeEventListener("keydown", tus);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, [tam]);

  function tamEkran() {
    if (tam) return setTam(false);
    setTam(true);
    try {
      void cerceve.current?.requestFullscreen?.()?.catch(() => {});
    } catch {
      // Desteklenmiyor: sayfayı kaplayan görünüm yeter.
    }
  }

  /** Kullanıcı 3D'ye dokundu: kendiliğinden dönüş bir daha başlamaz. */
  function durdur() {
    dokunuldu.current = true;
    if (ref.current) ref.current.autoRotate = false;
  }

  /** Kamerayı hazır bir açıya götürür; `aninda` değilse yumuşak geçer. */
  function acayaGit(a: Aci, aninda: boolean, olculu = olcuAcik) {
    const el = ref.current;
    if (!el) return;
    durdur();
    setAci(a);
    const donus = el.turntableRotation;
    el.resetTurntableRotation();
    const git = () => {
      el.cameraTarget = "auto auto auto";
      // Ölçü çizgileri makinenin dışından geçer: açıkken kamera biraz geriden bakar.
      el.cameraOrbit = olculu ? ACILAR[a].replace("auto", "125%") : ACILAR[a];
      el.fieldOfView = "auto";
      // Değer aynı kalınca (ör. kullanıcı yalnızca döndürdü) Lit güncellemeyi atlar: zorla
      // (model-viewer kendi kodunda da aynısını yapar).
      for (const ad of ["cameraTarget", "cameraOrbit", "fieldOfView"] as const) el.requestUpdate(ad, el[ad]);
    };
    if (aninda) {
      git();
      // Anında: yeni hedef model-viewer'ın bir sonraki güncellemesinde işlenir; ondan sonra atlanır
      // (önce atlanırsa eski hedefe atlar, yeni hedefe yavaş cihazda saniyelerce kayar).
      void el.updateComplete.then(() => el.jumpCameraToGoal());
      return;
    }
    if (donus === 0) return git();
    // Model kendi ekseninde dönmüştü: dönüş kameraya aktarılır, görüntü sıçramadan yeni açıya kayar.
    const { theta, phi } = el.getCameraOrbit();
    el.cameraOrbit = `${theta - donus}rad ${phi}rad auto`;
    void el.updateComplete.then(() => {
      el.jumpCameraToGoal();
      git();
    });
  }

  function secimiKaldir() {
    if (!secili) return;
    setSecili(null);
    onSecimKalkti?.();
  }

  const gorunenSayisi = etiketlerListesi.filter((tag) => !gizli.has(tag)).length;

  function yalnizGoster(tag: PartTag) {
    durdur();
    setAci(null);
    setGizli(new Set(etiketlerListesi.filter((x) => x !== tag)));
    // Kamera parçaya yaklaşır: küçük parça tüm makinenin çerçevesinde kaybolmasın.
    const el = ref.current;
    const sahne = el ? sahneBul(el) : null;
    const c = el && sahne ? parcaCercevesi(sahne, new Set(etiketlerListesi), tag) : null;
    if (!el || !c) return;
    const { theta, phi } = el.getCameraOrbit();
    el.cameraTarget = `${c.merkez.x}m ${c.merkez.y}m ${c.merkez.z}m`;
    el.cameraOrbit = `${theta}rad ${phi}rad ${Math.max(c.kosegen * 1.2, 0.05)}m`;
  }

  const gorunum = useRef({ secili, gizli, ayirma });
  useEffect(() => {
    gorunum.current = { secili, gizli, ayirma };
  }, [secili, gizli, ayirma]);

  /**
   * AR'a bütün makine gider: vurgu, gizlenen ve ayrılan parçalar AR süresince özgün hâline döner. iPhone dosyası ve
   * WebXR ekrandaki sahneyi kullanır (Scene Viewer modeli adresinden okur, etkilenmez).
   */
  function arIcinSadelestir() {
    const el = ref.current;
    const sahne = el && sahneBul(el);
    if (!el || !sahne) return;
    const tumu = new Set(etiketlerListesi);
    const uygula = (g: { secili: PartTag | null; gizli: ReadonlySet<string>; ayirma: number }) => {
      for (const m of el.model?.materials ?? []) m.setEmissiveFactor(m.name === g.secili ? VURGU : (ozgun.current?.get(m.name) ?? SIFIR));
      vurguUygula(sahne, tumu, g.secili);
      gorunurlukUygula(sahne, tumu, g.gizli);
      ayirmaUygula(sahne, tumu, g.ayirma / 100);
    };
    uygula({ secili: null, gizli: new Set(), ayirma: 0 });
    let acik = false;
    const bitir = () => {
      clearTimeout(sure);
      el.removeEventListener("ar-status", durum);
      uygula(gorunum.current);
    };
    const durum = (e: Event) => {
      const s = (e as CustomEvent<{ status: string }>).detail.status;
      if (s === "session-started") acik = true;
      else if (s === "not-presenting" || s === "failed") bitir();
    };
    // WebXR oturumu kapanınca döner. Quick Look ve Scene Viewer olay göndermez: dosya hazırlanacak kadar beklenir.
    const sure = setTimeout(() => !acik && bitir(), AR_HAZIRLIK_MS);
    el.addEventListener("ar-status", durum);
  }
  const seciliParca = secili ? model.parts.find((p) => p.tag === secili) : undefined;
  const teklifHref = seciliParca ? teklifBaglantisi(model.iletisim, locale, model.urun, { ad: seciliParca.label, no: seciliParca.no }) : null;

  function sec(tag: PartTag) {
    if (!etiketler.has(tag)) return;
    durdur();
    // Listeden gizli parça seçilirse görünür olur: vurgusu ve kendisi görülsün.
    if (gizli.has(tag)) setGizli((g) => new Set([...g].filter((x) => x !== tag)));
    setSecili(tag);
    onPartSelect?.(tag);
  }

  return (
    <section aria-labelledby="viewer3d" className="bg-ink p-4 text-white">
      <h2 id="viewer3d" className="font-semibold">
        {t.baslik}
      </h2>
      <p className="mt-1 text-sm text-white/75">{t.ipucu}</p>

      <div
        ref={cerceve}
        data-testid="3d-cerceve"
        data-tam={tam || undefined}
        className={tam ? "fixed inset-0 z-50 flex flex-col bg-ink p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]" : "mt-3"}
      >
        <div className={`relative w-full overflow-hidden rounded-lg text-fg ${STUDYO_FON} ${tam ? "min-h-0 flex-1" : "aspect-square"}`}>
          {!modelYuklendi && !yuklenemedi && (
            <div aria-hidden data-testid="3d-poster" className="absolute inset-0">
              {model.gorsel ? (
                // eslint-disable-next-line @next/next/no-img-element -- üreticinin deposundaki görsel; alan adı firmaya göre değişir
                <img src={model.gorsel} alt="" className={`size-full object-contain mix-blend-multiply ${model.gorselTam ? "" : "p-8"} ${yukle === false ? "opacity-35" : ""}`} />
              ) : (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={0.6} strokeLinejoin="round" className="absolute inset-0 m-auto size-28 text-fg-muted/50">
                  <path d="M12 2.5 20.5 7v10L12 21.5 3.5 17V7zM3.5 7 12 11.5 20.5 7M12 11.5v10" />
                </svg>
              )}
            </div>
          )}
          {yukle === false && !yuklenemedi && (
            <div data-testid="3d-ac" className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <button
                type="button"
                onClick={() => setYukle(true)}
                className="min-h-11 rounded-md bg-ink px-5 text-sm font-semibold text-white shadow-lg"
              >
                {t.ac}
                {model.boyut ? ` (${boyutMetni(model.boyut, locale)})` : ""}
              </button>
              <p className="rounded-md bg-white/85 px-3 py-2 text-sm text-fg">{t.acNot}</p>
            </div>
          )}
          {yuklenemedi && (
            <p role="status" data-testid="3d-yuklenemedi" className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-fg">
              {t.yuklenemedi}
            </p>
          )}
          {hazir && !yuklenemedi && (
            <model-viewer
              ref={(el) => {
                ref.current = el as MvElement | null;
              }}
              src={model.glbUrl}
              alt={`${model.urun.name} ${model.urun.model}: ${t.alt}`}
              a11y={JSON.stringify({ "interaction-prompt": t.etkilesim })}
              camera-controls
              touch-action="pan-y"
              environment-image={isik}
              // Renkleri koruyan tonlama: boya ve marka rengi olduğu gibi görünür.
              tone-mapping="neutral"
              exposure="1"
              // Soluk gövdenin içinden zemin gölgesi koyu leke gibi görünür: parça seçiliyken hafifler.
              shadow-intensity={secili && gizlemeVar ? "0.35" : "1.1"}
              shadow-softness="0.8"
              camera-orbit={ILK_YORUNGE}
              // Üstten bakış için: kütüphanenin alt sınırı 22,5°.
              min-camera-orbit="auto 0deg auto"
              max-camera-orbit="auto auto 130%"
              auto-rotate-delay="600"
              rotation-per-second="7deg"
              // Dokunma ipucu yazıyla üstte; el simgesi modelin önünü kapatmasın.
              interaction-prompt="none"
              ar
              ar-modes="webxr scene-viewer quick-look"
              // Gerçek ölçek kilitli: AR'ın amacı "makine buraya sığar mı"; kullanıcı modeli büyütüp küçültemez.
              ar-scale="fixed"
              // Android (WebXR): model odanın ışığıyla aydınlanır. Telefon ışığı ölçemezse stüdyo ışığı kalır.
              xr-environment
              style={{ width: "100%", height: "100%", background: "transparent", "--progress-bar-color": "#2563d9", "--min-hotspot-opacity": "1" } as CSSProperties}
              // Yakalama aşaması: kütüphane işlediği tuşu yukarı bırakmaz.
              onWheelCapture={() => {
                durdur();
                setAci(null);
              }}
              onKeyDownCapture={(e) => {
                if (e.key === "Escape" && !tam) secimiKaldir();
                if (!e.key.startsWith("Arrow") && !e.key.startsWith("Page")) return;
                durdur();
                setAci(null);
              }}
              onPointerMove={(e) => {
                const b = basma.current;
                if (aci && b && Math.hypot(e.clientX - b.x, e.clientY - b.y) > SURUKLEME_PX) setAci(null);
              }}
              onPointerDown={(e) => {
                durdur();
                basma.current = { x: e.clientX, y: e.clientY };
              }}
              onClick={(e) => {
                // Fareyle sürükleyip döndürmek bırakınca click üretir: parça seçmesin.
                const b = basma.current;
                basma.current = null;
                if (b && Math.hypot(e.clientX - b.x, e.clientY - b.y) > SURUKLEME_PX) return;
                const el = ref.current;
                const isabet = el
                  ? camdanGecerek(sahneBul(el), () => {
                      const m = el.materialFromPoint(e.clientX, e.clientY);
                      return m && { m, p: el.positionAndNormalFromPoint(e.clientX, e.clientY)?.position };
                    })
                  : null;
                const m = isabet?.m;
                // Boşluğa dokunmak seçimi kaldırır.
                if (el && !m) secimiKaldir();
                if (!el || !m || !etiketler.has(m.name)) return;
                setAci(null);
                sec(m.name);
                // Dokunulan nokta dönüş merkezi olur: seçilen parça ekranın ortasına gelir, etrafında döndürülür.
                const p = isabet.p;
                if (p) el.cameraTarget = `${p.x}m ${p.y}m ${p.z}m`;
              }}
            >
              {/* Hazır kaydırma imi modelin tam ortasında 8 px'lik bir ölü nokta bırakır (oradan başlayan sürükleme döndürmez). */}
              <span slot="pan-target" className="pointer-events-none" />
              {/* Kendi AR düğmemiz: metin kullanıcının dilinde ve dokunuş her AR yolunda (WebXR, Scene Viewer, Quick
                  Look) sayılır. model-viewer düğmeyi yalnızca cihaz AR açabiliyorsa gösterir, dokununca AR'ı kendisi açar. */}
              <button
                type="button"
                slot="ar-button"
                data-testid="ar-dugmesi"
                // Capture: model-viewer AR'ı düğmenin kendi tıklama olayında başlatır, onClick ona yetişemez.
                onClickCapture={arIcinSadelestir}
                onClick={(e) => {
                  e.stopPropagation();
                  if (arSayildi.current) return;
                  arSayildi.current = true;
                  if (olcum) track({ event: "view_ar", productSlug, locale });
                }}
                className="absolute inset-x-3 bottom-3 min-h-11 rounded-md bg-ink px-4 text-sm font-semibold text-white shadow-lg"
              >
                {t.ar}
              </button>
              {adGorunur && adYeri && !olcuAcik && (
                <span slot="hotspot-secili" data-position={adYeri} data-testid="3d-parca-adi" aria-hidden className="pointer-events-none! block size-0">
                  <span className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-md bg-accent px-2 py-1 text-xs font-semibold whitespace-nowrap text-white shadow-md after:absolute after:top-full after:left-1/2 after:h-2 after:w-px after:bg-accent">
                    {etiketler.get(secili!)}
                  </span>
                </span>
              )}
              {olcuAcik &&
                olculer &&
                Object.entries(olcuKoseleri(olculer)).map(([ad, v]) => (
                  <span key={ad} slot={`hotspot-olcu-${ad}`} data-position={konum(v)} aria-hidden className="pointer-events-none! block size-0" />
                ))}
            </model-viewer>
          )}
          {olcuAcik && olculer && !yuklenemedi && <OlcuCizgileri mv={ref} olculer={olculer} dil={locale} />}
        </div>
        {!yuklenemedi && (
          <KontrolCubugu
            dil={locale}
            hazir={modelYuklendi}
            aci={aci}
            olcu={olcuAcik}
            tam={tam}
            sifirlaAdi={t.sifirla}
            onAci={(a) => acayaGit(a, false)}
            onSifirla={() => {
              setAyirma(0);
              acayaGit("izo", true);
            }}
            onOlcu={() => {
              durdur();
              // Ölçü bütün makinenindir: ayrılmış parçalarla birlikte gösterilmez.
              if (!olcuAcik) setAyirma(0);
              setOlcuAcik(!olcuAcik);
              acayaGit(aci ?? "izo", false, !olcuAcik);
            }}
            onTam={tamEkran}
          />
        )}
        {gizlemeVar && modelYuklendi && etiketlerListesi.length > 1 && (
          <label className="mt-1 flex min-h-11 items-center gap-3 text-sm" data-testid="3d-ayirma">
            <span className="shrink-0">{t.ayir}</span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={ayirma}
              aria-valuetext={`${ayirma}%`}
              onChange={(e) => {
                durdur();
                setOlcuAcik(false);
                setAyirma(Number(e.target.value));
              }}
              className="h-11 min-w-0 flex-1 accent-accent-bright"
            />
          </label>
        )}
      </div>

      <p id="secili-parca" className="mt-3 min-h-6 text-sm" aria-live="polite" data-testid="secili-parca">
        {secili && (
          <>
            {t.secili}: <strong>{etiketler.get(secili)}</strong>
          </>
        )}
      </p>
      {gizlemeVar && (secili || gizli.size > 0) && (
        <div className="mt-2 flex flex-wrap gap-2" data-testid="3d-gorunurluk">
          {secili && gizli.has(secili) && (
            <button type="button" aria-describedby="secili-parca" onClick={() => sec(secili)} className={IKINCIL}>
              {t.goster}
            </button>
          )}
          {secili && !gizli.has(secili) && gorunenSayisi > 1 && (
            <>
              <button
                type="button"
                aria-describedby="secili-parca"
                onClick={() => setGizli((g) => new Set([...g, secili]))}
                className={IKINCIL}
              >
                {t.gizle}
              </button>
              <button type="button" aria-describedby="secili-parca" onClick={() => yalnizGoster(secili)} className={IKINCIL}>
                {t.yalniz}
              </button>
            </>
          )}
          {gizli.size > 0 && (
            <button type="button" onClick={() => setGizli(new Set())} className={IKINCIL}>
              {t.tumu(gizli.size)}
            </button>
          )}
        </div>
      )}
      {seciliParca && (seciliParca.no || seciliParca.stok) && (
        <dl data-testid="parca-bilgisi" className="mt-2 rounded-md border border-ink-line bg-ink-card px-3 py-2 text-sm">
          {seciliParca.no && (
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-white/75">{t.parcaNo}</dt>
              <dd dir="ltr" className="font-mono font-semibold break-all select-all">
                {seciliParca.no}
              </dd>
            </div>
          )}
          {seciliParca.stok && (
            <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-3">
              <dt className="font-medium">{t.stok[seciliParca.stok.durum]}</dt>
              <dd className="text-white/75">
                {[
                  seciliParca.stok.gun ? t.gun(seciliParca.stok.gun) : null,
                  seciliParca.stok.tarih ? t.stokTarihi(tarihMetni(seciliParca.stok.tarih, locale)) : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </dd>
            </div>
          )}
        </dl>
      )}
      {secili && onAsistan && (
        <button
          type="button"
          onClick={onAsistan}
          data-testid="3d-asistan"
          className="mt-2 min-h-11 w-full rounded-md bg-white px-4 text-center text-sm font-semibold text-fg"
        >
          {t.asistan}
        </button>
      )}
      {teklifHref && (
        <TalepBaglantisi
          href={teklifHref}
          tur="parca"
          productSlug={productSlug}
          locale={locale}
          parca={secili}
          kaydet={olcum}
          onClick={() => olcum && track({ event: "quote_click", productSlug, locale })}
          className="mt-2 flex min-h-11 items-center justify-center rounded-md border border-white/25 px-4 text-center text-sm font-semibold hover:border-white/50"
        >
          {t.teklif}
        </TalepBaglantisi>
      )}

      <h3 className="etiket mt-3 text-white/75">{t.parcalar}</h3>
      <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {model.parts.map((p, i) => (
          <li key={p.tag}>
            <button
              type="button"
              aria-pressed={secili === p.tag}
              onClick={() => sec(p.tag)}
              className="flex min-h-11 w-full items-center gap-2 rounded-[4px] border border-white/25 px-2.5 py-1.5 text-start text-sm leading-tight aria-pressed:border-accent-bright aria-pressed:bg-accent/30"
            >
              <span aria-hidden className="etiket text-accent-bright">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="min-w-0 break-words">{p.label}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
