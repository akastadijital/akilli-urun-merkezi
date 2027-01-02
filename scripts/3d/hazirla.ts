// Sahip: B. Müşteri 3D modelini web'e hazırlar (kural: 5 MB altı; malzeme adı = parts.tag).
// Kullanım (npm run 3d -- <komut>):
//   agac <girdi.glb> [--derinlik 3]   (montaj ağacındaki adlar: etiket kuralı yazmak için)
//   denetle <girdi.glb|.gltf> [--etiketler a,b,c]
//   hazirla <girdi.glb|.gltf> <cikti.glb> [--etiketler a,b,c] [--sadelestir 0.5] [--hata 0.001] [--olcek 0.001] [--kurallar etiketler.json]
//   golge <girdi.glb> <cikti.glb> [--tur doku|kose] [--blender <yol>]   (hazırlanmış modele kendi gölgesini işler)
// golge: Blender gerekir; çıktı boyut ve parça denetiminden yine geçer. Yoğun CAD ağında gölge köşe renginde durur.
// --kurallar: CAD montajından gelen modelde parça etiketini düğüm adlarından atar (src/modules/viewer3d/etiketle.ts).
// --etiketler: veritabanındaki parts.tag listesi; modelde eksik olan etiket işlemi durdurur.
// --olcek: modeli bu katsayıyla ölçekler (milimetre ile dışa aktarılmış CAD için 0.001; AR 1 birim = 1 m bekler).
// Kaynak CAD/STEP ve ham müşteri dosyaları commit edilmez (musteriler/*/*/kaynak/); çıktı GLB yayınlanacak yere yazılır.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { type Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import sharp from "sharp";
import {
  AZAMI_BAYT,
  ciktiDenetle,
  modelDenetle,
  modeliHazirla,
  modeliOlcekle,
  type ModelDenetimi,
  ozetCikar,
  UCGEN_UYARI,
} from "../../src/modules/viewer3d/hazirlik";
import { golgeyiYaz, koseGolgesiniYaz } from "../../src/modules/viewer3d/golge";
import { type EtiketDosyasi, modeliEtiketle } from "../../src/modules/viewer3d/etiketle";

// meshopt sıkıştırmalı girdi de okunur; çıktı sıkıştırmasız (quantize) yazılır.
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });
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
    if (/\.glb$/i.test(yol) && gerekliUzantilar(yol).includes("KHR_draco_mesh_compression")) {
      cik(`${yol}: Draco sıkıştırmalı GLB. Dönüştürücüde Draco'yu kapatıp yeniden dışa aktarın (örn. OCCT glTF yazıcısında useDraco: false).`);
    }
    if (/draco/i.test(m)) cik(`${yol}: Draco sıkıştırmalı dosya. Kaynağı sıkıştırmasız GLB olarak dışa aktarın.`);
    if (/ENOENT/.test(m)) cik(`${yol}: dosya bulunamadı.`);
    if (/\.bin|uri|buffer/i.test(m) && yol.endsWith(".gltf")) cik(`${yol}: .gltf'in yanındaki .bin/doku dosyaları eksik. Tek dosya GLB olarak dışa aktarın.`);
    return cik(`${yol} okunamadı: ${m}`);
  }
}

/** GLB'nin JSON bölümündeki extensionsRequired (okunamayan dosyada nedenini söylemek için). */
function gerekliUzantilar(yol: string): string[] {
  try {
    const b = readFileSync(yol);
    const n = b.readUInt32LE(12);
    return JSON.parse(b.subarray(20, 20 + n).toString("utf8")).extensionsRequired ?? [];
  } catch {
    return [];
  }
}

function agacYaz(doc: Document, derinlik: number) {
  const say = (n: import("@gltf-transform/core").Node): number =>
    (n.getMesh() ? 1 : 0) + n.listChildren().reduce((t, c) => t + say(c), 0);
  const yaz = (n: import("@gltf-transform/core").Node, d: number) => {
    if (d >= derinlik) return;
    console.log(`${"  ".repeat(d)}${n.getName() || "(adsız)"}  [${say(n)} parça]`);
    for (const c of n.listChildren()) yaz(c, d + 1);
  };
  for (const scene of doc.getRoot().listScenes()) for (const n of scene.listChildren()) yaz(n, 0);
}

function etiketle(doc: Document, dosyaYolu: string) {
  let dosya: EtiketDosyasi;
  try {
    dosya = JSON.parse(readFileSync(dosyaYolu, "utf8"));
  } catch (e) {
    return cik(`${dosyaYolu} okunamadı: ${(e as Error).message}`, 2);
  }
  const s = modeliEtiketle(doc, dosya);
  for (const h of s.hatalar) console.error(`HATA: ${h}`);
  if (s.hatalar.length > 0) cik(`\n${s.hatalar.length} hata: etiket kurallarını düzeltin (npm run 3d -- agac <girdi> adları gösterir).`);
  console.log(`Etiketler: ${Object.entries(s.sayilar).map(([t, n]) => `${t} (${n})`).join(", ")}`);
  if (s.cikarilan > 0) console.log(`Kuralla çıkarılan parça: ${s.cikarilan}`);
  if (s.camiOpak.length > 0) console.error(`UYARI: ${s.camiOpak.join(", ")} hem saydam hem opak yüzey taşıyor, opak kaldı: camı ayrı etikete alın.`);
  if (s.eslesmeyen.length > 0) console.error(`UYARI: kurala uymayıp "${dosya.varsayilan}" etiketine giden parçalar (ilk 20): ${s.eslesmeyen.join("; ")}`);
}

function raporla(d: ModelDenetimi) {
  const o = d.ozet;
  console.log(`Parçalar (${o.parcalar.length}): ${o.parcalar.join(", ")}`);
  console.log(
    `Üçgen ${o.ucgen.toLocaleString("tr-TR")}, köşe ${o.kose.toLocaleString("tr-TR")}, yüzey grubu ${o.cizim}, doku ${mb(o.dokuBayt)}`,
  );
  const agir = Object.entries(o.parcaUcgen).sort((x, y) => y[1] - x[1]).slice(0, 8);
  if (o.ucgen > 0 && agir.length > 1) {
    console.log(`En ağır parçalar: ${agir.map(([t, n]) => `${t} %${Math.round((n / o.ucgen) * 100)}`).join(", ")}`);
  }
  if (o.boyut) console.log(`Boyut ${o.boyut.map((v) => v.toLocaleString("tr-TR", { maximumFractionDigits: 3 })).join(" × ")} m`);
  for (const u of d.uyarilar) console.error(`UYARI: ${u}`);
  for (const h of d.hatalar) console.error(`HATA: ${h}`);
}

/** Bu üçgen sayısının üstünde gölge dokusu için gereken yeni UV kesikleri dosyayı büyütür; köşe rengi yeter. */
const KOSE_UCGEN = 40_000;

function blenderBul(): string {
  const kok = "C:/Program Files/Blender Foundation";
  const kurulu = existsSync(kok) ? readdirSync(kok).sort().reverse().map((d) => join(kok, d, "blender.exe")).filter(existsSync) : [];
  return kurulu[0] ?? "blender";
}

async function golge(rest: string[], etiketler?: string[]) {
  const [girdi, cikti] = rest;
  if (!cikti?.endsWith(".glb")) cik("Kullanım: golge <girdi.glb> <cikti.glb>", 2);
  const once = ozetCikar(await oku(girdi));
  const tur = arg(rest, "tur") ?? (once.ucgen > KOSE_UCGEN ? "kose" : "doku");
  if (tur !== "doku" && tur !== "kose") cik("--tur doku ya da kose olmalı.", 2);
  const gecici = mkdtempSync(join(tmpdir(), "golge-"));
  try {
    const [ara, resim] = [join(gecici, "ara.glb"), join(gecici, "golge.png")];
    const b = spawnSync(
      arg(rest, "blender") ?? blenderBul(),
      ["--background", "--factory-startup", "--python-exit-code", "1", "--python", "scripts/3d/golge-pisir.py", "--", resolve(girdi), ara, resim, resolve("public/3d/studyo.hdr"), tur],
      { encoding: "utf8", maxBuffer: 64 * 1048576 },
    );
    if (b.error) cik(`Blender çalıştırılamadı (${b.error.message}). Yolunu --blender ile verin.`);
    if (b.status !== 0 || !existsSync(ara)) cik(`Blender gölgeyi hesaplayamadı:\n${`${b.stdout}\n${b.stderr}`.trim().split("\n").slice(-15).join("\n")}`);
    const doc = await io.read(ara);
    if (tur === "doku") {
      // İki kat büyük hesaplanıp küçültülür: kumlanma gider, dosya küçük kalır, gözle fark yoktur.
      const jpeg = await sharp(resim).resize(1024, 1024, { kernel: "lanczos3" }).grayscale().jpeg({ quality: 70, mozjpeg: true }).toBuffer();
      if (golgeyiYaz(doc, new Uint8Array(jpeg), "image/jpeg") === 0) cik("Gölge hiçbir parçaya yazılamadı.");
    } else if (koseGolgesiniYaz(doc) === 0) cik("Gölge hiçbir parçaya yazılamadı.");
    await modeliHazirla(doc);
    const sonra = ozetCikar(doc);
    if (once.parcalar.join() !== sonra.parcalar.join()) cik(`Parça listesi değişti (${once.parcalar.join(", ")} → ${sonra.parcalar.join(", ")}); dosya yazılmadı.`);
    if (once.boyut!.some((v, i) => Math.abs(v - sonra.boyut![i]) > 0.0005)) cik("Makinenin ölçüsü değişti; dosya yazılmadı.");
    const veri = await io.writeBinary(doc);
    const son = ciktiDenetle(doc, veri.byteLength);
    raporla(modelDenetle(doc, etiketler));
    for (const h of son.hatalar) console.error(`HATA: ${h}`);
    if (son.hatalar.length > 0) cik("Çıktı yayına uygun değil; dosya yazılmadı.");
    writeFileSync(cikti, veri);
    console.log(`\n${cikti}: gölge (${tur}) işlendi, ${mb(veri.byteLength)}. assets_3d.size_bytes = ${veri.byteLength}`);
  } finally {
    rmSync(gecici, { recursive: true, force: true });
  }
}

async function main() {
  const [komut, ...rest] = process.argv.slice(2);
  const etiketler = arg(rest, "etiketler")
    ?.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!etiketler && (komut === "denetle" || komut === "hazirla")) {
    console.error("UYARI: --etiketler verilmedi; modelin parçaları veritabanındaki parts.tag listesiyle karşılaştırılmadı.");
  }

  if (komut === "agac") {
    agacYaz(await oku(rest[0]), sayi(rest, "derinlik") ?? 3);
    return;
  }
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
    const olcek = sayi(rest, "olcek");
    if (olcek !== undefined) {
      try {
        modeliOlcekle(doc, olcek);
      } catch (e) {
        cik((e as Error).message, 2);
      }
    }

    const kurallar = arg(rest, "kurallar");
    if (kurallar) etiketle(doc, kurallar);

    const once = modelDenetle(doc, etiketler);
    raporla(once);
    if (once.hatalar.length > 0) cik(`\n${once.hatalar.length} hata: önce modeli düzeltin.`);

    const ucgenOnce = once.ozet.ucgen;
    const sadelestir = sayi(rest, "sadelestir");
    try {
      await modeliHazirla(doc, { sadelestir, hata: sayi(rest, "hata") });
    } catch (e) {
      cik((e as Error).message);
    }
    const ucgenSonra = ozetCikar(doc).ucgen;
    console.log(`Üçgen ${ucgenOnce.toLocaleString("tr-TR")} → ${ucgenSonra.toLocaleString("tr-TR")}`);
    if (sadelestir !== undefined && ucgenSonra > ucgenOnce * sadelestir * 1.5 && ucgenSonra > UCGEN_UYARI) {
      console.error(
        `UYARI: sadeleştirme hedefe (%${Math.round(sadelestir * 100)}) ulaşamadı, hata sınırında durdu: --hata değerini artırın ya da CAD'den daha kaba ağ alın (dönüştürücüde daha büyük sapma).`,
      );
    }
    await io.write(cikti, doc);

    const girdiBayt = statSync(girdi).size;
    const ciktiBayt = statSync(cikti).size;
    console.log(`\n${cikti}: ${mb(girdiBayt)} → ${mb(ciktiBayt)} (sınır ${mb(AZAMI_BAYT)})`);
    const son = ciktiDenetle(doc, ciktiBayt);
    for (const u of son.uyarilar) console.error(`UYARI: ${u}`);
    for (const h of son.hatalar) console.error(`HATA: ${h}`);
    if (son.hatalar.length > 0) cik(`\n${son.hatalar.length} hata: çıktı yayına uygun değil.`);
    console.log(`assets_3d.size_bytes = ${ciktiBayt}`);
  } else if (komut === "golge") {
    await golge(rest, etiketler);
  } else {
    cik("Komut: agac | denetle | hazirla | golge (başlık yorumuna bakın).", 2);
  }
}

main().catch((e) => cik(`Beklenmeyen hata: ${(e as Error).message}`));
