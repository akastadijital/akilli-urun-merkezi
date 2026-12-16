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
type Nesne = {
  isMesh?: boolean;
  visible: boolean;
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
 * göster" kamerayı parçaya yaklaştırır. Parça modelde yoksa null.
 */
export function parcaCercevesi(
  sahne: Sahne,
  etiketler: ReadonlySet<string>,
  etiket: string,
): { merkez: Vec; kosegen: number } | null {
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
    kosegen: Math.hypot(max.x - min.x, max.y - min.y, max.z - min.z),
  };
}
