// Günlük otomatik yedek: paneldeki "Tüm veriyi indir" zip'i bu bilgisayara yazılır. Electron'a bağlı değildir (birim testli).
import { mkdir, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";

/** Yalnızca bizim yazdığımız dosyalar sayılır ve silinir; klasöre elle konan dosyaya dokunulmaz. `-eksik`: bazı dosyalar okunamadı. */
const AD = /^urun-merkezi-yedek-\d{4}-\d{2}-\d{2}-\d{6}(-eksik)?\.zip$/;
/** Eski sürümlerin büyük yedeğin yanına koyduğu dosyasız eş; panel artık büyük yedeği de yükler. Eskiler asıllarıyla silinir. */
const esi = (ad: string) => ad.replace(/\.zip$/, "-dosyasiz.zip");
export const SAKLANAN = 14;
/** Tam bir yedek yazılınca bundan eskiler de silinir: silinen talepler eski kopyalarda birikmesin. */
export const EN_ESKI_GUN = 60;
/** Her gün aynı saatte açılan uygulama bir gün atlamasın diye 24 saatten kısa. */
const ARALIK_MS = 20 * 60 * 60 * 1000;

const iki = (n: number) => String(n).padStart(2, "0");
const dosyaAdi = (d: Date, eksik: boolean) =>
  `urun-merkezi-yedek-${d.getFullYear()}-${iki(d.getMonth() + 1)}-${iki(d.getDate())}-${iki(d.getHours())}${iki(d.getMinutes())}${iki(d.getSeconds())}${eksik ? "-eksik" : ""}.zip`;

/** Eskiden yeniye. */
async function yedekler(klasor: string): Promise<string[]> {
  try {
    return (await readdir(klasor)).filter((a) => AD.test(a)).sort();
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
}

export async function yedekGerekli(klasor: string, simdi = Date.now()): Promise<boolean> {
  const son = (await yedekler(klasor)).at(-1);
  if (!son) return true;
  const yas = simdi - (await stat(join(klasor, son))).mtimeMs;
  // Bilgisayar saati geri alınmışsa dosya "gelecekte" görünür: yedek durmasın.
  return yas >= ARALIK_MS || yas < 0;
}

/** Yarıda kesilen indirme yedek sayılmasın: zip başı ve sondaki dizin imzası aranır. */
function zipMi(b: Buffer): boolean {
  return b.length > 22 && b.readUInt32LE(0) === 0x04034b50 && b.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])) >= Math.max(0, b.length - 22 - 65_535);
}

export interface YedekSonucu {
  yol: string;
  /** Yedeğe giremeyen dosya sayısı ve nedeni (panelin cümlesi). */
  eksikDosya: number;
  neden: string;
}

async function indir(url: string, yetki: string, getir: typeof fetch): Promise<{ icerik: Buffer; eksikDosya: number; neden: string }> {
  const r = await getir(url, { headers: { Authorization: yetki }, redirect: "error" });
  if (!r.ok) throw new Error(`yedek indirilemedi (${r.status})`);
  const icerik = Buffer.from(await r.arrayBuffer());
  if (!zipMi(icerik)) throw new Error("yedek dosyası eksik geldi");
  return { icerik, eksikDosya: Number(r.headers.get("X-Atlanan-Dosya")) || 0, neden: decodeURIComponent(r.headers.get("X-Atlanan-Neden") ?? "") };
}

async function yaz(yol: string, icerik: Buffer): Promise<void> {
  const gecici = `${yol}.yarim`;
  try {
    await writeFile(gecici, icerik);
    await rename(gecici, yol);
  } catch (e) {
    await rm(gecici, { force: true });
    throw e;
  }
}

/**
 * İndirir, denetler, yazar. Eskiler yalnızca yenisi yazıldıktan sonra silinir; tam ve eksik yedekler ayrı sayılır ki
 * art arda gelen eksik yedekler son tam yedekleri düşürmesin.
 */
export async function yedekAl(d: { adres: string; yetki: string; klasor: string; simdi?: Date; getir?: typeof fetch }): Promise<YedekSonucu> {
  const getir = d.getir ?? fetch;
  const { icerik, eksikDosya, neden } = await indir(`${d.adres}/admin/veri/indir`, d.yetki, getir);
  await mkdir(d.klasor, { recursive: true });
  const ad = dosyaAdi(d.simdi ?? new Date(), eksikDosya > 0);
  const yol = join(d.klasor, ad);
  await yaz(yol, icerik);
  const hepsi = await yedekler(d.klasor);
  const sil = async (eski: string) => {
    if (eski !== ad) for (const x of [eski, esi(eski)]) await rm(join(d.klasor, x), { force: true });
  };
  const sinir = dosyaAdi(new Date((d.simdi ?? new Date()).getTime() - EN_ESKI_GUN * 24 * 60 * 60 * 1000), false);
  if (eksikDosya === 0) for (const eski of hepsi.filter((a) => a < sinir)) await sil(eski);
  for (const eksik of [true, false]) {
    const tur = hepsi.filter((a) => a.endsWith("-eksik.zip") === eksik);
    // Bilgisayar saati geri alınmışsa yeni yedek en eski görünür: az önce yazılan hiç silinmez.
    for (const eski of tur.slice(0, -SAKLANAN)) await sil(eski);
  }
  return { yol, eksikDosya, neden };
}
