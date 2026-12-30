// Seçili parça vurgusu: seçilen parça mavi, kalanlar yarı saydam. Yarı saydamlık içteki parçayı da gösterir (kapalı
// gövdenin arkasındaki parça listeden seçilince görünür). Sahneye gorunurluk.ts gibi `sahneBul` ile ulaşılır; bulunamazsa
// yalnızca model-viewer'ın genel malzeme arayüzündeki parlama (ModelViewer3D) kalır.
import type { Sahne } from "./gorunurluk";

type Renk = { r: number; g: number; b: number; setRGB(r: number, g: number, b: number): unknown };
type Malzeme = { name: string; transparent: boolean; opacity: number; depthWrite: boolean; needsUpdate: boolean; color?: Renk };
type Ozgun = { transparent: boolean; opacity: number; depthWrite: boolean; renk: [number, number, number] | null };

/** Seçili olmayan parçanın görünürlüğü. */
export const SOLUK = 0.3;
/** Seçili parçanın rengi bu mavi tona çekilir (doğrusal RGB çarpanı). */
const MAVI: [number, number, number] = [0.3, 0.58, 1];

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
      o = { transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite, renk: m.color ? [m.color.r, m.color.g, m.color.b] : null };
      ozgunler.set(m, o);
    }
    const soluk = var_ && m.name !== secili;
    const transparent = soluk || o.transparent;
    if (m.transparent !== transparent) m.needsUpdate = true;
    m.transparent = transparent;
    m.opacity = soluk ? o.opacity * SOLUK : var_ ? Math.max(o.opacity, CAM_SECILI) : o.opacity;
    // Derinlik yazılır: arkadaki yüzeyler üst üste binip bulanık görünmez. Cam yazmaz: içindeki parçayı kapatırdı.
    m.depthWrite = soluk && !o.transparent ? true : o.depthWrite;
    if (o.renk) {
      const k = var_ && m.name === secili ? MAVI : [1, 1, 1];
      m.color?.setRGB(o.renk[0] * k[0], o.renk[1] * k[1], o.renk[2] * k[2]);
    }
  }
  sahne.queueRender();
}
