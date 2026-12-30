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

/** Öbür parçalardan ayrılan parçanın önünde kalan boşluk (yarıçapa oranla). */
export const AYIRMA_BOSLUK = 0.12;
/** En büyük parçanın bu kadarını kaplayan parça da gövde sayılır (çerçeve ve boydan boya eksenleri). */
const GOVDE_ORANI = 0.95;

type Sinir = { min: Vec; max: Vec };
const EKSENLER = ["x", "y", "z"] as const;
const kutuMerkezi = (k: Sinir): Vec => ({ x: (k.min.x + k.max.x) / 2, y: (k.min.y + k.max.y) / 2, z: (k.min.z + k.max.z) / 2 });

/** `parca`, `yon` (birim) boyunca kayarken `engel` kutusuyla hangi mesafeler arasında iç içedir? Hiç değmezse null. */
function icIceAraligi(parca: Sinir, engel: Sinir, yon: Vec): [number, number] | null {
  let [bas, son] = [-Infinity, Infinity];
  for (const e of EKSENLER) {
    const [a, b] = [engel.min[e] - parca.max[e], engel.max[e] - parca.min[e]];
    if (Math.abs(yon[e]) < 1e-9) {
      if (a >= 0 || b <= 0) return null;
      continue;
    }
    const [t1, t2] = [a / yon[e], b / yon[e]];
    bas = Math.max(bas, Math.min(t1, t2));
    son = Math.min(son, Math.max(t1, t2));
  }
  return bas < son && son > 0 ? [bas, son] : null;
}

/** Kaydırma yolunda, en az `bosluk` uzakta, hiçbir engelle iç içe olmayan en yakın yer. */
function ilkBosYer(parca: Sinir, engeller: readonly Sinir[], yon: Vec, bosluk: number): number {
  const sirali = engeller
    .map((k) => icIceAraligi(parca, k, yon))
    .filter((x) => x !== null)
    .sort((a, b) => a[0] - b[0]);
  let yer = bosluk;
  for (const [bas, son] of sirali) if (yer > bas && yer < son + bosluk) yer = son + bosluk;
  return yer;
}

/**
 * Patlatılmış görünüm ofsetleri (saf): her parça model merkezinden kendi merkezine doğru kayar: uzaklığıyla orantılı
 * (göreli yerleşim korunur) + yarıçapla orantılı sabit itme (içteki parça dışarı çıkar). Dıştaki parça bu kadar gitmez:
 * daha içteki parçaların yeni yerleriyle çakışmayan ilk boşlukta durur, yani küçük parça makineden uzağa uçmaz.
 * Gövde (en büyük parça ve makineyi onun kadar kaplayanlar) ile merkezdeki parça yerinde kalır. `oran` 0..1, `yaricap` modelin yarı köşegeni.
 */
export function ayirmaOfsetleri(kutular: ReadonlyMap<string, Sinir>, modelMerkez: Vec, oran: number, yaricap: number): Map<string, Vec> {
  const o = Math.min(1, Math.max(0, oran));
  const out = new Map<string, Vec>();
  const yerlesen: Sinir[] = [];
  const parcalar = [...kutular].map(([ad, kutu]) => {
    const c = kutuMerkezi(kutu);
    const d = { x: c.x - modelMerkez.x, y: c.y - modelMerkez.y, z: c.z - modelMerkez.z };
    return { ad, kutu, d, uzak: Math.hypot(d.x, d.y, d.z) };
  });
  const hacim = ({ min, max }: Sinir) => (max.x - min.x) * (max.y - min.y) * (max.z - min.z);
  const enBuyuk = Math.max(0, ...parcalar.map((p) => hacim(p.kutu)));
  const govde = (p: (typeof parcalar)[number]) => parcalar.length > 1 && hacim(p.kutu) >= enBuyuk * GOVDE_ORANI;
  // Önce gövde, sonra içten dışa: her parça, kendinden önce yerleşenlerin tam ayrılmış yerine göre durur.
  for (const p of parcalar.sort((a, b) => Number(govde(b)) - Number(govde(a)) || a.uzak - b.uzak)) {
    const { ad, kutu, d, uzak } = p;
    let yol = govde(p) ? 0 : uzak * AYIRMA_KAT;
    const yon = uzak > 0 ? { x: d.x / uzak, y: d.y / uzak, z: d.z / uzak } : { x: 0, y: 0, z: 0 };
    if (!govde(p) && yaricap > 0 && uzak > MERKEZ_ESIGI * yaricap) {
      yol = Math.min(yol + AYIRMA_ITME * yaricap, ilkBosYer(kutu, yerlesen, yon, AYIRMA_BOSLUK * yaricap));
    }
    const kaydir = (v: Vec, k: number): Vec => ({ x: v.x + yon.x * k, y: v.y + yon.y * k, z: v.z + yon.z * k });
    yerlesen.push({ min: kaydir(kutu.min, yol), max: kaydir(kutu.max, yol) });
    out.set(ad, { x: yon.x * yol * o || 0, y: yon.y * yol * o || 0, z: yon.z * yol * o || 0 });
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
    const yaricap = Math.hypot(tum.max.x - tum.min.x, tum.max.y - tum.min.y, tum.max.z - tum.min.z) / 2;
    const ofset = ayirmaOfsetleri(kutular, kutuMerkezi(tum), oran, yaricap);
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
