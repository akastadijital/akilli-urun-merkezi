// Sahip: A. CAD montajından gelen modele parça etiketi atar (yalnızca Node; betik: scripts/3d/hazirla.ts --kurallar).
//
// STEP'ten çevrilen GLB'de malzemeler renge göre adlanır (mat_0, mat_1…), parça bilgisi montaj ağacındaki düğüm
// adlarındadır ("Gantry", "Z Assembly", "M3 Nut"). Viewer3D parçayı malzeme adından bulduğu için (malzeme adı =
// parts.tag) her düğüm, kendisinin ya da bir atasının adına uyan ilk kurala göre etiketlenir ve etiket başına tek
// malzeme kurulur. Kurala uymayan parça `varsayilan` etikete gider; varsayılan yoksa işlem durur (sessiz kayıp yok).
import { type Document, type Material, type Mesh, type Node } from "@gltf-transform/core";
import { ETIKET } from "./hazirlik";

export interface EtiketKurali {
  /** Düğüm adında aranan düzenli ifade (büyük/küçük harf duyarsız). */
  desen: string;
  /** Atanacak parts.tag; `null` = bu parçayı modelden çıkar (iç cıvata, pul gibi gereksiz ayrıntı). */
  etiket: string | null;
}

export interface EtiketDosyasi {
  kurallar: EtiketKurali[];
  /** Hiçbir kurala uymayan parçanın etiketi (örn. govde). Verilmezse eşleşmeyen parça hata. */
  varsayilan?: string;
}

export interface EtiketSonucu {
  /** Etiket → kaç düğüm. */
  sayilar: Record<string, number>;
  /** Kural yüzünden çıkarılan düğüm sayısı. */
  cikarilan: number;
  /** Hiçbir kurala uymayan düğüm adları (ilk 20), varsayılana gidenler. */
  eslesmeyen: string[];
  hatalar: string[];
}

/** Kural dosyasını denetler; geçersizse hata listesi döner. */
export function kurallariDenetle(d: unknown): string[] {
  const h: string[] = [];
  const o = d as Partial<EtiketDosyasi> | null;
  if (!o || !Array.isArray(o.kurallar) || o.kurallar.length === 0) return ["Kural dosyası { kurallar: [{ desen, etiket }], varsayilan? } olmalı."];
  o.kurallar.forEach((k, i) => {
    if (typeof k?.desen !== "string" || !k.desen) h.push(`${i + 1}. kural: desen metin olmalı.`);
    else {
      try {
        new RegExp(k.desen, "i");
      } catch {
        h.push(`${i + 1}. kural: "${k.desen}" geçerli bir düzenli ifade değil.`);
      }
    }
    if (k?.etiket !== null && (typeof k?.etiket !== "string" || !ETIKET.test(k.etiket))) {
      h.push(`${i + 1}. kural: etiket "${String(k?.etiket)}" kurala uymuyor (küçük harf, rakam, alt çizgi) ya da null değil.`);
    }
  });
  if (o.varsayilan !== undefined && (typeof o.varsayilan !== "string" || !ETIKET.test(o.varsayilan))) {
    h.push(`varsayilan "${String(o.varsayilan)}" etiket kuralına uymuyor.`);
  }
  return h;
}

/** Düğümün kökten kendisine kadar adları (kendisi sonda). */
function yol(n: Node): string[] {
  const adlar: string[] = [];
  let x: Node | null = n;
  while (x) {
    adlar.unshift(x.getName());
    x = x.listParents().find((p): p is Node => p.propertyType === "Node") ?? null;
  }
  return adlar;
}

/**
 * Modeli kurallara göre etiketler: her mesh'li düğüm, kendisinden köke doğru ilk eşleşen kuralın etiketini alır
 * (en özel ad önce). Aynı mesh farklı etiketli düğümlerde kullanılıyorsa kopyalanır. Eski malzemeler silinir.
 */
export function modeliEtiketle(doc: Document, dosya: EtiketDosyasi): EtiketSonucu {
  const hatalar = kurallariDenetle(dosya);
  const sonuc: EtiketSonucu = { sayilar: {}, cikarilan: 0, eslesmeyen: [], hatalar };
  if (hatalar.length > 0) return sonuc;
  const kurallar = dosya.kurallar.map((k) => ({ re: new RegExp(k.desen, "i"), etiket: k.etiket }));
  const root = doc.getRoot();

  const dugumler: Node[] = [];
  for (const scene of root.listScenes()) scene.traverse((n) => void (n.getMesh() && dugumler.push(n)));

  const malzemeler = new Map<string, Material>();
  const eskiler = new Set(root.listMaterials());
  const meshEtiketi = new Map<Mesh, string>();
  const eslesmeyen = new Set<string>();

  for (const n of dugumler) {
    const adlar = yol(n);
    let etiket: string | null | undefined;
    for (let i = adlar.length - 1; i >= 0 && etiket === undefined; i--) {
      etiket = kurallar.find((k) => k.re.test(adlar[i]))?.etiket;
    }
    if (etiket === undefined) {
      eslesmeyen.add(adlar.filter(Boolean).join(" / ") || "(adsız)");
      if (!dosya.varsayilan) continue;
      etiket = dosya.varsayilan;
    }
    if (etiket === null) {
      n.setMesh(null);
      sonuc.cikarilan++;
      continue;
    }
    let mesh = n.getMesh()!;
    const onceki = meshEtiketi.get(mesh);
    if (onceki !== undefined && onceki !== etiket) {
      const kopya = doc.createMesh(mesh.getName());
      for (const p of mesh.listPrimitives()) kopya.addPrimitive(p.clone());
      n.setMesh(kopya);
      mesh = kopya;
    }
    meshEtiketi.set(mesh, etiket);
    if (!malzemeler.has(etiket)) {
      // Renk: parçanın ilk yüzeyinin özgün rengi (CAD rengi korunur).
      const ilk = mesh.listPrimitives()[0]?.getMaterial();
      const m = doc.createMaterial(etiket).setMetallicFactor(ilk?.getMetallicFactor() ?? 0.1).setRoughnessFactor(ilk?.getRoughnessFactor() ?? 0.6);
      if (ilk) m.setBaseColorFactor(ilk.getBaseColorFactor());
      malzemeler.set(etiket, m);
    }
    for (const p of mesh.listPrimitives()) p.setMaterial(malzemeler.get(etiket)!);
    sonuc.sayilar[etiket] = (sonuc.sayilar[etiket] ?? 0) + 1;
  }

  sonuc.eslesmeyen = [...eslesmeyen].slice(0, 20);
  if (eslesmeyen.size > 0 && !dosya.varsayilan) {
    hatalar.push(`${eslesmeyen.size} parça hiçbir kurala uymuyor ve varsayilan yok (ilki: ${sonuc.eslesmeyen[0]}).`);
  }
  // Çıkarılan parçanın artık hiçbir düğümde kullanılmayan mesh'i silinir.
  for (const mesh of root.listMeshes()) if (!mesh.listParents().some((p) => p.propertyType === "Node")) mesh.dispose();
  for (const m of eskiler) if (!malzemeler.has(m.getName()) || malzemeler.get(m.getName()) !== m) m.dispose();
  return sonuc;
}
