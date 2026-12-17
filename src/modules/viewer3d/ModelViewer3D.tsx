"use client";
// Sahip: B. <model-viewer> ile 3D görünüm + parça seçici. AR yalnızca yerleştirme içindir.
// Parça seçimi iki yoldan: modelde parçaya dokunmak (malzeme adı = parts.tag) ya da alttaki parça listesi.
import { useEffect, useRef, useState, type HTMLAttributes, type Ref } from "react";
import type { PartTag, ProductSlug } from "../../lib/contracts";
import type { Locale } from "../../lib/types";
import { track } from "../olcum";
import { ayirmaUygula, gorunurlukUygula, parcaCercevesi, sahneBul } from "./gorunurluk";
import type { Model3D } from "./katalog";
import { teklifBaglantisi } from "./teklif";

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
        "camera-orbit"?: string;
        "ar-scale"?: string;
        a11y?: string;
        ref?: Ref<HTMLElement>;
      };
    }
  }
}

const METIN: Record<
  Locale,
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
    acNot: string;
    ayir: string;
  }
> = {
  tr: {
    baslik: "3D görünüm",
    ipucu: "Döndürmek için sürükleyin, parçayı seçmek için dokunun ya da tıklayın.",
    secili: "Seçili parça",
    parcalar: "Parçalar",
    alt: "3D modeli",
    teklif: "Bu parça için teklif iste",
    yuklenemedi: "3D görünüm yüklenemedi. Parçayı aşağıdaki listeden seçebilirsiniz.",
    ar: "Ortamınızda görün (AR)",
    etkilesim: "Döndürmek için fareyi ya da dokunmatik ekranı kullanın veya ok tuşlarına basın.",
    sifirla: "Görünümü sıfırla",
    gizle: "Gizle",
    goster: "Göster",
    yalniz: "Yalnız bunu göster",
    tumu: (n) => `Tümünü göster (${n} gizli)`,
    ac: "3D modeli aç",
    ayir: "Patlatılmış görünüm",
    acNot: "Veri kullanımını ve bekleme süresini azaltmak için 3D görünüm otomatik açılmadı. Parçayı aşağıdaki listeden de seçebilirsiniz.",
  },
  en: {
    baslik: "3D view",
    ipucu: "Drag to rotate, tap or click a part to select it.",
    secili: "Selected part",
    parcalar: "Parts",
    alt: "3D model",
    teklif: "Request a quote for this part",
    yuklenemedi: "The 3D view could not be loaded. You can select the part from the list below.",
    ar: "View in your space (AR)",
    etkilesim: "Use the mouse, touch or arrow keys to rotate.",
    sifirla: "Reset view",
    gizle: "Hide",
    goster: "Show",
    yalniz: "Show only this part",
    tumu: (n) => `Show all (${n} hidden)`,
    ac: "Open 3D model",
    ayir: "Exploded view",
    acNot: "The 3D view was not opened automatically to save data and loading time. You can also select the part from the list below.",
  },
  de: {
    baslik: "3D-Ansicht",
    ipucu: "Ziehen Sie zum Drehen, tippen oder klicken Sie zum Auswählen auf ein Teil.",
    secili: "Ausgewähltes Teil",
    parcalar: "Teile",
    alt: "3D-Modell",
    teklif: "Angebot für dieses Teil anfordern",
    yuklenemedi: "Die 3D-Ansicht konnte nicht geladen werden. Sie können das Teil in der Liste unten auswählen.",
    ar: "In Ihrer Umgebung ansehen (AR)",
    etkilesim: "Drehen Sie das Modell mit der Maus, per Touch oder mit den Pfeiltasten.",
    sifirla: "Ansicht zurücksetzen",
    gizle: "Ausblenden",
    goster: "Einblenden",
    yalniz: "Nur dieses Teil anzeigen",
    tumu: (n) => `Alle einblenden (${n} ausgeblendet)`,
    ac: "3D-Modell öffnen",
    ayir: "Explosionsansicht",
    acNot: "Die 3D-Ansicht wurde nicht automatisch geöffnet, um Datenvolumen und Ladezeit zu sparen. Sie können das Teil auch in der Liste unten auswählen.",
  },
};

/**
 * Model bilgisi gelene kadar aynı yerde aynı boyutta duran yer tutucu: 3D bölümü sonradan eklenince sohbet ve
 * alttaki her şey aşağı kaymasın (CLS). Başlık ve kutu gerçek bölümle aynı; parça listesi tek satır yer ayırır.
 */
export function Viewer3DIskelet({ locale }: { locale: Locale }) {
  const t = METIN[locale];
  return (
    <section
      aria-labelledby="viewer3d"
      aria-busy="true"
      data-testid="3d-yer-tutucu"
      className="rounded-lg border border-neutral-200 p-4 dark:border-neutral-800"
    >
      <h2 id="viewer3d" className="text-lg font-semibold">
        {t.baslik}
      </h2>
      <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{t.ipucu}</p>
      <div className="mt-3 aspect-square w-full animate-pulse rounded-md bg-neutral-100 motion-reduce:animate-none dark:bg-neutral-900" />
      <p className="mt-3 min-h-6" />
      <h3 className="mt-2 text-sm font-medium">{t.parcalar}</h3>
      <div className="mt-2 min-h-11" />
    </section>
  );
}

const IKINCIL =
  "min-h-11 rounded-full border border-neutral-300 px-4 text-sm font-medium hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-900";
const VURGU: RGB = [0.35, 0.3, 0];
const SIFIR: RGB = [0, 0, 0];
const ILK_YORUNGE = "35deg 70deg auto";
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
export function boyutMetni(bayt: number, locale: Locale): string {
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
}: {
  model: Model3D;
  productSlug: ProductSlug;
  locale: Locale;
  onPartSelect?: (tag: PartTag) => void;
  /** Verilirse seçim dışarıdan denetlenir (null = seçim yok); sohbetteki "kaldır" 3D'yi de temizler. */
  selectedPart?: PartTag | null;
  /** false: ölçüm olayı gönderilmez (panel önizlemesi gerçek ziyaret sayılmasın). */
  olcum?: boolean;
  /** true: bağlantıya bakmadan hemen yüklenir (panel önizlemesi: yöneticinin işi modeli görmek). */
  hemenYukle?: boolean;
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
  // Gizlenen parçalar: kapalı gövdeli makinede panel gizlenince içteki parçaya dokunulabilir.
  const [gizli, setGizli] = useState<ReadonlySet<PartTag>>(new Set());
  const [gizlemeVar, setGizlemeVar] = useState(false);
  // Patlatılmış görünüm: 0 özgün model, 100 en çok ayrılmış.
  const [ayirma, setAyirma] = useState(0);
  const ayrildi = useRef(false);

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
    (webglVar() ? import("@google/model-viewer") : Promise.reject(new Error("WebGL yok")))
      .then(() => !iptal && setHazir(true))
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

  const gorunenSayisi = etiketlerListesi.filter((tag) => !gizli.has(tag)).length;

  function yalnizGoster(tag: PartTag) {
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

  const teklifHref = secili ? teklifBaglantisi(model.iletisim, locale, model.urun, etiketler.get(secili) ?? secili) : null;

  function sec(tag: PartTag) {
    if (!etiketler.has(tag)) return;
    // Listeden gizli parça seçilirse görünür olur: vurgusu ve kendisi görülsün.
    if (gizli.has(tag)) setGizli((g) => new Set([...g].filter((x) => x !== tag)));
    setSecili(tag);
    onPartSelect?.(tag);
  }

  return (
    <section aria-labelledby="viewer3d" className="rounded-lg border border-neutral-200 p-4 dark:border-neutral-800">
      <h2 id="viewer3d" className="text-lg font-semibold">
        {t.baslik}
      </h2>
      <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{t.ipucu}</p>

      <div className="relative mt-3 aspect-square w-full overflow-hidden rounded-md bg-neutral-100 dark:bg-neutral-900">
        {yukle === false && !yuklenemedi && (
          <div data-testid="3d-ac" className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
            <button
              type="button"
              onClick={() => setYukle(true)}
              className="min-h-11 rounded-full bg-white px-5 text-sm font-medium text-neutral-900 shadow ring-1 ring-neutral-300"
            >
              {t.ac}
              {model.boyut ? ` (${boyutMetni(model.boyut, locale)})` : ""}
            </button>
            <p className="text-sm text-neutral-700 dark:text-neutral-300">{t.acNot}</p>
          </div>
        )}
        {yuklenemedi && (
          <p role="status" data-testid="3d-yuklenemedi" className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-neutral-700 dark:text-neutral-300">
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
            shadow-intensity="0.6"
            camera-orbit={ILK_YORUNGE}
            ar
            ar-modes="webxr scene-viewer quick-look"
            // Gerçek ölçek kilitli: AR'ın amacı "makine buraya sığar mı"; kullanıcı modeli büyütüp küçültemez.
            ar-scale="fixed"
            style={{ width: "100%", height: "100%" }}
            onPointerDown={(e) => {
              basma.current = { x: e.clientX, y: e.clientY };
            }}
            onClick={(e) => {
              // Fareyle sürükleyip döndürmek bırakınca click üretir: parça seçmesin.
              const b = basma.current;
              basma.current = null;
              if (b && Math.hypot(e.clientX - b.x, e.clientY - b.y) > SURUKLEME_PX) return;
              const el = ref.current;
              const m = el?.materialFromPoint(e.clientX, e.clientY);
              if (!el || !m || !etiketler.has(m.name)) return;
              sec(m.name);
              // Dokunulan nokta dönüş merkezi olur: seçilen parça ekranın ortasına gelir, etrafında döndürülür.
              const p = el.positionAndNormalFromPoint(e.clientX, e.clientY)?.position;
              if (p) el.cameraTarget = `${p.x}m ${p.y}m ${p.z}m`;
            }}
          >
            {/* Kendi AR düğmemiz: metin kullanıcının dilinde ve dokunuş her AR yolunda (WebXR, Scene Viewer, Quick
                Look) sayılır. model-viewer düğmeyi yalnızca cihaz AR açabiliyorsa gösterir, dokununca AR'ı kendisi açar. */}
            <button
              type="button"
              slot="ar-button"
              data-testid="ar-dugmesi"
              onClick={(e) => {
                e.stopPropagation();
                if (arSayildi.current) return;
                arSayildi.current = true;
                if (olcum) track({ event: "view_ar", productSlug, locale });
              }}
              className="absolute right-3 bottom-3 min-h-11 rounded-full bg-white/95 px-4 text-sm font-medium text-neutral-900 shadow ring-1 ring-neutral-300"
            >
              {t.ar}
            </button>
          </model-viewer>
        )}
        {hazir && !yuklenemedi && modelYuklendi && (
          <button
            type="button"
            data-testid="3d-sifirla"
            onClick={() => {
              const el = ref.current;
              if (!el) return;
              setAyirma(0);
              el.cameraTarget = "auto auto auto";
              el.cameraOrbit = ILK_YORUNGE;
              el.fieldOfView = "auto";
              // Değer aynı kalınca (ör. kullanıcı yalnızca döndürdü) Lit güncellemeyi atlar: zorla
              // (model-viewer kendi kodunda da aynısını yapar).
              for (const ad of ["cameraTarget", "cameraOrbit", "fieldOfView"] as const) el.requestUpdate(ad, el[ad]);
              // Anında: yeni hedef model-viewer'ın bir sonraki güncellemesinde işlenir; ondan sonra atlanır
              // (önce atlanırsa eski hedefe atlar, yeni hedefe yavaş cihazda saniyelerce kayar).
              void el.updateComplete.then(() => el.jumpCameraToGoal());
            }}
            className="absolute top-3 left-3 min-h-11 rounded-full bg-white/95 px-4 text-sm font-medium text-neutral-900 shadow ring-1 ring-neutral-300"
          >
            {t.sifirla}
          </button>
        )}
      </div>

      <p id="secili-parca" className="mt-3 min-h-6 text-sm" aria-live="polite" data-testid="secili-parca">
        {secili && (
          <>
            {t.secili}: <strong>{etiketler.get(secili)}</strong>
          </>
        )}
      </p>
      {gizlemeVar && modelYuklendi && etiketlerListesi.length > 1 && (
        <label className="mt-2 flex min-h-11 items-center gap-3 text-sm" data-testid="3d-ayirma">
          <span className="shrink-0">{t.ayir}</span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={ayirma}
            aria-valuetext={`${ayirma}%`}
            onChange={(e) => setAyirma(Number(e.target.value))}
            className="h-11 min-w-0 flex-1 accent-amber-500"
          />
        </label>
      )}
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
      {teklifHref && (
        <a
          href={teklifHref}
          target={teklifHref.startsWith("https:") ? "_blank" : undefined}
          rel="noopener noreferrer"
          onClick={() => olcum && track({ event: "quote_click", productSlug, locale })}
          className="mt-2 flex min-h-11 items-center justify-center rounded-lg bg-amber-500 px-4 text-center font-medium text-neutral-950 hover:bg-amber-400"
        >
          {t.teklif}
        </a>
      )}

      <h3 className="mt-2 text-sm font-medium">{t.parcalar}</h3>
      <ul className="mt-2 flex flex-wrap gap-2">
        {model.parts.map((p) => (
          <li key={p.tag}>
            <button
              type="button"
              aria-pressed={secili === p.tag}
              onClick={() => sec(p.tag)}
              className="min-h-11 rounded-full border border-neutral-300 px-4 text-sm aria-pressed:border-amber-500 aria-pressed:bg-amber-50 dark:border-neutral-700 dark:aria-pressed:bg-amber-950"
            >
              {p.label}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
