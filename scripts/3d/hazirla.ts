// Sahip: B. Müşteri 3D modelini web'e hazırlar (kural: 5 MB altı; malzeme adı = parts.tag).
// Kullanım (npm run 3d -- <komut>):
//   denetle <girdi.glb|.gltf> [--etiketler a,b,c]
//   hazirla <girdi.glb|.gltf> <cikti.glb> [--etiketler a,b,c] [--sadelestir 0.5] [--hata 0.001]
// --etiketler: veritabanındaki parts.tag listesi; modelde eksik olan etiket işlemi durdurur.
// Kaynak CAD/STEP ve ham müşteri dosyaları commit edilmez (musteriler/*/*/kaynak/); çıktı GLB yayınlanacak yere yazılır.
import { statSync } from "node:fs";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { AZAMI_BAYT, modelDenetle, modeliHazirla, type ModelDenetimi } from "../../src/modules/viewer3d/hazirlik";

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const mb = (b: number) => (b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1048576).toFixed(2)} MB`);

function arg(args: string[], ad: string): string | undefined {
  const i = args.indexOf(`--${ad}`);
  return i >= 0 ? args[i + 1] : undefined;
}

function sayi(args: string[], ad: string): number | undefined {
  const v = arg(args, ad);
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!Number.isFinite(n)) cik(`--${ad} sayı olmalı.`, 2);
  return n;
}

function cik(mesaj: string, kod = 1): never {
  console.error(mesaj);
  process.exit(kod);
}

async function oku(yol: string | undefined) {
  if (!yol) cik("Girdi dosyası gerekli.", 2);
  try {
    return await io.read(yol);
  } catch (e) {
    const m = (e as Error).message;
    if (/draco/i.test(m)) cik(`${yol}: Draco sıkıştırmalı dosya. Kaynağı sıkıştırmasız GLB olarak dışa aktarın.`);
    return cik(`${yol} okunamadı: ${m}`);
  }
}

function raporla(d: ModelDenetimi) {
  const o = d.ozet;
  console.log(`Parçalar (${o.parcalar.length}): ${o.parcalar.join(", ")}`);
  console.log(`Üçgen ${o.ucgen.toLocaleString("tr-TR")}, köşe ${o.kose.toLocaleString("tr-TR")}, doku ${mb(o.dokuBayt)}`);
  for (const u of d.uyarilar) console.error(`UYARI: ${u}`);
  for (const h of d.hatalar) console.error(`HATA: ${h}`);
}

async function main() {
  const [komut, ...rest] = process.argv.slice(2);
  const etiketler = arg(rest, "etiketler")
    ?.split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (komut === "denetle") {
    const d = modelDenetle(await oku(rest[0]), etiketler);
    raporla(d);
    if (d.hatalar.length > 0) cik(`\n${d.hatalar.length} hata: model yayına uygun değil.`);
    console.log("\nModel parça kurallarına uygun.");
  } else if (komut === "hazirla") {
    const [girdi, cikti] = rest;
    if (!cikti || cikti.startsWith("--")) cik("Çıktı dosyası gerekli: hazirla <girdi> <cikti.glb>", 2);
    if (!cikti.endsWith(".glb")) cik("Çıktı .glb olmalı (tek dosya).", 2);
    const doc = await oku(girdi);

    const once = modelDenetle(doc, etiketler);
    raporla(once);
    if (once.hatalar.length > 0) cik(`\n${once.hatalar.length} hata: önce modeli düzeltin (malzeme adları = parça etiketleri).`);

    try {
      await modeliHazirla(doc, { sadelestir: sayi(rest, "sadelestir"), hata: sayi(rest, "hata") });
    } catch (e) {
      cik((e as Error).message);
    }
    await io.write(cikti, doc);

    const girdiBayt = statSync(girdi).size;
    const ciktiBayt = statSync(cikti).size;
    console.log(`\n${cikti}: ${mb(girdiBayt)} → ${mb(ciktiBayt)} (sınır ${mb(AZAMI_BAYT)})`);
    if (ciktiBayt > AZAMI_BAYT) {
      cik("Sınır aşıldı: --sadelestir 0.5 (gerekirse daha düşük) ile tekrar deneyin ya da dokuları küçültün.");
    }
    console.log(`assets_3d.size_bytes = ${ciktiBayt}`);
  } else {
    cik("Komut: denetle | hazirla (başlık yorumuna bakın).", 2);
  }
}

main().catch((e) => cik(`Beklenmeyen hata: ${(e as Error).message}`));
