// Sahip: A. Arama için metin sadeleştirme: Türkçe/Almanca harfleri ASCII'ye indirir.

/** Küçük harf + aksan/Türkçe harf sadeleştirme: "Basınç ŞİŞE Größe" -> "basinc sise grosse". */
export function normalize(input: string): string {
  return input
    .replace(/[​-‏⁠﻿­]/g, "") // sıfır genişlikli/gizli karakterler eşleşmeyi bozmasın
    .replace(/İ/g, "i")
    .toLowerCase()
    .replace(/ı/g, "i")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

/**
 * Sadeleştirilmemiş metne uygulanan `/i` kalıbını Türkçe büyük harfe açar: JavaScript "İ" ile "i"yi, "I" ile "ı"yı aynı harf
 * saymaz, "KAPAĞA DÖKMEYİN" yasağı ve "ELİM SIKIŞTI" bildirimi görülmüyordu. Kalıptaki her i/ı büyük karşılığını da tanır
 * (/i yüzünden ı kalıbı i'yi de tutar: yalnızca genişletir).
 */
export function trHarf(re: RegExp): RegExp {
  let sinif = false;
  const kaynak = re.source.replace(/\\[pPu]\{[^}]*\}|\\u[\da-fA-F]{4}|\\.|[[\]iı]/g, (x) => {
    if (x === "[" || x === "]") sinif = x === "[";
    if (x !== "i" && x !== "ı") return x;
    const ikili = x === "i" ? "iİ" : "ıI";
    return sinif ? ikili : `[${ikili}]`;
  });
  return new RegExp(kaynak, re.flags);
}

// Ayırt edici olmayan sözcükler (tr/en/de) ve her kılavuzda geçen genel sözcükler.
const STOP = new Set(
  (
    "ne nasil nedir mi mu miyim muyum bir ve ile icin bu su o da de ben benim biz olur olacak yapilir yapilmali " +
    "demek kac hangi var yok lutfen " +
    "makine makinem makinenin urun cihaz " +
    "the a an is are how what do does i can to of in on and or for my it this that mean please " +
    "machine product device long good best recommend tell about there which when where why who should would could get make " +
    "der die das ein eine und ist wie was ich kann zu bei mit von fur maschine produkt gerat"
  ).split(" "),
);

/** Anlamlı, sadeleştirilmiş sözcükler (tekrarsız). "e-12" gibi kodlar tek parça kalır. */
export function tokenize(input: string): string[] {
  const out = new Set<string>();
  for (const raw of normalize(input).split(/[^a-z0-9-]+/)) {
    const t = raw.replace(/^-+|-+$/g, "");
    if (t.length >= 2 && !STOP.has(t)) out.add(t);
  }
  return [...out];
}

/** tokenize ile aynı sözcükler, ama her birinin kaç kez geçtiği ve toplam anlamlı sözcük sayısı (sıralama için). */
export function tokenizeSay(input: string): { sayac: Map<string, number>; uzunluk: number } {
  const sayac = new Map<string, number>();
  let uzunluk = 0;
  for (const raw of normalize(input).split(/[^a-z0-9-]+/)) {
    const t = raw.replace(/^-+|-+$/g, "");
    if (t.length < 2 || STOP.has(t)) continue;
    sayac.set(t, (sayac.get(t) ?? 0) + 1);
    uzunluk++;
  }
  return { sayac, uzunluk };
}

/**
 * Ek almış sözcükleri eşlemek için kaba kök: önce İngilizce -ed/-ing eki atılır ("jammed" ~ "jam", "locking" ~ "lock"),
 * sonra ilk 5 harf ("sensoru" ~ "sensorune").
 */
export function stem(token: string): string {
  let t = token;
  // Kılavuz "max." kısaltmasını kullanır ("Max. number of rotation setting", "max. speed of stitch"); soru ve LLM anahtar
  // sözcükleri "maximum" der: aynı kök sayılır (canlı t2a, JUKI azami hız: doğru bölüm aday listesine hiç girmiyordu).
  if (t === "max") return "maxim";
  if (t === "maks") return "maksi";
  if (t.length > 5 && /^[a-z]+(?:ed|ing)$/.test(t)) {
    t = t.replace(/(?:ed|ing)$/, "");
    if (t.length > 2 && t.at(-1) === t.at(-2) && !"aeiouls".includes(t.at(-1) as string)) t = t.slice(0, -1);
  }
  return t.length > 5 ? t.slice(0, 5) : t;
}

/** E-posta: yerel kısım ve alan adı Unicode harf taşıyabilir ("müller@firma.de", "ayşe.yılmaz@firma.com.tr", "info@müller.de"). */
const EPOSTA = /[\p{L}\p{N}_.%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;
/**
 * Telefon benzeri dizi: boşluk, tire, parantez ve eğik çizgiyle ayrılmış en az 7 rakam ("0151/12345678",
 * "(0151) 1234 5678", "+90 532 123 45 67"). Rakam sınırı kesirleri ve kısa aralıkları dışarıda bırakır ("3/8 - 1/2 Zoll",
 * "230/400 V", "8-10 bar"). Nokta burada ayraç değildir: ondalık listesi ("0.5 1.0 1.5 2.0 mm") ve noktalı parça numarası
 * ("4.123.456") soru olarak LLM'e gitmeli (dördüncü güvenlik incelemesi, 2026-12-15). Noktalı telefon: NOKTALI_TELEFON.
 */
const TELEFON = /(?<![\w./])(?:\+\s?)?\(?\d[\d\s()/-]{7,}\d(?!\w)/g;

/**
 * Noktayla yazılmış telefon, yalnızca telefona özgü biçimde: 0 ile başlayan ulusal numara (Fransa 06.12.34.56.78, Türkiye
 * 0532.123.45.67, Almanya 0151.12345678) ya da + ülke kodu. Sürüm, tarih, ölçü, IP ve parça numarası 0'lı alan koduyla
 * başlamaz ya da bu gruplara uymaz. Alan kodsuz noktalı numara (612.345.678) parça numarasından ayırt edilemez, maskelenmez.
 */
const NOKTALI_TELEFON =
  /(?<![\w./])(?:0[1-9](?:\.\d{2}){4}|\(?0\d{2,4}\)?[. ]\s?(?:\d{3}\.\d{2}\.\d{2}|\d{3}\.\d{4}|\d{4}\.\d{3,4})|0\d{1,4}\.\d{6,8}|(?:\+|00)\s?[1-9]\d{0,2}(?=[\d\s().-]*\.)(?:[\s().-]{1,3}\d{1,8}){2,6})(?![\w]|\.\d)/g;

/** Arap ve Fars rakamları 0-9 olur; uzunluk değişmez, konumlar özgün metinle aynı kalır. */
const latinRakam = (s: string) => s.replace(/[٠-٩۰-۹]/g, (r) => String(r.charCodeAt(0) & 15));

/** Latin rakamlı kopyada bulunan telefonları özgün metinde maskeler; kalan metin (rakamları dahil) değişmez. */
function telefonMaskele(metin: string, kalip: RegExp): string {
  let cikti = "";
  let son = 0;
  for (const m of latinRakam(metin).matchAll(kalip)) {
    if (m[0].replace(/\D/g, "").length < 7) continue;
    cikti += `${metin.slice(son, m.index)}[telefon]`;
    son = m.index + m[0].length;
  }
  return cikti + metin.slice(son);
}

/**
 * Soru sağlayıcıya giderken e-posta ve telefon benzeri diziler maskelenir (son kullanıcıdan kişisel veri taşımayız). A'nın
 * denetimi 2026-12-15: Almanca "0151/12345678" biçimi ve ümlaut/Türkçe harfli e-posta maskelenmiyordu.
 */
export function maskPersonal(text: string): string {
  return telefonMaskele(telefonMaskele(text.replace(EPOSTA, "[e-posta]"), NOKTALI_TELEFON), TELEFON);
}
