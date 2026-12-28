// Sahip: A. Düz kılavuz alıntısında bölünmüş numaralı yordamın bütünü (saf fonksiyon).
// Uzun numaralı yordam işlemede sayfa sınırından parçalara bölünür; düz alıntı yalnızca bir parçayı gösterince kullanıcı yordamın
// bir kısmını görüyor, kalan adımları ve oradaki uyarıları görmüyordu (v0.1.68, 3M kayış değiştirme: s.25'te 1–9. adımlar, s.26'da
// 10–13 ve 14–17; 20,4 kg ağırlık uyarısı ve kayış gerginliği s.26'da). Devam, adım numarasının kesintisiz sürmesiyle tanınır.
import type { ChunkRecord } from "./store";

/** Yordam en çok bu kadar parça; gösterilen metin toplamı bu kadar karakteri geçmez (sohbette okunur kalsın). */
const EN_COK_PARCA = 5;
const EN_COK_KARAKTER = 6000;
/** Devam parçasında ilk adımdan önce yalnızca başlık ve şekil yazısı olabilir ("Maintenance (Continued) Figure 4-3 – …"). */
const ONCE_EN_COK = 120;

/**
 * Adım numaraları ve metindeki konumları: numaradan sonra büyük harfle başlayan küçük harfli sözcük ("9. Remove …"). Büyük harfli
 * numaralı bölüm başlığı ("6. SCHMIERUNG") adım sayılmaz: JUKI'de alt başlıklar ardışık bölümleri tek yordam gibi birleştiriyordu.
 */
function adimlar(c: ChunkRecord): { no: number; konum: number }[] {
  return [...c.content.matchAll(/(?:^|[\s.:;)])(\d{1,2})\.\s+(?=\p{Lu}\p{Ll})/gu)].map((m) => ({ no: Number(m[1]), konum: m.index }));
}

/** Bölüm adının kökü: "(part N)", "(Continued)", "(Fortsetzung)", "(devam)" atılır. */
const bolumKoku = (t: string) =>
  t
    .replace(/\s*\((?:part \d+|continued|fortsetzung|devam\w*)\)/gi, "")
    .trim()
    .toLowerCase();

/**
 * `b`, `a`'nın yordamını sürdürüyor mu: kılavuz sırasında hemen ardından gelir, aynı ya da sonraki sayfada başlar; `a`'da en az iki
 * adım var; `b`'nin ilk adımı `a`'nın son adımının bir fazlası ve `b`'nin başında (önünde yalnızca başlık/şekil yazısı); ve `b`
 * aynı bölümdedir ya da işleme `b`'nin ilk adımını başlık sanmıştır ("14. To set drive belt tension…"). Başka bölümdeki cümle
 * içi numara ya da çapraz atıf ("see item 10.") devam sayılmaz.
 */
export function devamMi(a: ChunkRecord, b: ChunkRecord): boolean {
  const x = adimlar(a);
  const y = adimlar(b);
  const sayfaFarki = b.pageStart - (a.pageEnd ?? a.pageStart);
  if (x.length < 2 || y.length === 0 || sayfaFarki < 0 || sayfaFarki > 1) return false;
  if (y[0].no !== x[x.length - 1].no + 1 || y[0].konum > ONCE_EN_COK) return false;
  return bolumKoku(a.sectionTitle) === bolumKoku(b.sectionTitle) || b.sectionTitle.trim().startsWith(`${y[0].no}. `);
}

/**
 * `top`'un içinde bulunduğu numaralı yordamın parçaları, kılavuz sırasıyla (`top` dahil). Önce geriye (yordamın başı ve oradaki
 * uyarılar), sonra ileriye genişler. Sınıra takılıp yordam bitmeden durursa `kesik` sonraki parçanın sayfasını verir.
 */
export function yordamParcalari(top: ChunkRecord, chunks: ChunkRecord[]): { parcalar: ChunkRecord[]; kesik?: number } {
  const i = chunks.findIndex((c) => c.id === top.id);
  if (i < 0) return { parcalar: [top] };
  let bas = i;
  let son = i;
  let toplam = top.content.length;
  const sigar = (c: ChunkRecord) => son - bas + 1 < EN_COK_PARCA && toplam + c.content.length <= EN_COK_KARAKTER;
  while (bas > 0 && devamMi(chunks[bas - 1], chunks[bas]) && sigar(chunks[bas - 1])) toplam += chunks[--bas].content.length;
  while (son + 1 < chunks.length && devamMi(chunks[son], chunks[son + 1]) && sigar(chunks[son + 1])) toplam += chunks[++son].content.length;
  const kesik = son + 1 < chunks.length && devamMi(chunks[son], chunks[son + 1]) ? chunks[son + 1].pageStart : undefined;
  return { parcalar: chunks.slice(bas, son + 1), ...(kesik !== undefined ? { kesik } : {}) };
}
