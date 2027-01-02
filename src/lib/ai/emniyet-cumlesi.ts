// Kılavuzun emniyet cümleleri, geniş tanıma (2026-12-31 sınavı v0.1.127: beklenen 163 uyarı cümlesinin 72'si tanınmıyordu).
// `uyariCumleleri` uyarıyı işaret sözcüğüne ("WARNING") ya da risk sözlüğüne (basınç, gerilim, sıcak) bağlar. Kılavuzlar ise emniyeti
// çoğu kez işaretsiz, düz bir yasak ya da zorunlulukla yazar: "ALWAYS disconnect the Grinder from the power source", "Never place hands or
// feet under tiller", "Ellerinizi merdanelerin arasına sokmayınız". Burada cümle ANLAMINA göre tanınır: kim/ne tehlikede (el, kişi,
// çocuk), hangi durum (makine çalışırken, hasarlı parça, yetkisiz kişi, su), hangi önlem (enerji kesme, uzak durma, dayama).
// Bu cümleler ikinci katmandır: tek başına şeride çıkmaz, yalnız sorulan işe bağlanınca gösterilir (is-uyarisi.ts
// `isinEmniyetCumleleri`). Böylece geniş tanıma ilgisiz uyarı üretmez. Belirleyici ve saf.
import { cumleler, uyariCumleleri } from "./kilavuz-uyarisi";
import { normalize } from "./text";

/** Yasak (normalize metin; tr/en/de). */
export const YASAK =
  /\b(?:never|do not|don'?t|must not|should not|shall not|may not|cannot|under no circumstances|is prohibited|are prohibited|is forbidden|not (?:be )?(?:allowed|permitted)|nie|niemals|nicht|kein\w*|verboten|untersagt|asla|kesinlikle|sakincali\w*|yasak\w*|yasaktir|hicbir)\b|\p{L}(?:mayin|meyin)(?:iz)?\b|\p{L}(?:mamali|memeli)\w*\b|\p{L}{2,}(?:ilmaz|ulmaz|ilmez|ulmez|nmaz|nmez|ilamaz|ulamaz|ilemez|ulemez)\b/u;
/** Zorunluluk ya da emir. */
const ZORUNLU =
  /\b(?:always|must|make sure|be sure|ensure|only|keep|use|wear|immer|stets|muss\w*|nur|sicherstellen|achten sie|mutlaka|daima|her zaman|yalniz\w*|sadece|once|evvel|emin olun\w*|gerek\w*|zorunlu\w*)\b|\p{L}(?:mali|meli)(?:dir)?\b|\p{L}{2,}(?:in|un|iniz|unuz)[.!]?\s*$/u;

const EL = /\b(?:hands?\b(?! tight)|reach(?:ing)? in(?:to)?|greif\w* (?:sie )?(?:niemals |nie |nicht )?in|hineingreif\w*|icine uzan\w*|fingers?|feet|foot|arms?|body|face|hair|clothing|jewell?ery|eller\w*|elinizi|elini\w*|parmak\w*|ayag\w*|ayak\w*|vucu\w*|uzuv\w*|sac\w*|elbise\w*|kiyafet\w*|kravat\w*|haende?n?|hande?n?(?! tight)\b|finger\w*|korper\w*|haare?\w*|kleidung\w*)\b/;
const KISI = /\b(?:child(?:ren)?|minors?|bystanders?|assistants?|helpers?|riders?|passengers?|visitors?|unauthori[sz]ed|untrained|unfamiliar|cocuk\w*|yetkisiz\w*|egitimsiz\w*|ucuncu sahis\w*|baska kisi\w*|kinder\w*|unbefugt\w*|dritte\w*|zuschauer\w*|personen)\b/;
/** Makine çalışırken/gerilim altındayken ya da koruyucusu açıkken. */
export const CALISIRKEN =
  /\b(?:while|when|with|if|until|during|in)\b[^.;]{0,60}\b(?:running|operation|operating|in motion|moving|turning|energi[sz]ed|plugged in|printing|stopped)\b|\b(?:running|moving|rotating) (?:machine|parts?|blades?|belts?)\b|\b(?:lauf(?:t|end\w*)|in betrieb|wahrend des betriebs|stillstand\w*)\b|\b(?:calisirken|calisir (?:halde|durumda|vaziyette)\w*|calisan|donerken|doner\b|donen|hareket halinde\w*|durmadan|durdurmadan|acikken|acik iken|calismakta)\b/;
const HASARLI = /\b(?:damaged|dull|cracked|broken|warped|worn|frayed|defective|bent|modif\w+|beschadigt\w*|stumpf\w*|rissig\w*|defekt\w*|hasarli\w*|catlak\w*|kor bicak\w*|yipranmis\w*|arizali|bozuk|sokulmus|eksik|olmayan)\b/;
/** Kaynaktan ayırma: "disconnect the Grinder from (the) power source", "vom Netz nehmen", "şalteri indirin". */
export const KAYNAKTAN_AYIR =
  /\b(?:disconnect\w*|unplug\w*|remov\w*|isolat\w*|detach\w*)\b[^.;]{0,60}\b(?:from|of) (?:the |its |your |any )?(?:electric\w* |main |ac )?(?:power|mains|outlet|socket|supply|receptacle|wall)\b|\bpower (?:switch )?(?:off|locked out)\b|\b(?:switch|turn|shut)(?:ed|ing)? off (?:the )?(?:power|machine|unit|saw|engine|motor)\b|\b(?:engine|motor|machine|saw|unit|power) (?:\w+ ){0,2}(?:shut|turned|switched) off\b|\bvom (?:strom)?netz (?:\p{L}+ )?(?:nehm\w*|trenn\w*|getrennt)\b|\btrenn\w* [^.;]{0,50}\bvom (?:strom)?netz\b|\bhauptschalter\b[^.;]{0,40}\b(?:aus\w*|sicher\w*)|\b(?:salter\w*|sigorta\w*|elektri\w*|enerji\w*|akim\w*)\b[^.;]{0,40}\b(?:indir\w*|kapat\w*|kapali\w*|kes\w*|kilit\w*)|\b(?:fis\w*)\b[^.;]{0,30}\b(?:cek\w*|cikar\w*)|\bmakin\w*(?: tamamen)? (?:durdur(?!madan)\w*|kapat(?!madan)\w*)\b/u;
/** Yapılan iş: bakım, temizlik, sökme… Enerji kesme yalnız bir işe bağlıysa önkoşuldur; "iş bitince kapatın" değildir. */
const ISE_BAGLI =
  /\b(?:before|prior to|when|while|during|until|only with|unless|vor|bevor|bei|beim|erst|once\w*|evvel\w*|sirasinda|esnasinda|yapilirken|yaparken|durumunda|arizasi\w*|adjust\w*|servic\w*|clean\w*|not in use|unattended)\b|\p{L}+(?:madan|meden)\b/u;
const SU = /\b(?:submerge\w*|immers\w*|hose down|wash\w* (?:with|under)|water jet|eintauch\w*|wasserstrahl\w*|abspritz\w*|su ile|suya|su (?:tut\w*|dok\w*|puskurt\w*)|tazyikli|hortumla|islak)\b/;
const TEHLIKE =
  /\b(?:injur\w*|death|fatal|hazard\w*|dangerous|kickback|tip over|loss of control|slip into|burns?|shock|fire|unsafe|crush\w*|verletz\w*|gefahr\w*|tehlike\w*|yaralan\w*|olum\w*|yanma\w*|yangin\w*|carpil\w*|kayb\w*|sikis\w*|ezil\w*|kop(?:ma|ar)\w*|keskin\w*|devril\w*|scharf\w*|quetsch\w*)\b/;
const SONUC_BAGI = /\b(?:can|could|may|might|will|would|is|are|become|becomes|risk of|result\w*|cause\w*|causing|kann|konnen|ist|sind|vardir|var|olabilir\w*|neden\w*|yol ac\w*|sebebi\w*|sebep\w*|dikkat\w*)\b|(?:dir|tir|dur|tur)\b|!\s*$/;
/** Altına girme, dayama, yük. */
const YUK = /\b(?:under|beneath|between|unter|zwischen|altin\w*|arasin\w*|uzerine)\b/;
const DAYAMA = /\b(?:block\w*|support\w*|jack stands?|securely|abgestutzt|gesichert|takoz\w*|destek\w*|sabitle\w*|sehpa\w*)\b/;
const UZAK = /\b(?:keep|stay|stand)\b[^.;]{0,60}\b(?:away|clear|out of|at least|back)\b|\bat least \d+[^.;]{0,20} from\b|\b(?:abstand|fernhalten|fern halten)\b|\buzak (?:tut\w*|dur\w*)\b|\b(?:yaklas\w*|uzanma\w*|sokma\w*|dokunma\w*|cikma\w*|durma(?:yin|yiniz))\b/;
/** Eli kesici/hareketli yerden uzak tutan yardımcı (itme çubuğu, tokmak, pense). */
const EL_YARDIMCISI = /\b(?:push (?:stick|block)s?|stomper|cutting aids?|pliers|tongs|itme (?:cubugu|takozu)|tokmak\w*|pense\w*|schiebestock\w*|stopfer\w*|zange\w*)\b/;
const YETKILI = /\b(?:qualified|authori[sz]ed|licensed|trained|fachkraft\w*|elektrofach\w*|fachpersonal|qualifiziert\w*|yetkili\w*|ehliyetli\w*|uzman\w*|kalifiye|egitimli\w*)\b/;
const YETKILI_ISI = /\b(?:only|must|have|servic\w*|repair\w*|nur|darf|durfen|yalniz\w*|sadece|haricinde|disinda|tarafindan)\b/;
const OZEN = /\b(?:use|exercise|take|extra|be) (?:extreme |special |extra )?(?:caution|care|careful)\b|\bbe aware\b|\b(?:special )?care must be taken\b|\bvorsicht\w*\b|\bdikkat(?:li|le)\b/;
const HEMEN_DUR = /\b(?:stop|cease|shut|turn|switch)\b[^.;]{0,60}\b(?:immediately|at once)\b(?! after)|\bimmediately (?:stop|shut|turn|switch)\b|\bsofort\b[^.;]{0,40}\b(?:aus\w*|anhalten|stopp\w*)|\b(?:derhal|hemen)\b[^.;]{0,40}\b(?:durdur\w*|kapat\w*|kes\w*)/;
const KORUYUCU_IPTAL = /\b(?:guards?|covers?|shields?|safety (?:switch|device)|interlock|riving knife|koruyucu\w*|kapa[gk]\w*|emniyet\w*|switch\w*|schutz\w*|abdeckung\w*)\b/;
const TOPRAK = /\b(?:ground(?:ed|ing)?|earth(?:ed|ing)?|topraklama\w*|toprakli|geerdet|erdung)\b/;
/** Vurgulu kesin yasak: kılavuz NEVER/ASLA diyorsa sonucu ağırdır. */
const KESIN_YASAK = /\b(?:never|under no circumstances|niemals|auf keinen fall|asla|kesinlikle)\b/;
/** Emniyetle ilgisi olmayan alan: ekran, veri, garanti, menü. */
const YAZILIM = /\b(?:menu|firmware|software|password|settings?|parameter\w*|file|usb|download\w*|warranty|garanti\w*|garantie|parola|ekran\w*|menude\w*|dosya\w*)\b/;

/** İşaret sözcüğü tanımı, sorumluluk reddi, tanıtım: uyarı değil. */
const TANIM = /\bindicates an?\b|\bthey are defined as\b|\bused to alert\b|\bliable for\b|\bwarrant(?:y|ies)\b[^.;]{0,40}\b(?:cover\w*|void|not apply)\b|\bcovers defects\b|\bwill help in understanding\b|\bideal for\b|\bknowledge base\b|\bbezeichnet eine\b/;
/** Basınçlı hava/akışkan boşaltma ve acil stop basılıyken çalışma. */
const BOSALT = /\b(?:hava\w*|basin\w*|sistem\w*)\b[^.;]{0,40}\b(?:bosalt\w*|tahliye)|\bacil (?:stop|durdurma)\b[^.;]{0,40}\b(?:iken|basili\w*)/;

/** Satır sonu tire ve harf arası boşluk gibi PDF artıkları tanımayı bozmasın ("sok- mayınız", "açmay ınız", "D İKKAT"). */
export const artiksiz = (t: string) =>
  t
    .replace(/(\p{L}{2,})-\s+(?=\p{Ll})/gu, "$1")
    .replace(/(?<=\p{L}(?:ma|me)y)\s+(?=[ıi]n)/gu, "")
    .replace(/(?<=\p{L}(?:ma|me))\s+(?=y[ıi]n(?:[ıi]z)?(?!\p{L}))/gu, "")
    .replace(/(?<=\p{Ll}{2})\s+(?=(?:ma|me)y[ıi]n[ıi]z(?!\p{L}))/gu, "")
    .replace(/(?<=\p{Ll})1(?=\p{Ll})/gu, "ı")
    .replace(/(?<!\p{L})D\s+[İI]\s*KKAT(?!\p{L})/gu, "DİKKAT");

/** Tek cümle emniyet cümlesi mi (işaret sözcüğü olmadan). */
export function emniyetCumlesi(cumle: string): boolean {
  const ham = artiksiz(cumle).replace(/\s+/g, " ").trim();
  const n = ` ${normalize(ham)} `;
  const sozcuk = n.match(/\p{L}{2,}/gu) ?? [];
  if (sozcuk.length < 3 || sozcuk.length > 70 || ham.includes("|")) return false;
  if (TANIM.test(n)) return false;
  const yasak = YASAK.test(n);
  const kural = yasak || ZORUNLU.test(n);
  if (YAZILIM.test(n) && !TEHLIKE.test(n) && !EL.test(n) && !KAYNAKTAN_AYIR.test(n)) return false;
  if ((KAYNAKTAN_AYIR.test(n) || BOSALT.test(n)) && ISE_BAGLI.test(n)) return true;
  if (yasak && (EL.test(n) || KISI.test(n) || CALISIRKEN.test(n) || HASARLI.test(n) || SU.test(n) || YUK.test(n) || DAYAMA.test(n) || KORUYUCU_IPTAL.test(n) || TOPRAK.test(n))) return true;
  if (/\b(?:tilted |pointing )?away from\b[^.;]{0,40}\b(?:hands?|body|face|yourself)\b/.test(n)) return true;
  if (kural && (EL_YARDIMCISI.test(n) || DAYAMA.test(n) && YUK.test(n) || TOPRAK.test(n))) return true;
  if (UZAK.test(n) && (EL.test(n) || KISI.test(n) || CALISIRKEN.test(n) || TEHLIKE.test(n) || yasak)) return true;
  if (YETKILI.test(n) && (yasak || YETKILI_ISI.test(n))) return true;
  if (TEHLIKE.test(n) && (kural || SONUC_BAGI.test(n))) return true;
  if (OZEN.test(n) || HEMEN_DUR.test(n)) return true;
  return KESIN_YASAK.test(n) && yasak;
}

/** Her işe uyan genel öğüt ve saklama kuralı: yalnız soru o konuyu anarsa gösterilir. */
const OGUT = /\b(?:tired|alcohol\w*|drugs?|medication|common sense|store idle|stepping stool|yorgun\w*|alkol\w*|mude|alkohol\w*|drogen)\b/;

/** Özen isteyen iş eli ilgilendiriyor ("extra care must be taken on the handling of the knife"); ürün kalitesi değil. */
const ELE_TEHLIKELI = /\b(?:handl\w*|touch\w*|knife|knives|blades?|sharp\w*|edges?|hot|heated|opening|hillsides?|corners|bicak\w*|keskin\w*|sicak\w*|dokun\w*|messer\w*|scharf\w*|heiss\w*)\b/;

/** "yasak": neye tehlikeli olduğunu söylemeyen kesin yasak ("NEVER rip a workpiece shorter than 10 inches"); yalnız cevap onu söylüyorsa gösterilir. */
export type TehlikeTuru = "enerji" | "el" | "kisi" | "calisirken" | "alti" | "hasarli" | "diger" | "yasak";
/**
 * Cümlenin insana söylediği tehlike; yalnız makineye, ürüne ya da kaliteye zarar söyleyen cümlede null ("Do not tighten the ring
 * more than hand tight", "If the error repeats, call the service").
 */
export function tehlikeTuru(cumle: string): TehlikeTuru | null {
  const n = ` ${normalize(artiksiz(cumle))} `;
  if (OGUT.test(n)) return null;
  const yasak = YASAK.test(n);
  if (KISI.test(n) && (yasak || UZAK.test(n))) return "kisi";
  if (KAYNAKTAN_AYIR.test(n) && ISE_BAGLI.test(n)) return "enerji";
  if (EL.test(n) && (yasak || UZAK.test(n) || ZORUNLU.test(n) || OZEN.test(n))) return YUK.test(n) ? "alti" : "el";
  if (EL_YARDIMCISI.test(n)) return "el";
  if (yasak && CALISIRKEN.test(n)) return "calisirken";
  if (yasak && YUK.test(n) && DAYAMA.test(n)) return "alti";
  if (yasak && HASARLI.test(n)) return "hasarli";
  if (yasak && SU.test(n)) return "diger";
  if (TEHLIKE.test(n) || (OZEN.test(n) && ELE_TEHLIKELI.test(n))) return "diger";
  return KESIN_YASAK.test(n) ? "yasak" : null;
}

const onbellek = new Map<string, string[]>();
/** Metnin, `uyariCumleleri`nin tanımadığı emniyet cümleleri (sırayla, yinelenmeden). */
export function emniyetCumleleri(metin: string): string[] {
  const hazir = onbellek.get(metin);
  if (hazir) return hazir;
  const bilinen = uyariCumleleri(metin).map((u) => normalize(u));
  const sonuc: string[] = [];
  for (const c of cumleler(metin)) {
    const n = normalize(c);
    if (sonuc.includes(c) || bilinen.some((u) => u.includes(n) || n.includes(u)) || !emniyetCumlesi(c)) continue;
    sonuc.push(c);
  }
  if (onbellek.size > 4000) onbellek.clear();
  onbellek.set(metin, sonuc);
  return sonuc;
}

/** Kılavuzun bütün emniyet cümleleri: işaretli uyarılar ve düz yasak/zorunluluklar (yayın öncesi denetimler için). */
export const butunUyarilar = (metin: string): string[] => [...uyariCumleleri(metin), ...emniyetCumleleri(metin)];
