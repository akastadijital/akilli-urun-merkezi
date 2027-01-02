// Çeviride anlamın tersine dönmesini kodla yakalar: yön (sağ/sol, aç/kapat, sık/gevşet, yukarı/aşağı), sıra (önce/sonra), yasak,
// yetkili kişi şartı ve ondalık ayırıcı. Kural dar tutulur: kaynakta karşıtlardan yalnız BİRİ, çeviride yalnız ÖBÜRÜ varsa
// kusurdur; ikisi birden geçen ya da sözcüğü tanınmayan cümlede karar ikinci LLM denetimine kalır. Yanlış alarmın sonucu
// yalnızca bir düzeltme turu ya da insan kontrolüdür; kaçağın sonucu yanlış yöne çevrilen vanadır.
import { KAYNAK_YASAK, OLUMSUZ } from "./diller";
import { trHarf } from "./text";
import type { Locale } from "@/lib/types";

const s = (govde: string) => trHarf(new RegExp(`(?<!\\p{L})(?:${govde})`, "iu"));
type Yon = Record<string, RegExp>;
/** [ad, bir yön, karşıt yön]; dil başına kalıp. Tanınmayan dil ya da sözcük denetlenmez. */
const KARSIT: [string, Yon, Yon][] = [
  [
    "clockwise / counterclockwise",
    { tr: s("saat yönünde|saat ibresi yönünde"), en: s("clockwise"), de: s("im uhrzeigersinn|rechtsherum"), fr: s("dans le sens (?:horaire|des aiguilles)"), it: s("in senso orario"), es: s("en (?:el )?sentido (?:horario|de las agujas)") },
    { tr: s("saat (?:ibresi(?:nin)? )?yönünün (?:ters|aksi)|saat(?:in)? (?:ters|aksi) yön"), en: s("counter-?\\s?clockwise|anti-?\\s?clockwise"), de: s("(?:gegen|entgegen) den uhrzeigersinn|entgegen dem uhrzeigersinn|linksherum"), fr: s("antihoraire|dans le sens (?:antihoraire|inverse)"), it: s("in senso antiorario|antiorario"), es: s("(?:en )?sentido (?:antihorario|contrario)|antihorario") },
  ],
  [
    "left / right",
    { tr: s("sol(?:a|da|dan|daki|un|u)?(?!\\p{L})"), en: s("left(?!\\p{L}| (?:over|in place|on|off|running|open|unattended|to (?:cool|dry)))"), de: s("links|linke[nrsm]?(?!\\p{L})"), fr: s("gauche"), it: s("sinistr\\p{L}"), es: s("izquierd\\p{L}"), ar: /يسار/ },
    { tr: s("sağ(?:a|da|dan|daki|ın|ı)?(?!\\p{L})"), en: s("right(?:hand|-hand| hand)?(?!\\p{L}| (?:now|angle|away|after|before|size|amount|time|tool|position))"), de: s("rechts|rechte[nrsm]?(?!\\p{L})"), fr: s("droite?(?!\\p{L})"), it: s("destr\\p{L}(?!\\p{L})"), es: s("derech\\p{L}"), ar: /يمين/ },
  ],
  [
    "open, switch on / close, switch off",
    {
      tr: s("aç(?:ın|ma|ar|t[ıi]|an|ık(?!la)|ıl|ıp|ınca|abil)"),
      en: trHarf(/(?<!\p{L})(?:open(?:s|ed|ing)?(?!\p{L})|(?:turn|switch|power)(?:s|ed|ing)? (?:(?:the|your|it) )?(?:\p{L}+ ){0,2}on(?!\p{L}))/iu),
      de: s("öffn|offen(?!sicht)|geöffnet|einschalt|eingeschaltet|schalten[^.;]{0,40} ein(?![\\p{L}]| \\p{L})"),
      fr: s("ouvr|ouvert|allum"), it: s("apr(?:ire|a|i)(?!\\p{L}*ile)|apert|accend"), es: s("abr(?:a|ir|e)(?!\\p{L}*zad)|abiert|encend|encienda"),
    },
    {
      tr: s("kapat|kapal[ıi]|kapan"),
      en: trHarf(/(?<!\p{L})(?:clos(?:ed|ing)(?!\p{L})|close(?! (?:to|by|attention))(?!\p{L})|shut(?!\p{L})|(?:turn|switch|power|shut)(?:s|ed|ing)? (?:(?:the|your|it) )?(?:\p{L}+ ){0,2}off(?!\p{L}))/iu),
      de: s("schließ(?!lich)|geschlossen|ausschalt|ausgeschaltet|abschalt|abgeschaltet|schalten[^.;]{0,40} (?:aus|ab)(?![\\p{L}]| \\p{L})"),
      fr: s("ferm(?:e|é|er|ez)|éteign|éteint"), it: s("chiud|chius|spegn|spent"), es: s("cierr|cerrar|cerrad|apag"),
    },
  ],
  [
    "tighten / loosen",
    { tr: s("sık(?!ış|ıntı|ça|lık|ı ?c)"), en: s("tighten|tight(?!\\p{L})"), de: s("(?:an|fest)(?:zu)?zieh|festgezogen|angezogen"), fr: s("serr(?:e|é|er|ez)(?!\\p{L}*ure)"), it: s("serr(?:are|i|a)(?!\\p{L}*tura)|string"), es: s("apriet|apret") },
    { tr: s("gevşe"), en: s("loosen|loose(?!\\p{L})|slacken|unscrew"), de: s("lös(?:en|e|t)(?!\\p{L})|gelöst|lockern|locker"), fr: s("desserr|dévis"), it: s("allent|svit"), es: s("afloj|suelt") },
  ],
  [
    "raise, upper / lower",
    { tr: s("yükselt|yukarı|üst(?!ün)"), en: s("rais(?:e|ed|ing)|lift|upper|upwards?|move[^.;]{0,20} up(?!\\p{L})"), de: s("anheb|angehoben|hochfahr|ober(?:e|er|es|en|em)(?!\\p{L})|nach oben"), fr: s("relev|soulev|supérieur|vers le haut"), it: s("sollev|superior|verso l.alto"), es: s("levant|superior|hacia arriba") },
    { tr: s("indir|alçalt|aşağı(?!da)|alt (?:\\p{L}+)"), en: s("lower(?!\\p{L}*case)|bottom|downwards?|move[^.;]{0,20} down(?!\\p{L})"), de: s("absenk|abgesenkt|herunterfahr|unter(?:e|er|es|en|em)(?!\\p{L})|nach unten"), fr: s("abaiss|inférieur|vers le bas"), it: s("abbass|inferior|verso il basso"), es: s("baj(?:e|ar)|inferior|hacia abajo") },
  ],
  [
    "increase / decrease",
    { tr: s("art[ıi]r|arttır|çoğalt"), en: s("increas"), de: s("erhöh"), fr: s("augment"), it: s("aument"), es: s("aument") },
    { tr: s("azalt|düşür"), en: s("decreas|reduc"), de: s("verringer|reduzier|vermind"), fr: s("rédui|dimin"), it: s("riduc|diminu"), es: s("reduc|disminu") },
  ],
];
/** "kaldırın" Türkçede hem "yükselt" hem "sök" demektir: tek başına yön sayılmaz, yalnız "indirin" çevirisine karşı bakılır. */
const KALDIR = trHarf(/(?<!\p{L})kald[ıi]r/iu);

const ONCE: Yon = {
  tr: trHarf(/(?<!\p{L})(?:önce|evvel|öncelikle|ilk olarak)(?!\p{L})|\p{L}m[ae]d[ae]n(?!\p{L})|-?[ae] kadar(?!\p{L})/iu),
  en: s("before|prior to|first(?!\\p{L}| (?:layer|time|use|aid))|until"),
  de: s("bevor|vor(?= (?:dem|der|den|jeder|allen|beginn|arbeit))|zuerst|zunächst|erst(?!\\p{L})|bis(?!\\p{L}| zu)"),
  fr: s("avant|d.abord|jusqu"), it: s("prima|finché|fino a"), es: s("antes|primero|hasta"), ar: /قبل|أولا|حتى/,
};
const SONRA: Yon = {
  tr: trHarf(/(?<!\p{L})(?:sonra|ardından|akabinde)(?!\p{L})/iu),
  en: s("after(?!\\p{L})|afterwards|then(?!\\p{L})|once(?! (?:a|per|every|daily|weekly|monthly))"),
  de: s("nachdem|danach|anschließend|nach(?= (?:dem|der|den|jeder))|dann(?!\\p{L})"),
  fr: s("après|ensuite|puis"), it: s("dopo|poi(?!\\p{L})|quindi"), es: s("después|luego"), ar: /بعد|ثم/,
};
/** Cümlede başka iş yaptırmayan "-meden" ve "without": yasağın kendisi değil, koşuludur. */
const OLMADAN: Yon = {
  tr: trHarf(/\p{L}+m[ae]d[ae]n(?!\p{L})(?: önce)?/giu),
  en: /\bwithout\b(?: \p{L}+ing)?/giu,
  de: /(?<!\p{L})ohne(?!\p{L})(?:[^,.;]*zu \p{L}+)?/giu,
  fr: /(?<!\p{L})sans(?!\p{L})/giu,
  it: /(?<!\p{L})senza(?!\p{L})/giu,
  es: /(?<!\p{L})sin(?!\p{L})/giu,
};
export const YASAK_ADI: Record<Locale, RegExp> = {
  tr: trHarf(/(?<!\p{L})(?:yasak|içilmez|girilmez|dokunulmaz)\p{L}*/iu),
  en: /\b(?:prohibited|forbidden|no (?:smoking|entry|access|open flames?|naked flames?|touching))\b/i,
  de: /(?<!\p{L})(?:verboten|untersagt|unzulässig)(?!\p{L})/iu,
};
const YETKILI_KAYNAK: Record<Locale, RegExp> = {
  tr: s("yetkili|ehliyetli|uzman|eğitimli|kalifiye|elektrikçi|teknisyen"),
  en: s("qualified|authori[sz]ed|trained|licensed|electrician|technician|competent"),
  de: s("qualifiziert|autorisiert|befugt|geschult|fachkraft|fachkräfte|fachpersonal|elektrofach|elektriker|techniker"),
};
const YETKILI_HEDEF: Yon = {
  ...YETKILI_KAYNAK,
  tr: s("yetkili|ehliyetli|uzman|eğitimli|eğitilmiş|eğitim almış|kalifiye|nitelikli|vasıflı|elektrikçi|teknisyen|tekniker|lisanslı|ehil|servis"),
  en: s("qualified|authori[sz]ed|trained|licensed|certified|electrician|technician|competent|specialist|expert|service|skilled|professional"),
  de: s("qualifiziert|autorisiert|befugt|geschult|zugelassen|ausgebildet|\\p{L}*fach|elektriker|techniker|sachkundig|experte|spezialist|\\p{L}*service|kundendienst|berechtigt"),
  fr: s("qualifi|autoris|agréé|formé|habilit|électricien|technicien|spécialis|service|compétent|professionnel|expert"),
  it: s("qualificat|autorizzat|format|addestrat|abilitat|elettricist|tecnic|specializz|assistenza|competent|esperto"),
  es: s("cualificad|calificad|autorizad|formad|capacitad|electricista|técnic|especialist|especializad|servicio|competent|expert|profesional"),
};

const yalnizBiri = (t: string, a: RegExp, b: RegExp): 1 | 2 | 0 => {
  // Saat yönü: "counterclockwise" içinde "clockwise" aranmaz (kalıplar harf sınırıyla başlar); "counter clockwise" temizlenir.
  const bVar = b.test(t);
  const aVar = a.test(bVar ? t.replace(new RegExp(b.source, `${b.flags.replace("g", "")}g`), " ") : t);
  return aVar === bVar ? 0 : aVar ? 1 : 2;
};

/** Ayırıcılı sayının değeri: "1.400" Türkçede 1400, İngilizcede 1,4. Üçten çok grup ya da sürüm/madde numarası: null. */
function deger(sayi: string, dil: string): number | null {
  const binlik = dil === "en" ? "," : ".";
  const grup = new RegExp(`^[1-9]\\d{0,2}(?:\\${binlik}\\d{3})+$`);
  if (grup.test(sayi)) return Number(sayi.replace(/[.,]/g, ""));
  return /^\d+[.,]\d+$/.test(sayi) ? Number(sayi.replace(",", ".")) : /^\d+$/.test(sayi) ? Number(sayi) : null;
}
const SAYI = /(?<![\p{L}\d.,-])\d+(?:[.,]\d+)*(?![\d])/gu;
const rakamlari = (x: string) => x.replace(/[.,]/g, "").replace(/0+$/, "");

/** Aynı rakamlar, başka değer: "1,5 lt" -> "15 l", "1.400 d/dk" -> "1.4 rpm". Aynen bırakılan sayı ve madde numarası geçer. */
function ondalikKusuru(kaynak: string, hedef: string, kd: string, dil: string): string | null {
  const ks: string[] = kaynak.match(SAYI) ?? [];
  const hs: string[] = hedef.match(SAYI) ?? [];
  const degerler = hs.map((x) => deger(x, dil));
  for (const k of ks) {
    const v = deger(k, kd);
    if (v === null || hs.includes(k) || degerler.includes(v)) continue;
    const yanlis = hs.find((h, i) => (/[.,]/.test(h) || /[.,]/.test(k)) && degerler[i] !== null && degerler[i] !== v && rakamlari(h) === rakamlari(k) && !ks.includes(h));
    if (yanlis) return `the value of ${k} was changed (decimal or thousands separator): ${yanlis}`;
  }
  return null;
}

/** Çevirinin anlamı kaynağın tersi mi; değilse null. Neden LLM'in düzeltme turuna gider. */
export function tersAnlam(kaynak: string, hedef: string, kaynakDili: Locale, dil: string): string | null {
  const sayi = ondalikKusuru(kaynak, hedef, kaynakDili, dil);
  if (sayi) return sayi;
  const olumsuz = OLUMSUZ[dil];
  const kOlumsuz = OLUMSUZ[kaynakDili].test(kaynak);
  const hOlumsuz = olumsuz?.test(hedef) ?? kOlumsuz;
  for (const [ad, a, b] of KARSIT) {
    if (!a[dil] || !b[dil]) continue;
    const k = yalnizBiri(kaynak, a[kaynakDili], b[kaynakDili]);
    const h = yalnizBiri(hedef, a[dil], b[dil]);
    // "Kapalı tutun" = "do not open": olumsuzluk yalnız bir tarafta ise yön tersine dönmüş sayılmaz.
    if (k && h && k !== h && kOlumsuz === hOlumsuz) return `the direction was reversed (${ad})`;
    if (ad.startsWith("raise") && ((kaynakDili === "tr" && !k && KALDIR.test(kaynak) && h === 2) || (dil === "tr" && !h && KALDIR.test(hedef) && k === 2)) && kOlumsuz === hOlumsuz) return `the direction was reversed (${ad})`;
  }
  if (ONCE[dil] && SONRA[dil]) {
    const k = yalnizBiri(kaynak, ONCE[kaynakDili], SONRA[kaynakDili]);
    const h = yalnizBiri(hedef, ONCE[dil], SONRA[dil]);
    if (k && h && k !== h) return "the order of the steps was reversed (before / after)";
  }
  if (olumsuz) {
    if (YASAK_ADI[kaynakDili].test(kaynak) && !olumsuz.test(hedef)) return "the prohibition or negation was lost";
    // "Fişi çekmeden kapağı açmayın" -> "Open the cover without unplugging": kalan tek olumsuzluk koşulun içinde.
    const sade = OLMADAN[dil] ? hedef.replace(OLMADAN[dil], " ") : hedef;
    if (KAYNAK_YASAK[kaynakDili].test(kaynak.replace(OLMADAN[kaynakDili], " ")) && sade !== hedef && !olumsuz.test(sade) && !(ONCE[dil]?.test(sade) ?? false))
      return "the prohibition or negation was lost (only the condition is negative)";
  }
  if (YETKILI_HEDEF[dil] && YETKILI_KAYNAK[kaynakDili].test(kaynak) && !YETKILI_HEDEF[dil].test(hedef)) return "the source names a qualified or authorized person; the translation dropped that";
  return null;
}
