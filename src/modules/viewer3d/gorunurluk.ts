// Parça gizleme / yalnız gösterme. model-viewer bunun için genel bir API sunmuyor; sahneye bileşenin kendi
// `Symbol('scene')` alanından ulaşılır (model-viewer 4.x). Bulunamazsa (kütüphane değişti) özellik kapanır, 3D ve
// seçim çalışmaya devam eder. model-viewer dokunma seçiminde görünmez mesh'leri atlar (ModelScene.getHit:
// `hit.object.visible`): gizlenen panelin arkasındaki parçaya dokunulabilir.

type Vec = { x: number; y: number; z: number };
type Kutu = {
  min: Vec;
  max: Vec;
  clone(): Kutu;
  applyMatrix4(m: unknown): Kutu;
  union(k: Kutu): Kutu;
  isEmpty(): boolean;
};
type V3 = Vec & {
  clone(): V3;
  copy(v: Vec): V3;
  add(v: Vec): V3;
};
type Nesne = {
  isMesh?: boolean;
  position?: V3;
  parent?: Nesne | null;
  getWorldPosition?(hedef: V3): V3;
  worldToLocal?(v: V3): V3;
  visible: boolean;
  userData?: { noHit?: boolean };
  material?: { name: string } | { name: string }[];
  geometry?: { boundingBox: Kutu | null; computeBoundingBox(): void };
  matrixWorld: { clone(): { invert(): unknown } };
  updateWorldMatrix?(parents: boolean, children: boolean): void;
  traverse(f: (n: Nesne) => void): void;
};
export type Sahne = {
  model: Nesne | null;
  queueRender(): void;
  queueShadowRender(): void;
};

/** model-viewer öğesinin sahnesi; yoksa null (özellik kapalı). */
export function sahneBul(el: object): Sahne | null {
  const s = Object.getOwnPropertySymbols(el).find((x) => x.description === "scene");
  const sahne = s ? (el as Record<symbol, unknown>)[s] : null;
  if (!sahne || typeof sahne !== "object") return null;
  const k = sahne as Partial<Sahne>;
  if (typeof k.queueRender !== "function" || typeof k.queueShadowRender !== "function" || !("model" in k)) return null;
  return k as Sahne;
}

function malzemeAdlari(n: Nesne): string[] {
  const m = n.material;
  if (!m) return [];
  return Array.isArray(m) ? m.map((x) => x.name) : [m.name];
}

/** Parçası (malzeme adı) `etiketler`de olan mesh'ler. Gölge düzlemi, işaretçi gibi model dışı nesnelere dokunulmaz. */
function parcaMeshleri(sahne: Sahne, etiketler: ReadonlySet<string>): { n: Nesne; ad: string }[] {
  const out: { n: Nesne; ad: string }[] = [];
  sahne.model?.traverse((n) => {
    if (!n.isMesh) return;
    const ad = malzemeAdlari(n).find((a) => etiketler.has(a));
    if (ad) out.push({ n, ad });
  });
  return out;
}

/** Gizli kümedeki parçaları gizler, kalanları gösterir; çizim ve gölge yenilenir. */
export function gorunurlukUygula(sahne: Sahne, etiketler: ReadonlySet<string>, gizli: ReadonlySet<string>): void {
  for (const { n, ad } of parcaMeshleri(sahne, etiketler)) n.visible = !gizli.has(ad);
  sahne.queueShadowRender();
  sahne.queueRender();
}

/**
 * Bir parçanın model koordinatlarında (cameraTarget'ın beklediği) merkezi ve köşegen uzunluğu (m): "yalnız bunu
 * göster" kamerayı parçaya yaklaştırır; `ust` parça adının durduğu yükseklik. Parça modelde yoksa null.
 */
export function parcaCercevesi(
  sahne: Sahne,
  etiketler: ReadonlySet<string>,
  etiket: string,
): { merkez: Vec; ust: number; kosegen: number } | null {
  const model = sahne.model;
  if (!model) return null;
  model.updateWorldMatrix?.(true, true);
  let kutu: Kutu | null = null;
  for (const { n, ad } of parcaMeshleri(sahne, etiketler)) {
    if (ad !== etiket || !n.geometry) continue;
    if (!n.geometry.boundingBox) n.geometry.computeBoundingBox();
    const b = n.geometry.boundingBox;
    if (!b || b.isEmpty()) continue;
    const dunya = b.clone().applyMatrix4(n.matrixWorld);
    kutu = kutu ? kutu.union(dunya) : dunya;
  }
  if (!kutu) return null;
  const yerel = kutu.clone().applyMatrix4(model.matrixWorld.clone().invert());
  const { min, max } = yerel;
  return {
    merkez: { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2, z: (min.z + max.z) / 2 },
    ust: max.y,
    kosegen: Math.hypot(max.x - min.x, max.y - min.y, max.z - min.z),
  };
}

/** Patlatılmış görünümde en büyük ayırma: parça, model merkezine uzaklığının bu katı kadar dışa kayar... */
export const AYIRMA_KAT = 0.4;
/** ...artı model yarıçapının bu katı kadar sabit itme: içteki parça kapalı gövdenin dışına çıksın. */
export const AYIRMA_ITME = 0.42;
/** Merkeze bundan yakın (yarıçapa oranla) parça itilmez: kapalı gövde/kabuk yerinde kalır, yönü belirsiz titremez. */
const MERKEZ_ESIGI = 0.05;

/**
 * Patlatılmış görünüm ofsetleri (saf): her parça model merkezinden kendi merkezine doğru kayar: uzaklığıyla orantılı
 * (göreli yerleşim korunur) + yarıçapla orantılı sabit itme (içteki parça dışarı çıkar). Merkezdeki gövde yerinde
 * kalır. `oran` 0..1, `yaricap` modelin yarı köşegeni.
 */
export function ayirmaOfsetleri(merkezler: ReadonlyMap<string, Vec>, modelMerkez: Vec, oran: number, yaricap: number): Map<string, Vec> {
  const o = Math.min(1, Math.max(0, oran));
  const out = new Map<string, Vec>();
  for (const [ad, c] of merkezler) {
    const d = { x: c.x - modelMerkez.x, y: c.y - modelMerkez.y, z: c.z - modelMerkez.z };
    const uzak = Math.hypot(d.x, d.y, d.z);
    const itme = yaricap > 0 && uzak > MERKEZ_ESIGI * yaricap ? (o * AYIRMA_ITME * yaricap) / uzak : 0;
    const k = o * AYIRMA_KAT + itme;
    out.set(ad, { x: d.x * k || 0, y: d.y * k || 0, z: d.z * k || 0 });
  }
  return out;
}

// Mesh'lerin özgün yerel konumu: ayırma her seferinde özgün konumdan hesaplanır (birikmez); oran 0 = özgün model.
const ozgunKonum = new WeakMap<Nesne, V3>();

/**
 * Parçaları `oran` kadar ayırır (0: özgün). Parça bütün olarak kayar (aynı malzemeli mesh'ler aynı ofsetle).
 * Dokunma seçimi kaydırılmış konumdan çalışır. Kamera çerçevesi değişmez.
 */
export function ayirmaUygula(sahne: Sahne, etiketler: ReadonlySet<string>, oran: number): void {
  const model = sahne.model;
  if (!model) return;
  const meshler = parcaMeshleri(sahne, etiketler).filter(({ n }) => n.position && n.parent && n.getWorldPosition && n.parent.worldToLocal);
  for (const { n } of meshler) {
    const o = ozgunKonum.get(n);
    if (o) n.position!.copy(o);
    else ozgunKonum.set(n, n.position!.clone());
  }
  model.updateWorldMatrix?.(true, true);
  // Özgün konumda parça ve model kutuları (dünya koordinatı).
  const kutular = new Map<string, Kutu>();
  let tum: Kutu | null = null;
  for (const { n, ad } of meshler) {
    if (!n.geometry) continue;
    if (!n.geometry.boundingBox) n.geometry.computeBoundingBox();
    const b = n.geometry.boundingBox;
    if (!b || b.isEmpty()) continue;
    const d = b.clone().applyMatrix4(n.matrixWorld);
    const onceki = kutular.get(ad);
    kutular.set(ad, onceki ? onceki.union(d) : d);
    tum = tum ? tum.union(d.clone()) : d.clone();
  }
  if (tum && oran > 0) {
    const merkez = (k: Kutu): Vec => ({ x: (k.min.x + k.max.x) / 2, y: (k.min.y + k.max.y) / 2, z: (k.min.z + k.max.z) / 2 });
    const yaricap = Math.hypot(tum.max.x - tum.min.x, tum.max.y - tum.min.y, tum.max.z - tum.min.z) / 2;
    const ofset = ayirmaOfsetleri(new Map([...kutular].map(([ad, k]) => [ad, merkez(k)])), merkez(tum), oran, yaricap);
    for (const { n, ad } of meshler) {
      const d = ofset.get(ad);
      if (!d) continue;
      // Dünyadaki kaydırmayı ebeveynin yerel koordinatına çevir (ebeveyn döndürülmüş/ölçeklenmiş olabilir).
      const p = n.getWorldPosition!(n.position!.clone());
      p.add(d);
      n.position!.copy(n.parent!.worldToLocal!(p));
    }
    model.updateWorldMatrix?.(true, true);
  }
  sahne.queueShadowRender();
  sahne.queueRender();
}
