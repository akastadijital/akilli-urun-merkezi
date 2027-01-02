// Sahip: A. PDF'ten kılavuz paketi (otomatik, anahtarsız): sayfa metni → bölümler (başlık yapısına göre) →
// risk işareti → hata kodları → doğrulanabilir paket. Çeviri ve parça etiketi (parcaEtiketi) YAPILMAZ: bunlar
// insan/LLM işi (/kilavuz-isle). Çıktı her zaman denetle() ile doğrulanır; 5. adımda üreticiye sorulacak
// maddeleri `uyarilar` taşır. Saf fonksiyonlar: dosya/ağ yok (PDF okuma: pdf-oku.ts).
import { detectRisk } from "@/lib/ai/risk";
import { turkceHarfOnar } from "@/lib/manual/turkce-onar";
import { denetle, type Paket, type PaketHataKodu, type PaketParca, PAKET_SURUMU } from "@/lib/manual/paket";

export interface IsleGirdisi {
  /** Sayfa metinleri; dizinin i. elemanı PDF'in (i+1). sayfası. */
  sayfalar: string[];
  /** Metni taranmış görüntüden tanınan sayfalar (panel, 3. adım). */
  taranmis?: number[];
  firma: Paket["firma"];
  urun: Paket["urun"];
  kilavuz: Paket["kilavuz"];
}

export interface IsleSonucu {
  /** Denetimden geçmiş paket; üretilemediyse null. */
  paket: Paket | null;
  /** Paket üretilemedi: kullanıcıya gösterilecek neden (taranmış PDF, metin yok, denetim hataları…). */
  hata?: string;
  hatalar: string[];
  /** İnsan görmeli: paketin uyarılarına eklenir, 5. adımda üreticiye sorulur. */
  uyarilar: string[];
  ozet: {
    sayfa: number;
    parca: number;
    riskli: number;
    hataKodu: number;
    metinsizSayfa: number;
  };
}

/** pdf-oku.ts'in büyük yazılı (başlık adayı) satırın başına koyduğu işaret (Unicode özel kullanım alanı). */
export const BASLIK_ISARETI = "\uE000";
const ISARET = /\uE000/g;

const PARCA_ESIK = 1800; // parça bu uzunluğa doluncaya dek paragraf eklenir
const PARCA_ALT = 40; // bundan kısa (ve riski olmayan) bölüm bir önceki parçaya katılır
const PARCA_UST = 2600; // tek paragraf bu sınırı aşarsa cümle sınırından bölünür
const TARANMIS_ORTALAMA = 60; // sayfa başına ortalama karakter; altı = taranmış PDF
const ORTAK_ESIK = 0.4; // sayfaların bu oranından çoğunda geçen kısa satır = üst/alt bilgi

const PART: Record<string, string> = { tr: "bölüm", en: "part", de: "teil" };
const ONSOZ: Record<string, string> = {
  tr: "Başlangıç",
  en: "Front matter",
  de: "Vorspann",
};

interface Satir {
  s: string;
  sayfa: number;
}
interface Bolum {
  baslik: string;
  satirlar: Satir[];
}
interface Paragraf {
  t: string;
  bas: number;
  bit: number;
  /** Paragraf sayfa sınırını aşıyorsa yeni sayfanın metinde başladığı yer (bölünen parçanın gerçek sayfası için). */
  gecis?: { ofs: number; sayfa: number }[];
}

const bosluk = (s: string) =>
  s
    .replace(/[  -​  　\t]+/g, " ")
    .replace(/ {2,}/g, " ")
    .trim();

/** Çoğu sayfada tekrar eden kısa satırlar (üst/alt bilgi); rakamlar # sayılır. */
function ortakSatirlar(sayfalar: string[]): Set<string> {
  const sayac = new Map<string, number>();
  for (const p of sayfalar) {
    const gor = new Set<string>();
    let onceki = "";
    for (const h of p.split("\n")) {
      const t = bosluk(h.replace(ISARET, ""));
      if (!t) continue;
      // Bölünmüş sözcüğün devamı ("… sich vergewis-" / "sert haben, daß der Motor vollkommen stillsteht.") her sayfada tekrar etse
      // de içeriktir: JUKI DE'nin 12 uyarısından "motor tamamen durmuş olmalı" yarısı altlık sanılıp siliniyordu (sınav v0.1.94).
      const devam = /\p{Ll}-$/u.test(onceki) && /^\p{Ll}/u.test(t);
      onceki = t;
      if (devam) continue;
      if (t.length >= 3 && t.length <= 80) gor.add(t.replace(/\d+/g, "#"));
    }
    for (const t of gor) sayac.set(t, (sayac.get(t) ?? 0) + 1);
  }
  const alt = Math.max(3, Math.ceil(sayfalar.length * ORTAK_ESIK));
  // Risk içeren ya da hata kodu başlatan satır hiçbir koşulda üst/alt bilgi sayılmaz (tekrar etse bile içeriktir).
  return new Set([...sayac].filter(([t, n]) => n >= alt && !detectRisk(t) && !KOD_BASI.test(t)).map(([t]) => t));
}

const NOKTALI = /\.{4,}\s*\d{1,4}\s*$/;
/** İçindekiler satırı: "3.2 Başlık ........ 14" ya da "3.2 Başlık 14". */
const ICINDEKI = /^\d+(\.\d+)*\.?\s+\S.{2,}?\s\d{1,4}$/;

function icindekilerSayfasi(satirlar: string[]): boolean {
  if (satirlar.length < 6) return false;
  const n = satirlar.filter((h) => NOKTALI.test(h) || ICINDEKI.test(h)).length;
  return n / satirlar.length > 0.45;
}

/** Küçük harfle başlayan da olur: küçük büyük harf (small caps) yazı tipi metne küçük harf olarak çıkar (JUKI: "10. attaching the needle"). */
const NUMARALI = /^(\d{1,2}(?:\.\d{1,2}){0,3})\.?\s+(\p{L}[^\n]{1,88})$/u;
const BOLUM_ADI = /^(chapter|bölüm|bolum|kapitel|section|abschnitt)\s+\d+\b/i;
// `\b` yalnızca ASCII harf tanır: "2 GÜVENLİK" satırı "2 g" (gram) sanılıp başlık olmaktan çıkıyordu. Sınır bütün harfler için.
const OLCU = /^\d+\s*(mm|cm|m|kg|g|v|a|w|hz|bar|psi|°c|°f|%|x)(?![\p{L}\d])/iu;
// Büyük harfsiz ve numarasız da olsa sayfanın başında tek başına duran arka bölüm adları başlıktır: parça listesi ve
// garanti, önceki bölümün (Avantco'da "AFTER USE") devamı sanılırsa o bölümün uyarısı parça numarası sorusuna eklenir.
// Yalnızca sayfa başında: sayfa ortasındaki "Warranty" (Prusa) ara başlıktır, arkasındaki emniyet metnini yutar.
const ARKA_BOLUM =
  /^(?:(?:spare |replacement )?parts? (?:key|list|diagram|breakdown)|exploded view|wiring diagram|(?:equipment |product )?(?:limited )?(?:replacement )?warranty|ersatzteil(?:e|liste)|garantie|gew[äa]hrleistung|yedek par[çc]a(?: listesi)?|garanti(?: belgesi| ko[şs]ullar[ıi])?)$/i;

/** Başlık mı? Seviye (1 = en üst) ve metin ya da null. Cümle (noktalama ile biten) ve ölçü satırları başlık değildir. */
/** Tek başına duran uyarı sinyal sözcüğü (ANSI/ISO etiketi) başlık değildir: altındaki metin önceki bölümün parçasıdır. */
const SINYAL_SOZ =
  "warning|caution|notice|danger|note|important|warnung|vorsicht|achtung|hinweis|gefahr|uyar[ıi]|d[iİı]kkat|tehl[iİı]ke|[öo]neml[iİı]|not";
/** "WARNING", "CAUTIONNOTICE" (bitişik etiketler), "NOTICE 4" (etiket + sayfa/sıra numarası). */
const SINYAL = new RegExp(`^[!⚠\\s]*(?:(?:${SINYAL_SOZ})[!:\\s]*)+\\d{0,3}[!:\\s]*$`, "iu");
/** Satır sonunda kalan bağlaç/edat/yardımcı fiil: satır bir cümlenin ortasında kesilmiş, başlık değil. */
const ASILI_SON =
  /(?<!\p{L})(the|a|an|of|to|in|on|at|by|for|from|with|and|or|as|this|that|these|those|while|is|are|be|may|must|should|could|can|will|your|our|its|x|der|die|das|den|dem|des|und|oder|mit|zu|von|für|ist|sind|ve|ile|için|bu|veya)$/iu;
/** Yardımcı fiil/kip içeren BÜYÜK HARF satır uyarı cümlesidir ("FAILURE TO DO SO COULD RESULT…"). */
const CUMLE_FIIL = /(?<!\p{L})(is|are|was|were|should|must|could|may|will|can|cannot|shall)(?!\p{L})/iu;

/** Noktayla biten Türkçe emir/zorunluluk ("3.1. Kazana önce suyu koyunuz."): numaralı adımdır, başlık değil. */
const TR_ADIM = /\p{L}{2,}(?:[ıiuü]n[ıiuü]z|[ıiuü]nız|mal[ıi](?:d[ıi]r)?|meli(?:dir)?|m[ae]y[ıi]n)\.$/u;

export function baslikMi(satir: string): { seviye: number; metin: string } | null {
  const t = bosluk(satir);
  if (t.length < 3 || t.length > 90) return null;
  if (SINYAL.test(t)) return null;
  // Web/e-posta adresi başlık değildir ("4 www.AvantcoEquipment.com" sayfa altı); sonu okunamayan glifle biten satır
  // cümledir: eşlemesiz glif çoğu zaman noktadır ("…LUBRICATE THE BLADE AND PLATE�", Avantco).
  // Numarasından sonra okunamayan glif gelen satır ("11� SAVE THESE INSTRUCTIONS") madde listesinin öğesidir.
  if (/www\.|https?:\/\/|\S@\S|\.(?:com|net|org|eu|de|tr)\b/i.test(t) || /\uFFFD$/.test(t) || /^\d{1,3}\uFFFD/.test(t)) return null;
  // Ünlemle biten ya da (numarasından sonra) içinde cümle sınırı olan satır cümledir.
  const govde = t.replace(/^\d{1,2}(?:\.\d{1,2}){0,3}\.?\s+/, "");
  if (/[!?]$/.test(t) || /\S[.!?;:]\s+\S/.test(govde)) return null;
  if (ASILI_SON.test(t)) return null;
  const n = NUMARALI.exec(t);
  if (n) {
    if (OLCU.test(t)) return null;
    if (TR_ADIM.test(t)) return null;
    const metin = t.replace(/\.$/, "");
    if (/[,;:]$/.test(metin)) return null;
    if (n[2].split(/\s+/).length > 12) return null;
    // Küçük harfli numaralı satır yalnızca kısa ve virgülsüzse başlık adayıdır (madde cümlesi değil).
    if (/^\p{Ll}/u.test(n[2]) && (n[2].split(/\s+/).length > 10 || /[,;]/.test(n[2]))) return null;
    return { seviye: n[1].split(".").length, metin };
  }
  if (/[.,;:]$/.test(t)) return null;
  if (BOLUM_ADI.test(t)) return { seviye: 1, metin: t };
  const harf = t.replace(/[^\p{L}]/gu, "");
  // TÜMÜ BÜYÜK HARF satırlar (SAFETY INSTRUCTIONS): en az 5 harf (PETG/FLEX gibi tablo hücreleri başlık değil),
  // satırın çoğu harf, en çok 8 sözcük.
  if (
    harf.length >= 5 &&
    harf === harf.toUpperCase() &&
    harf.length / t.length > 0.7 &&
    t.split(/\s+/).length <= 8 &&
    !(CUMLE_FIIL.test(t) && t.split(/\s+/).length > 3) &&
    !/(?<!\p{L})(are|is)\s+\p{L}+$/iu.test(t)
  ) {
    return { seviye: 2, metin: t };
  }
  return null;
}

/**
 * Büyük yazılı satırın numarasız başlık olup olmadığı ("Forklift Safety", "Maintenance Schedule", EMAX). Yazı boyutu tek
 * başına yetmez: uyarı etiketi, cümle, adres, sayı ve uzun satır başlık değildir.
 */
export function yaziBasligi(satir: string): { seviye: number; metin: string } | null {
  const t = bosluk(satir);
  if (t.length < 3 || t.length > 90) return null;
  if (SINYAL.test(t)) return null;
  if (/www\.|https?:\/\/|\S@\S|\.(?:com|net|org|eu|de|tr)\b/i.test(t) || /\uFFFD/.test(t)) return null;
  if (/[.,;:!?]$/.test(t) || /\S[.!?;]\s+\S/.test(t)) return null;
  if (!/^[\p{Lu}\d]/u.test(t) || (t.match(/\p{L}/gu)?.length ?? 0) < 3) return null;
  const sozcuk = t.split(/\s+/).length;
  if (sozcuk > 10 || (CUMLE_FIIL.test(t) && sozcuk > 4) || ASILI_SON.test(t)) return null;
  return { seviye: 2, metin: t };
}

const MADDE = /^([•·▪◦●■]|[-–*]\s|\d+[.)]\s)/;
/** Hata kodu ile başlayan satır (tablo satırı) ayrı paragraf olur: anlam yanındaki koda karışmaz. */
const KOD_BASI =
  /^(?:(?:Error|ERROR|Err|ERR|Fault|FAULT|Alarm|ALARM|Hata|HATA|Fehler|FEHLER)[ -]?(?:No\.?\s*|Code\s*|Kodu\s*)?[A-Z]?-?\d|[EFA]-?\d{2,4}\b|[EFA] \d{2,4}(?=\s*[:=–—-])|#\d{5}\b)/;

/** Satırları paragraflara birleştirir: boş satır paragraf ayırır, madde işareti yeni paragraf açar, satır sonu tire birleşir. */
function paragrafla(satirlar: Satir[]): Paragraf[] {
  const sonuc: Paragraf[] = [];
  let p: Paragraf | null = null;
  const kapat = () => {
    if (p) sonuc.push(p);
    p = null;
  };
  for (const x of satirlar) {
    if (x.s === "") {
      kapat();
      continue;
    }
    if (p && (MADDE.test(x.s) || KOD_BASI.test(x.s))) kapat();
    if (!p) p = { t: x.s, bas: x.sayfa, bit: x.sayfa };
    else {
      const tireli = /\p{L}-$/u.test(p.t) && /^\p{Ll}/u.test(x.s);
      if (x.sayfa !== p.bit) (p.gecis ??= []).push({ ofs: tireli ? p.t.length - 1 : p.t.length + 1, sayfa: x.sayfa });
      p.t = tireli ? p.t.slice(0, -1) + x.s : `${p.t} ${x.s}`;
      p.bit = x.sayfa;
    }
  }
  kapat();
  return sonuc;
}

/** Numaralı başlıkları belge sırasıyla karşılaştırır: "4.2" < "4.10" < "5"; kısa önek ("4") alt düzeyden ("4.1") küçüktür. */
function numaraKarsilastir(a: number[], b: number[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
}

/**
 * Numaralı başlık adaylarından belge sırasına uyan en uzun artan diziyi seçer. Madde listelerindeki "3. … 4. … 6. …"
 * satırları ("4.3" sonrası) sıraya uymadığı için dışarıda kalır; gerçek bölüm numaraları bir zincir oluşturur. Kılavuz
 * kısımlara ayrılıp her kısımda numara 1'den başlıyorsa zincir "1"de cezayla yeniden başlayabilir.
 */
const ADIM_FIILI =
  /^(press|select|set|turn|remove|install|loosen|tighten|determine|finish|check|make|use|open|close|insert|pull|push|attach|connect|place|put|move|drücken|wählen|lösen|ziehen|öffnen|bas|seç|çevir|sök|tak|gevşet|sık)(?!\p{L})/iu;

/** Bir sayfada bu kadar noktasız numaralı satır ("12 Gear Box") varsa parça/şekil tablosudur, bölüm başlığı değil. */
const TABLO_ESIGI = 6;
/**
 * Kısımsız belgede tablo satırı zincirden tümüyle çıkarılır; eşik daha yüksek: küçük tablo (3M kumanda listesi, sayfada
 * 5-6 satır) çıkınca yerine işlem adımları başlık oluyordu. Büyük parça listesi (Avantco: bir sayfada 36 satır) çıkar.
 */
const BUYUK_TABLO_ESIGI = 10;

/** Numaralandırmanın "1"den yeniden başlaması (yeni kısım) zincire bu kadar ağırlık kaybettirir: tek başına madde listesi değmez. */
const YENI_KISIM_CEZASI = 1.5;

function sirayaUyanlar(adaylar: number[][], agirlik: number[], kisimBasi: boolean[] = []): Set<number> {
  const n = adaylar.length;
  // O(n²) zincir araması çok büyük belgede (binlerce numaralı satır) işlemciyi tüketir: üst sınırda hepsi kabul edilir.
  if (n > 4000) return new Set(adaylar.map((_, i) => i));
  const uzun = agirlik.slice();
  const onceki = new Array<number>(n).fill(-1);
  let en = 0;
  for (let i = 0; i < n; i++) {
    // Numara "1"e dönerse yeni kısım başlar (I. Kurulum 1-26, II. Kullanım 1-17): zincir cezayla sürer.
    const yeniKisim = kisimBasi[i] === true;
    for (let j = 0; j < i; j++) {
      const artar = numaraKarsilastir(adaylar[j], adaylar[i]) < 0;
      const deger = artar ? uzun[j] + agirlik[i] : yeniKisim ? uzun[j] + agirlik[i] - YENI_KISIM_CEZASI : -Infinity;
      if (deger > uzun[i]) {
        uzun[i] = deger;
        onceki[i] = j;
      }
    }
    if (uzun[i] > uzun[en]) en = i;
  }
  const secili = new Set<number>();
  // Hiçbir aday geçerli değilse (hepsi -Infinity: tablo satırı, küçük harfli madde) ilk aday da seçilmez.
  if (n === 0 || uzun[en] === -Infinity) return secili;
  for (let i = en; i >= 0; i = onceki[i]) secili.add(i);
  return secili;
}

interface HamSatir extends Satir {
  baslik?: { metin: string; numara?: number[] };
}

type BaslikAdayi = { no: number[]; satir: HamSatir };
const noktaliMi = (a: BaslikAdayi) => a.no.length > 1 || /^\d{1,2}\.\s/.test(a.satir.s);
const adimMi = (a: BaslikAdayi) => ADIM_FIILI.test(a.satir.s.replace(/^[\d.]+\s+/, ""));
const kucukHarfli = (a: BaslikAdayi) => /^\d{1,2}(?:\.\d{1,2}){0,3}\.?\s+\p{Ll}/u.test(a.satir.s);
/** Başlık değil cümle: kip/yardımcı fiil ya da yan cümleyle başlar ("1. The Riving Knife must be…", "1. While holding…"). */
const cumleGibi = (a: BaslikAdayi) =>
  CUMLE_FIIL.test(a.satir.s) ||
  /^[\d.]+\s+(while|when|if|after|before|to|with|using|during|wenn|bei|nach|vor|während|sonra|önce|eğer)(?!\p{L})/iu.test(
    a.satir.s,
  );

/**
 * Kısımlara ayrılmış belge mi (I. Kurulum 1-26, II. Kullanım 1-17, III. Bakım 1-4)? Öyleyse yeni kısmı başlatan "1."
 * adayları, değilse null. Kısım başı: noktalı, adım fiiliyle başlamayan bir "1."; ardından gelen "2." ve "3." ondan
 * sonraki AYRI sayfalarda (aynı sayfadaki 1-2-3 işlem adımı listesidir). İki kısım başı yoksa belge tek kısımdır ve
 * bölümleme eskisi gibi kalır.
 */
function kisimliBelge(adaylar: BaslikAdayi[]): Set<BaslikAdayi> | null {
  const ust = adaylar.filter((a) => a.no.length === 1 && noktaliMi(a));
  const baslar = new Set<BaslikAdayi>();
  ust.forEach((a, i) => {
    if (a.no[0] !== 1 || adimMi(a) || cumleGibi(a)) return;
    const sonra = ust.slice(i + 1);
    const iki = sonra.find((b) => b.no[0] === 2);
    if (!iki || iki.satir.sayfa <= a.satir.sayfa) return;
    const uc = sonra.find((b) => b.no[0] === 3 && b.satir.sayfa > iki.satir.sayfa);
    if (uc && sonra.indexOf(uc) > sonra.indexOf(iki)) baslar.add(a);
  });
  return baslar.size >= 2 ? baslar : null;
}

/**
 * Kısımlı belgede ağırlıklar: noktasız tek numara ("22 Needle up/down", "2 Move the feed bar") tablo/şekil etiketidir,
 * aynı sayfada çoğu varsa daha da zayıftır (JUKI işlev listesi 22…95); küçük harfli aday ve emir kipiyle başlayan
 * işlem adımı ("8. Finish the optional input with key 4") başlıktan zayıf sayılır.
 */
function kisimAgirliklari(adaylar: BaslikAdayi[], temel: number[]): number[] {
  const sayfadaTablo = new Map<number, number>();
  for (const a of adaylar) if (!noktaliMi(a)) sayfadaTablo.set(a.satir.sayfa, (sayfadaTablo.get(a.satir.sayfa) ?? 0) + 1);
  return adaylar.map((a, i) => {
    let w = temel[i];
    if (!noktaliMi(a)) w *= (sayfadaTablo.get(a.satir.sayfa) ?? 0) >= TABLO_ESIGI ? 0.06 : 0.3;
    if (kucukHarfli(a)) w *= 0.6;
    if (adimMi(a)) w *= 0.5;
    return w;
  });
}

function bolumle(
  sayfalar: string[],
  ortak: Set<string>,
): { bolumler: Bolum[]; metinsiz: number[]; icindekiler: number[] } {
  const metinsiz: number[] = [];
  const icindekiler: number[] = [];
  const hamlar: HamSatir[] = [];
  const adaylar: BaslikAdayi[] = [];

  sayfalar.forEach((metin, i) => {
    const sayfa = i + 1;
    // NUL ve eşleşmeyen vekil (surrogate) karakterler Postgres'e yazılamaz ya da metni bozar: temizle.
    const temiz = metin
      .replace(/\u0000/g, "")
      .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "");
    const satirlar = temiz.split("\n");
    // Büyük yazılı satır (pdf-oku.ts işareti): numarasız başlık adayı. İşaret metne girmez.
    const buyuk = satirlar.map((l) => l.startsWith(BASLIK_ISARETI));
    const ham = satirlar.map((l) => bosluk(l.replace(ISARET, "")));
    // Aynı sayfada aynen tekrar eden (büyük yazılı olmayan) satır şekil/etiket yazısıdır ("JUKI MACHINE OIL #7" yağ şişesi,
    // iki şekilde), başlık değil. Büyük yazılı tekrar başlık kalır (Avantco s.5: üst üste iki katmanda aynı başlık).
    const satirSay = new Map<string, number>();
    for (const h of ham) if (h) satirSay.set(h, (satirSay.get(h) ?? 0) + 1);
    const tekrarli = (h: string) => (satirSay.get(h) ?? 0) > 1;
    const dolu = ham.filter(Boolean);
    if (dolu.join("").length < 20) {
      metinsiz.push(sayfa);
      return;
    }
    // İçindekiler sayfası atılır; ama içinde içindekiler biçiminde olmayan bir risk satırı varsa içerik sayılır ve korunur.
    if (icindekilerSayfasi(dolu)) {
      const icerikRisk = dolu.some((h) => !NOKTALI.test(h) && !ICINDEKI.test(h) && detectRisk(h));
      if (!icerikRisk) {
        icindekiler.push(sayfa);
        return;
      }
    }
    // İlk/son dolu satırdaki yalın sayfa numarası ("10", "- 10 -", "Page 10") üst/alt bilgidir.
    const doluIdx = ham.flatMap((h, k) => (h ? [k] : []));
    const kenar = new Set([...doluIdx.slice(0, 2), ...doluIdx.slice(-2)]);
    const numara = new RegExp(String.raw`^(?:[-–]\s*)?(?:(?:page|seite|sayfa)\s+)?${sayfa}(?:\s*[-–])?$`, "i");
    ham.forEach((h, k) => {
      if (h === "") return void hamlar.push({ s: "", sayfa });
      if (kenar.has(k) && (numara.test(h) || /^\d{1,3}$/.test(h))) return;
      if (h.length <= 80 && ortak.has(h.replace(/\d+/g, "#"))) return;
      if (NOKTALI.test(h)) return;
      const sayfaBasi = doluIdx.indexOf(k) <= 2;
      const b =
        tekrarli(h) && !buyuk[k]
          ? null
        : (baslikMi(h) ??
          (sayfaBasi && ARKA_BOLUM.test(bosluk(h)) ? { seviye: 2, metin: bosluk(h) } : null) ??
          (buyuk[k] ? yaziBasligi(h) : null));
      // Küçük harfli aday ("12 in.", "50 ft.") başlık seçilmezse metni değişmemeli: özgün satır kalır.
      const satir: HamSatir = { s: b && !/^[\d.]+\s+\p{Ll}/u.test(b.metin) ? b.metin : h, sayfa };
      if (b) {
        const no = /^(\d{1,2}(?:\.\d{1,2}){0,3})\b/.exec(b.metin);
        satir.baslik = {
          metin: b.metin,
          numara: no ? no[1].split(".").map(Number) : undefined,
        };
        if (satir.baslik.numara) adaylar.push({ no: satir.baslik.numara, satir });
      }
      hamlar.push(satir);
    });
  });

  // Eşit uzunlukta zincirlerde başlığa benzeyen (kısa, " - " içermeyen) aday tercih edilir.
  const temelAgirlik = adaylar.map((a) => 1 + (a.satir.s.length <= 40 && !/ [-–] /.test(a.satir.s) ? 0.25 : 0));
  const kisimli = kisimliBelge(adaylar);
  const sayfadaNoktasiz = new Map<number, number>();
  for (const a of adaylar) if (!noktaliMi(a)) sayfadaNoktasiz.set(a.satir.sayfa, (sayfadaNoktasiz.get(a.satir.sayfa) ?? 0) + 1);
  const tabloSatiri = (a: BaslikAdayi) => !noktaliMi(a) && (sayfadaNoktasiz.get(a.satir.sayfa) ?? 0) >= BUYUK_TABLO_ESIGI;
  const uyan = kisimli
    ? sirayaUyanlar(
        adaylar.map((a) => a.no),
        kisimAgirliklari(adaylar, temelAgirlik),
        adaylar.map((a) => kisimli.has(a)),
      )
    : sirayaUyanlar(
        adaylar.map((a) => a.no),
        // Küçük harfli numaralı satır yalnızca kısımlı belgede başlık olur (küçük büyük harf yazı tipi); öbür belgede
        // zincire hiç girmez (madde, ölçü "1.01 bar"), bölümleme eskisi gibi kalır.
        // Noktasız numaralı satır aynı sayfada çoksa parça/şekil tablosudur ("1 Bronze Bushing … 43 Running Capacitor",
        // Avantco): artan numaraları gerçek başlıkları bastırmasın diye zincire girmez.
        temelAgirlik.map((w, i) => (kucukHarfli(adaylar[i]) || tabloSatiri(adaylar[i]) ? -Infinity : w)),
      );
  const reddedilen = new Set(adaylar.filter((_, i) => !uyan.has(i)).map((a) => a.satir));

  const bolumler: Bolum[] = [];
  let simdiki: Bolum = { baslik: "", satirlar: [] };
  for (const x of hamlar) {
    if (x.baslik && !reddedilen.has(x)) {
      bolumler.push(simdiki);
      simdiki = {
        baslik: x.baslik.metin,
        satirlar: [{ s: x.s, sayfa: x.sayfa }],
      };
    } else simdiki.satirlar.push({ s: x.s, sayfa: x.sayfa });
  }
  bolumler.push(simdiki);
  return {
    bolumler: bolumler.filter((b) => b.satirlar.some((x) => x.s !== "")),
    metinsiz,
    icindekiler,
  };
}

/** Çok uzun tek paragrafı cümle sınırından PARCA_UST altı parçalara böler. */
function paragrafBol(p: Paragraf): Paragraf[] {
  if (p.t.length <= PARCA_UST && !p.gecis?.length) return [p];
  const imlec = { ofs: 0 };
  // Önce sayfa sınırından: her sayfanın metni ayrı parçada başlar, kaynak sayfa doğru çıkar (Avantco parça listesi
  // 7. sayfada ama 5. sayfada başlayan paragrafın içindeydi). Kısa kalan sayfa parçası komşusuna katılır.
  return sayfaKesitleri(p).flatMap((t) => paragrafBolMetin({ ...p, t }).map((x) => parcaSayfasi(p, x, imlec)));
}

/** Sayfa sınırında kesilecek en kısa kesit: daha kısası (cümlenin sayfaya taşan ucu) komşusunda kalır. */
const SAYFA_KESIT_ALT = 300;

function sayfaKesitleri(p: Paragraf): string[] {
  // Kesim cümle sonuna kaydırılır: sayfaya taşan cümle bölünmez (ikiye bölünen uyarı cümlesi uyarı olarak tanınmaz).
  // Yeni sayfada yakında cümle sonu yoksa sözcük sınırında kesilir (tireyle birleşen sözcük bölünmez).
  // Sayfanın sonunda tek başına kalan uyarı etiketi ("WARNING", "DANGER") arkasındaki cümleyle (yeni sayfa) gider:
  // etiketinden ayrılan uyarı cümlesi uyarı olarak tanınmaz (EMAX "WARNING WARNING | Use only genuine … Oil").
  const etiketSonu = new RegExp(String.raw`(?:(?<![\p{L}])(?:${SINYAL_SOZ})[\s!:]*)+$`, "iu");
  const etiketiAl = (o: number) => {
    const m = etiketSonu.exec(p.t.slice(0, o));
    // Yalnızca büyük harfle başlayan etiket ("WARNING", "Caution"); cümle içindeki "not" ya da "note" değil.
    const etiket = m && m[0].trim().split(/[\s!:]+/).every((w) => /^\p{Lu}/u.test(w));
    return m && etiket && m.index > 0 ? m.index : o;
  };
  const kes = (p.gecis ?? [])
    .map((g) => etiketiAl(kesimYeri(g)))
    .filter((o) => o > 0 && o < p.t.length);
  function kesimYeri(g: { ofs: number }): number {
    {
      // Okunamayan glif (U+FFFD) bu aşamada henüz onarılmadı; çoğu zaman noktadır (glif-onar.ts).
      // Yalnızca yeni sayfa küçük harfle başlıyorsa cümle sayfaya taşmıştır; büyük harf, rakam ya da önceki sayfa noktalama
      // ile bitiyorsa kesim sayfa başında kalır (içindekiler "… 8 Index" + "General Safety Warnings …").
      if (/[.!?:\uFFFD]\s*$/.test(p.t.slice(0, g.ofs)) || !/^\p{Ll}/u.test(p.t.slice(g.ofs))) return g.ofs;
      const cumle = /(?<![\d\s])[.!?\uFFFD](?=\s)/g; // "1." madde numarası cümle sonu değil
      cumle.lastIndex = g.ofs;
      const m = cumle.exec(p.t);
      if (m && m.index - g.ofs <= SAYFA_KESIT_ALT) return m.index + 1;
      let o = g.ofs;
      while (o > 0 && o < p.t.length && /\S/.test(p.t[o - 1]) && /\S/.test(p.t[o])) o++;
      return o;
    }
  }
  const aralik: [number, number][] = [];
  let bas = 0;
  for (const o of [...kes, p.t.length]) {
    if (o <= bas) continue;
    // Kısa sayfa parçası (sayfaya taşan cümle ucu, şekil etiketi) önceki kesite katılır; ilk kesit kalır.
    if (aralik.length && p.t.slice(bas, o).trim().length < SAYFA_KESIT_ALT) aralik[aralik.length - 1][1] = o;
    else aralik.push([bas, o]);
    bas = o;
  }
  return aralik.map(([a, b]) => p.t.slice(a, b).trim()).filter(Boolean);
}

/** Bölünen parçanın sayfası: metindeki yerine düşen sayfa geçişlerinden (yoksa paragrafın sayfaları). */
function parcaSayfasi(p: Paragraf, t: string, imlec: { ofs: number }): Paragraf {
  const at = p.t.indexOf(t, imlec.ofs);
  if (at < 0 || !p.gecis?.length) return { t, bas: p.bas, bit: p.bit };
  imlec.ofs = at + t.length;
  const sayfaAt = (o: number) => p.gecis!.reduce((s, g) => (g.ofs <= o ? g.sayfa : s), p.bas);
  return { t, bas: sayfaAt(at), bit: sayfaAt(at + t.length - 1) };
}

function paragrafBolMetin(p: Paragraf): string[] {
  const cumleler = p.t.split(/(?<=[.!?])\s+/);
  const sonuc: string[] = [];
  let t = "";
  for (const c of cumleler) {
    if (t && t.length + c.length + 1 > PARCA_UST) {
      sonuc.push(t);
      t = "";
    }
    // Cümlenin kendisi sınırı aşıyorsa (noktasız uzun metin) sözcük sınırından kes.
    let kalan = c;
    while (kalan.length > PARCA_UST) {
      const kes = kalan.lastIndexOf(" ", PARCA_UST);
      const n = kes > PARCA_UST / 2 ? kes : PARCA_UST;
      if (t) {
        sonuc.push(t);
        t = "";
      }
      sonuc.push(kalan.slice(0, n).trim());
      kalan = kalan.slice(n).trim();
    }
    t = t ? `${t} ${kalan}` : kalan;
  }
  if (t) sonuc.push(t);
  return sonuc;
}

interface Parca {
  baslik: string;
  metin: string;
  bas: number;
  bit: number;
  /** Aynı bölümün parçalarını birlikte işaretlemek için. */
  bolum: number;
  /** Parçanın paragrafları (hata kodunun gerçek sayfası için). */
  paragraflar: Paragraf[];
}

/** Bölümleri parçalara dönüştürür: PARCA_ESIK dolunca yeni parça; kısa bölüm bir önceki parçaya katılır. */
function parcalar(bolumler: Bolum[], dil: string): Parca[] {
  const sonuc: Parca[] = [];
  bolumler.forEach((b, bi) => {
    const paragraflar = paragrafla(b.satirlar).flatMap(paragrafBol);
    if (paragraflar.length === 0 || paragraflar.every((p) => p.t.length < 4)) return;
    const baslik = b.baslik || ONSOZ[dil] || ONSOZ.en;
    const toplam = paragraflar.reduce((n, p) => n + p.t.length + 1, 0);
    const onceki = sonuc[sonuc.length - 1];
    const riskli = detectRisk(`${baslik} ${paragraflar.map((p) => p.t).join(" ")}`);
    if (toplam < PARCA_ALT && !riskli && onceki && onceki.metin.length + toplam <= PARCA_ESIK) {
      onceki.metin += "\n" + paragraflar.map((p) => p.t).join("\n");
      onceki.paragraflar.push(...paragraflar);
      onceki.bit = Math.max(onceki.bit, paragraflar[paragraflar.length - 1].bit);
      return;
    }
    let grup: Paragraf[] = [];
    let uzunluk = 0;
    const bolumParcalari: Parca[] = [];
    const kapat = () => {
      if (!grup.length) return;
      bolumParcalari.push({
        baslik,
        metin: grup.map((p) => p.t).join("\n"),
        bas: Math.min(...grup.map((p) => p.bas)),
        bit: Math.max(...grup.map((p) => p.bit)),
        bolum: bi,
        paragraflar: grup,
      });
      grup = [];
      uzunluk = 0;
    };
    for (const p of paragraflar) {
      // Yeni sayfada başlayan uzun paragraf yeni kaynak parçası açar: parçanın sayfası metninin sayfasıyla uyuşur.
      const yeniSayfa = grup.length > 0 && p.bas > grup[grup.length - 1].bit && uzunluk >= SAYFA_KESIT_ALT && p.t.length >= SAYFA_KESIT_ALT;
      if (grup.length && (uzunluk + p.t.length > PARCA_ESIK || yeniSayfa)) kapat();
      grup.push(p);
      uzunluk += p.t.length + 1;
    }
    kapat();
    if (bolumParcalari.length > 1) {
      bolumParcalari.forEach((c, i) => {
        if (i > 0) c.baslik = `${baslik} (${PART[dil] ?? PART.en} ${i + 1})`;
      });
    }
    sonuc.push(...bolumParcalari);
  });
  return sonuc;
}

// Hata kodu kalıpları. Harf+rakam kodları (E-12, F034) yalnızca hata bağlamı olan metinde sayılır; sözcük önekli
// kodlar (Error 12, Fehler 5) ve #12345 biçimi (Prusa) her yerde.
const HATA_BAGLAMI =
  /\b(error|errors|fault|alarm|warning|err|hata|ar[ıi]za|fehler|st[öo]rung|alarm|code|kod)\b|\buyar[ıi](?!\p{L})/iu;
const SOZCUKLU =
  /\b(?:Error|ERROR|Err|ERR|Fault|FAULT|Alarm|ALARM|Hata|HATA|Fehler|FEHLER|Störung)[ -]?(?:No\.?\s*|Code\s*|Kodu\s*)?[A-Z]?-?\d{1,5}\b/g;
/** "E 02 :" da koddur; boşluklu biçim yalnız ardında ayraç varsa ("A 10 mm" değil). */
const HARFLI = /\b(?:[EFA]-?\d{2,4}\b|[EFA] \d{2,4}(?=\s*[:=–—-]))/g;
const DIYEZ = /(?<![\w&])#\d{5}\b/g;

interface Aday {
  kod: string;
  anlam: string;
  sayfa: number;
}

function hataKodlari(p: Parca[]): PaketHataKodu[] {
  const gorulen = new Map<string, Aday>();
  for (const c of p) {
    const baglam = HATA_BAGLAMI.test(`${c.baslik} ${c.metin}`);
    for (const par of c.paragraflar) {
      // Paragraf = tablo satırı ya da cümle grubu; anlam bu paragrafın koddan sonraki kısmıdır.
      const satir = par.t;
      const kodlar = new Set<string>();
      const sozcuklu = [...satir.matchAll(SOZCUKLU)];
      for (const m of sozcuklu) kodlar.add(m[0].replace(/\s+/g, " ").trim());
      for (const m of satir.matchAll(DIYEZ)) kodlar.add(m[0]);
      if (baglam) {
        for (const m of satir.matchAll(HARFLI)) {
          const k = m.index ?? 0;
          // "Error E-12" içindeki E-12 ayrı kod sayılmaz.
          if (!sozcuklu.some((z) => k >= (z.index ?? 0) && k < (z.index ?? 0) + z[0].length)) kodlar.add(m[0]);
        }
      }
      for (const kod of kodlar) {
        if (gorulen.has(kod)) continue;
        // Anlam: koddan sonraki söz, yoksa paragrafın kendisi (en çok 200 karakter).
        const i = satir.indexOf(kod);
        const sonra = satir
          .slice(i + kod.length)
          .replace(/^[\s:–\-—=.)]+/, "")
          .trim();
        const anlam = (sonra.length >= 4 ? sonra : satir).slice(0, 200);
        gorulen.set(kod, { kod, anlam, sayfa: par.bas });
      }
    }
  }
  return [...gorulen.values()].map((a) => ({
    kod: a.kod,
    anlam: a.anlam,
    sayfa: a.sayfa,
  }));
}

/** Sayfa metinlerinden paket üretir ve denetle() ile doğrular. Hiçbir yerde kılavuzda olmayan bilgi eklenmez. */
/** Bazı PDF'lerde yazı tipinin karakter eşlemesi bozuk: bir harf (JUKI'de her "i") denetim karakteri olarak gelir
 * ("w\u0018nd\u0018ng"). Sözcük içinde sık geçen denetim karakteri için her harfi dener; en çok yaygın sözcüğü
 * (the, is, und, ve…) ortaya çıkaran harfi, ikinciden açıkça iyiyse yerine koyar. Emin olunamazsa dokunmaz. */
const YAYGIN = new Set(
  "the is it in this with of and to be if will not on for that are as when machine before while into which can do how what with when there them their than then also each other into only after under between him his her its use used using unit check sie die der das und ist nicht mit ein eine wird bei auf sich bir ve ile için bu makine".split(
    " ",
  ),
);
function bozukGlifOnar(sayfalar: string[]): string[] {
  const hepsi = sayfalar.join("\n");
  const sayac = new Map<string, number>();
  for (const m of hepsi.matchAll(
    /(?<=\p{L})[\u0001-\u0008\u000B\u000C\u000E-\u001F]|[\u0001-\u0008\u000B\u000C\u000E-\u001F](?=\p{L})/gu,
  ))
    sayac.set(m[0], (sayac.get(m[0]) ?? 0) + 1);
  let sonuc = sayfalar;
  for (const [ch, n] of sayac) {
    if (n < 20) continue;
    // Yalnızca bozuk karakteri içeren sözcükler sayılır (zaten doğru "the" her harfe puan vermesin).
    const sozcukler = hepsi
      .toLowerCase()
      .split(/[^\p{L}-]+/u)
      .filter((w) => w.includes(ch));
    const puanlar = [..."abcdefghijklmnopqrstuvwxyz"].map((h) => ({
      h,
      p: sozcukler.filter((w) => YAYGIN.has(w.split(ch).join(h))).length,
    }));
    puanlar.sort((a, b) => b.p - a.p);
    if (puanlar[0].p >= 10 && puanlar[0].p > 2 * puanlar[1].p)
      sonuc = sonuc.map((t) => rakamBagliOnar(t, ch).split(ch).join(puanlar[0].h));
  }
  return sonuc;
}

/**
 * Bozuk yazı tipi harfle birlikte "1" rakamını da aynı karaktere eşler (JUKI: "3.15 A" → "3.\u00185 A", "E811" →
 * "E8\u0018\u0018", adım "1)" → "\u0018)"). Rakama bitişik (ya da ondalık noktasıyla bitişik) karakter ve satır/boşluk
 * başındaki "x) " adım numarası "1" olur; kalanı harf onarımına bırakılır. Zincir ("\u0018\u00182") için tekrarlanır.
 * Canlı ölçüm 2026-12-11: "3.i5 A", "i50" yüzünden model doğru değeri yazınca sayı denetimi cevabı reddediyordu.
 */
export function rakamBagliOnar(t: string, ch: string): string {
  const e = ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const komsu = new RegExp(`(?<=\\d[.,]?)${e}|${e}(?=[.,]?\\d)`, "g");
  let onceki = "";
  while (onceki !== t) {
    onceki = t;
    t = t.replace(komsu, "1");
  }
  // Rakama bitişik olmayan ama yalnızca sayı alan bağlamlar (bağımsız sınav 2026-12-17, JUKI: iğne "DB x 1" → "DB x i",
  // "#20 bis #11" → "#ii", "Oil Nr. 1" → "Nr. i", dipnot "*1" → "*i"; asistan iğne sistemini "DB x i" diye yazıyordu):
  // iğne sistemi kodu (iki büyük harf + " x "), "#" sonrası, "No./Nr." sonrası tek karakter, dipnot yıldızı.
  const baglam = [
    `(?<=\\b[A-Z]{2} x )${e}(?=[\\s(,.]|$)`,
    `(?<=#)${e}`,
    `(?<=\\b(?:No|Nr)\\. ?)${e}(?=[\\s,.;:)]|$)`,
    `(?<=\\*)${e}(?=[\\s:,.)]|$)`,
    // Kesir payı ("400 W (1/2 PS)" → "(i/2 PS)").
    `(?<=[\\s(])${e}(?=\\/\\d)`,
  ].join("|");
  t = t.replace(new RegExp(baglam, "gm"), "1");
  onceki = "";
  while (onceki !== t) {
    onceki = t;
    t = t.replace(komsu, "1");
  }
  return t.replace(new RegExp(`(^|\\s)${e}(?=\\)\\s)`, "gm"), (_m, bas: string) => `${bas}1`);
}

/**
 * İki sütunlu sayfada sütun geçişinde bölünen cümle: bölüm "… other non-through cuts, the Blade Guard and Anti-" ile bitiyor, devamı
 * ("Kickback Pawls MUST be removed …") başlığın hemen ardında duruyor (RIDGID s.8). Baştaki parça tek başına koşulsuz ve ters
 * anlamlı bir uyarı gibi okunuyordu (sınav v0.1.102). İlk cümle sona taşınır. Yalnız birleşen sözcük ("Anti-Kickback") kılavuzun
 * başka yerinde aynen geçiyorsa: tahmin yok. Metin eklenmez, silinmez; yalnız sıra düzelir.
 */
export function sutunGecisiOnar(baslik: string, metin: string, kilavuz: string): string {
  const son = /(\p{L}+-)\s*$/u.exec(metin);
  if (!son) return metin;
  const ad = baslik.replace(/\s*\((?:part|teil|bölüm|bolum) \d+\)\s*$/i, "").trim();
  const govdeBasi = ad && metin.startsWith(ad) ? ad.length : 0;
  const ilk = /^\s*([^.!?\n|]+[.!?])(?=\s)/u.exec(metin.slice(govdeBasi));
  if (!ilk || govdeBasi + ilk[0].length >= son.index) return metin;
  const sozcuk = /^\p{L}+/u.exec(ilk[1])?.[0];
  if (!sozcuk || !kilavuz.includes(`${son[1]}${sozcuk}`)) return metin;
  return `${metin.slice(0, govdeBasi)}${metin.slice(govdeBasi + ilk[0].length)}`.trimEnd() + ilk[1];
}

export function paketUret(g: IsleGirdisi): IsleSonucu {
  const ozet = {
    sayfa: g.sayfalar.length,
    parca: 0,
    riskli: 0,
    hataKodu: 0,
    metinsizSayfa: 0,
  };
  const hataSonuc = (hata: string): IsleSonucu => ({
    paket: null,
    hata,
    hatalar: [],
    uyarilar: [],
    ozet,
  });
  if (g.sayfalar.length === 0) return hataSonuc("PDF'te sayfa bulunamadı.");

  const toplamKarakter = g.sayfalar.reduce((n, s) => n + s.replace(/\s+/g, "").length, 0);
  if (toplamKarakter / g.sayfalar.length < TARANMIS_ORTALAMA) {
    return hataSonuc(
      "PDF taranmış görünüyor (seçilebilir metin yok). 3. adımda PDF'i yeniden seçip “Metni tanı” düğmesine basın ya da Claude Code'da /kilavuz-isle ile işleyin.",
    );
  }

  g = { ...g, sayfalar: bozukGlifOnar(turkceHarfOnar(g.sayfalar)) };
  const ortak = ortakSatirlar(g.sayfalar);
  const { bolumler, metinsiz, icindekiler } = bolumle(g.sayfalar, ortak);
  ozet.metinsizSayfa = metinsiz.length;
  const dil = g.kilavuz.dil;
  const parcaListesi = parcalar(bolumler, dil);
  if (parcaListesi.length === 0) return hataSonuc("PDF'ten bölüm çıkarılamadı.");

  // 10 karakterden kısa parça (tek sözcük, sayfa numarası artığı) doğrulayıcıdan geçmez ve bilgi taşımaz: önceki parçaya katılır.
  const birlesik: typeof parcaListesi = [];
  for (const c of parcaListesi) {
    const onceki = birlesik.at(-1);
    if (c.metin.trim().length < 10 && onceki) {
      onceki.metin = `${onceki.metin} ${c.metin.trim()}`.trim();
      onceki.bit = Math.max(onceki.bit, c.bit);
    } else if (c.metin.trim().length >= 10) birlesik.push({ ...c });
  }
  const tumMetin = birlesik.map((c) => c.metin).join("\n");
  for (const c of birlesik) c.metin = sutunGecisiOnar(c.baslik, c.metin, tumMetin);
  // Aynı bölümün bir parçası riskliyse hepsi riskli (uyarı bölünen metinde kaybolmasın). Bölüm, doğrulayıcıyla aynı biçimde
  // başlıktan tanınır: aynı başlık kılavuzda birden çok yerde geçerse (ör. "MAKING CUTS") hepsi birlikte riskli sayılır (temkinli).
  const bolumAdi = (b: string) =>
    b
      .replace(/\s*\((part|teil|bölüm|bolum)\s*\d+\)\s*$/i, "")
      .trim()
      .toLowerCase();
  const riskliBolum = new Set<string>();
  for (const c of birlesik) if (detectRisk(`${c.baslik} ${c.metin}`)) riskliBolum.add(bolumAdi(c.baslik));

  const parcaDizisi: PaketParca[] = birlesik.map((c) => ({
    baslik: c.baslik,
    sayfaBaslangic: c.bas,
    sayfaBitis: Math.max(c.bas, c.bit),
    metin: c.metin,
    parcaEtiketi: null,
    risk: riskliBolum.has(bolumAdi(c.baslik)),
  }));
  const kodlar = hataKodlari(birlesik);

  const paket: Paket = {
    surum: PAKET_SURUMU,
    firma: g.firma,
    urun: g.urun,
    kilavuz: g.kilavuz,
    parcalar: parcaDizisi,
    hataKodlari: kodlar,
  };
  const den = denetle(paket);
  ozet.parca = parcaDizisi.length;
  ozet.riskli = parcaDizisi.filter((c) => c.risk).length;
  ozet.hataKodu = kodlar.length;
  if (!den.paket)
    return {
      paket: null,
      hata: "Otomatik paket denetimden geçmedi.",
      hatalar: den.hatalar,
      uyarilar: den.uyarilar,
      ozet,
    };

  const uyarilar = [
    "Bu paket PDF'ten otomatik işlendi: bölümler başlık yapısından çıkarıldı; çeviri ve 3D parça etiketi yok. Bölüm sınırlarını ve risk işaretlerini kontrol edin.",
    ...den.uyarilar,
  ];
  if (g.taranmis?.length) {
    const s = g.taranmis;
    uyarilar.push(
      `${s.length} sayfanın metni taranmış görüntüden tanındı (sayfa ${s.slice(0, 8).join(", ")}${s.length > 8 ? " …" : ""}). Üretici sayıları, birimleri, hata kodlarını ve uyarıları asıl kılavuzla karşılaştırsın.`,
    );
  }
  if (kodlar.length > 0) {
    uyarilar.push(
      `${kodlar.length} hata kodu metinden otomatik çıkarıldı (anlam satırın kendisidir, neden/çözüm yok). Kodları ve anlamlarını üreticiyle doğrulayın.`,
    );
  }
  if (icindekiler.length > 0) {
    uyarilar.push(
      `${icindekiler.length} sayfa içindekiler olarak atıldı (sayfa ${icindekiler.slice(0, 8).join(", ")}${icindekiler.length > 8 ? " …" : ""}). Yanlış sayfa atıldıysa PDF'i /kilavuz-isle ile işleyin.`,
    );
  }
  if (metinsiz.length > 0) {
    const liste = metinsiz.length > 8 ? `${metinsiz.slice(0, 8).join(", ")} …` : metinsiz.join(", ");
    uyarilar.push(
      `${metinsiz.length} sayfada seçilebilir metin yok (görsel/şema/taranmış): sayfa ${liste}. Bu sayfaların içeriği asistana girmedi.`,
    );
  }
  return { paket: den.paket, hatalar: [], uyarilar, ozet };
}

export const _test = {
  bolumle,
  parcalar,
  ortakSatirlar,
  hataKodlari,
  paragrafla,
};
