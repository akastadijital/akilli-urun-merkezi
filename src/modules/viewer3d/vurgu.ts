// Seçili parça vurgusu: seçilen parça mavi, kalanlar yarı saydam. Yarı saydamlık içteki parçayı da gösterir (kapalı
// gövdenin arkasındaki parça listeden seçilince görünür). Sahneye gorunurluk.ts gibi `sahneBul` ile ulaşılır; bulunamazsa
// yalnızca model-viewer'ın genel malzeme arayüzündeki parlama (ModelViewer3D) kalır.
import type { Sahne } from "./gorunurluk";

type BoyaAlani = { onBeforeCompile?: (s: { fragmentShader: string }) => void; customProgramCacheKey?: () => string };
type Malzeme = { name: string; transparent: boolean; opacity: number; depthWrite: boolean; needsUpdate: boolean } & BoyaAlani;
type Ozgun = { transparent: boolean; opacity: number; depthWrite: boolean };

/** Seçili olmayan parçanın görünürlüğü. */
export const SOLUK = 0.3;
/**
 * Seçili parça kendi renginden bağımsız aynı mavidir: yüzey renginin yalnızca açıklığı kalır (koyu yer koyu mavi, açık yer
 * açık mavi; ekran, düğme, yazı seçilir). Renk çarpanı yetmez: kırmızı parça mor, sarı parça yeşil görünürdü. Değerler
 * doğrusal RGB.
 */
const RENK_SATIRI = "#include <color_fragment>";
const MAVI = `${RENK_SATIRI}
	diffuseColor.rgb = mix( vec3( 0.008, 0.07, 0.36 ), vec3( 0.2, 0.48, 1.0 ), sqrt( clamp( dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ), 0.0, 1.0 ) ) );`;

/** Mavi boyanmadan önceki işlevler (yüzey dokusu, yuzey-dokusu.ts): mavi onların üstüne eklenir, kalkınca geri gelirler. */
const onceki = new WeakMap<object, BoyaAlani>();

function maviBoya(m: Malzeme, acik: boolean): void {
  if (onceki.has(m) === acik) return;
  if (acik) {
    const once: BoyaAlani = {};
    if (Object.hasOwn(m, "onBeforeCompile")) once.onBeforeCompile = m.onBeforeCompile;
    if (Object.hasOwn(m, "customProgramCacheKey")) once.customProgramCacheKey = m.customProgramCacheKey;
    onceki.set(m, once);
    m.onBeforeCompile = (s) => {
      once.onBeforeCompile?.call(m, s);
      s.fragmentShader = s.fragmentShader.replace(RENK_SATIRI, MAVI);
    };
    m.customProgramCacheKey = () => `secili-parca/${once.customProgramCacheKey?.call(m) ?? ""}`;
  } else {
    // Malzemenin kendi (üst sınıftaki) boş işlevleri ya da yüzey dokusu geri gelir.
    delete m.onBeforeCompile;
    delete m.customProgramCacheKey;
    Object.assign(m, onceki.get(m));
    onceki.delete(m);
  }
  m.needsUpdate = true;
}

const ozgunler = new WeakMap<object, Ozgun>();

/** Bundan saydam parça (cam kapak, pencere) dokunmayı geçirir. */
const CAM_ESIK = 0.6;
/** Seçilen cam parça vurgusu görünecek kadar koyulaşır. */
const CAM_SECILI = 0.5;

/**
 * `dene`yi önce cam parçalar yokmuş gibi çalıştırır: camın arkasındaki parça dokunarak seçilir. Arkada bir şey yoksa
 * camın kendisi denenir. Cam, malzemenin özgün saydamlığından anlaşılır (seçim yüzünden solan parça cam sayılmaz).
 */
export function camdanGecerek<T>(sahne: Sahne | null, dene: () => T | null): T | null {
  const camlar: { userData?: { noHit?: boolean } }[] = [];
  sahne?.model?.traverse((n) => {
    if (!n.isMesh || !n.material || Array.isArray(n.material) || !n.userData || n.userData.noHit) return;
    const m = n.material as unknown as Malzeme;
    const o = ozgunler.get(m) ?? m;
    if (o.transparent && o.opacity < CAM_ESIK) camlar.push(n);
  });
  if (camlar.length === 0) return dene();
  try {
    for (const n of camlar) n.userData!.noHit = true;
    const r = dene();
    if (r) return r;
  } finally {
    for (const n of camlar) delete n.userData!.noHit;
  }
  return dene();
}

/** `secili` null ise ya da modelde yoksa bütün malzemeler özgün hâline döner. */
export function vurguUygula(sahne: Sahne, etiketler: ReadonlySet<string>, secili: string | null): void {
  const malzemeler = new Set<Malzeme>();
  sahne.model?.traverse((n) => {
    if (!n.isMesh || !n.material) return;
    for (const m of Array.isArray(n.material) ? n.material : [n.material]) malzemeler.add(m as unknown as Malzeme);
  });
  const var_ = secili !== null && etiketler.has(secili) && [...malzemeler].some((m) => m.name === secili);
  for (const m of malzemeler) {
    let o = ozgunler.get(m);
    if (!o) {
      o = { transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite };
      ozgunler.set(m, o);
    }
    const soluk = var_ && m.name !== secili;
    const transparent = soluk || o.transparent;
    if (m.transparent !== transparent) m.needsUpdate = true;
    m.transparent = transparent;
    m.opacity = soluk ? o.opacity * SOLUK : var_ ? Math.max(o.opacity, CAM_SECILI) : o.opacity;
    // Derinlik yazılır: arkadaki yüzeyler üst üste binip bulanık görünmez. Cam yazmaz: içindeki parçayı kapatırdı.
    m.depthWrite = soluk && !o.transparent ? true : o.depthWrite;
    maviBoya(m, var_ && m.name === secili);
  }
  sahne.queueRender();
}
