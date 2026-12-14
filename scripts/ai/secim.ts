// Ölçüm aracının seçim kuralı (saglayici-testi.ts): asistan seçenekli soru sorduğunda test hangi seçeneği tıklar.
// Ölçümün doğruluğu buna bağlı olduğu için ayrı ve testli (tests/ai/secim.test.ts).
import type { ChatAnswer, ChatSource } from "../../src/lib/contracts";

/** Kaynak beklenen sayfayı kapsıyor mu: birden çok sayfaya yayılan parçada aralığın herhangi bir sayfası doğru sayılır. */
export function kapsar(k: Pick<ChatSource, "pageStart" | "pageEnd">, sayfa: number): boolean {
  return sayfa >= k.pageStart && sayfa <= (k.pageEnd !== undefined && k.pageEnd > k.pageStart ? k.pageEnd : k.pageStart);
}

/** Raporda kaynak sayfası: "59" ya da "59–60". */
export function sayfaYazisi(k: Pick<ChatSource, "pageStart" | "pageEnd">): string {
  return k.pageEnd !== undefined && k.pageEnd > k.pageStart ? `${k.pageStart}–${k.pageEnd}` : String(k.pageStart);
}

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
  const uyan = secenekler.findIndex((_, k) => !!kaynaklar[k] && kabul.some((p) => kapsar(kaynaklar[k]!, p)));
  if (uyan >= 0) return sonuc(uyan, `beklenen sayfa ${sayfaYazisi(kaynaklar[uyan]!)}`);
  return sonuc(hicbiri(), kabul.length ? "seçeneklerde beklenen sayfa yok → hiçbiri" : "cevabı olmayan soru → hiçbiri", kabul.length > 0);
}
