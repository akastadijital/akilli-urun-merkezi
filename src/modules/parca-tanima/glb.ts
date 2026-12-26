// Sahip: A. GLB'den parça yüzeyleri (yalnızca Node). Parça = malzeme adı (docs/sozlesmeler.md bölüm 2).
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import type { V3, Yuzey } from "./ciz";

const srgb = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.max(v, 0) ** (1 / 2.4) - 0.055);

/** Etiket → yüzeyler (dünya uzayında). Yalnızca üçgen yüzeyler; doku yok sayılır (CAD modelinde genelde yoktur). */
export async function glbYuzeyleri(glb: Uint8Array): Promise<Map<string, Yuzey[]>> {
  const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).readBinary(glb);
  const sonuc = new Map<string, Yuzey[]>();
  for (const sahne of doc.getRoot().listScenes())
    sahne.traverse((dugum) => {
      const m = dugum.getWorldMatrix();
      // Normaller kofaktör matrisiyle döner (ölçek ve ayna dahil doğru); boyu çizerken düzeltilir.
      const k = [
        m[5] * m[10] - m[6] * m[9], m[6] * m[8] - m[4] * m[10], m[4] * m[9] - m[5] * m[8],
        m[2] * m[9] - m[1] * m[10], m[0] * m[10] - m[2] * m[8], m[1] * m[8] - m[0] * m[9],
        m[1] * m[6] - m[2] * m[5], m[2] * m[4] - m[0] * m[6], m[0] * m[5] - m[1] * m[4],
      ];
      for (const p of dugum.getMesh()?.listPrimitives() ?? []) {
        const malzeme = p.getMaterial();
        const yer = p.getAttribute("POSITION");
        const mod = p.getMode();
        if (!malzeme || !yer || mod < 4) continue;
        const nor = p.getAttribute("NORMAL");
        const ind = p.getIndices();
        const n = ind?.getCount() ?? yer.getCount();
        const kose = (i: number) => (ind ? ind.getScalar(i) : i);
        const uclu: number[] = [];
        if (mod === 4) for (let i = 0; i < n - (n % 3); i++) uclu.push(kose(i));
        else for (let i = 2; i < n; i++) uclu.push(...(mod === 6 ? [kose(0), kose(i - 1), kose(i)] : i % 2 ? [kose(i - 1), kose(i - 2), kose(i)] : [kose(i - 2), kose(i - 1), kose(i)]));
        const konum = new Float32Array(uclu.length * 3);
        const normal = new Float32Array(uclu.length * 3);
        const v: V3 = [0, 0, 0];
        uclu.forEach((c, i) => {
          yer.getElement(c, v);
          for (let e = 0; e < 3; e++) konum[i * 3 + e] = m[e] * v[0] + m[4 + e] * v[1] + m[8 + e] * v[2] + m[12 + e];
          if (!nor) return;
          nor.getElement(c, v);
          for (let e = 0; e < 3; e++) normal[i * 3 + e] = k[e] * v[0] + k[3 + e] * v[1] + k[6 + e] * v[2];
        });
        if (!nor)
          for (let t = 0; t < konum.length; t += 9) {
            const [a, b] = [[0, 1, 2], [0, 1, 2]].map((x, j) => x.map((e) => konum[t + 3 * (j + 1) + e] - konum[t + e]));
            const y = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
            for (let e = 0; e < 9; e++) normal[t + e] = y[e % 3];
          }
        const [r, g, b] = malzeme.getBaseColorFactor().map(srgb);
        const ad = malzeme.getName();
        sonuc.set(ad, [...(sonuc.get(ad) ?? []), { konum, normal, renk: [r, g, b] }]);
      }
    });
  return sonuc;
}
