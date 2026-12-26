// Sahip: A. Fotoğraftaki parçaya en çok benzeyen parçalar (yalnızca Node). KARAR VERMEZ: en çok üç aday döner, kullanıcı resimle
// karşılaştırıp seçer ya da "hiçbiri değil" der. Gerçek fotoğraf sınavında ilk üçte bulma güvenilir, "bu kesin odur" ve "listede
// yok" kararı güvenilir değil (docs/oneriler/2026-12-26-parca-tanima.md). Fotoğraf yalnızca bellekte durur.
import sharp from "sharp";
import { getServiceSupabase } from "@/lib/supabase";
import { ACIK_OKUMA_ZAMAN_ASIMI_MS } from "@/lib/zaman-asimi";
import { izleriOku, sirala } from "./benzerlik";
import { KENAR, MODEL_SURUMU, modelVar, parmakIzi } from "./model";

export const ADAY_SAYISI = 3;
/** Fotoğrafın ortasından kesilen karelerin kenarı (kısa kenara oranı): parça karede küçük de dursa bulunur. */
const OLCEKLER = [1, 0.8, 0.65, 0.5, 0.4];

export interface ParcaGorunusu {
  tag: string;
  izler: Float32Array[];
  /** WebP, base64 */
  resim: string;
}

/** Bu GLB için hazırlanmış görünüşler; model dosyası, tablo ya da hazırlık yoksa boş. */
export async function gorunusleriGetir(glbUrl: string): Promise<ParcaGorunusu[]> {
  if (!modelVar()) return [];
  const sb = getServiceSupabase({ zamanAsimiMs: ACIK_OKUMA_ZAMAN_ASIMI_MS });
  if (!sb) return [];
  const r = await sb.from("part_looks").select("tag, vectors, image").eq("glb_url", glbUrl).eq("model_version", MODEL_SURUMU);
  if (r.error) return [];
  return (r.data as { tag: string; vectors: string; image: string }[])
    .map((s) => ({ tag: s.tag, izler: izleriOku(s.vectors), resim: s.image }))
    .filter((s) => s.izler.length > 0);
}

/** Kare RGB görüntüyü saat yönünde çeyrek tur döndürür. */
export function ceyrekTur(g: Uint8Array, n: number): Uint8Array<ArrayBuffer> {
  const s = new Uint8Array(g.length);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let k = 0; k < 3; k++) s[(x * n + (n - 1 - y)) * 3 + k] = g[(y * n + x) * 3 + k];
  return s;
}

/** Fotoğrafın karşılaştırılacak kareleri: 5 büyüklük × 4 dönüş. */
export async function kareler(foto: Buffer): Promise<Uint8Array[]> {
  const { data, info } = await sharp(foto, { limitInputPixels: 20_000_000 }).resize(1024, 1024, { fit: "inside", withoutEnlargement: true }).removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  const kisa = Math.min(info.width, info.height);
  const hepsi = await Promise.all(
    OLCEKLER.map(async (o) => {
      const b = Math.max(1, Math.round(kisa * o));
      const kare = await sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } })
        .extract({ left: Math.floor((info.width - b) / 2), top: Math.floor((info.height - b) / 2), width: b, height: b })
        .resize(KENAR, KENAR, { kernel: "cubic" })
        .raw()
        .toBuffer();
      const d: Uint8Array[] = [new Uint8Array(kare)];
      while (d.length < 4) d.push(ceyrekTur(d[d.length - 1], KENAR));
      return d;
    }),
  );
  return hepsi.flat();
}

/** Aynı anda tek fotoğraf işlenir (işlemci ve bellek); bu kadar istek sırada bekliyorsa yenisi benzersiz okunur. */
const EN_COK_BEKLEYEN = 3;
let bekleyen = 0;
let sira: Promise<unknown> = Promise.resolve();

/** En çok benzeyen parçalar, benzerlik sırasıyla (en çok `n`); sunucu doluysa boş. */
export async function benzerParcalar(foto: Buffer, gorunusler: readonly ParcaGorunusu[], n = gorunusler.length): Promise<ParcaGorunusu[]> {
  if (gorunusler.length === 0 || bekleyen >= EN_COK_BEKLEYEN) return [];
  bekleyen++;
  const is = sira.then(async () => sirala(await parmakIzi(await kareler(foto)), gorunusler, n));
  sira = is.catch(() => undefined);
  return is.finally(() => bekleyen--);
}
