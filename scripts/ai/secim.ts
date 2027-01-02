// Ölçüm aracının seçim kuralı (saglayici-testi.ts): asistan seçenekli soru sorduğunda test hangi seçeneği tıklar.
// Ölçümün doğruluğu buna bağlı olduğu için ayrı ve testli (tests/ai/secim.test.ts).
import type { ChatAnswer, ChatSource } from "../../src/lib/contracts";
import { bolumAilesi } from "../../src/lib/ai/answer";

/** Bir parçanın bölüm ailesindeki bütün parçalar: aynı başlık, "(part N)" ve kılavuzun "(Continued)" devamları. */
export function bolumParcalari<T extends { id: string; sectionTitle: string }>(tum: T[], chunkId: string): T[] {
  const c = tum.find((x) => x.id === chunkId);
  if (!c) return [];
  const aile = bolumAilesi(c.sectionTitle);
  return aile ? tum.filter((x) => bolumAilesi(x.sectionTitle) === aile) : [c];
}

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
 * `bolumSayfalari` (yalnız teşhis turu: seçenekler kılavuzun bölüm başlıklarıdır) bir seçeneğin bölümünün bütün sayfalarını verir:
 * kaynağı beklenen sayfada değilse ama beklenen sayfa yalnız TEK seçeneğin bölümündeyse o seçilir. Kullanıcı sorununu barındıran
 * bölümü seçer; 3M "Troubleshooting" seçeneğinin ilk parçası s.31, cevap aynı bölümün devamında s.33 ("Troubleshooting
 * (Continued)"); ölçüm t3a'da araç "Hiçbiri"yi seçiyordu.
 */
export function secimYap(
  s: Pick<Soru, "secim">,
  a: ChatAnswer,
  kabul: number[],
  bolumSayfalari?: (chunkId: string) => Pick<ChatSource, "pageStart" | "pageEnd">[],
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
  if (bolumSayfalari && kabul.length) {
    const bolumde = secenekler
      .map((_, k) => k)
      .filter((k) => !!kaynaklar[k] && bolumSayfalari(kaynaklar[k]!.chunkId).some((x) => kabul.some((p) => kapsar(x, p))));
    if (bolumde.length === 1) return sonuc(bolumde[0], `beklenen sayfa bölümde (ilk parça s.${sayfaYazisi(kaynaklar[bolumde[0]]!)})`);
  }
  return sonuc(hicbiri(), kabul.length ? "seçeneklerde beklenen sayfa yok → hiçbiri" : "cevabı olmayan soru → hiçbiri", kabul.length > 0);
}

/** Sayıları karşılaştırılabilir biçime getirir: binlik ayırıcı atılır, ondalık virgül noktaya döner ("1,500" → "1500", "0,4" → "0.4"). */
function sayilar(t: string): string[] {
  return (t.match(/\d+(?:[.,]\d+)*/g) ?? []).map((s) => {
    const binlik = /^\d{1,3}(?:[.,]\d{3})+$/.test(s) && !/^0[.,]/.test(s);
    return binlik ? s.replace(/[.,]/g, "") : s.replace(",", ".");
  });
}

/** Kesirli yazım ondalık karşılığıyla da sayılır: "1½", "1 1/2", "1-1/2" → "1.5" (inçli kılavuzlar). */
function kesirler(t: string): string[] {
  return [...t.replace(/[¼½¾⅛⅜⅝⅞]/g, (k) => ` ${k.normalize("NFKC").replace("\u2044", "/")}`).matchAll(/(?:(\d+)[ -]{1,2})?(?<!\d)([1-9])\/([248])(?!\d)/g)].map((m) => String(Number(m[1] ?? 0) + Number(m[2]) / Number(m[3])));
}

/**
 * Doğru sayfadan verilen cevapta, test sorusunun `anahtar` olgularındaki sayılardan cevapta geçmeyenler. Sayı dilden
 * bağımsızdır (TR/DE soruya da aynı değer yazılmalı); sözcükler çeviriyle değiştiği için karşılaştırılmaz. Boş dizi = tam.
 */
export function anahtarEksik(anahtar: string[] | undefined, cevap: string): string[] {
  if (!anahtar?.length) return [];
  const var_ = new Set([...sayilar(cevap), ...kesirler(cevap)]);
  return anahtar.filter((a) => sayilar(a).some((s) => !var_.has(s)));
}
