// Mekân sahnelerinin ham dosyalarını (varlik.json) Poly Haven'dan indirir; her dosya yayımlanan md5 ile denetlenir.
// Kullanım: node scripts/tas/varlik-indir.mjs <klasör>   (yaklaşık 180 MB; klasör deponun dışında olsun)
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const klasor = process.argv[2];
if (!klasor) throw new Error("Klasör gerekli: node scripts/tas/varlik-indir.mjs <klasör>");
const liste = JSON.parse(readFileSync(path.join(import.meta.dirname, "varlik.json"), "utf8"));
const iste = async (adres) => {
  const r = await fetch(adres, { headers: { "User-Agent": "asset-list/1.0" } });
  if (!r.ok) throw new Error(`${adres}: ${r.status}`);
  return r;
};
const isler = [];
for (const tur of ["isik", "yuzey", "esya"])
  for (const ad of liste[tur]) {
    const d = await (await iste(`https://api.polyhaven.com/files/${ad}`)).json();
    const ekle = (f, yol) => {
      if (path.isAbsolute(yol) || yol.includes("..") || new URL(f.url).hostname !== "dl.polyhaven.org") throw new Error(`Beklenmeyen dosya: ${f.url}`);
      isler.push({ ...f, yol: path.join(klasor, ad, yol) });
    };
    if (tur === "isik") ekle(d.hdri["4k"].hdr, `${ad}_4k.hdr`);
    else if (tur === "yuzey") for (const k of ["Diffuse", "Rough", "nor_gl"]) ekle(d[k]["2k"].jpg, path.basename(d[k]["2k"].jpg.url));
    else {
      const g = d.gltf["2k"].gltf;
      ekle(g, `${ad}.gltf`);
      for (const [yol, f] of Object.entries(g.include)) ekle(f, yol);
    }
  }
const kuyruk = [...isler];
await Promise.all(
  Array.from({ length: 6 }, async () => {
    for (let i; (i = kuyruk.pop()); ) {
      const b = Buffer.from(await (await iste(i.url)).arrayBuffer());
      if (createHash("md5").update(b).digest("hex") !== i.md5) throw new Error(`Dosya bozuk indi: ${i.url}`);
      mkdirSync(path.dirname(i.yol), { recursive: true });
      writeFileSync(i.yol, b);
    }
  }),
);
console.log(`${isler.length} dosya indi: ${klasor}`);
