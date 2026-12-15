"use client";
// Sahip: B. <model-viewer> ile 3D görünüm + parça seçici. AR yalnızca yerleştirme içindir.
// Parça seçimi iki yoldan: modelde parçaya dokunmak (malzeme adı = parts.tag) ya da alttaki parça listesi.
import { useEffect, useRef, useState, type HTMLAttributes, type Ref } from "react";
import type { PartTag, ProductSlug } from "../../lib/contracts";
import type { Locale } from "../../lib/types";
import { track } from "../olcum";
import type { Model3D } from "./katalog";
import { teklifBaglantisi } from "./teklif";

type MvMaterial = { name: string; setEmissiveFactor(rgb: [number, number, number]): void };
type MvElement = HTMLElement & {
  materialFromPoint(x: number, y: number): MvMaterial | null;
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
        ref?: Ref<HTMLElement>;
      };
    }
  }
}

const METIN: Record<
  Locale,
  { baslik: string; ipucu: string; secili: string; parcalar: string; alt: string; teklif: string; yuklenemedi: string }
> = {
  tr: {
    baslik: "3D görünüm",
    ipucu: "Döndürmek için sürükleyin, parçayı seçmek için dokunun.",
    secili: "Seçili parça",
    parcalar: "Parçalar",
    alt: "Ürünün 3D modeli",
    teklif: "Bu parça için teklif iste",
    yuklenemedi: "3D görünüm yüklenemedi. Parçayı aşağıdaki listeden seçebilirsiniz.",
  },
  en: {
    baslik: "3D view",
    ipucu: "Drag to rotate, tap a part to select it.",
    secili: "Selected part",
    parcalar: "Parts",
    alt: "3D model of the product",
    teklif: "Request a quote for this part",
    yuklenemedi: "The 3D view could not be loaded. You can select the part from the list below.",
  },
  de: {
    baslik: "3D-Ansicht",
    ipucu: "Zum Drehen ziehen, zum Auswählen auf ein Teil tippen.",
    secili: "Ausgewähltes Teil",
    parcalar: "Teile",
    alt: "3D-Modell des Produkts",
    teklif: "Angebot für dieses Teil anfordern",
    yuklenemedi: "Die 3D-Ansicht konnte nicht geladen werden. Sie können das Teil in der Liste unten auswählen.",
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
      <p className="mt-1 text-sm text-neutral-500">{t.ipucu}</p>
      <div className="mt-3 aspect-square w-full animate-pulse rounded-md bg-neutral-100 motion-reduce:animate-none dark:bg-neutral-900" />
      <p className="mt-3 min-h-6" />
      <h3 className="mt-2 text-sm font-medium">{t.parcalar}</h3>
      <div className="mt-2 min-h-11" />
    </section>
  );
}

const VURGU: [number, number, number] = [0.35, 0.3, 0];
const SIFIR: [number, number, number] = [0, 0, 0];

export function ModelViewer3D({
  model,
  productSlug,
  locale,
  onPartSelect,
  selectedPart,
}: {
  model: Model3D;
  productSlug: ProductSlug;
  locale: Locale;
  onPartSelect?: (tag: PartTag) => void;
  /** Verilirse seçim dışarıdan denetlenir (null = seçim yok); sohbetteki "kaldır" 3D'yi de temizler. */
  selectedPart?: PartTag | null;
}) {
  const t = METIN[locale];
  const ref = useRef<MvElement | null>(null);
  const [hazir, setHazir] = useState(false);
  // Kütüphane ya da model dosyası yüklenemezse (ağ, 404) boş kutu yerine kısa açıklama; parça listesi çalışır.
  const [yuklenemedi, setYuklenemedi] = useState(false);
  const [modelYuklendi, setModelYuklendi] = useState(false);
  const [iceSecili, setSecili] = useState<PartTag | null>(null);
  // Denetimli kullanım: selectedPart verilirse seçim odur (ör. sohbette "kaldır" -> null, vurgu ve teklif kalkar).
  const secili = selectedPart !== undefined ? selectedPart : iceSecili;
  const etiketler = new Map(model.parts.map((p) => [p.tag, p.label]));

  // Web bileşeni yalnızca tarayıcıda yüklenir (sunucuda window yok).
  useEffect(() => {
    let iptal = false;
    import("@google/model-viewer")
      .then(() => !iptal && setHazir(true))
      .catch(() => !iptal && setYuklenemedi(true));
    return () => {
      iptal = true;
    };
  }, []);

  // Ölçüm: model yüklenince view_3d, AR oturumu başlayınca view_ar (oturum başına bir kez).
  useEffect(() => {
    const el = ref.current;
    if (!hazir || !el) return;
    let arGitti = false;
    const yuklendi = () => {
      setModelYuklendi(true);
      track({ event: "view_3d", productSlug, locale });
    };
    // Model, dinleyici bağlanmadan önce yüklenmişse olay bir daha gelmez.
    if ((el as MvElement & { loaded?: boolean }).loaded) setModelYuklendi(true);
    const ar = (e: Event) => {
      if (!arGitti && (e as CustomEvent<{ status: string }>).detail?.status === "session-started") {
        arGitti = true;
        track({ event: "view_ar", productSlug, locale });
      }
    };
    const hata = () => setYuklenemedi(true);
    el.addEventListener("load", yuklendi, { once: true });
    el.addEventListener("ar-status", ar);
    el.addEventListener("error", hata);
    return () => {
      el.removeEventListener("load", yuklendi);
      el.removeEventListener("ar-status", ar);
      el.removeEventListener("error", hata);
    };
  }, [hazir, productSlug, locale]);

  // Seçili parçanın malzemesini vurgula. Model yüklenince de uygulanır: model gelmeden (listeden ya da sohbetten)
  // seçilen parça aksi halde vurgusuz kalırdı.
  useEffect(() => {
    const mats = ref.current?.model?.materials ?? [];
    for (const m of mats) m.setEmissiveFactor(m.name === secili ? VURGU : SIFIR);
  }, [secili, modelYuklendi]);

  const teklifHref = secili ? teklifBaglantisi(model.iletisim, locale, model.urun, etiketler.get(secili) ?? secili) : null;

  function sec(tag: PartTag) {
    if (!etiketler.has(tag)) return;
    setSecili(tag);
    onPartSelect?.(tag);
  }

  return (
    <section aria-labelledby="viewer3d" className="rounded-lg border border-neutral-200 p-4 dark:border-neutral-800">
      <h2 id="viewer3d" className="text-lg font-semibold">
        {t.baslik}
      </h2>
      <p className="mt-1 text-sm text-neutral-500">{t.ipucu}</p>

      <div className="relative mt-3 aspect-square w-full overflow-hidden rounded-md bg-neutral-100 dark:bg-neutral-900">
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
            alt={t.alt}
            camera-controls
            touch-action="pan-y"
            shadow-intensity="0.6"
            camera-orbit="35deg 70deg auto"
            ar
            ar-modes="webxr scene-viewer quick-look"
            style={{ width: "100%", height: "100%" }}
            onClick={(e) => {
              const m = ref.current?.materialFromPoint(e.clientX, e.clientY);
              if (m) sec(m.name);
            }}
          />
        )}
      </div>

      <p className="mt-3 min-h-6 text-sm" aria-live="polite" data-testid="secili-parca">
        {secili && (
          <>
            {t.secili}: <strong>{etiketler.get(secili)}</strong>
          </>
        )}
      </p>
      {teklifHref && (
        <a
          href={teklifHref}
          target={teklifHref.startsWith("https:") ? "_blank" : undefined}
          rel="noopener noreferrer"
          onClick={() => track({ event: "quote_click", productSlug, locale })}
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
