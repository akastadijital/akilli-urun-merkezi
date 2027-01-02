// Sahip: A. CAD'den gelen modele yüzey (metal, boya, plastik, kauçuk, cam) ve renk paleti (yalnızca Node).
//
// STEP yalnızca renk taşır. Dönüştürücü yüzeyi yazmayınca glTF varsayılanı "tam metal, tam mat" olur: model düz ve
// karanlık görünür. Yüzey, kural dosyasındaki `yuzey` ile söylenir; söylenmezse renkten tahmin edilir. Bir parçanın
// bütün renkleri korunur: parça tek malzeme kalır (seçim malzeme adına bakar), renkler küçük bir palet dokusunda durur.
import { crc32, deflateSync } from "node:zlib";
import { type Document, type Material, type Primitive, TextureInfo } from "@gltf-transform/core";
import { KHRMaterialsClearcoat } from "@gltf-transform/extensions";

export const YUZEYLER = ["metal", "boya", "plastik", "kaucuk", "cam"] as const;
export type Yuzey = (typeof YUZEYLER)[number];

/** [metallik, pürüz] */
const DEGER: Record<Yuzey, [number, number]> = { metal: [0.85, 0.36], boya: [0, 0.38], plastik: [0, 0.55], kaucuk: [0, 0.85], cam: [0, 0.08] };
/** Boyanın üstündeki parlak vernik katı (KHR_materials_clearcoat). Tanımayan görüntüleyici boyayı verniksiz gösterir. */
export const VERNIK = 0.5;
export const VERNIK_PURUZ = 0.12;
export const CAM_OPAKLIK = 0.22;

/** Renk (doğrusal RGB) + yüzey. Aynı görünen iki yüzey palette tek hücredir. */
export interface Gorunus {
  renk: [number, number, number];
  opaklik: number;
  metal: number;
  puruz: number;
  /** Vernik katının gücü (0 = yok) */
  vernik: number;
}

/** Yüzey bilgisi hiç yazılmamış malzeme (glTF varsayılanı 1/1). */
export const yuzeysiz = (m: Material): boolean => m.getMetallicFactor() === 1 && m.getRoughnessFactor() === 1 && !m.getMetallicRoughnessTexture();

/** Yalnızca renkten tahmin: nötr orta-açık gri çıplak metaldir; canlı ya da beyaza yakın renk boya; koyu gri plastik. */
export function yuzeyTahmini([r, g, b]: readonly number[]): Yuzey {
  const enc = Math.max(r, g, b);
  const canlilik = enc > 0 ? (enc - Math.min(r, g, b)) / enc : 0;
  if (canlilik < 0.12 && enc >= 0.25 && enc < 0.85) return "metal";
  return enc >= 0.25 && (canlilik >= 0.3 || enc >= 0.85) ? "boya" : "plastik";
}

/** Malzemenin görünüşü. `yuzey` (kural) her şeyden önce gelir; yoksa modelde yazılı değer, o da yoksa tahmin. */
export function gorunus(m: Material | null, yuzey?: Yuzey): Gorunus {
  const [r, g, b, a] = m?.getBaseColorFactor() ?? [0.5, 0.5, 0.5, 1];
  const renk: [number, number, number] = [r, g, b];
  const cadOpaklik = m?.getAlphaMode() === "BLEND" ? a : 1;
  if (!yuzey && m && !yuzeysiz(m)) return { renk, opaklik: cadOpaklik, metal: m.getMetallicFactor(), puruz: m.getRoughnessFactor(), vernik: 0 };
  const tur = yuzey ?? yuzeyTahmini(renk);
  const [metal, puruz] = DEGER[tur];
  return { renk, opaklik: yuzey === "cam" ? Math.min(cadOpaklik, CAM_OPAKLIK) : cadOpaklik, metal, puruz, vernik: tur === "boya" ? VERNIK : 0 };
}

/** Vernik gücü yüzey dokusunun boş duran kırmızı kanalından okunur (ek doku yok); dokusuz malzemede düz değerdir. */
export function vernikEkle(doc: Document, m: Material, guc: number, doku = false): void {
  const v = doc.createExtension(KHRMaterialsClearcoat).createClearcoat().setClearcoatFactor(guc).setClearcoatRoughnessFactor(VERNIK_PURUZ);
  if (doku) v.setClearcoatTexture(m.getMetallicRoughnessTexture());
  m.setExtension("KHR_materials_clearcoat", v);
}

const srgb = (v: number) => Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.min(v, 1) ** (1 / 2.4) - 0.055));

export function png(kenar: number, piksel: Uint8Array, boy = kenar): Uint8Array<ArrayBuffer> {
  const parca = (tur: string, veri: Uint8Array) => {
    const govde = Buffer.concat([Buffer.from(tur, "latin1"), veri]);
    const b = Buffer.alloc(govde.length + 8);
    b.writeUInt32BE(veri.length, 0);
    govde.copy(b, 4);
    b.writeUInt32BE(crc32(govde), govde.length + 4);
    return b;
  };
  const bas = Buffer.alloc(13);
  bas.writeUInt32BE(kenar, 0);
  bas.writeUInt32BE(boy, 4);
  bas.set([8, 2], 8); // 8 bit RGB
  const satir = Buffer.alloc(boy * (kenar * 3 + 1));
  for (let y = 0; y < boy; y++) satir.set(piksel.subarray(y * kenar * 3, (y + 1) * kenar * 3), y * (kenar * 3 + 1) + 1);
  return new Uint8Array(
    Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), parca("IHDR", bas), parca("IDAT", deflateSync(satir, { level: 9 })), parca("IEND", Buffer.alloc(0))]),
  );
}

/**
 * Etiket başına tek malzemeyi görünüşlerle boyar. Tek görünüşlü parça düz renk alır (doku ve UV yok, dosya küçük kalır);
 * çok görünüşlü parçaların hepsi aynı palet dokusunu paylaşır. Camı opak yüzeyle karışan etiketleri döndürür: tek malzeme
 * hem saydam hem opak olamaz, o parça opak kalır.
 */
export function malzemeleriBoya(doc: Document, parcalar: ReadonlyMap<Material, ReadonlyMap<Primitive, Gorunus>>): string[] {
  const karisik: string[] = [];
  const palet = new Map<string, { sira: number; g: Gorunus }>();
  const anahtar = (g: Gorunus) => [...g.renk.map(srgb), Math.round(g.metal * 255), Math.round(g.puruz * 255), g.vernik].join();
  const paletli: [Material, ReadonlyMap<Primitive, Gorunus>][] = [];

  for (const [m, yuzeyler] of parcalar) {
    const hepsi = [...yuzeyler.values()];
    if (hepsi.length === 0) continue;
    const opaklik = Math.max(...hepsi.map((g) => g.opaklik));
    if (opaklik < 1) m.setAlphaMode("BLEND");
    else if (hepsi.some((g) => g.opaklik < 1)) karisik.push(m.getName());
    if (new Set(hepsi.map(anahtar)).size === 1) {
      const [g] = hepsi;
      m.setBaseColorFactor([...g.renk, opaklik]).setMetallicFactor(g.metal).setRoughnessFactor(g.puruz);
      if (g.vernik > 0 && opaklik === 1) vernikEkle(doc, m, g.vernik);
      continue;
    }
    m.setBaseColorFactor([1, 1, 1, opaklik]).setMetallicFactor(1).setRoughnessFactor(1);
    for (const g of hepsi) if (!palet.has(anahtar(g))) palet.set(anahtar(g), { sira: palet.size, g });
    paletli.push([m, yuzeyler]);
  }
  if (paletli.length === 0) return karisik;

  const kenar = Math.ceil(Math.sqrt(palet.size));
  const renk = new Uint8Array(kenar * kenar * 3);
  const yuzey = new Uint8Array(kenar * kenar * 3);
  for (const { sira, g } of palet.values()) {
    renk.set(g.renk.map(srgb), sira * 3);
    yuzey.set([Math.round(g.vernik * 255), Math.round(g.puruz * 255), Math.round(g.metal * 255)], sira * 3); // glTF: G = pürüz, B = metallik; R = vernik
  }
  const renkDokusu = doc.createTexture("palet_renk").setMimeType("image/png").setImage(png(kenar, renk));
  const yuzeyDokusu = doc.createTexture("palet_yuzey").setMimeType("image/png").setImage(png(kenar, yuzey));
  const buf = doc.getRoot().listBuffers()[0] ?? doc.createBuffer();

  for (const [m, yuzeyler] of paletli) {
    m.setBaseColorTexture(renkDokusu).setMetallicRoughnessTexture(yuzeyDokusu);
    // Hücreler tek piksel: yumuşatma ve küçültme komşu rengi karıştırır.
    for (const t of [m.getBaseColorTextureInfo(), m.getMetallicRoughnessTextureInfo()]) {
      t?.setMinFilter(TextureInfo.MinFilter.NEAREST).setMagFilter(TextureInfo.MagFilter.NEAREST).setWrapS(TextureInfo.WrapMode.CLAMP_TO_EDGE).setWrapT(TextureInfo.WrapMode.CLAMP_TO_EDGE);
    }
    if (m.getAlphaMode() === "OPAQUE" && [...yuzeyler.values()].some((g) => g.vernik > 0)) {
      vernikEkle(doc, m, 1, true);
      const bilgi = m.getExtension<import("@gltf-transform/extensions").Clearcoat>("KHR_materials_clearcoat")!.getClearcoatTextureInfo()!;
      bilgi.setMinFilter(TextureInfo.MinFilter.NEAREST).setMagFilter(TextureInfo.MagFilter.NEAREST).setWrapS(TextureInfo.WrapMode.CLAMP_TO_EDGE).setWrapT(TextureInfo.WrapMode.CLAMP_TO_EDGE);
    }
    for (const [p, g] of yuzeyler) {
      const { sira } = palet.get(anahtar(g))!;
      const uv = [((sira % kenar) + 0.5) / kenar, (Math.floor(sira / kenar) + 0.5) / kenar];
      const dizi = new Float32Array(p.getAttribute("POSITION")!.getCount() * 2);
      for (let i = 0; i < dizi.length; i++) dizi[i] = uv[i % 2];
      p.setAttribute("TEXCOORD_0", doc.createAccessor().setType("VEC2").setArray(dizi).setBuffer(buf));
    }
  }
  return karisik;
}
