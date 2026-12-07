// Sahip: B. 3D araç zinciri (yalnızca Node; betik: scripts/3d/hazirla.ts). Müşteri GLB'sini denetler ve web için küçültür.
//
// Sözleşme (docs/sozlesmeler.md bölüm 2): Viewer3D tıklanan noktadaki MALZEME ADINDAN parçayı bulur; malzeme adı = parts.tag.
// Bu yüzden optimizasyon malzemeleri asla birleştirmez (dedup yalnızca accessor/mesh/doku), birleştirirse işlem durur.
// Sıkıştırma: KHR_mesh_quantization (three.js/model-viewer ek çözücü istemeden açar). EXT_meshopt_compression
// kullanılmaz: model-viewer onun için harici çözücü betiği yükletir.
import { type Document, PropertyType } from "@gltf-transform/core";
import { dedup, prune, quantize, reorder, simplify, weld } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";

/** CLAUDE.md: 3D dosyalar 5 MB altı */
export const AZAMI_BAYT = 5 * 1024 * 1024;
/** parts.tag yazımı: küçük harf, rakam, alt çizgi (ASCII) */
export const ETIKET = /^[a-z0-9_]{1,64}$/;
/** Telefonda akıcı dönüş için üst sınır; aşılırsa uyarı ve sadeleştirme önerisi */
export const UCGEN_UYARI = 500_000;

export interface ModelOzeti {
  parcalar: string[];
  ucgen: number;
  kose: number;
  dokuBayt: number;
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

export function ozetCikar(doc: Document): ModelOzeti {
  const root = doc.getRoot();
  let ucgen = 0;
  let kose = 0;
  const kullanilan = new Set<string>();
  for (const mesh of root.listMeshes()) {
    for (const p of mesh.listPrimitives()) {
      const k = p.getAttribute("POSITION")?.getCount() ?? 0;
      kose += k;
      ucgen += ucgenSayisi(p.getMode(), p.getIndices()?.getCount() ?? 0, k);
      const m = p.getMaterial();
      if (m) kullanilan.add(m.getName());
    }
  }
  const dokuBayt = root.listTextures().reduce((t, x) => t + (x.getImage()?.byteLength ?? 0), 0);
  // Parça = bir yüzeyde kullanılan malzemenin adı (kullanılmayan malzeme tıklanamaz, prune siler).
  const parcalar = [...kullanilan].sort();
  return { parcalar, ucgen, kose, dokuBayt };
}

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
  for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) if (!p.getMaterial()) malzemesiz++;
  if (malzemesiz > 0) hatalar.push(`${malzemesiz} yüzey grubunun malzemesi yok: dokunulunca hiçbir parça seçilmez.`);

  if (ozet.parcalar.length === 0) hatalar.push("Modelde hiç parça (malzeme) yok.");
  if (ozet.ucgen > UCGEN_UYARI) {
    uyarilar.push(`${ozet.ucgen.toLocaleString("tr-TR")} üçgen: telefonda ağır olabilir; --sadelestir ile azaltın.`);
  }
  if (ozet.dokuBayt > AZAMI_BAYT / 2) {
    uyarilar.push(`Dokular ${(ozet.dokuBayt / 1048576).toFixed(1)} MB: doku boyutunu düşürün (CAD modellerinde genelde doku gerekmez).`);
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

export interface HazirlamaSecenekleri {
  /** Sadeleştirme: tutulacak üçgen oranı (0–1). Verilmezse geometri değişmez. */
  sadelestir?: number;
  /** Sadeleştirmede izin verilen göreli hata (varsayılan 0.001 = %0,1) */
  hata?: number;
}

/**
 * Web için küçültür: dedup (malzeme hariç) → prune → weld → [simplify] → reorder → quantize.
 * Malzeme adları değişirse (parça seçimi bozulur) hata fırlatır.
 */
export async function modeliHazirla(doc: Document, secenek: HazirlamaSecenekleri = {}): Promise<void> {
  const once = ozetCikar(doc).parcalar.join(",");
  const { sadelestir, hata = 0.001 } = secenek;
  if (sadelestir !== undefined && !(sadelestir > 0 && sadelestir <= 1)) throw new Error("sadelestir 0 ile 1 arasında olmalı.");

  await MeshoptEncoder.ready;
  await MeshoptSimplifier.ready;
  await doc.transform(
    dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.MESH, PropertyType.TEXTURE] }),
    prune({ keepAttributes: false }),
    weld(),
    ...(sadelestir !== undefined && sadelestir < 1 ? [simplify({ simplifier: MeshoptSimplifier, ratio: sadelestir, error: hata })] : []),
    reorder({ encoder: MeshoptEncoder, target: "size" }),
    quantize(),
  );

  const sonra = ozetCikar(doc).parcalar.join(",");
  if (once !== sonra) throw new Error(`Optimizasyon parça listesini değiştirdi (${once} → ${sonra}); işlem durduruldu.`);
}
