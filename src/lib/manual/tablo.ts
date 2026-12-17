// Sahip: A. Karışık okunmuş sayı tablosu tespiti (saf fonksiyon).
// PDF'ten metne çevrilen tabloda satır/sütun bağı kopabilir: "250 ft. 1 100 ft. 3/4 1 50 ft. 3/4 1 … SCFM 20 1 40 1 1 1 60 …"
// (EMAX boru tablosu) ya da etiketler ve değerler ayrı ayrı dizilir ("Blade Diameter … 3 1/2 inch 2 1/2 inch 25 inch 12 inch"
// RIDGID teknik özellikler). Bu metinden okunan değer doğru sayfayla yanlış satıra ait olabilir: asistan böyle bir bölgeden
// sayı vermemeli, kalite denetimi de insanın tabloyu elle düzeltmesini istemeli.

/** Kayan pencere boyu (sözcük). */
export const TABLO_PENCERE = 16;
/** Penceredeki sayısal sözcük oranı bu değer ve üstündeyse bölge karışık tablo sayılır. */
export const TABLO_ORAN = 0.6;

// Sayısal sözcük: 12 · 3/4 · 1-1/4 · 0.75 · 5,000 · 208/230/460 · 19.5mm · 45° · 30% · [38.25] · (MG12) değil.
const SAYI = /^[[(]?[\d][\d.,/\-–]*(?:mm|cm|m|in|ft|kg|lb|psi|bar|v|a|w|hz|rpm|%|°|"|')?[\])]?\.?$/i;
// İçindekiler nokta dizisi ("Specifications ........ 7 - 9") tablo değildir.
const NOKTA_DIZISI = /\.{4,}/g;

export interface TabloBolgesi {
  /** Metindeki karakter aralığı [bas, son). */
  bas: number;
  son: number;
}

/** Metindeki karışık sayı tablosu bölgeleri (birleşik, sıralı). Boş dizi = yok. */
export function karisikTabloBolgeleri(metin: string): TabloBolgesi[] {
  const temiz = metin.replace(NOKTA_DIZISI, (m) => " ".repeat(m.length));
  const toklar = [...temiz.matchAll(/\S+/g)].map((m) => ({ bas: m.index, son: m.index + m[0].length, sayi: SAYI.test(m[0]) }));
  if (toklar.length < TABLO_PENCERE) return [];
  const bolgeler: TabloBolgesi[] = [];
  let sayac = 0;
  for (let i = 0; i < toklar.length; i++) {
    sayac += toklar[i].sayi ? 1 : 0;
    if (i >= TABLO_PENCERE) sayac -= toklar[i - TABLO_PENCERE].sayi ? 1 : 0;
    if (i < TABLO_PENCERE - 1 || sayac / TABLO_PENCERE < TABLO_ORAN) continue;
    // Pencerenin ilk ve son sayısal sözcüğü arası bölgedir.
    let a = i - TABLO_PENCERE + 1;
    let b = i;
    while (!toklar[a].sayi) a++;
    while (!toklar[b].sayi) b--;
    const son = bolgeler.at(-1);
    if (son && toklar[a].bas <= son.son + 1) son.son = Math.max(son.son, toklar[b].son);
    else bolgeler.push({ bas: toklar[a].bas, son: toklar[b].son });
  }
  return bolgeler;
}

/** Alıntının (metinde birebir geçtiği her yerde) karışık tablo bölgesiyle kesişip kesişmediği. */
export function alintiTablodaMi(metin: string, alinti: string): boolean {
  const bolgeler = karisikTabloBolgeleri(metin);
  if (!bolgeler.length || !alinti.trim()) return false;
  const a = alinti.trim();
  for (let i = metin.indexOf(a); i >= 0; i = metin.indexOf(a, i + 1)) {
    const s = i + a.length;
    if (bolgeler.some((b) => i < b.son && s > b.bas)) return true;
  }
  return false;
}

/** Karışık tablo bölgeleri `yerine` ile değiştirilmiş metin (bölge yoksa metnin kendisi). */
export function tablosuz(metin: string, yerine: string): string {
  const bolgeler = karisikTabloBolgeleri(metin);
  if (!bolgeler.length) return metin;
  let out = "";
  let i = 0;
  for (const b of bolgeler) {
    out += `${metin.slice(i, b.bas)}${yerine}`;
    i = b.son;
  }
  return out + metin.slice(i);
}
