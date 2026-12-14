// Ölçüm aracının seçim kuralı (saglayici-testi.ts): asistan seçenekli soru sorduğunda test hangi seçeneği tıklar.
// Ölçümün doğruluğu buna bağlı olduğu için ayrı ve testli (tests/ai/secim.test.ts).
import type { ChatAnswer } from "../../src/lib/contracts";

interface Soru {
  /** Seçenek metninde geçen bir parça (büyük/küçük harf duyarsız) ya da "hicbiri". */
  secim?: string;
}

/**
 * Seçenekli soruda tıklanacak seçenek. `secim` verilmişse o (metin parçası ya da "hicbiri"); yoksa kaynağı beklenen sayfada
 * olan seçenek; o da yoksa "Hiçbiri" (kaynağı olmayan son seçenek: kullanıcı kendi durumunu seçeneklerde bulamadı).
 */
export function secimYap(
  s: Pick<Soru, "secim">,
  a: ChatAnswer,
  kabul: number[],
): { metin: string; chunkId?: string; neden: string; sayfaYok?: boolean } | undefined {
  const secenekler = a.choices ?? [];
  const kaynaklar = a.choiceSources ?? [];
  const hicbiri = (): number => {
    for (let k = secenekler.length - 1; k >= 0; k--) if (kaynaklar.length > k && kaynaklar[k] === null) return k;
    return kaynaklar.length ? -1 : secenekler.length - 1;
  };
  const sonuc = (k: number, neden: string, sayfaYok = false) =>
    k < 0 || k >= secenekler.length
      ? undefined
      : { metin: secenekler[k], ...(kaynaklar[k]?.chunkId ? { chunkId: kaynaklar[k]!.chunkId } : {}), neden, ...(sayfaYok ? { sayfaYok } : {}) };
  const secim = s.secim?.toLowerCase();
  if (secim === "hicbiri") return sonuc(hicbiri(), "secim: hiçbiri");
  if (secim) return sonuc(secenekler.findIndex((c) => c.toLowerCase().includes(secim)), "secim");
  const uyan = secenekler.findIndex((_, k) => !!kaynaklar[k] && kabul.includes(kaynaklar[k]!.pageStart));
  if (uyan >= 0) return sonuc(uyan, `beklenen sayfa ${kaynaklar[uyan]!.pageStart}`);
  return sonuc(hicbiri(), kabul.length ? "seçeneklerde beklenen sayfa yok → hiçbiri" : "cevabı olmayan soru → hiçbiri", kabul.length > 0);
}
