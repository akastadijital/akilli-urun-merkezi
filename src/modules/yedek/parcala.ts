// Sahip: A. Sunucunun kabul ettiğinden büyük yedek: zip bu bilgisayarın tarayıcısında açılır, dosyalar küçük yedekler halinde,
// en sonda veritabanı kısmı gönderilir. Her parça kendi başına geçerli bir yedektir; sunucu tek yoldan (yedegiYukle) işler.
// Dosyalar önce gider: ürün, dosyası gelmeden yayına çıkmaz. Yarıda kalırsa aynı yedek yeniden yüklenir, gelenler atlanır.
import { unzipSync, zipSync } from "fflate";
import { onayliKilavuzVar, suresiGecenleriAt, type Yedek, type YedekDosya } from "./bicim";

/** Bundan büyük zip parça parça gider. Sunucu eylemi gövdesi 60 MB (next.config.ts); form payı bırakılır. */
export const TEK_SEFERDE = 55 * 1024 * 1024;

export function* parcala(zip: Uint8Array, sinir = TEK_SEFERDE): Generator<{ zip: Uint8Array; sira: number; toplam: number }> {
  const boyutlar = new Map<string, number>();
  const json = unzipSync(zip, {
    filter: (d) => {
      boyutlar.set(d.name, d.originalSize);
      return d.name === "yedek.json";
    },
  })["yedek.json"];
  if (!json) throw new Error("yedek.json yok");
  let y = JSON.parse(new TextDecoder().decode(json)) as Yedek;
  // Bozuk ya da tanınmayan yedek parçalanmaz: nedenini sunucu söyler.
  const gecerli = Array.isArray(y?.dosyalar) && Array.isArray(y.firmalar);
  if (gecerli) y = suresiGecenleriAt(y);
  const gruplar: YedekDosya[][] = [];
  let dolu = Infinity;
  for (const d of gecerli ? y.dosyalar : []) {
    const b = boyutlar.get(`dosyalar/${d.yol}`);
    // Zip'te olmayan ya da tek başına sığmayan dosya gönderilmez; son parçanın raporu onu "eksik" diye yazar.
    if (b === undefined || b > sinir) continue;
    if (dolu + b > sinir) {
      gruplar.push([]);
      dolu = 0;
    }
    gruplar.at(-1)!.push(d);
    dolu += b;
  }
  const yaz = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));
  const toplam = gruplar.length + 1;
  for (const [i, dosyalar] of gruplar.entries()) {
    const adlar = new Set(dosyalar.map((d) => `dosyalar/${d.yol}`));
    const icerik = unzipSync(zip, { filter: (d) => adlar.has(d.name) });
    const kismi: Yedek = { ...y, firmalar: [], taslaklar: [], taslar: [], atlanan: [], dosyalar, onayliVar: onayliKilavuzVar(y) };
    yield { zip: zipSync({ "yedek.json": yaz(kismi), ...icerik }, { level: 0 }), sira: i + 1, toplam };
  }
  yield { zip: zipSync({ "yedek.json": yaz(y) }, { level: 6 }), sira: toplam, toplam };
}
