// Sahip: B. 3D araç zinciri (yalnızca Node; betik: scripts/3d/hazirla.ts). Müşteri GLB'sini denetler ve web için küçültür.
//
// Sözleşme (docs/sozlesmeler.md bölüm 2): Viewer3D tıklanan noktadaki MALZEME ADINDAN parçayı bulur; malzeme adı = parts.tag.
// Bu yüzden optimizasyon malzemeleri asla birleştirmez (dedup yalnızca accessor/mesh/doku), birleştirirse işlem durur.
// Sıkıştırma: KHR_mesh_quantization (three.js/model-viewer ek çözücü istemeden açar). EXT_meshopt_compression
// kullanılmaz: model-viewer onun için harici çözücü betiği yükletir.
//
// CAD'den gelen modelin tipik hataları da burada yakalanır (A, 2026-12-16): milimetre birimi (AR'da 1000 kat büyük),
// binlerce ayrı yüzey grubu (telefonda her biri ayrı çizim), büyük doku, saydam kapak, çizgi/nokta geometrisi,
// sahneye bağlı olmayan mesh ve dış çözücü isteyen sıkıştırma.
import { type Accessor, type Document, ImageUtils, type Node, Primitive, PropertyType } from "@gltf-transform/core";
import { compactPrimitive, dedup, flatten, getBounds, join, prune, quantize, reorder, weld } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import { yuzeysiz } from "./yuzey";

/** CLAUDE.md: 3D dosyalar 5 MB altı */
export const AZAMI_BAYT = 5 * 1024 * 1024;
/** parts.tag yazımı: küçük harf, rakam, alt çizgi (ASCII) */
export const ETIKET = /^[a-z0-9_]{1,64}$/;
/** Telefonda akıcı dönüş için önerilen üst sınır; aşılırsa uyarı ve sadeleştirme önerisi */
export const UCGEN_UYARI = 200_000;
/** Hazırlanmış (yayınlanacak) modelde üçgen tavanı: üstü orta sınıf telefonda takılır. */
export const UCGEN_HATA = 500_000;
/** Hazırlamanın makine ölçüsünde yapabileceği en büyük oransal değişiklik. */
export const OLCU_PAYI = 0.005;
/** Ayrı çizilen yüzey grubu (çizim çağrısı) sayısı; hazırlama aynı parçanın gruplarını birleştirir. */
export const CIZIM_UYARI = 150;
/** Doku kenarı (piksel): Android Scene Viewer ve çoğu telefon için önerilen üst sınır. */
export const DOKU_KENAR = 2048;
/** AR gerçek boyutta gösterir: 1 birim = 1 m. En uzun kenar bu aralığın dışındaysa birim büyük olasılıkla yanlış. */
export const BOYUT_UYARI_M = { asgari: 0.05, azami: 20 } as const;
export const BOYUT_HATA_M = { asgari: 0.01, azami: 50 } as const;
/** model-viewer'ın kendi sunucumuzdan değil dış adresten (CDN) çözücü indirdiği uzantılar: yayınlanan modelde olmaz. */
export const DIS_COZUCU = ["KHR_draco_mesh_compression", "EXT_meshopt_compression", "KHR_texture_basisu"] as const;

export interface ModelOzeti {
  parcalar: string[];
  ucgen: number;
  kose: number;
  dokuBayt: number;
  /** Sahnede ayrı çizilen yüzey grubu sayısı (çizim çağrısı). */
  cizim: number;
  /** Sahnenin dünya uzayındaki boyutu (x, y, z; model birimi, olması gereken metre). Boş sahnede null. */
  boyut: [number, number, number] | null;
  /** En büyük dokunun uzun kenarı (piksel); doku yoksa 0. */
  dokuKenar: number;
  /** Parça (malzeme adı) başına üçgen: dosya sınırı aşılınca hangi parçanın ağır olduğunu gösterir. */
  parcaUcgen: Record<string, number>;
}

export interface ModelDenetimi {
  ozet: ModelOzeti;
  hatalar: string[];
  uyarilar: string[];
}

function ucgenSayisi(mode: number, indeks: number, kose: number): number {
  const n = indeks || kose;
  if (mode === 4) return Math.floor(n / 3); // TRIANGLES
  if (mode === 5 || mode === 6) return Math.max(0, n - 2); // STRIP / FAN
  return 0;
}

/** Sahnelerde görünen (bir sahne düğümüne bağlı) düğümler. Sahne dışı mesh çizilmez, tıklanamaz. */
function sahneDugumleri(doc: Document): Node[] {
  const dugumler: Node[] = [];
  for (const scene of doc.getRoot().listScenes()) scene.traverse((n) => void dugumler.push(n));
  return dugumler;
}

function boyutCikar(doc: Document): [number, number, number] | null {
  let min = [Infinity, Infinity, Infinity];
  let max = [-Infinity, -Infinity, -Infinity];
  for (const scene of doc.getRoot().listScenes()) {
    const b = getBounds(scene);
    min = min.map((v, i) => Math.min(v, b.min[i]));
    max = max.map((v, i) => Math.max(v, b.max[i]));
  }
  if (!min.every(Number.isFinite) || !max.every(Number.isFinite)) return null;
  return [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
}

export function ozetCikar(doc: Document): ModelOzeti {
  const root = doc.getRoot();
  let ucgen = 0;
  let kose = 0;
  let cizim = 0;
  const kullanilan = new Set<string>();
  const parcaUcgen: Record<string, number> = {};
  // Aynı mesh birden çok düğümde kullanılabilir (cıvata): her kullanım ayrı çizilir.
  for (const node of sahneDugumleri(doc)) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    for (const p of mesh.listPrimitives()) {
      const k = p.getAttribute("POSITION")?.getCount() ?? 0;
      kose += k;
      cizim++;
      const u = ucgenSayisi(p.getMode(), p.getIndices()?.getCount() ?? 0, k);
      ucgen += u;
      const m = p.getMaterial();
      if (m) {
        kullanilan.add(m.getName());
        parcaUcgen[m.getName()] = (parcaUcgen[m.getName()] ?? 0) + u;
      }
    }
  }
  const dokular = root.listTextures();
  const dokuBayt = dokular.reduce((t, x) => t + (x.getImage()?.byteLength ?? 0), 0);
  let dokuKenar = 0;
  for (const d of dokular) {
    const img = d.getImage();
    const olcu = img ? ImageUtils.getSize(img, d.getMimeType()) : null;
    if (olcu) dokuKenar = Math.max(dokuKenar, olcu[0], olcu[1]);
  }
  // Parça = sahnedeki bir yüzeyde kullanılan malzemenin adı (kullanılmayan malzeme tıklanamaz, prune siler).
  const parcalar = [...kullanilan].sort();
  return { parcalar, ucgen, kose, dokuBayt, cizim, boyut: boyutCikar(doc), dokuKenar, parcaUcgen };
}

const m = (v: number) => `${v.toLocaleString("tr-TR", { maximumFractionDigits: 3 })} m`;

/**
 * Tıklanabilir parça kurallarını denetler. `beklenen`: veritabanındaki parts.tag listesi (varsa);
 * modelde olmayan beklenen etiket hata, fazlası uyarıdır.
 */
export function modelDenetle(doc: Document, beklenen?: readonly string[]): ModelDenetimi {
  const hatalar: string[] = [];
  const uyarilar: string[] = [];
  const root = doc.getRoot();
  const ozet = ozetCikar(doc);

  const adlar = root
    .listMaterials()
    .filter((m) => m.listParents().some((p) => p.propertyType === PropertyType.PRIMITIVE))
    .map((m) => m.getName());
  for (const ad of adlar) {
    if (!ad) hatalar.push("Adsız malzeme var: her parçanın malzeme adı parts.tag olmalı.");
    else if (!ETIKET.test(ad)) hatalar.push(`Malzeme adı "${ad}" etiket kuralına uymuyor (küçük harf, rakam, alt çizgi; örn. basinc_sensoru).`);
  }
  const tekrar = adlar.filter((a, i) => a && adlar.indexOf(a) !== i);
  if (tekrar.length > 0) hatalar.push(`Aynı adlı birden çok malzeme: ${[...new Set(tekrar)].join(", ")} (parça seçimi belirsizleşir).`);

  let malzemesiz = 0;
  // Yalnızca sahnede çizilen yüzeyler (sahne dışı mesh ayrıca uyarılır, hazirla siler).
  for (const n of sahneDugumleri(doc)) for (const p of n.getMesh()?.listPrimitives() ?? []) if (!p.getMaterial()) malzemesiz++;
  if (malzemesiz > 0) hatalar.push(`${malzemesiz} yüzey grubunun malzemesi yok: dokunulunca hiçbir parça seçilmez.`);

  if (ozet.parcalar.length === 0) hatalar.push("Modelde hiç parça (malzeme) yok.");
  if (ozet.ucgen > UCGEN_UYARI) {
    uyarilar.push(`${ozet.ucgen.toLocaleString("tr-TR")} üçgen: telefonda ağır olabilir; --sadelestir ile azaltın.`);
  }
  if (ozet.dokuBayt > AZAMI_BAYT / 2) {
    uyarilar.push(`Dokular ${(ozet.dokuBayt / 1048576).toFixed(1)} MB: doku boyutunu düşürün (CAD modellerinde genelde doku gerekmez).`);
  }
  if (ozet.dokuKenar > DOKU_KENAR) {
    uyarilar.push(`${ozet.dokuKenar} piksellik doku var: ${DOKU_KENAR} pikselin üstü telefonda ve Android AR'da sorun çıkarır; küçültün.`);
  }

  // Birim: AR modeli gerçek boyutta (1 birim = 1 m) gösterir. CAD çoğu zaman milimetre ile dışa aktarır.
  if (ozet.boyut) {
    const uzun = Math.max(...ozet.boyut);
    const olcu = ozet.boyut.map(m).join(" × ");
    if (uzun > BOYUT_HATA_M.azami) {
      hatalar.push(
        `Model ${olcu}: birim büyük olasılıkla milimetre (1 birim = 1 m olmalı; AR gerçek boyutta gösterir). CAD'den metre ile dışa aktarın ya da hazirla --olcek 0.001 kullanın.`,
      );
    } else if (uzun < BOYUT_HATA_M.asgari) {
      hatalar.push(`Model ${olcu}: çok küçük, birim yanlış olabilir (1 birim = 1 m olmalı). Doğru ölçek için hazirla --olcek kullanın.`);
    } else if (uzun > BOYUT_UYARI_M.azami || uzun < BOYUT_UYARI_M.asgari) {
      uyarilar.push(`Model ${olcu}: gerçek boyutu bu mu? AR modeli bu boyutta gösterir (1 birim = 1 m).`);
    }
  }

  const sahnede = new Set(sahneDugumleri(doc).map((n) => n.getMesh()).filter(Boolean));
  const sahneDisi = root.listMeshes().filter((x) => !sahnede.has(x)).length;
  if (sahneDisi > 0) uyarilar.push(`${sahneDisi} mesh sahneye bağlı değil: görünmez ve seçilemez (hazirla siler).`);

  let cizgi = 0;
  for (const x of sahnede) for (const p of x!.listPrimitives()) if (p.getMode() < 4) cizgi++;
  if (cizgi > 0) {
    uyarilar.push(`${cizgi} yüzey grubu çizgi ya da nokta (yüzey değil): dokunarak seçilemez; CAD dışa aktarımında kenar/eskiz çizgilerini kapatın.`);
  }

  if (ozet.cizim > CIZIM_UYARI) {
    uyarilar.push(`${ozet.cizim} ayrı yüzey grubu: telefonda yavaşlatır; hazirla aynı parçanın gruplarını birleştirir.`);
  }

  const kullanilanMalzemeler = root
    .listMaterials()
    .filter((x) => x.listParents().some((p) => p.propertyType === PropertyType.PRIMITIVE));
  const saydam = kullanilanMalzemeler.filter((x) => x.getAlphaMode() === "BLEND").map((x) => x.getName());
  const duz = kullanilanMalzemeler.filter(yuzeysiz).map((x) => x.getName());
  if (duz.length > 0) {
    uyarilar.push(
      `Yüzey bilgisi yok (tam metal + tam mat): ${duz.slice(0, 8).join(", ")}. Model düz ve karanlık görünür; "hazirla --kurallar" yüzeyi ve CAD renklerini ekler.`,
    );
  }
  if (saydam.length > 0) {
    uyarilar.push(`Saydam malzeme: ${saydam.join(", ")}. Dokunma camın arkasındaki parçayı seçer; cam parça yalnızca listeden ya da arkası boşken seçilir.`);
  }
  const parlak = kullanilanMalzemeler.filter((x) => x.getEmissiveFactor().some((v) => v > 0)).map((x) => x.getName());
  if (parlak.length > 0) {
    uyarilar.push(`Kendi ışığı olan malzeme: ${parlak.join(", ")}. Seçilince vurgu belli olmayabilir; ekran/LED değilse ışığı kapatın.`);
  }

  const uzantilar = root.listExtensionsUsed().map((e) => e.extensionName);
  if (uzantilar.includes("KHR_texture_basisu")) {
    uyarilar.push("KTX2 (Basis) doku: tarayıcı dış çözücü indirir. PNG/JPEG doku ile dışa aktarın; yayında kabul edilmez.");
  }
  if (uzantilar.includes("EXT_mesh_gpu_instancing")) {
    uyarilar.push("GPU örnekleme (EXT_mesh_gpu_instancing) var: parça seçimi ve iOS AR bu modelde cihazda denenmeli.");
  }

  if (beklenen) {
    const var_ = new Set(ozet.parcalar);
    const eksik = beklenen.filter((t) => !var_.has(t));
    const fazla = ozet.parcalar.filter((t) => !beklenen.includes(t));
    if (eksik.length > 0) hatalar.push(`Modelde olmayan parça etiketi: ${eksik.join(", ")}.`);
    if (fazla.length > 0) uyarilar.push(`Veritabanında olmayan malzeme: ${fazla.join(", ")} (parts tablosuna eklenmeli ya da yeniden adlandırılmalı).`);
  }

  return { ozet, hatalar, uyarilar };
}

/**
 * Yayınlanacak (hazırlanmış) modelin son denetimi: boyut, üçgen tavanı ve dış çözücü isteyen uzantı hata,
 * çok sayıda yüzey grubu uyarı. `bayt`: yazılan GLB dosyasının boyutu.
 */
export function ciktiDenetle(doc: Document, bayt: number): { hatalar: string[]; uyarilar: string[] } {
  const hatalar: string[] = [];
  const uyarilar: string[] = [];
  const ozet = ozetCikar(doc);
  if (bayt > AZAMI_BAYT) {
    hatalar.push(`Dosya ${(bayt / 1048576).toFixed(2)} MB, sınır 5 MB: --sadelestir 0.5 (gerekirse daha düşük) ile tekrar deneyin ya da dokuları küçültün.`);
  }
  if (ozet.ucgen > UCGEN_HATA) {
    hatalar.push(`${ozet.ucgen.toLocaleString("tr-TR")} üçgen, sınır ${UCGEN_HATA.toLocaleString("tr-TR")}: --sadelestir ile azaltın.`);
  }
  const dis = doc
    .getRoot()
    .listExtensionsUsed()
    .map((e) => e.extensionName)
    .filter((e) => (DIS_COZUCU as readonly string[]).includes(e));
  if (dis.length > 0) hatalar.push(`Dış çözücü isteyen uzantı: ${dis.join(", ")} (model-viewer dış adresten indirir; kabul edilmez).`);
  if (ozet.cizim > CIZIM_UYARI) uyarilar.push(`Hazırlamadan sonra da ${ozet.cizim} ayrı yüzey grubu var: telefonda denetleyin.`);
  return { hatalar, uyarilar };
}

/**
 * Modeli sahne kökünden `k` katı ölçekler (örn. milimetre → metre için 0.001). Tekdüze ölçek dönüşle değişmez,
 * bu yüzden kök düğümlerin konum ve ölçeğini çarpmak bütün modeli orijine göre ölçekler.
 */
export function modeliOlcekle(doc: Document, k: number): void {
  if (!(k > 0) || !Number.isFinite(k)) throw new Error("olcek pozitif bir sayı olmalı.");
  for (const scene of doc.getRoot().listScenes()) {
    for (const n of scene.listChildren()) {
      const t = n.getTranslation();
      const s = n.getScale();
      n.setTranslation([t[0] * k, t[1] * k, t[2] * k]);
      n.setScale([s[0] * k, s[1] * k, s[2] * k]);
    }
  }
}

export interface HazirlamaSecenekleri {
  /** Sadeleştirme: tutulacak üçgen oranı (0–1). Verilmezse geometri değişmez. */
  sadelestir?: number;
  /** Sadeleştirmede izin verilen göreli hata (varsayılan 0.001 = %0,1) */
  hata?: number;
}

/** Yüzey yönü (normal) değişiminin sadeleştirme hatasına katkısı: büyürse kenarlar keskin kalır, üçgen artar. */
const YON_AGIRLIGI = 0.2;

/**
 * Üçgen azaltma. CAD ağında her keskin kenarda aynı noktada ayrı yönlü köşeler vardır; bunları koruyan sadeleştirme hedefe
 * inemeden durur. Burada keskin kenarlar da sadeleşir ama yüzey yönü hataya katılır (gölgeleme bozulmaz). İki rengin
 * buluştuğu köşeler birleştirilmez: renk komşu yüzeye taşmaz.
 */
function sadelestirici(oran: number, hata: number) {
  return (doc: Document) => {
    for (const mesh of doc.getRoot().listMeshes()) {
      for (const p of mesh.listPrimitives()) {
        const konum = p.getAttribute("POSITION");
        const indis = p.getIndices();
        if (p.getMode() !== Primitive.Mode.TRIANGLES || !konum || !indis) continue;
        const n = konum.getCount();
        const oku = (a: Accessor | null, boy: number) => {
          const d = new Float32Array(n * boy);
          for (let i = 0, e: number[] = []; a && i < n; i++) d.set(a.getElement(i, e), i * boy);
          return d;
        };
        const P = oku(konum, 3);
        const uv = p.getAttribute("TEXCOORD_0");
        const U = oku(uv, 2);
        const sinir = new Uint8Array(n);
        if (uv) {
          const anahtar = (i: number) => `${P[i * 3]},${P[i * 3 + 1]},${P[i * 3 + 2]}`;
          const ilkKose = new Map<string, number>();
          const farkli = new Set<string>();
          for (let i = 0; i < n; i++) {
            const j = ilkKose.get(anahtar(i));
            if (j === undefined) ilkKose.set(anahtar(i), i);
            else if (U[j * 2] !== U[i * 2] || U[j * 2 + 1] !== U[i * 2 + 1]) farkli.add(anahtar(i));
          }
          for (let i = 0; i < n; i++) if (farkli.has(anahtar(i))) sinir[i] = 2;
        }
        const w = p.getAttribute("NORMAL") ? YON_AGIRLIGI : 0;
        const I = new Uint32Array(indis.getArray()!);
        const hedef = Math.floor((I.length / 3) * oran) * 3;
        const [yeni] = MeshoptSimplifier.simplifyWithAttributes(
          I, P, 3, oku(p.getAttribute("NORMAL"), 3), 3, [w, w, w], sinir, hedef, hata, ["Permissive"],
        );
        p.setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(yeni)).setBuffer(indis.getBuffer()));
        if (indis.listParents().length === 1) indis.dispose();
        compactPrimitive(p);
      }
    }
  };
}

/**
 * Taban y = 0'a, orta x = z = 0'a gelir. CAD başlangıç noktası makinenin içinde olabilir: iPhone AR'da makine zemine
 * gömülü ya da havada, dokunulan yerden uzakta dururdu. Zaten yerindeki modele dokunulmaz.
 */
function yereOturt(doc: Document): void {
  for (const scene of doc.getRoot().listScenes()) {
    const { min, max } = getBounds(scene);
    const kay = [-(min[0] + max[0]) / 2, -min[1], -(min[2] + max[2]) / 2];
    if (!kay.every(Number.isFinite)) continue;
    // Yatayda küçük sapma olağandır (yana çıkan pano, kol); ancak modelin dörtte birini aşarsa ortalanır.
    for (const e of [0, 2]) if (Math.abs(kay[e]) < (max[e] - min[e]) / 4) kay[e] = 0;
    if (Math.abs(kay[1]) < 0.001) kay[1] = 0;
    if (kay.every((v) => v === 0)) continue;
    for (const n of scene.listChildren()) n.setTranslation(n.getTranslation().map((v, i) => v + kay[i]) as [number, number, number]);
  }
}

/**
 * Web için küçültür: dedup (malzeme hariç) → prune → flatten → join → weld → [simplify] → reorder → quantize.
 * flatten + join aynı malzemeli (= aynı parça) yüzey gruplarını tek çizime indirir; malzemeler birleşmez.
 * Girdideki meshopt sıkıştırması çözülmüş olarak okunur ve yazılırken kaldırılır (tarayıcıda dış çözücü istemez).
 * Malzeme adları değişirse (parça seçimi bozulur) hata fırlatır.
 */
export async function modeliHazirla(doc: Document, secenek: HazirlamaSecenekleri = {}): Promise<void> {
  const ilk = ozetCikar(doc);
  const once = ilk.parcalar.join(",");
  const { sadelestir, hata = 0.001 } = secenek;
  if (sadelestir !== undefined && !(sadelestir > 0 && sadelestir <= 1)) throw new Error("sadelestir 0 ile 1 arasında olmalı.");

  await MeshoptEncoder.ready;
  await MeshoptSimplifier.ready;
  await doc.transform(
    dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.MESH, PropertyType.TEXTURE] }),
    prune({ keepAttributes: false }),
    yereOturt,
    flatten(),
    // cleanup kapalı: join'in kendi temizliği malzemeleri de birleştirir (aynı görünen iki parça tek olur).
    join({ keepNamed: false, cleanup: false }),
    prune({ keepAttributes: false }),
    weld(),
    ...(sadelestir !== undefined && sadelestir < 1 ? [sadelestirici(sadelestir, hata), prune({ keepAttributes: false })] : []),
    // Normal 8 bit: gözle fark edilmez, CAD modelinde dosyayı ~%10-15 küçültür (KHR_mesh_quantization içinde).
    quantize({ quantizeNormal: 8 }),
    // Yuvarlanınca aynı olan köşeler birleşir (CAD ağında yüzey sınırlarındaki neredeyse aynı normaller).
    weld(),
    reorder({ encoder: MeshoptEncoder, target: "size" }),
  );

  for (const e of doc.getRoot().listExtensionsUsed()) if (e.extensionName === "EXT_meshopt_compression") e.dispose();

  const son = ozetCikar(doc);
  const sonra = son.parcalar.join(",");
  if (once !== sonra) throw new Error(`Optimizasyon parça listesini değiştirdi (${once} → ${sonra}); işlem durduruldu.`);
  // Ekrandaki En × Boy × Yükseklik modelden okunur: fazla sadeleştirme çıkıntıyı silip ölçüyü yanlış gösterir.
  const cm = (b: readonly number[]) => b.map((v) => (v * 100).toFixed(1)).join(" × ");
  if (ilk.boyut && son.boyut && ilk.boyut.some((v, i) => Math.abs(v - son.boyut![i]) > Math.max(v * OLCU_PAYI, 0.0005))) {
    throw new Error(`Sadeleştirme makinenin ölçüsünü değiştirdi (${cm(ilk.boyut)} → ${cm(son.boyut)} cm): --hata değerini küçültün.`);
  }
}
