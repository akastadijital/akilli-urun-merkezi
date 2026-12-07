// Sahip: B. Örnek (sahte) paketleme makinesi GLB'si üretir: public/3d/ornek-pk-200.glb
// Gerçek müşteri modeli değildir. Her parça ayrı mesh + ayrı malzemedir; malzeme ve düğüm adı = parts.tag
// (sözleşme: docs/sozlesmeler.md bölüm 2). Viewer3D tıklanan noktadaki malzeme adından parçayı bulur.
// Çalıştır: node scripts/3d/ornek-model.mjs
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { Document, NodeIO } from "@gltf-transform/core";

const CIKTI = "public/3d/ornek-pk-200.glb";

// [tag, boyut (x,y,z m), merkez (x,y,z m), renk (r,g,b 0-1)]
const PARCALAR = [
  ["govde", [1.2, 0.9, 0.6], [0, 0.45, 0], [0.62, 0.65, 0.68]],
  ["konveyor", [1.8, 0.08, 0.36], [0, 0.94, 0], [0.18, 0.2, 0.22]],
  ["kontrol_paneli", [0.34, 0.44, 0.06], [0.38, 0.55, 0.33], [0.16, 0.38, 0.72]],
  ["acil_stop", [0.09, 0.09, 0.06], [0.38, 0.84, 0.33], [0.85, 0.12, 0.1]],
  ["basinc_sensoru", [0.1, 0.14, 0.1], [-0.4, 1.05, -0.18], [0.95, 0.55, 0.1]],
];

// Kutu: 6 yüz × 4 köşe, yüz başına ayrı normal (düz gölgeleme)
function kutu([sx, sy, sz], [cx, cy, cz]) {
  const yuzler = [
    [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
    [[-1, 0, 0], [0, 1, 0], [0, 0, -1]],
    [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
    [[0, -1, 0], [0, 0, -1], [1, 0, 0]],
    [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
    [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
  ];
  const h = [sx / 2, sy / 2, sz / 2];
  const pos = [];
  const nor = [];
  const idx = [];
  for (const [n, u, v] of yuzler) {
    const taban = pos.length / 3;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      for (let i = 0; i < 3; i++) pos.push((n[i] + a * u[i] + b * v[i]) * h[i] + [cx, cy, cz][i]);
      nor.push(...n);
    }
    // u × v = n olacak şekilde saat yönü tersine
    idx.push(taban, taban + 1, taban + 2, taban, taban + 2, taban + 3);
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint16Array(idx) };
}

const doc = new Document();
const buffer = doc.createBuffer();
const sahne = doc.createScene("pk-200");
const kok = doc.createNode("pk-200");
sahne.addChild(kok);

for (const [tag, boyut, merkez, renk] of PARCALAR) {
  const { pos, nor, idx } = kutu(boyut, merkez);
  const prim = doc
    .createPrimitive()
    .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(pos).setBuffer(buffer))
    .setAttribute("NORMAL", doc.createAccessor().setType("VEC3").setArray(nor).setBuffer(buffer))
    .setIndices(doc.createAccessor().setType("SCALAR").setArray(idx).setBuffer(buffer))
    .setMaterial(
      doc.createMaterial(tag).setBaseColorFactor([...renk, 1]).setMetallicFactor(0.2).setRoughnessFactor(0.6),
    );
  kok.addChild(doc.createNode(tag).setMesh(doc.createMesh(tag).addPrimitive(prim)));
}

mkdirSync(dirname(CIKTI), { recursive: true });
await new NodeIO().write(CIKTI, doc);
console.log(`yazıldı: ${CIKTI}`);
