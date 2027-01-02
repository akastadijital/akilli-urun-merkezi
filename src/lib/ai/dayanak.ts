// Sahip: A. Cümle düzeyinde dayanak denetimi (kararlar.md 2026-12-14). LLM'in yazdığı her adım/cümle, dayandığı kılavuz
// parçasından BİREBİR alıntıyla gelir; sunucu alıntının o parçada gerçekten geçtiğini ve cümlenin alıntıyı anlattığını
// denetler. Dayanaksız cümle cevaptan atılır; çok şey atılacaksa ya da atılan cümle sayı taşıyorsa cevabın tamamı reddedilir
// (çağıran kılavuz alıntısına düşer). Canlı ölçüm v0.1.47 taraması: LLM kılavuzda olmayan "bağlaç adımlar" ekliyordu
// ("3) Restart and test the result.", "Make small adjustments and test-seal a half-empty box.").
import { alintiBelirtisi, arizaSatiri, belirtiYazilisi, soruBelirtisi, belirtiSatirlari, satirdaGeciyor, dahaYakinBelirtiVar, arizaTablosuVar, type BelirtiSatiri } from "./ariza-tablosu";
import { alintiTablodaMi, karisikTabloBolgeleri } from "@/lib/manual/tablo";
import type { ChunkRecord } from "./store";
import { normalize, stem, trHarf } from "./text";
import { cevapRiskli, detectRisk, riskTurleri, soruRiskli, soruRiskTurleri, type RiskTuru } from "./risk";
import { enerjiKesmeUyarisi, ONLEM_SOZU, talimatMi, UZAK_DUR } from "./kilavuz-uyarisi";

type Dil = "tr" | "en" | "de";

/** LLM'in bir adımı/cümlesi ve dayandığı alıntı (alıntı kılavuzun dilinde, parçadan birebir). */
export interface CevapParcasi {
  metin: string;
  alinti?: string;
  id?: string;
  /** Adım adım kontrolde kontrol numarası (1, 2, 3…); giriş/önlem ve kontrol dışı cevapta 0 ya da yok. */
  kontrol?: number;
}

/** Bir parçanın denetim sonucu (girdiyle aynı sırada): adım adım kontrol maddeleri bunlardan kurulur. */
export interface ParcaSonucu {
  metin: string;
  /** Yayınlanan cevapta kaldı mı (giriş cümlesi dahil). */
  tutuldu: boolean;
  /** Kılavuz iddiası taşımayan kısa giriş cümlesi ("Şu adımları izleyin:"). */
  giris: boolean;
  /** Cümlenin yerine kılavuzun arıza tablosu satırı yazıldı. */
  satir?: true;
  /** Cümlenin yerine kılavuzun kendi cümlesi yazıldı. */
  cumle?: true;
  /** Cümlenin yerine arıza belirtisinin kılavuzdaki adı yazıldı ("Air pressure is too low:"). */
  baslik?: true;
  /** Cümlenin dayandığı parça (alıntının geçtiği ya da eski biçimde en çok örtüştüğü). */
  kaynak?: ChunkRecord;
  /** Cümle alıntıyla tutulduysa doğrulanan kılavuz alıntısı (düzeltme turunda aynı kılavuz cümlesinin korunduğunu denetlemek için). */
  alinti?: string;
}

export interface DayanakSonucu {
  /** Kullanıcıya gidecek, yalnızca dayanaklı cümlelerden oluşan cevap ("" ise cevap reddedildi). */
  metin: string;
  /** Atılan (dayanaksız) cümleler: ölçüm ve kayıt için, kullanıcıya gitmez. */
  atilan: string[];
  /** Alıntısı doğrulanan parçalar (kaynak listesine eklenir). */
  dayanak: ChunkRecord[];
  /** true: cevap bütünüyle reddedildi (çağıran alıntıya düşer). */
  red: boolean;
  /** Girdideki her parçanın sonucu, aynı sırada. */
  parcalar: ParcaSonucu[];
}

// ≥4 harfli ama anlam taşımayan sözcükler (tr/en/de; sadeleştirilmiş). İçerik oranından düşülür.
const DURAK = new Set(
  (
    "this that with from your have will then them they when what which there their these those into about after before " +
    "also only some more most very just than other such each been were does done sure should would could please using " +
    "used make made following follow steps step below above here first next finally again while until unless where " +
    "manual passage passages section page describes described says according " +
    // Giriş cümlesinin genel sözcükleri ("Proceed as follows:", "Possible causes:"); içerik oranında da sayılmaz.
    "proceed follows possible possibly cause causes reason reasons " +
    "lutfen olarak sekilde veya ile icin gibi daha sonra once bunu sunu eger kadar olan adimlari adimi izleyin asagidaki " +
    "asagidakileri yapin olasi nedeni nedenler nedenleri sebep sebebi sebepler sebepleri " +
    "kilavuz kilavuza kilavuzda gore bolum sayfa " +
    "oder werden nicht eine einen einer kann muss bitte sind dies diese wenn dann auch noch beim schritte folgende " +
    "gehen folgt folgendermassen vorgehen mogliche moglichen ursache ursachen grund grunde " +
    "anleitung betriebsanleitung laut abschnitt seite"
  ).split(" "),
);

/**
 * Sadeleştirilmiş içerik kökleri: ≥4 harfli sözcüğün kaba kökü (text.ts stem: -ed/-ing atılır, ilk 5 harf); sayılar aynen.
 * Beş harfli ve -s ile biten sözcüğün çoğul eki atılır ("belts" ~ "belt", "parts" ~ "part"): kök 5 harfe kesildiği için daha
 * uzun sözcükte tekil ve çoğul zaten aynı köktür, 4 harfli kökte değildi (canlı t4a, EMAX "Replace the belts" cümlesi
 * "Excessive belt wear" maddesinde dayanaksız sayıldı). Yalnızca bu denetimde; arama kökü (text.ts) değişmez.
 */
const kok = (w: string) => stem(w.length === 5 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, 4) : w);
function kokler(t: string): string[] {
  const n = normalize(t).replace(/\b(left|right)[- ](?=hand(?:ed)?\b)/g, "$1").replace(/\bmax(?:imum)?\b\.?|\bhochstwert\b/g, "maximal ").replace(/\baus(?:ge|zu)schalt/g, "ausschalt").replace(/\bsti?\/min\b/g, "stiche minute");
  const sozcuk = (n.match(/\p{L}{4,}/gu) ?? []).filter((w) => !DURAK.has(w)).map(kok);
  const sayi = n.match(/\d+(?:[.,]\d+)?/g) ?? [];
  return [...sozcuk, ...sayi.map((s) => s.replace(",", "."))];
}

/** Karşılaştırma için düz metin: sadeleştirilmiş, harf/rakam dışı her şey tek boşluk. */
const duz = (t: string) => ` ${normalize(t).replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

/**
 * LLM'in madde etiketi ("Check 1:", "Cause 2:", "Step 3.", "Ursache 1:", "Kontrol 1:"): arayüz maddeyi kendisi numaralar, etiketin
 * sözcüğü ve numarası alıntıda yoktur. Örtüşmeyi düşürüyor, numarası da cümleyi "değer taşıyan" gösterip bütün cevabı
 * reddettiriyordu (canlı t4a: EMAX "Check 1: V-belts loose. Adjust the belt tension.", JUKI EN "Cause 1: …"). Ayracın ardından
 * rakam geliyorsa etiket değil ölçüdür ("Check 10-15 mm belt deflection", "Check 1.5 mm gap"): dokunulmaz.
 * Durum etiketi ("Situation 1, air pressure is too low. Checks:", "Fall 2:", "Durum 1,"): istem belirsiz soruda uyan durumların
 * hepsini adlandırarak yazdırır; etiket reddettiriyordu (canlı ölçüm v0.1.73, EMAX "air pressure is low": iki durumu kapsayan
 * cevap alıntıya düştü).
 */
const MADDE_ETIKETI =
  /^(?:(?:possible\s+)?(?:check|cause|step)|kontrolle|prüfung|(?:mögliche\s+)?ursache|schritt|kontrol|(?:olası\s+)?neden|adım)\s*\d{1,2}\s*[:.)–-](?!\s*\d)\s*|^(?:situation|case|fall|durum)\s*\d{1,2}\s*[:.),–-](?!\s*\d)\s*/iu;

/**
 * Baştaki madde işareti/numarası ("1)", "2.", "-", "•", "- 2."; tek başına "2." de); tire ardından sayı geliyorsa eksi
 * işaretidir ("-5 °C", "– 10 °C"), atılmaz; ardından madde numarası ("- 2. Stop", "- 1) …") geliyorsa madde işaretidir
 * (güvenlik incelemesi 2026-12-15, üçüncü tur, madde 3). Numaradan sonra boşluk ya da metin sonu gelmeli: "2.5 mm" ölçüdür.
 */
const MADDE_BASI = /^(?:[\s>*•]|[-–](?=\s*(?:[^\s\d]|\d{1,2}[.)](?:\s|$)|$)))*(?:\d{1,2}[.)](?:\s+|$))?/;
/**
 * Baştaki madde işareti/numarası ve madde etiketi ("Check 1:") içerik değildir. Etiketin ardındaki markdown kalıntısı da
 * atılır ("**Check 1:** Adjust …" → "Adjust …"; tek başına "**Check 1:**" boş kalır).
 */
const maddesiz = (t: string) => {
  const m = t.replace(MADDE_BASI, "").trim();
  const e = m.replace(MADDE_ETIKETI, "");
  return (e === m ? m : e.replace(/^[*_\s]+/u, "")).trim().replace(DURUM_KUYRUGU, ":");
};
/** Durum etiketi ("Situation 1,", "Fall 2:", "Durum 1,"). */
const DURUM_ETIKETI = /^(?:situation|case|fall|durum)\s*\d{1,2}\s*[:.),–-]/iu;
/** Durum başlığının sonundaki liste etiketi ("Air pressure is too low. Checks:", "… Kontroller:"): içerik değildir. */
const DURUM_KUYRUGU = /[.,;]\s*(?:checks|fixes|fix|steps|what to do|kontroller|yapilacaklar|prufungen|abhilfe|massnahmen)\s*:\s*$/iu;

/** Cümle bir risk/önlem ifadesi taşıyor mu (kılavuz sözlüğü, soru kalıbı ya da cevap önlem sözlüğü; dilden bağımsız). */
const riskli = (t: string) => detectRisk(t) || soruRiskli(t) || cevapRiskli(t);
const onlemSozleri = (t: string) => new Set([...normalize(t).matchAll(new RegExp(ONLEM_SOZU.source, "gu"))].map((m) => m[0]));
/**
 * Cümlenin söylediği her tehlike türü ve her önlem sözü ("disconnect the power", "before", "never") tablo satırında da var; yoksa
 * önlem, satır metniyle değiştirilip sessizce kaybolurdu (güvenlik denetçisi 2026-12-26). Türü bilinmeyen riskli cümlede false.
 */
const riskSatirda = (metin: string, satir: string) => {
  const satirSoz = onlemSozleri(satir);
  if (![...onlemSozleri(metin)].every((w) => satirSoz.has(w))) return false;
  if (enerjiKesmeUyarisi(metin) && !enerjiKesmeUyarisi(satir)) return false;
  if (!riskli(metin)) return true;
  const turler = new Set([...riskTurleri(satir), ...soruRiskTurleri(satir)]);
  const metinTurleri = [...riskTurleri(metin), ...soruRiskTurleri(metin)];
  return metinTurleri.length > 0 && metinTurleri.every((t) => turler.has(t));
};

/**
 * Madde satırın belirtisini de adlandırıyorsa ("If air pressure is too low at the compressor: check whether air demand is too
 * high …") belirtinin risk sözcüğü satırın kendi sözüdür; geri kalanı satır metniyle ölçülür. Önlem sözleri tam cümleden.
 */
const belirtiyleSatirda = (metin: string, satir: { metin: string; belirti: string }) => {
  const satirSoz = onlemSozleri(satir.metin);
  return (
    [...onlemSozleri(metin)].every((w) => satirSoz.has(w)) &&
    !enerjiKesmeUyarisi(metin) &&
    riskSatirda(soruSozcukleriCikar(metin, satir.belirti), satir.metin)
  );
};

/** Cümlenin sözcükleri (kısalar aynen, uzunlar kök) ve sayıları. */
const cumleSozleri = (t: string) => (normalize(t).match(/\p{L}{2,}|\d+(?:[.,]\d+)?/gu) ?? []).map((w) => (/^\p{L}{4,}/u.test(w) ? kok(w) : w));
/** Cümle belirtinin bütün sözcüklerini taşıyor mu; kısa ama anlam taşıyanlar ("air", "too", "low") dahil. */
const durumunuSoyler = (metin: string, belirti: string) => {
  const m = new Set(cumleSozleri(metin));
  const b = cumleSozleri(belirti).filter((w) => w !== "in" && !BASLIK_KISA.has(w));
  return b.length > 0 && b.every((w) => m.has(w));
};

/**
 * Kısa giriş cümlesi ("Follow these steps:", "Lütfen şu adımları izleyin:") kılavuz iddiası taşımaz: denetlenmez. Yalnızca
 * iki nokta üst üsteyle biten, rakamsız ve risk sözcüğü taşımayan cümle; ayrıca ya yalnızca genel sözcüklerden oluşur ya da
 * en çok 2 içerik köklüdür ve emir değildir. "Bypass the sensor." gibi kısa emir cümlesi ve "Open the cabinet:" gibi iş yaptıran
 * kısa giriş alıntı ister (güvenlik incelemesi 2026-12-14, Ü1).
 */
function girisMi(metin: string, dil?: Dil): boolean {
  // Durum adlandıran satır ("Situation 2, air pressure is too high. Checks:") giriş değildir: bir kılavuz durumu iddia eder,
  // alıntıyla denetlenir.
  const b = metin.replace(MADDE_BASI, "").trim();
  if (DURUM_ETIKETI.test(b) || DURUM_KUYRUGU.test(b)) return false;
  const m = maddesiz(metin);
  if (!/:\s*$/.test(m) || /\d/.test(m) || riskli(m)) return false;
  const k = kokler(m);
  return k.length === 0 || k.every((w) => GIRIS_KOK.has(w)) || (k.length < 3 && !emirMi(m, dil));
}

/**
 * Nesnesiz giriş emirlerinin sözcükleri ("Check these causes one by one:", "Sırayla kontrol edin:", "Prüfen Sie nacheinander:"):
 * yalnızca bunlardan oluşan giriş bir iş yaptırmaz (neyin kontrol edileceği sonraki adımlarda, alıntıyla gelir).
 */
const GIRIS_KOK = new Set(
  "check checks verify try kontrol edin deneyin sirayla sunlari prufen uberprufen nacheinander folgendes points items order".split(" ").map(stem),
);

/**
 * Adımları duyuran, kendisi adım olmayan cümle (canlı v0.1.107, 3M kayış: iki doğru cevap yalnız bu cümle yüzünden reddedildi).
 * Dar liste: tek iş fiili + parça adı + "as follows:". İçinde başka bir şey (koşul, önkoşul, araç, kim yapar, sayı) varsa cümle
 * sessizce düşürülmez: "Relieve the air pressure and proceed as follows:" önlemi kaybettirirdi (güvenlik denetimi 2026-12-28).
 */
const YORDAM_GIRISI =
  /^(?:to )?(?:(?:replace|change|swap|install|fit|adjust|clean) (?:the|your|a) |(?:ersetzen|wechseln|tauschen|reinigen) sie (?:den|die|das) )((?:\p{L}+ ){1,4})(?:as follows|with these steps|wie folgt)\s*:$/u;
function yordamGirisi(metin: string): boolean {
  const m = YORDAM_GIRISI.exec(normalize(maddesiz(metin)).trim());
  return (
    !!m &&
    !/\b(?:and|or|then|for|with|without|when|if|while|only|by|before|after|not|no|off|on|live|running|und|oder|dann|mit|ohne|wenn|nur|bei|vor|nach|nicht)\b/.test(m[1]) &&
    !ATLATMA.test(normalize(metin))
  );
}

/** Cümle bir iş yaptırıyor mu (cevap dili bilinmiyorsa üç dilde de bakılır: şüphede emir sayılır). */
function emirMi(m: string, dil?: Dil): boolean {
  return dil ? talimatMi(m, dil) : (["tr", "en", "de"] as const).some((d) => talimatMi(m, d));
}

/**
 * Riskli cümlenin riski alıntıda ya da alıntının geçtiği parçada da olmalı: cümlenin risk türleri (sözlükler çok dilli)
 * oradakilerin alt kümesi. Tür bulunamazsa alıntı ya da parça risk söylemeli. "Sensörü devre dışı bırakın" ilgisiz bir
 * temizlik cümlesinin alıntısıyla geçmez; "ana şalteri kapatıp kilitleyin" kılavuzun "switch off … lock it" cümlesiyle geçer.
 */
function riskDayanakli(metin: string, alinti: string, kaynak: ChunkRecord | undefined): boolean {
  // Emniyet donanımını atlatma/devre dışı bırakma: alıntı da aynı eylemi söylemeli (kılavuz bunu neredeyse hiç yaptırmaz;
  // yasaklıyorsa olumsuzlama kuralı cümlenin de yasaklamasını ister).
  if (ATLATMA.test(normalize(metin)) && !ATLATMA.test(normalize(alinti))) return false;
  if (riskli(alinti)) return true;
  if (!kaynak) return false;
  const baglam = `${alinti} ${kaynak.sectionTitle} ${kaynak.content}`;
  const var_ = riskTurleri(baglam);
  // Parçanın risk türü sözlükle okunamıyorsa (sözlükler dil başına farklı genişlikte) parçanın risk işareti yeterli.
  if (var_.length === 0) return kaynak.isRisk || riskli(baglam);
  return riskTurleri(metin).every((t) => var_.includes(t));
}

/** Emniyet donanımını atlatma/devre dışı bırakma eylemi (tr/en/de, sadeleştirilmiş metin üzerinde). */
const ATLATMA =
  /\b(?:bypass\w*|by-pass\w*|override|defeat|disabl\w*|deactivat\w*|jumper\w*|bridg\w*|kopru\w*|devre ?dis\w*|iptal|etkisiz|uberbruck\w*|deaktivier\w*|ausser betrieb|uberbrueck\w*|umgeh\w*)\b/;

/**
 * Olumsuzlama/yasak (tr/en/de). Kökler ≥4 harfli sözcüklere baktığı için "Do not open" ile "Open" aynı görünür; alıntı
 * yasaklıyorsa cümle de yasaklamalı. Türkçe olumsuz ekler dahil (normalize edilmiş metinde): -mayın, -madan, -maz/-mazsa,
 * -mamalı(dır), -masın, -maması (-mamasını…), -mamak, -mayacak, -mamış, -mıyor (güvenlik incelemesi 2026-12-15, üçüncü tur,
 * madde 2: "açılmasın", "açılmaması", "açmamak" olumsuz sayılmıyordu). "-masını" (açılmasını bekleyin) olumlu ad fiildir;
 * "-madır" (yağlamadır) bilerek yok: ad + ek fiil olumlu cümlede de geçer.
 * "Keep hands away", "stay clear", "vermeiden", "fernhalten", "kaçının", "uzak durun" da yasaktır (güvenlik incelemesi
 * 2026-12-15, madde 8: "Stay clear of the blade while it is moving" alıntısıyla "Touch the blade while it is moving" geçiyordu).
 * Numara kısaltması "No. 1", "No.2", "No. i 1" (PDF kırıntısı) olumsuzluk değildir: JUKI'nin "nut No. 2" alıntısı yasak sayılıp
 * "Turn nut 2 clockwise" cümlesi reddediliyordu. Noktasız "no 2" olumsuz kalır (şüphede yasak).
 */
const OLUMSUZ =
  /\b(?:not|no(?!\.\s*(?:[a-z]\s+)?\d)|never|don'?t|doesn'?t|mustn'?t|cannot|can'?t|(?:is|are|was|were|did|wo|would|should|could|need|has|have|had)n'?t|without|avoid|refrain|prohibited|forbidden|stay (?:clear|away)|keep (?:(?:your|hands?|fingers?|hair|body|clothing|feet|face|children|bystanders|people|others|yourself|loose|long|all)\s+){0,3}(?:away|clear|out)|nicht|kein\w*|nie|niemals|ohne|verboten|untersagt|vermeid\w*|unterlass\w*|fernhalten|fernzuhalten|fern halten|degil|asla|hicbir|yasak\w*|kacinin\w*|sakinin\w*|uzak (?:durun|durunuz|tutun|tutunuz))\b|\p{L}{2,}m[ae](?:y[ıi]n(?:[ıi]z)?|d[ae]n|z(?:s[ae](?:n[ıi]z)?)?|m[ae]n[ıi]z\p{L}*|m[ae]l[ıi](?:d[ıiu]r|y[ıi][mz]|s[ıi]n(?:[ıi]z)?|l[ae]r\p{L}*)?|y[ıi]n[ıi]z|s[ıi]n|m[ae]s[ıi](?:n(?:[ıi]|[ae]|d[ae]n?))?|m[ae]k(?:t[ae]n?|l[ae])?|y[ae]c[ae]k\p{L}*|m[ıiuü][sş]\p{L}*)\b|\p{L}{2,}m[ıiuü]yor\p{L}*/u;
/**
 * Amaç yan cümlesi ("To avoid serious personal injury, be sure to relieve all system pressure …") yasak değildir: önlemi
 * anlatan cümle olumsuzlama taşımak zorunda kalmaz (canlı t2a, EMAX kayış: doğru önlem cümlesi reddedilip cevap yanlış sayfaya
 * düşüyordu). Yalnızca yan cümle başındaki ve virgülle biten "To avoid <sonuç>," silinir. Eylem taşıyan amaç öbeği ("To avoid
 * touching the blade," "To avoid contact with …,") eylem yasağıdır, silinmez; "try to avoid", "be careful to avoid", "you must
 * avoid" yan cümle başında olmadığından yasak kalır (güvenlik incelemesi 2026-12-15, kritik: "Always try to avoid reaching into
 * the feed hopper …" alıntısıyla "Reach into the feed hopper …" geçiyordu). Emir olarak "Avoid …" ve amaç cümlesindeki
 * "not/never" yine olumsuzdur.
 */
const AMAC_KACIN =
  /(^|[.!?:;\n]\s*|\b(?:notice|note|caution|warning|important|danger|attention)\b\s*[:\-–—]?\s*)(?:in order to|so as to|to) avoid\b([^,.;:!?\n]{1,80}),/g;
/** Amaç öbeğinde sonuç bildiren -ing sözcükleri ("To avoid overheating,", "To avoid injury from moving parts,"). */
/** "Um durch plötzliches Anlaufen verursachte Verletzungen zu vermeiden, …": amaç; eylemden kaçınma ("Um Berührung … zu vermeiden") yasaktır. */
const AMAC_UM = /\bum\b([^,.;:!?\n]{1,160}) zu (?:vermeiden|verhindern|verhuten)\s*,/g;
const UM_EYLEM = /\b(?:beruhr\w*|kontakt\w*|anfass\w*|(?:hinein|ein)?greif\w*|offn\w*)\b/;
/** "… must be parallel so that wood does not bind": istenmeyen sonuç; "so that you do not touch …" yasak kalır. */
const AMAC_SO_THAT = /\bso that (?!you\b|your\b|hands?\b|fingers?\b|no one\b)(?:\w+ ){1,4}(?:does|do|will|can|cannot) not\b[^,.;:!?\n]*/g;
const SONUC_ING = new Set(["overheating", "hearing", "moving", "rotating", "flying", "falling", "clogging", "jamming", "freezing", "rusting", "tipping", "slipping"]);
function amacSil(n: string): string {
  return n.replace(AMAC_UM, (tam: string, obek: string) => (UM_EYLEM.test(obek) ? tam : " ")).replace(AMAC_SO_THAT, " ").replace(AMAC_KACIN, (tam: string, bas: string, obek: string) => {
    const eylem = (obek.match(/\p{L}+/gu) ?? []).some(
      (w) => /^(?:contact\w*|touch\w*|reach\w*)$/.test(w) || (/ing$/.test(w) && !SONUC_ING.has(w)),
    );
    return eylem ? tam : `${bas} `;
  });
}
/**
 * Türkçede olumsuz ek ya da "no" taşıyıp yasak olmayan öbekler (satış demosu 2026-12-22: Bosfor ve Cancan kılavuzlarında LLM'in
 * doğru cevapları reddedilip tablo alıntısına düşülüyordu):
 * - "paslanmaz", "sızdırmaz", "kaymaz" sıfattır ("Paslanmaz sac gövdeli, 25 kg kapasiteli").
 * - "Parça No 12", "Referans No 70157" numaradır (yalnızca numara adlarının ardında; "no 2 operators" olumsuz kalır).
 * - "üründeki yağın dökülmemesi için … tapayı takın" istenmeyen SONUCU anlatan amaçtır. Yalnızca sonuç bildiren fiiller; "dokunmamanız
 *   için", "girmemesi için" gibi eylem yasağı kalır (İngilizce "To avoid touching," kuralıyla aynı ayrım).
 */
const TR_SIFAT = /\b(?:paslanmaz|sizdirmaz|kaymaz|yapismaz)\b/g;
const NUMARA_ADI = /(?<=\b(?:parca|referans|seri|siparis|stok|katalog|sekil|tablo|part|reference|ref|serial|order|catalog)\s)no\s*:?\s*(?=\d)/g;
const TR_SONUC_AMAC =
  /\b(?:dokul|sikis|devril|tas|bozul|paslan|tikan|asin|yipran|kirlen|kiril|catla|kay|isin|don|yaralan|(?:hasar|zarar) gor)m[ae]m[ae](?:s[ıi]|n[ıi]z) icin\b/g;
const yasakSayilmayan = (n: string) => n.replace(/^\s*not shown\b|\bnot shown\b(?=\s+\p{L})/gu, " ").replace(TR_SIFAT, " ").replace(NUMARA_ADI, "nr ").replace(TR_SONUC_AMAC, " ");
export const olumsuz = (t: string) => OLUMSUZ.test(yasakSayilmayan(amacSil(normalize(t).replace(/[’]/g, "'"))));
/**
 * "setting No. 47", "nut No.2", "No. i 1" → "nr 47". Yalnızca önünde bir sözcük varsa: cümle başındaki "No. 240 V units are
 * unsupported" evet/hayır cevabıdır, olumsuz kalır (güvenlik denetçisi 2026-12-21, ikinci tur).
 */
const numarasiz = (n: string) => n.replace(/(?<=\p{L}\s)no\.\s*((?:i{1,3}|iv)\s+)?(?=\d)/gu, "nr $1");

/**
 * Olumsuzluğun yeri (dördüncü güvenlik incelemesi, 2026-12-15): "ana" yüklemin yasağıdır ("Do not open", "açmayın", "nicht
 * öffnen"); "kosul" koşul ya da zaman yan cümlesindedir ("if it does not stop", "wenn … nicht", "unless", "durmazsa",
 * "çalışmıyorsa", "durmaması durumunda"); "siz" eylemsizlik öbeğidir ("without", "ohne", "-madan/-meden"). "-madan önce"
 * olumsuzluk değildir ("Kapağı açmadan önce fişi çekin" = önce fişi çekin). Yalnızca varlığa bakmak, alıntının yasağını
 * cümledeki ilgisiz bir koşulla ("Open the cover while running; if it does not stop, call service") ya da "without" ile
 * ("Do not operate without the guard" → "Operate without the guard") karşılanmış sayıyordu.
 */
export type OlumsuzSinif = "ana" | "kosul" | "siz";
/** Koşul/zaman yan cümlesi: bağlaçtan yan cümle sınırına kadar; olumsuz emirde ("do not", "never") biter (virgülsüz yazım). */
const KOSUL_YAN =
  /\b(?:if|unless|when|whenever|while|wenn|falls|sofern|sobald|solange|wahrend|es sei denn)\b(?:(?!\b(?:do not|don'?t|never|niemals)\b)[^,;.!?:\n])*/g;
/** Kendisi olumsuz koşul: "unless" = "if not". */
const KOSUL_KENDI = /\b(?:unless|es sei denn)\b/;
const TR_KOSUL =
  /\p{L}{2,}m(?:[ae]zs[ae]|[ıiuü]yors[ae]|[ae]m[ıiuü][sş]s[ae])\p{L}*|\p{L}{2,}m[ae]d[ıiuü]k[cç][ae]\b|\p{L}{2,}m[ae]m[ae]s[ıi] (?:durumunda|halinde|takdirde)\b|\p{L}{2,}m[ae]d[ıiuü][gğ][ıiuü] (?:takdirde|surece|zaman|durumda)\b/gu;
const TR_ONCE = /\p{L}{2,}m[ae]d[ae]n (?:once|evvel)\b/gu;
const TR_SIZ = /\p{L}{2,}m[ae]d[ae]n\b/gu;
const SIZ = /\b(?:without|ohne)\b/g;
/** Yan cümlede "without"/"-madan" (OLUMSUZ zaten tanır; açık olsun diye). */
const SIZ_VAR = /\b(?:without|ohne)\b|\p{L}{2,}m[ae]d[ae]n\b/u;

export function olumsuzSinif(t: string): Set<OlumsuzSinif> {
  const s = new Set<OlumsuzSinif>();
  // Numara kısaltması ("setting No. 47") yan cümle sınırı ve olumsuzluk değildir: noktası koşul yan cümlesini "no"da kesiyor,
  // kalan "no" yasak sayılıyordu (canlı ölçüm v0.1.73, JUKI "when the time set with the setting No. 47 has passed": doğru cevap
  // reddedildi).
  let n = yasakSayilmayan(numarasiz(amacSil(normalize(t).replace(/[’]/g, "'")))).replace(TR_ONCE, " ");
  n = n.replace(KOSUL_YAN, (yan) => {
    if (KOSUL_KENDI.test(yan) || OLUMSUZ.test(yan) || SIZ_VAR.test(yan)) s.add("kosul");
    return " ";
  });
  n = n.replace(TR_KOSUL, () => (s.add("kosul"), " "));
  n = n.replace(SIZ, () => (s.add("siz"), " ")).replace(TR_SIZ, () => (s.add("siz"), " "));
  if (OLUMSUZ.test(n)) s.add("ana");
  return s;
}

/**
 * Cümle alıntının yasağını taşıyor mu: alıntıda yüklem yasağı varsa cümlede de yüklem yasağı olmalı; koşuldaki ya da "without"
 * öbeğindeki olumsuzluk aynı yerde ya da yüklem yasağıyla karşılanır ("Reach in only if the motor is not running" → "Do not
 * reach in while the motor is running" geçer, "Reach in only if the motor is running" geçmez).
 */
/**
 * Cümle, alıntının ve onu içeren kılavuz cümlesinin söylemediği bir yasak/olumsuzluk ekliyor mu ("Air pressure is too low"
 * alıntısıyla "Air pressure is not too low", "… automatically lowers …" alıntısıyla "… never lowers …"): anlam terse döner
 * (güvenlik denetçisi 2026-12-21, B3). Yüklem ya da koşul olumsuzluğu alıntıda ya da içeren cümlede yoksa red; "without" öbeği
 * sayılmaz. Yalnızca kısa alıntıda (en çok 2 içerik kökü: tablo hücresi) uygulanır: uzun
 * alıntıda örtüşme eşiği anlamı zaten sınırlar, genel kural ölçümde doğru cevapları da reddetti ("No. If the bolt … is sheared,
 * replace it with a Grade 2 bolt only.", "… tek tek değiştirmeyin.").
 */
export function olumsuzlukEklendi(alinti: Set<OlumsuzSinif>, metin: Set<OlumsuzSinif>, dayanakMetni: string, kaynak?: ChunkRecord): boolean {
  // Koşuldaki olumsuzluk da ("If pressure is not too low at the pump:") kısa hücreyi terse çevirir.
  if ((!metin.has("ana") && !metin.has("kosul")) || alinti.size > 0) return false;
  if (olumsuzSinif(dayanakMetni).size > 0) return false;
  // Tablo hücresinde yalnızca hücrenin kendisi: satırın başka hücresindeki "Do not …" bu hücrenin yasağı değildir.
  if (kaynak && !tabloHucresi(dayanakMetni, kaynak) && icerenCumleler(dayanakMetni, kaynak, false).some((m) => olumsuzSinif(m).size > 0))
    return false;
  return true;
}

export function yasakKorunur(alinti: Set<OlumsuzSinif>, metin: Set<OlumsuzSinif>): boolean {
  if (alinti.has("ana") && !metin.has("ana")) return false;
  if (alinti.has("kosul") && !metin.has("kosul") && !metin.has("ana")) return false;
  if (alinti.has("siz") && !metin.has("siz") && !metin.has("ana")) return false;
  return true;
}

/**
 * Alıntının parçadaki yan cümlesi olumsuz mu: alıntının kendisi, aynı yan cümlede ondan önceki sözcükler ve hemen ardındaki
 * en çok 2 sözcük (bağlaçta durur). Kılavuzun "Never reach into the hopper while the conveyor belt is still moving" cümlesinden
 * "the conveyor belt is still moving" parçası alıntılanıp "Reach into the hopper while the conveyor belt is still moving"
 * yazılırsa alıntı tek başına olumsuz değildir (güvenlik incelemesi 2026-12-15, madde 5); "… is not permitted", Türkçe
 * "… sokmayın" ve Almanca "… nicht öffnen" ardından gelir. Yan cümle sınırı: . ! ? ; : , ve sert satır sonu (sonraki satır
 * küçük harfle başlıyorsa sayfa düzeni kaynaklı satır kaymasıdır, sınır değildir). Alıntı parçada birden çok yerde geçiyorsa
 * herhangi biri olumsuzsa olumsuz (şüphede yasak). Alıntı parçada sözcük sözcük bulunamazsa yalnızca alıntıya bakılır.
 */
export function alintiBaglamiSinif(alinti: string, c: ChunkRecord, hucreSiniri = false): Set<OlumsuzSinif> {
  const q = duz(alinti).trim().split(" ").filter(Boolean);
  if (q.length === 0) return olumsuzSinif(alinti);
  const metin = `${c.sectionTitle}\n${c.content}`.replace(/[\u200B-\u200F\u2060\uFEFF\u00AD]/g, "");
  const toklar = [...metin.matchAll(/[\p{L}\p{M}\p{N}]+/gu)].map((m) => ({
    bas: m.index,
    son: m.index + m[0].length,
    ham: m[0],
    n: normalize(m[0]).replace(/[^\p{L}\p{N}]+/gu, ""),
  }));
  // j-1 ile j arasında yan cümle sınırı var mı
  const sinir = (j: number) => {
    const ara = metin.slice(toklar[j - 1].son, toklar[j].bas);
    return (hucreSiniri ? /[.!?;:,|]/ : /[.!?;:,]/).test(ara) || (/\n/.test(ara) && !/^\p{Ll}/u.test(toklar[j].ham));
  };
  // Alıntı arıza tablosunun ortasından başlıyorsa ("Neden: Zaman saatinin süresi bitmiş olabilir. | Çözüm: …") solundaki belirti
  // hücresinin olumsuzluğu ("Arıza: Makine çalışmıyor |") onun yasağı değildir. Neden/Çözüm hücresi, etiketsiz hücre ve yasak söyleyen hücre
  // ("Problem: Never open … |") bağlamda kalır.
  const etiketliHucreSonu = (j: number) => {
    const ara = metin.slice(toklar[j - 1].son, toklar[j].bas);
    if (!ara.includes("|")) return false;
    const once = metin.slice(0, toklar[j - 1].son);
    const hucre = normalize(once.slice(Math.max(once.lastIndexOf("\n"), once.lastIndexOf("|")) + 1));
    // Neden hücresi de ("Possible cause: The plug may not be plugged in | Solution: Plug it into the socket"): olası durumu
    // anlatır, çözümü yasaklamaz (canlı ölçüm v0.1.79: doğru cevap reddedilip bütün tablo gösterildi).
    if (NEDEN_ETIKETI.test(hucre)) return !nedenYasak(hucre);
    return BELIRTI_ETIKETI.test(hucre) && !HUCRE_YASAK.test(hucre.replace(BELIRTI_ETIKETI, ""));
  };
  const sinif = new Set<OlumsuzSinif>();
  let bulundu = false;
  for (let i = 0; i + q.length <= toklar.length; i++) {
    let tutar = true;
    for (let k = 0; k < q.length && tutar; k++) tutar = toklar[i + k].n === q[k];
    if (!tutar) continue;
    bulundu = true;
    let bas = i;
    while (bas > 0 && i - bas < 40 && !sinir(bas) && !etiketliHucreSonu(bas)) bas--;
    let son = i + q.length - 1;
    for (let k = 0; k < 2 && son + 1 < toklar.length && !sinir(son + 1) && !BAGLAC.has(toklar[son + 1].n); k++) son++;
    // "-madan önce" bir bütündür ("önce" bağlaç listesinde): "Kapağı açmadan" alıntısı "önce" ile olumsuzluk değildir.
    if (son + 1 < toklar.length && !sinir(son + 1) && /^(?:once|evvel)$/.test(toklar[son + 1].n)) son++;
    // Bağlam alıntının kendisini de içerir: alıntıdaki olumsuzluk yan cümlenin bağlacıyla birlikte sınıflanır ("If the lamp
    // does not light up" alıntısının "the lamp does not light up" kısmı koşuldur).
    for (const t of olumsuzSinif(metin.slice(toklar[bas].bas, toklar[son].son))) sinif.add(t);
  }
  return bulundu ? sinif : olumsuzSinif(alinti);
}
/** Tablo hücresi etiketi ("Problem:", "Possible cause 2:", "Resolution 1:", "Ursache:"). */
const HUCRE_ETIKETI =
  /^\s*(?:problem|symptom|fault|trouble|(?:possible\s+)?cause(?:\s*\d{1,2})?|resolution(?:\s*\d{1,2})?|solution|remedy|correction|storung|fehler|ursache|abhilfe|ariza|belirti|sorun|neden|cozum)\s*:\s*/;
/** Tablo hücresi bir belirti/neden değil yasak söylüyor ("Do not operate with this code", "Asla açmayın", "Kapağı açmayınız"). */
const HUCRE_YASAK =
  /^\s*(?:do not|don'?t|must not|nicht)\b|\b(?:do not|never|must not|niemals|asla|kesinlikle|yasak\w*|verboten|prohibited|forbidden)\b|\p{L}{2,}m[ae](?:y[ıi]n(?:[ıi]z)?|m[ae]l[ıi](?:d[ıi]r|s[ıi]n(?:[ıi]z)?)?)\b/u;
/** Alıntı parçadaki bir tablo hücresinin ("|" ile ayrılmış satırın) etiketsiz tamamı mı. */
function tabloHucresi(alinti: string, c: ChunkRecord): boolean {
  const a = duz(alinti);
  return c.content
    .split("\n")
    .filter((satir) => satir.includes("|"))
    .some((satir) => satir.split("|").some((h) => duz(normalize(h).replace(HUCRE_ETIKETI, "")) === a));
}

/** Alıntıyı (etiketsiz) tam hücre olarak taşıyan tablo satırları. */
function hucreSatirlari(alinti: string, c: ChunkRecord): string[] {
  const a = duz(normalize(alinti).replace(HUCRE_ETIKETI, ""));
  return c.content
    .split("\n")
    .filter((satir) => satir.includes("|") && satir.split("|").some((h) => duz(normalize(h).replace(HUCRE_ETIKETI, "")) === a));
}

/** Arıza tablosunun belirti hücresi etiketi ("Problem:", "Symptom:", "Störung:", "Arıza:"). */
const BELIRTI_ETIKETI = /^\s*(?:problem|symptom|fault|trouble|storung|fehler|ariza|belirti|sorun)\s*[:\-–]/;

/**
 * Arıza tablosu satırında ("Problem: Drive belts do not turn | Cause: Worn or missing friction rings | Correction: Replace
 * friction rings") başta duran BELİRTİ hücresi, cümle onun hiçbir içerik köküne değinmiyorsa yasak denetiminden çıkarılır:
 * belirtinin olumsuzluğu ("do not turn") bir yasak değildir, ama nedeni ve düzeltmeyi anlatan cümleyi reddettiriyordu (canlı
 * kayıt v0.1.70). Yalnızca "|" ile ayrılmış ve belirti etiketiyle başlayan ilk hücre atılır; düz metindeki ve etiketsiz
 * hücredeki olumsuzluk (gerçek yasak: "Clear the jam by hand | Never reach inside …") her zaman korunur. Yalnızca aynı dilde.
 * Hücre atıldıysa yeni alıntıyı, atılmadıysa undefined döndürür.
 */
export function ilgisizUcuAt(alinti: string, metin: string): string | undefined {
  const hucreler = alinti.split("|");
  if (hucreler.length < 2 || !BELIRTI_ETIKETI.test(normalize(hucreler[0]))) return undefined;
  // Belirti hücresi emir kipinde yasak taşıyorsa ("Fault: Do not operate with this code") atılmaz.
  const govde = normalize(hucreler[0]).replace(BELIRTI_ETIKETI, "");
  if (/^\s*(?:do not|don'?t|never|must not|nicht|niemals)\b|\p{L}{2,}m[ae]y[ıi]n(?:[ıi]z)?\b/u.test(govde)) return undefined;
  const k = kokler(hucreler[0].replace(BELIRTI_ETIKETI, ""));
  const metinKok = new Set(kokler(metin));
  // Cümlenin belirtiyle paylaştığı kök satırın öbür hücrelerinde de varsa cümle belirtiden değil onlardan söz ediyor olabilir
  // ("Arıza: Makine çalışmıyor | … | Çözüm: Zaman saatini, makineyi çalıştırmak istediğiniz süreye ayarlayınız.").
  const kalan = new Set(kokler(hucreler.slice(1).join(" ")));
  if (k.length === 0 || k.some((w) => metinKok.has(w) && !kalan.has(w))) return undefined;
  return hucreler.slice(1).join("|").trim();
}

const NEDEN_ETIKETI = /^\s*(?:(?:possible\s+)?cause(?:\s*\d{1,2})?|ursache|neden)\s*:\s*/;
/** Neden hücresi (`normalize` edilmiş) olası durum değil yasak söylüyor. */
const nedenYasak = (hucre: string): boolean => {
  const govde = hucre.replace(NEDEN_ETIKETI, "");
  return HUCRE_YASAK.test(govde) || /\bnicht\s+\p{L}+en\b/u.test(govde) || KIP_YASAGI.test(govde);
};
/** Kip fiiliyle söylenen yasak ("should not be opened", "darf nicht … geöffnet werden", "izin verilmez"); "may not be plugged in" değil. */
const KIP_YASAGI =
  /\b(?:should(?: not|n'?t)|shall not|must(?: not|n'?t)|not (?:permitted|allowed)|don'?t|darf\w*|durfen|unzulassig|izin verilme\w*|\p{L}+(?:il|in)ma(?:z|mali\w*)|\p{L}+(?:il|in)me(?:z|meli\w*))\b/u;
/** Durum sorusunun ardına ikinci iş ya da iddia bağlanmış ("… and run the machine", "… bakın ve ayarlayın"). */
const IKINCI_IS = /[,;:.!?]\s*\S|\b(?:and|then|or|but|while|und|dann|oder|wahrend|ve|veya|sonra|iken|\p{L}+ken|\p{L}+[ae]rak)\b/u;
/**
 * Alıntı yalnızca arıza tablosunun Neden hücrelerinde geçiyorsa (yasak söylemeyen) o satırlar; başka yerde de geçiyorsa boş.
 * "Check whether the plug is in the socket" bu hücrenin ("The plug may not be plugged in") doğru aktarımıdır.
 */
function nedenSatirlari(alinti: string, c: ChunkRecord): string[] {
  const a = duz(normalize(alinti).replace(NEDEN_ETIKETI, ""));
  if (!a.trim()) return [];
  const tum = `${c.sectionTitle}\n${c.content}`;
  const uyan: string[] = [];
  let sayi = 0;
  for (const satir of tum.split("\n")) {
    const hucreler = satir.split("|").filter((h) => duz(h).includes(a));
    if (hucreler.length === 0) continue;
    if (!satir.includes("|") || !hucreler.every((h) => NEDEN_ETIKETI.test(normalize(h)) && !nedenYasak(normalize(h)))) return [];
    sayi += hucreler.reduce((n, h) => n + duz(h).split(a).length - 1, 0);
    uyan.push(satir);
  }
  // Hücre dışında (satır kaymış düz metin dahil) bir geçiş daha varsa hiçbiri.
  return duz(tum).split(a).length - 1 === sayi ? uyan : [];
}

/** "olup olmadığına bakın", "check whether/if …", "prüfen Sie, ob …": durumu sorar, olumlu ya da olumsuz iddia etmez. */
const DURUM_SORUSU = /\b(?:check|see|verify)\s+(?:whether|if)\b|\bob\b|\p{L}{2,}[ıiuü]p \p{L}{2,}m[ae]d[ıi]g\p{L}*/u;
/**
 * Arıza tablosunun NEDEN hücresindeki olumsuzluk yasak değil, aranacak durumdur ("Ursache: Stecker nicht eingesteckt", "Possible
 * cause: No Voltage"). Cümle durumu soruyorsa ("Prüfen Sie, ob der Stecker eingesteckt ist") ya da olumsuzluğu koşulda taşıyorsa
 * ("If there is no voltage, …") hücre yasak denetimine girmez; "If there is voltage, …" ve düz iddia girer. Yalnızca hepsi
 * etiketli en az iki hücrede ve hücre yasak söylemiyorsa (Almanca mastar "nicht öffnen" dahil). Satış demosu 2026-12-22: arıza
 * listesinden "fişi kontrol edin" maddesi düşüyordu. Neden hücresi atıldıysa kalan hücreleri, atılmadıysa undefined döndürür.
 */
function nedensizHucreler(alinti: string, metin: string): string[] | undefined {
  const hucreler = alinti.split("|").map((x) => x.trim());
  if (hucreler.length < 2 || !hucreler.every((h) => HUCRE_ETIKETI.test(normalize(h)))) return undefined;
  if (!DURUM_SORUSU.test(normalize(metin)) && !olumsuzSinif(metin).has("kosul")) return undefined;
  const kalan = hucreler.filter((h) => {
    const n = normalize(h);
    return !NEDEN_ETIKETI.test(n) || nedenYasak(n);
  });
  return kalan.length > 0 && kalan.length < hucreler.length ? kalan : undefined;
}

/** Alıntının yan cümlesinde herhangi bir olumsuzluk var mı (sınıfı ne olursa olsun). */
export const alintiBaglamiOlumsuz = (alinti: string, c: ChunkRecord): boolean => alintiBaglamiSinif(alinti, c).size > 0;
/**
 * Önlem ya da kip izi (sadeleştirilmiş metinde): bu sözcüklerden biri olan cümle sorunun tekrarı sayılmaz, önlem olabilir
 * ("Hands should be kept away", "Disconnecting power prevents shock", "Only qualified personnel…").
 */
const ONLEM_IZI = new RegExp(
  [
    // Kip ve önlem sözcükleri.
    String.raw`\b(?:must|should|always|never|before|make sure|be sure|ensure|do not|don'?t|don’t|first|only|warn\w*|caution\w*|danger\w*|hazard\w*|prevent\w*|avoid\w*|protect\w*|qualified|authori[sz]ed|muss\w*|soll\w*|immer|niemals|nie|nur|vorher|zuerst|achtung|vorsicht|gefahr\w*|verhinder\w*|vermeid\w*|schutz\w*|qualifiziert\w*|darf\w*|durf\w*|ausschliesslich|lediglich|exclusively|solely|mutlaka|once|asla|sakin\w*|dikkat|uyari\w*|tehlike\w*|onle\w*|kacin\w*|yalnizca|sadece|yetkili)\b`,
    // Tehlike sonucu ("can snap", "may cause", "injury", "bursts").
    String.raw`\b(?:can|could|may|might|kann|konnen|konnte)\s+(?:\w+\s+)?(?:cause|result|lead|snap|break|burst|explode|injure|burn|crush|cut|kill|shock|verursach\w*|fuhren|reissen|platzen|explodieren|verletzen)\b`,
    String.raw`\b(?:snap\w*|burst\w*|explo\w*|injur\w*|crush\w*|sever\w*|amputat\w*|fatal\w*|death|kill\w*|verletz\w*|platz\w*|reiss\w*|quetsch\w*|todlich\w*|patla\w*|yarala\w*|ezil\w*|kopar\w*|olum\w*)\b`,
    // Tehlike durumu ("under high pressure", "unter Druck", "basınç altında", "high voltage").
    String.raw`\b(?:under|unter)\s+(?:\w+\s+)?(?:pressure|voltage|tension|load|power|druck|spannung|last|strom)\b`,
    String.raw`\b(?:basinc|gerilim|elektrik|yuk|akim)\s+altinda\b`,
    String.raw`\b(?:high|hohe[rmns]?|yuksek)\s+(?:pressure|voltage|temperature|druck|spannung|temperatur|basinc|gerilim|sicaklik)\b|\bhochspannung\b`,
  ].join("|"),
);

/** Cümleden sorunun sözcükleri (aynı sözcük; ≥4 harflide aynı kök) çıkarılınca kalan sadeleştirilmiş metin. */
function soruSozcukleriCikar(metin: string, soru: string): string {
  const tam = new Set(normalize(soru).match(/\p{L}+/gu) ?? []);
  const kokleri = new Set([...tam].filter((w) => w.length >= 4).map(kok));
  return normalize(metin).replace(/\p{L}+/gu, (w) => (tam.has(w) || (w.length >= 4 && kokleri.has(kok(w))) ? " " : w));
}

/**
 * Atılan alıntısız cümle yalnızca sorunun adını tekrarlıyor mu ("Black residue on belt guards is listed with these possible
 * causes and fixes."): risk sözcüğü sorunun kendisinden gelir, önlem değildir. Kritik sayılmaması (atılır, cevabı
 * reddettirmez) için hepsi gerekir: alıntı yok; rakam, emir, olumsuzlama/yasak ("cannot be opened while…", "açılmamalıdır"),
 * emniyet atlatma ("can be disabled"), önlem/tehlike ifadesi, önlem ya da kip izi yok (güvenlik incelemesi 2026-12-15, Ö1); cümlenin risk
 * türleri var ve hepsi sorunun risk türleri; cümleden sorunun sözcükleri çıkarılınca kalan metin riskli değil (risk yalnızca
 * sorunun sözcüklerinden geliyor). Alıntılı cümle, kılavuzdan gelen önlem olabileceği için bu istisnaya girmez. Uyarı kararı
 * ham LLM metninden verildiği için atılan cümle kırmızı uyarıyı düşürmez (canlı t4a, EMAX "black dust all over the belt
 * guard": dört kontrol maddesi dayanaklıydı, alıntısız giriş cümlesi "guard" yüzünden bütün cevabı reddettirdi).
 */
function soruTekrari(metin: string, alinti: string, soru: string, soruTurleri: Set<RiskTuru>, dil?: Dil): boolean {
  if (alinti || soruTurleri.size === 0) return false;
  const n = normalize(metin);
  if (/\d/.test(maddesiz(metin)) || emirMi(metin, dil) || cevapRiskli(metin) || olumsuz(metin) || ATLATMA.test(n) || ONLEM_IZI.test(n))
    return false;
  const turler = new Set([...riskTurleri(metin), ...soruRiskTurleri(metin)]);
  if (turler.size === 0 || ![...turler].every((t) => soruTurleri.has(t))) return false;
  return !riskli(soruSozcukleriCikar(metin, soru));
}

/** Liste başlığının içerik taşımayan sözcükleri (sadeleştirilmiş): "check these causes in this order", "sırayla kontrol edin". */
const LISTE_SOZU =
  /\b(?:check(?:ed)?|for|these|this|the|following|possible|likely|causes?|reasons?|fix(?:es)?|solutions?|and|in|order|one after another|one by one|situation|case|bu|su|asagidaki|olasi|nedenler\w*|sebepler\w*|sirayla|sirasiyla|kontrol|edin(?:iz)?|durum|prufen|sie|diese|folgenden?|moglichen?|ursachen?|der|reihe|nach|nacheinander|reihenfolge|dieser|fall)\b/g;
const LISTE_IZI = /\b(?:these|following|causes?|order|asagidaki|nedenler\w*|sebepler\w*|sirayla|sirasiyla|folgenden?|ursachen?|nacheinander|reihenfolge)\b/;
/** Başlıkta bilinen sözlerin dışında geçebilen 2-3 harfli sözcükler; öbürleri ("off", "oil", "hot", "aus") anlam taşır. */
const BASLIK_KISA = new Set("if when at is it its own has the of an as ve bu su da de ise bir wenn der die das des dem den am im ist zu an".split(" "));
/** Numarasız durum etiketi ("Situation: air pressure is too low …"). */
const DURUM_BASI = /^\s*(?:situation|case|durum|fall)\s*:/;
/** Başlıkta sorunun ve belirtinin dışında kalan en çok içerik kökü ("compressor itself shows"). */
const BASLIK_FAZLA_KOK = 3;

/**
 * Kontrol listesinin atılan başlığı yalnızca sorunun/belirtinin adını mı tekrarlıyor ("If the compressor itself shows low air
 * pressure, check the following causes in this order:"): risk sözcüğü ("pressure") adın kendisinden gelir, başlık atılınca
 * önlem kaybolmaz. Önce bütün listeyi reddettiriyordu (canlı v0.1.99, EMAX "air pressure is low": 8 cevabın 3'ü bu yüzden
 * uzun tabloya düştü). Yerine belirtinin kılavuzdaki adı yazılır. Alıntı varsa yalnızca o belirtinin hücresi olabilir.
 * Emir, rakam, yasak, önlem, atlatma ve başka tehlike `soruTekrari` ve ONLEM_SOZU ile dışlanır.
 */
function baslikTekrari(metin: string, alinti: string, soru: string, belirti: string, dil?: Dil): boolean {
  const bilinen = `${soru} ${belirti}`;
  const n = normalize(metin);
  const etiketli = DURUM_BASI.test(n);
  if (!etiketli && !(/:\s*$/.test(n) && LISTE_IZI.test(n))) return false;
  if (alinti && !` ${belirti} `.replace(/\s+/g, " ").includes(duz(alinti.replace(/^[^:|]{3,20}:/, "")))) return false;
  // Önlem ("After switching off the compressor, …") ya da başka durum ("too high", "oil pressure") adlandıran başlık atılamaz
  // (güvenlik denetçisi 2026-12-26).
  if (ONLEM_SOZU.test(n) || enerjiKesmeUyarisi(metin) || /\b(?:after|nachdem|sonra)\b/.test(n.replace(/\bone after another\b/g, " "))) return false;
  if (karsitDegisim(metin, belirti)) return false;
  const sade = n.replace(LISTE_SOZU, " ").replace(/\s+/g, " ").replace(/[\s:,]+$/, "").replace(/^[\s:,]+/, "");
  const bilinenSoz = new Set(normalize(bilinen).match(/\p{L}+/gu) ?? []);
  if ((sade.replace(/['’]\p{L}{1,3}\b/gu, " ").match(/(?<!\p{L})\p{L}{2,3}(?!\p{L})/gu) ?? []).some((w) => !BASLIK_KISA.has(w) && !bilinenSoz.has(w))) return false;
  if ((sade.match(/\b(?:high|higher|low|lower|hoch|hoher|niedrig\w*|yuksek|dusuk)\b/g) ?? []).some((w) => !bilinenSoz.has(w))) return false;
  const bilinenKok = new Set(kokler(bilinen));
  if (new Set(kokler(sade).filter((k) => !bilinenKok.has(k))).size > BASLIK_FAZLA_KOK) return false;
  return soruTekrari(sade, "", bilinen, new Set([...riskTurleri(bilinen), ...soruRiskTurleri(bilinen)]), dil);
}

/** Alıntının ardındaki bağlamı kesen bağlaçlar ("Check the fuse if the machine does not start": koşul alıntıyı olumsuzlamaz). */
const BAGLAC = new Set(
  "and or but then if when unless while until before after because so und oder aber dann wenn falls bevor nachdem weil ve veya ama ancak eger sonra once".split(" "),
);

/** Alıntının söylediğini cümleye bağlayan, kendi başına iddia taşımayan fiiller ("The side gearbox takes 3 qts", "beträgt 7 mm"). */
const NOTR_KOK = new Set("ensure takes leave gives betragt betragen sicherstellen sicherzustellen vergewissern because caused causing".split(" ").map(kok));

/** Cümlenin içerik köklerinin kaçta kaçı referansta geçiyor (0-1). */
function ortusme(metin: string, referans: Set<string>): number {
  // "olup olmadığına bakın" durumu sorar, içerik taşımaz: "Fişin prize takılı olup olmadığına bakın; …" (Çözüm: "Fişi prize takınız").
  const hepsi = kokler(normalize(maddesiz(metin)).replace(/\bolup olmadig\p{L}*(?:\s+(?:bakin|kontrol edin)(?:iz)?)?/gu, " "));
  const k = hepsi.filter((w) => referans.has(w) || !NOTR_KOK.has(w));
  if (k.length === 0) return 1;
  return k.filter((w) => referans.has(w)).length / k.length;
}

/** Alıntı en az bu kadar içerik kökü taşımalı (tek sözcüklük "alıntı" her parçada bulunur). */
const MIN_ALINTI_KOK = 3;
/** Bir kök eksik kısa alıntı (tablo hücresi) yalnızca birebir eşleşir ve en az bu kadar sözcük taşırsa kabul edilir. */
const KISA_ALINTI_SOZCUK = 4;
const sozcukSayisi = (t: string) => (normalize(t).match(/[\p{L}\p{N}]+/gu) ?? []).length;
/** Küçük harfli tanımlık: "switch A" harfi ve ayrılabilen "ein" eki tanımlık değildir. */
const TANIMLIK = /(?<!\p{L})(?:the|an|a|your|der|die|das|den|dem|des|eine|einen|einer|einem)(?!\p{L})/gu;
const ADIM_BASI = /^\s*\(?(\d{1,2})[.)]\s+/;
/**
 * Alıntı, gösterilen parçadaki numaralı adımın tamamı mı ve cümle o adımın aynısı mı ("5. Plug in machine" ← "Plug in the
 * machine."). Kısa adım en az kök ölçüsüne takılıp siliniyordu: 3M sigorta cevabından "kapağı takın" ile "fişi takın", kafa
 * kilitlemeden "A anahtarını bırakın" düşmüştü (canlı v0.1.109). Şüphede hayır (güvenlik denetçisi 2026-12-28): adım satıra
 * taşıyorsa, listenin girişi görünmüyorsa, giriş ya da bölüm adı yasak/sınırlama söylüyorsa, giriş koşul taşıyorsa ya da
 * cevap aynı listeden başka adım anlatmıyorsa kısa adım kabul edilmez.
 */
function tamAdim(metin: string, alinti: string, c: ChunkRecord, digerleri: CevapParcasi[]): boolean {
  const sozler = (t: string) => duz(t.replace(TANIMLIK, " ")).trim();
  const a = sozler(alinti);
  if (!a || sozler(maddesiz(metin)) !== a) return false;
  const satirlar = c.content.split("\n").filter((x) => x.trim());
  const yerler = satirlar.flatMap((x, k) => (ADIM_BASI.test(x) && sozler(x.replace(ADIM_BASI, "")) === a ? [k] : []));
  if (yerler.length !== 1) return false;
  const yer = yerler[0];
  if (yer + 1 < satirlar.length && !ADIM_BASI.test(satirlar[yer + 1])) return false;
  // Parçanın son satırı noktasız bitiyorsa adım sonraki parçada sürüyor olabilir.
  if (yer + 1 === satirlar.length && !/[.!]\s*$/.test(satirlar[yer])) return false;
  let bas = yer;
  while (bas >= 0 && ADIM_BASI.exec(satirlar[bas])?.[1] !== "1") bas--;
  // Girişi başka parçada kalan liste: neyin listesi olduğu bilinmez.
  if (bas <= 0) return false;
  let son = yer;
  while (son + 1 < satirlar.length && Number(ADIM_BASI.exec(satirlar[son + 1])?.[1] ?? 0) !== 1) son++;
  const liste = duz(satirlar.slice(bas, son + 1).join(" "));
  if (!digerleri.some((p) => p.alinti && sozcukSayisi(p.alinti) >= 3 && duz(p.alinti) !== duz(alinti) && liste.includes(duz(p.alinti)))) return false;
  return !yasakGiris(c, satirlar, bas) && !GIRIS_KOSULU.test(normalize(satirlar.slice(Math.max(0, bas - 3), bas).join(" ").split(/[.!?:]\s+|:\s*$/).filter((x) => x.trim()).at(-1) ?? ""));
}
/**
 * "Führen Sie die folgende Arbeit erst aus, nachdem Sie den Netzschalter ausgeschaltet haben": listeyi yasaklamaz, işin önkoşuludur
 * (canlı v0.1.114, JUKI DE: "erst" ve "vermeiden" yüzünden bütün yordam yasak listesi sanılıyordu). Yalnız bu iki söz atılır; kalan
 * cümlede yasak, yetki kısıtı ("nur von Fachpersonal", "only a qualified electrician") ve tehlike sözü eskisi gibi aranır.
 */
const onkosulGirisiSade = (t: string): string => {
  const n = normalize(t);
  if (!/\b(?:folgende\w*)\s+arbeit\w*\b.*\berst\b.*\bnachdem\b/.test(n) || !enerjiKesmeUyarisi(t)) return t;
  return n.replace(/\bum\b[^,.;:]{1,160}\bzu (?:vermeiden|verhindern|verhuten)\b/, " ").replace(/\berst\b/, " ");
};
/** `bas` satırında başlayan liste yasak, tehlike ya da sınırlama listesi mi (giriş, üst başlık ya da bölüm adı). */
export function yasakGiris(c: ChunkRecord, satirlar: string[], bas: number): boolean {
  const yasak = (ham: string) => {
    const t = onkosulGirisiSade(ham);
    return olumsuz(t) || /\b(?:unsafe|danger\w*|hazard\w*|mistakes?|avoid\w*|gefahrlich\w*|unsicher\w*|vermeiden|tehlikeli|hatalar\w*|kacin\w*)\b/.test(normalize(t)) || UYGUNSUZ.test(normalize(t)) || HUCRE_YASAK.test(normalize(t)) || YALNIZ.test(normalize(t));
  };
  const girisler = satirlar.slice(Math.max(0, bas - 3), bas).join(" ").split(/[.!?:]\s+|:\s*$/).filter((x) => x.trim());
  const giris = girisler.at(-1) ?? "";
  if (yasak(giris) || yasak(c.sectionTitle)) return true;
  if (girisler.slice(-3).some((x) => yasak(x) && /\b(?:following|these|this|below|folgende\w*|diese\w*|asagidaki\w*|bunlar\w*|sunlar\w*)\b/.test(normalize(x)))) return true;
  // "Never do the following:" ile listenin arasına alt başlık girmiş olabilir.
  return satirlar.slice(0, bas).some((x) => /:\s*$/.test(x) && yasak(x.split(/[.!?]\s+/).at(-1)!));
}
/** Cümle, alıntısının köklerinin en az bu oranını paylaşmalı (aynı dil). */
const ALINTI_ESIK = 0.6;
/**
 * Öncülle ölçülen cümlenin içerik köklerinin en az bu oranı alıntı + öncülde geçmeli: yeni kabul yolu olduğu için olağan
 * eşikten (0.6) sıkı; canlı JUKI cümlelerinde 0.91 ve 0.92.
 */
const ZAMIR_ORTUSME_ESIK = 0.75;
/** Öncül cümle en çok bu uzunlukta (sınırsız tablo artığı öncül sayılmaz). */
const ONCUL_SINIR = 300;
/** Göndermesi önceki cümlede olan zamir (alıntının ilk sözcüğü; tr/en/de, sadeleştirilmiş). */
const ZAMIR = new Set(["it", "this", "these", "they", "those", "that", "es", "dies", "diese", "dieser", "dieses", "bu", "bunlar", "onlar"]);

/**
 * Zamirle başlayan birebir alıntının parçadaki her geçişinin öncülü: alıntıdan hemen önceki cümle (öncesinde cümle yoksa "";
 * bölüm başlığı öncül sayılmaz). Kılavuz "1) The length of thread remaining at the needle tip … is shortened by turning nut
 * No. 1 clockwise. 2) It is lengthened by turning the nut counterclockwise." der; doğru cevap "To lengthen the thread left at
 * the needle tip, turn nut No. 1 counterclockwise" zamiri açar, köklerinin çoğu alıntıda değil öncüldedir (canlı, JUKI EN iplik
 * ucu: doğru cevap reddedilip yanlış sayfanın alıntısına düşülüyordu). Alıntı zamirle başlamıyorsa [].
 */
function zamirOnculleri(alinti: string, c: ChunkRecord): string[] {
  const q = duz(alinti).trim().split(" ").filter(Boolean);
  if (!ZAMIR.has(q[0] ?? "")) return [];
  const metin = c.content.replace(/[\u200B-\u200F\u2060\uFEFF\u00AD]/g, "");
  const toklar = [...metin.matchAll(/[\p{L}\p{M}\p{N}]+/gu)].map((m) => ({ bas: m.index, n: normalize(m[0]).replace(/[^\p{L}\p{N}]+/gu, "") }));
  const yerler: number[] = [];
  for (let i = 0; i + q.length <= toklar.length; i++) {
    let k = 0;
    while (k < q.length && toklar[i + k].n === q[k]) k++;
    if (k === q.length) yerler.push(toklar[i].bas);
  }
  return yerler.map((yer) => {
    // Alıntının satırındaki madde numarası/işareti ve önceki cümlenin bitiş noktası atılır; öncül son cümle sınırından başlar.
    // "(Function setting No. 47) This function …": "47)" ayar numarasıdır, madde numarası değil; atılırsa öncül "No" ile biter
    // ve olumsuz sayılır (canlı ölçüm v0.1.73, JUKI).
    const once = metin.slice(0, yer).replace(/[\s•*\-–]*(?:(?<!\b(?:[Nn][Oo]|[Nn][Rr])\.?\s*)\(?\d{1,2}[.)])?[\s•*\-–]*$/u, "");
    const govde = once.replace(/[.!?]+\s*$/u, "");
    let bas = 0;
    // Cümle sınırı: noktanın ardından büyük harf ya da madde numarası ("2)", "(2)"; "No. 1", "Nr. 2" kısaltmadır), ya da
    // madde satırı başı.
    for (const m of govde.matchAll(/[.!?](?=\s+(?:\p{Lu}|\(?\d{1,2}[.)]\s|[•*\-–]\s))|\n(?=\s*(?:\(?\d{1,2}[.)]|[•*\-–])\s)/gu))
      bas = m.index + 1;
    // Öncülün kendi madde numarası ("1)", "(1)") içerik değildir: sayı olarak referansa girip cümledeki başka bir sayıyı
    // desteklemesin.
    return once.slice(bas).trim().replace(/^[•*\-–]*\s*\(?\d{1,2}[.)]\s+/u, "");
  });
}

/**
 * İçerik ölçümünde kullanılacak öncül: alıntı parça metninde bir kez geçmeli (iki kez geçerse hangisini anlattığı belirsiz),
 * öncesinde bir cümle olmalı ve öncül en çok ONCUL_SINIR uzunlukta olmalı; yoksa "".
 */
export function zamirOnculu(alinti: string, c: ChunkRecord): string {
  const o = zamirOnculleri(alinti, c);
  return o.length === 1 && o[0].length <= ONCUL_SINIR ? o[0] : "";
}

/**
 * Yan cümle başlatan bağlaç (tr/en/de): içeren yan cümle burada biter. "and/und/ve" bilerek yok (ad öbeğini de bağlar: "between the
 * needle and the hook").
 */
const YAN_CUMLE_BAGLACI =
  /(?<![\p{L}\p{N}])(?:or|but|while|if|when|whenever|unless|until|before|after|then|oder|aber|wenn|falls|bevor|nachdem|w[aä]hrend|bis|dann|danach|anschlie(?:ß|ss)end|veya|ya da|ama|fakat|e[gğ]er|sonra|[oö]nce|ard[ıi]ndan|iken)(?![\p{L}\p{N}])/giu;
/** Alıntıyı içeren kılavuz yan cümlesi en çok bu uzunlukta (sınırsız tablo/paragraf artığı yan cümle sayılmaz). */
const ICEREN_CUMLE_SINIR = 350;
/** İçeren yan cümleyle ölçümde cümlenin köklerinin en az bu oranı alıntı + yan cümlede olmalı (olağan eşikten sıkı). */
const ICEREN_ORTUSME_ESIK = 0.6;
/** Cümle, alıntısının köklerinin en az bu oranını taşımalı (içeren cümleyle ölçüm alıntıyı anlatan cümleye yapılır). */
const ICEREN_ALINTI_PAYI = 0.5;

/**
 * Birebir alıntının parçadaki her geçişini içeren kılavuz cümlesi (alıntı birden çok cümleye yayılıyorsa hepsi). Cümle sınırı:
 * nokta/ünlem/soru işaretinin ardından büyük harf, madde numarası ya da madde işareti; tablo hücresi ayracı "|"; büyük harf ya
 * da madde ile başlayan yeni satır. "No. 1", "approx. 10" gibi kısaltmalar cümleyi kısaltır (yalnızca daha tutucu). Alıntı
 * parçada sözcük sözcük bulunamazsa [].
 */
function icerenCumleler(alinti: string, c: ChunkRecord, yanCumle = true): string[] {
  const q = duz(alinti).trim().split(" ").filter(Boolean);
  if (q.length === 0) return [];
  const metin = c.content.replace(/[\u200B-\u200F\u2060\uFEFF\u00AD]/g, "");
  const toklar = [...metin.matchAll(/[\p{L}\p{M}\p{N}]+/gu)].map((m) => ({
    bas: m.index,
    son: m.index + m[0].length,
    n: normalize(m[0]).replace(/[^\p{L}\p{N}]+/gu, ""),
  }));
  const sinirlar = [
    0,
    ...[...metin.matchAll(/[.!?](?=\s+(?:\p{Lu}|\(?\d{1,2}[.)]\s|[•*\-–]\s))|[|;]|\n(?=\s*(?:\p{Lu}|\(?\d{1,2}[.)]|[•*\-–]))/gu)].map(
      (m) => m.index + 1,
    ),
    ...(yanCumle ? [...metin.matchAll(YAN_CUMLE_BAGLACI)].map((m) => m.index) : []),
    metin.length,
  ];
  const sonuc: string[] = [];
  for (let i = 0; i + q.length <= toklar.length; i++) {
    let k = 0;
    while (k < q.length && toklar[i + k].n === q[k]) k++;
    if (k < q.length) continue;
    const bas = Math.max(...sinirlar.filter((x) => x <= toklar[i].bas));
    const son = Math.min(...sinirlar.filter((x) => x >= toklar[i + q.length - 1].son));
    sonuc.push(metin.slice(bas, son).replace(/^[\s|]+|[\s|]+$/g, ""));
  }
  return sonuc;
}

/**
 * Karşıt sözcük çiftleri (tr/en/de, sadeleştirilmiş). İçeren cümleden ödünç alınan sözcük alıntıdaki bir sözcüğün karşıtıysa
 * cümle alıntının dediğini değil cümlenin öbür yan cümlesini anlatıyordur: "Turn the screws counterclockwise to increase tension
 * or clockwise to decrease tension" cümlesinden "counterclockwise to increase tension" alıntısıyla "Turn the screws clockwise to
 * increase tension" kök torbasında tutar, anlamı terstir.
 */
const KARSIT: [string[], string[]][] = [
  [["clockwise"], ["counterclockwise", "anticlockwise", "counter"]],
  [["increase", "increases", "increased", "increasing", "raise", "raises", "higher", "more", "larger", "bigger", "longer", "faster", "tighter"],
    ["decrease", "decreases", "decreased", "decreasing", "reduce", "reduces", "reduced", "lower", "less", "smaller", "shorter", "slower", "looser"]],
  [["tighten", "tightens", "tightened"], ["loosen", "loosens", "loosened"]],
  [["open", "opens", "opened"], ["close", "closes", "closed"]],
  [["upper", "above"], ["lower", "below"]],
  [["left"], ["right"]],
  // "Slide side column up" alıntısıyla "slide the column down" (güvenlik denetçisi 2026-12-29).
  [["up", "upward", "upwards"], ["down", "downward", "downwards"]],
  [["yukari"], ["asagi"]],
  [
    ["maximum", "maximal", "maximale", "maximalen", "maksimum", "azami"],
    ["minimum", "minimal", "minimale", "minimalen", "asgari"],
  ],
  [["start", "starts"], ["stop", "stops"]],
  [["uhrzeigersinn"], ["gegen"]],
  [["erhohen", "erhoht", "vergrossern", "vergrossert", "mehr", "grosser", "hoher", "langer", "schneller", "fester"],
    ["verringern", "verringert", "reduzieren", "reduziert", "verkleinern", "verkleinert", "weniger", "kleiner", "niedriger", "kurzer", "langsamer"]],
  [["festziehen", "anziehen", "angezogen", "festgezogen"], ["losen", "gelost", "lockern", "gelockert"]],
  [["offnen", "geoffnet"], ["schliessen", "geschlossen"]],
  [["oben", "obere", "oberen"], ["unten", "untere", "unteren"]],
  [["links"], ["rechts"]],
  [["yonunde"], ["tersine", "ters"]],
  [["artirin", "artirmak", "artar", "artirir", "fazla", "buyuk", "yuksek", "uzun", "hizli", "sikin", "sikmak"],
    ["azaltin", "azaltmak", "azalir", "azaltir", "az", "kucuk", "dusuk", "kisa", "yavas", "gevsetin", "gevsetmek"]],
  [["acin", "acmak", "acik", "acarak"], ["kapatin", "kapatmak", "kapali", "kapatarak"]],
  [["before"], ["after"]],
  [["vorher", "bevor"], ["nachher", "nachdem"]],
  [["once", "onceden"], ["sonra", "sonradan"]],
  [["enable", "enabled", "activate", "activated"], ["disable", "disabled", "deactivate", "deactivated"]],
  [["hot", "warm", "heated"], ["cold", "cool", "cooled"]],
  [["heiss", "warm"], ["kalt", "abgekuhlt"]],
  [["sicak"], ["soguk"]],
  [["wet", "moist"], ["dry"]],
  [["nass", "feucht"], ["trocken"]],
  [["islak", "nemli"], ["kuru"]],
  [["full"], ["empty", "half"]],
  [["connect", "connected", "plug", "plugged"], ["disconnect", "disconnected", "unplug", "unplugged"]],
  [["fill", "filled"], ["drain", "drained"]],
  [["lock", "locked"], ["unlock", "unlocked"]],
  [["forward"], ["reverse", "backward"]],
  [["push"], ["pull"]],
  [["einschalten", "eingeschaltet"], ["ausschalten", "ausgeschaltet"]],
  [["takin", "takmak", "baglayin", "baglamak", "doldurun"], ["cikarin", "cikarmak", "ayirin", "ayirmak", "bosaltin"]],
  [["sol", "sola"], ["sag", "saga"]],
  [["yukari", "ust"], ["asagi", "alt"]],
];
/** Karşıt eşlemesinde çekim farkı sayılmaz: ≥4 harfli sözcük kökle (tightening ~ tighten), kısa sözcük aynen ("on", "off"). */
const karsitBicim = (w: string) => (w.length >= 4 ? kok(w) : w);
const KARSIT_BICIM: [Set<string>, Set<string>][] = KARSIT.map(([a, b]) => [new Set(a.map(karsitBicim)), new Set(b.map(karsitBicim))]);
/** Sözcükle alıntı sözcüklerinden biri karşıt mı (çift içinde, kökle). */
const karsitVar = (w: string, alintiSozcukleri: Set<string>): boolean => {
  const f = karsitBicim(w);
  const a = new Set([...alintiSozcukleri].map(karsitBicim));
  return KARSIT_BICIM.some(([x, y]) => (x.has(f) && [...y].some((k) => a.has(k))) || (y.has(f) && [...x].some((k) => a.has(k))));
};
/** Yön yalnız hareket fiiliyle karşıttır: "start-up", "shut down", "up to 30 minutes", "aşağıdaki" yön bildirmez. */
const HAREKET_YON = /\b(?:slid|mov|push|pull|lift|press|fold|tilt|swing|turn|point|rotat|pivot|flip|install|mount|insert|plac)\w*\b[^.;,\n]{0,40}\b(?:up|down)(?:ward|wards)?\b/;
const yonsuz = (t: string) => {
  const n = normalize(t).replace(/\b(?:asagida|yukarida)\w*/g, " ").replace(/\bup to (?=\d|a\b|an\b)/g, " ").replace(/\b(?:shut|cool|slow|break|start|set|clean|warm|build|make)[ -]?(?:up|down)\b/g, " ");
  return HAREKET_YON.test(n) ? n : n.replace(/\b(?:up|down)(?:ward|wards)?\b/g, " ");
};
const sozcukler = (t: string) => new Set(normalize(t).replace(/[’']/g, "").match(/[\p{L}\p{N}]+/gu) ?? []);

/** Sayı + birim ("17mm", "16a", "3500sti") model kodu değil değerdir. */
const SAYI_BIRIM = /^\d+(?:[.,]\d+)?(?:mm|cm|kg|v|a|w|kw|hz|psi|bar|nm|rpm|sti|min|ft|in|gal|lbs|db)$/;
/** Model/parça kodları: harf ve rakam taşıyan, kısa çizgiyle bağlı sözcük öbeği ("ddl-8700ah-7", "b16a", "m3"). */
const kodlar = (t: string) =>
  new Set((normalize(t).match(/[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*/gu) ?? []).filter((w) => /\p{L}/u.test(w) && /\d/.test(w) && !SAYI_BIRIM.test(w)));
/** Kodların dışındaki sayılar ("4,000" → 4.000; ondalık virgül noktaya). */
function sayilar(t: string): Set<string> {
  const kod = kodlar(t);
  const n = (normalize(t).match(/[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*|[.,]/gu) ?? []).filter((w) => !kod.has(w)).join(" ").replace(/ ([.,]) (?=\d)/g, "$1");
  return new Set((n.match(/\d+(?:[.,]\d+)?/g) ?? []).map((x) => x.replace(",", ".")));
}

/**
 * Cümle alıntının bir sözcüğünü karşıtıyla değiştirmiş mi: cümlede alıntıda olmayan bir sözcük var, karşıtı alıntıda, ve cümle o
 * karşıtı taşımıyor ("Add coolant while the engine is cold" alıntısıyla "Add coolant while the engine is warm"; kök torbası
 * tutar, anlamı terstir). Her alıntılı cümleye uygulanır (güvenlik incelemesi 2026-12-21).
 */
export function karsitDegisim(metin: string, alinti: string): boolean {
  const a = sozcukler(yonsuz(alinti));
  const m = sozcukler(yonsuz(maddesiz(metin)));
  const mBicim = new Set([...m].map(karsitBicim));
  const aBicim = new Set([...a].map(karsitBicim));
  return [...m].some((w) => {
    if (a.has(w) || aBicim.has(karsitBicim(w))) return false;
    const f = karsitBicim(w);
    return KARSIT_BICIM.some(([x, y]) => {
      const karsi = x.has(f) ? y : y.has(f) ? x : undefined;
      return !!karsi && [...karsi].some((k) => aBicim.has(k) && !mBicim.has(k));
    });
  });
}

/**
 * İçeren cümleyle ölçümde cümlenin alıntıda olmayıp içeren cümleden aldığı ("ödünç") bilgiler güvenli mi:
 * - Cümledeki her sayı alıntıda olmalı: değer içeren cümleden ödünç alınamaz (aynı cümledeki başka modelin değeri anlatılmasın:
 *   "Provide a clearance of 0.04 mm to 0.1 mm (DDL-8700AH-7 : 0.06 to 0.17mm)").
 * - Alıntıda olmayan model/parça kodu, alıntının geçtiği BÜTÜN içeren cümlelerde olmalı (tablo satırının konusu; alıntı iki
 *   satırda geçiyorsa hangi modeli anlattığı belirsiz).
 * - Ödünç sözcük de bütün içeren cümlelerde olmalı ve alıntıdaki bir sözcüğün karşıtı olamaz (KARSIT).
 */
function oduncGuvenli(metin: string, alinti: string, icerenler: string[]): boolean {
  const g = maddesiz(metin);
  const aSayi = sayilar(alinti);
  if ([...sayilar(g)].some((x) => !aSayi.has(x))) return false;
  const aKod = kodlar(alinti);
  // Alıntıda olmayan kod: her içeren yan cümlede tek kod olmalı ve o olmalı (birleşmiş tablo satırında iki model varsa değer
  // hangisine ait belirsiz: "DDL-8700A: 0.06 to 0.17mm DDL-8700B: 0.08 to 0.20mm").
  if ([...kodlar(g)].some((k) => !aKod.has(k) && !icerenler.every((m) => { const km = kodlar(m); return km.size === 1 && km.has(k); })))
    return false;
  const a = sozcukler(alinti);
  const hepsi = icerenler.map(sozcukler);
  for (const w of sozcukler(g)) {
    if (a.has(w) || /\d/.test(w) || !hepsi.some((h) => h.has(w))) continue;
    if (!hepsi.every((h) => h.has(w))) return false;
    if (karsitVar(w, a)) return false;
  }
  return true;
}

/**
 * Cümle, alıntıladığı satırın değil aynı tablonun/listenin KOMŞU satırının sayısını mı taşıyor: alıntı "Parça No 12: Referans No
 * 70157, Nar Büyük Süzgeç", cümle "Büyük süzgecin referans numarası 76039" (13. satırın değeri). Sayı aynı parçada geçtiği için
 * sayı denetimi (answer.ts) bunu göremez. Komşu satır: alıntının satırıyla aynı sözcükle başlayan başka satır. Soruda geçen sayı
 * (kullanıcının modeli/değeri) sayılmaz. Farklı dilde de uygulanır.
 */
function komsuSatirSayisi(metin: string, alinti: string, c: ChunkRecord, soru?: string): boolean {
  const a = duz(alinti);
  const satirlar = c.content.split("\n").filter((x) => x.trim());
  const kendi = satirlar.filter((x) => duz(x).includes(a) || (sozcukSayisi(x) >= 2 && a.includes(duz(x))));
  if (kendi.length === 0) return false;
  const bas = (x: string) => /^[^\p{L}\p{N}]*(\p{L}{2,})/u.exec(normalize(x))?.[1];
  const baslar = new Set(kendi.map(bas).filter(Boolean));
  const bilinen = new Set([alinti, soru ?? "", ...kendi].flatMap((x) => [...sayilar(x)]));
  const komsu = satirlar.filter((x) => !kendi.includes(x) && baslar.has(bas(x)));
  return [...sayilar(maddesiz(metin))].some((n) => !bilinen.has(n) && komsu.some((x) => sayilar(x).has(n)));
}

/**
 * Tek satırlık tablo/liste alıntısının ("UPS 25: 25 kg patates; …") parçadaki başlık satırı ("Maksimum kapasiteler (Tablo 4):"):
 * alıntıdan önceki, ":" ile biten en yakın satır; araya düz cümle girdiyse yok. Alıntı birden çok satırda geçiyorsa yok (hangi
 * tablo olduğu belirsiz).
 */
function tabloBasligi(alinti: string, c: ChunkRecord): string | undefined {
  const a = duz(alinti);
  const satirlar = c.content.split("\n").map((x) => x.trim()).filter(Boolean);
  const yerler = satirlar.flatMap((x, i) => (duz(x).includes(a) ? [i] : []));
  if (yerler.length !== 1) return undefined;
  const satirMi = (x: string) => /^[^:.!?]{1,60}:\s*\S/.test(x);
  if (!satirMi(satirlar[yerler[0]])) return undefined;
  for (let i = yerler[0] - 1; i >= 0; i--) {
    if (/:$/.test(satirlar[i])) return satirlar[i];
    if (!satirMi(satirlar[i])) return undefined;
  }
  return undefined;
}

/** Satırları kullanılmaması gereken şeyleri sayan başlık ("Unsuitable cleaning agents:", "Uygun olmayan …:"). */
const UYGUNSUZ = /\b(?:unsuitable|improper|incorrect|wrong|ungeeignet\w*|unzulassig\w*|falsch\w*|uygunsuz|uygun (?:olmayan|degil)|yanlis|hatali)\b/;
/** Ürünü adlandıran, ölçü taşımayan sözcük. */
const URUN_ADI = /^(?:model\p{L}*|makine\p{L}*|cihaz\p{L}*|urun\p{L}*|machine|unit|appliance|maschine|gerat\p{L}*)$/u;

/** Tablo değerini cümleye çeviren, başka ölçü ya da sınır söylemeyen sözcükler ("70 kg un alır", "un miktarı 70 kg'dır"). */
const TABLO_NOTR =
  /^(?:al(?:ir|abilir|maktadir)|miktar\p{L}*|deger\p{L}*|icin|olarak|olan|tablo(?:da|ya|sinda)|veril(?:ir|en|mistir|mektedir)|konur|konulur|konulabilir|amounts?|quantity|quantities|takes?|holds?|with|have|menge|mengen|betragt|fasst|nimmt)$/u;
const TABLO_KISA = new Set("ve ile en bir bu the for is are of to and it its has you can der die das den dem fur ist und von mit hat des dir tir dur adet".split(" "));

/** Tablodaki kapasite "en az" değildir: satır ya da başlık söylemiyorsa cümle alt sınır ekleyemez. */
const EN_AZ = /\b(?:en az|asgari|minimum|min|at least|no less than|mindestens|wenigstens)\b/;

/** Satırdaki değerin birimi cümlede değişmiş mi ("25 kg patates" → "25 lt patates")? Satır birim söylemiyorsa ("Gerilim 220") hayır. */
const BIRIM = "(kg|gr?|lt|ltr|l|cm|mm|m|kw|w|hp|psi|bar|rpm|hz|v)";
function baskaBirim(metin: string, alinti: string): boolean {
  const tek = (b: string) => (/^lt?r?$/.test(b) ? "l" : b);
  const a = normalize(alinti);
  const olan = new Map<string, Set<string>>();
  const ekle = (n: string, b: string) => olan.set(n, (olan.get(n) ?? new Set()).add(tek(b)));
  for (const [, n, b] of a.matchAll(new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*${BIRIM}\\b`, "g"))) ekle(n, b);
  for (const [, b, n] of a.matchAll(new RegExp(`\\(${BIRIM}\\)\\s*(\\d+(?:[.,]\\d+)?)`, "g"))) ekle(n, b);
  return [...normalize(metin).matchAll(new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*${BIRIM}\\b`, "g"))].some(([, n, b]) => olan.has(n) && !olan.get(n)!.has(tek(b)));
}

/** Birden çok adlı hücresi olan satır ("SPK 800: Un (kg) 70; Su (lt) 60; Hamur (kg) 130"): hücre adı ve değeri. */
function satirHucreleri(alinti: string): { ad: string; deger: string }[] {
  const govde = normalize(alinti).replace(/^[^:]{1,60}:\s*/, "");
  const hucreler = govde.split(/\s*;\s*/).filter(Boolean).map((h) => /^([\p{L} ]{1,40}?)\s*(?:\([^)]{1,12}\))?\s*:?\s*(\d+(?:[.,]\d+)?)\s*[\p{L}°%]{0,4}\.?$/u.exec(h.trim()));
  return hucreler.length >= 2 && hucreler.every((h) => h !== null) ? hucreler.map((h) => ({ ad: h![1].trim(), deger: h![2] })) : [];
}

/**
 * Cümledeki değerler satırdaki kendi adlarıyla mı ("SPK 800: Un (kg) 70; Su (lt) 60" → "60 kg un alır" yanlış sütun)? Hücre
 * adlarının cümledeki sırası değerlerin sırasıyla aynı olmalı. Satır adlı hücrelerden oluşmuyorsa ya da cümle değer taşımıyorsa
 * null (karar yok).
 */
function hucreEslesmesi(metin: string, alinti: string): boolean | null {
  const hucreler = satirHucreleri(alinti);
  if (hucreler.length === 0) return null;
  const etiket = new Set(normalize(/^[^:]{1,60}(?=:)/.exec(alinti)?.[0] ?? "").match(/\d+(?:[.,]\d+)?/g) ?? []);
  const m = normalize(maddesiz(metin)).replace(/['’]\p{L}{1,5}/gu, "");
  const etiketGecen = new Set<string>();
  // Satır adındaki sayı ("SPK 800") ilk geçişinde değer sayılmaz.
  const degerler = (m.match(/\d+(?:[.,]\d+)?/g) ?? []).filter((n) => !(etiket.has(n) && !etiketGecen.has(n) && etiketGecen.add(n)));
  if (degerler.length === 0) return null;
  const adlar = [...m.matchAll(/\p{L}+/gu)].flatMap(([w]) => {
    const i = hucreler.findIndex((h) => h.ad === w || (h.ad.length >= 4 && w.startsWith(h.ad)) || (h.ad.length < 4 && new RegExp(`^${h.ad}(?:u|un|yu|yun|dan|lar)?$`).test(w)));
    return i >= 0 ? [i] : [];
  });
  return adlar.length === degerler.length && adlar.every((i, k) => hucreler[i].deger === degerler[k]);
}

/** Ölçü adları (tr/en/de, sadeleştirilmiş) ve o ölçüyü tek başına anlatan birimler. "kg" ağırlık da kapasite de olabilir: yok. */
const OLCU_ADI: RegExp[] = [
  /\b(?:agirli\w*|weigh\w*|gewicht\w*)\b/,
  /\b(?:kapasite\w*|capacit\w*|kapazitat\w*|fassungsvermogen\w*)\b/,
  /\b(?:basinc\w*|basinci\w*|pressure\w*|druck|bar|psi)\b/,
  /\b(?:hacim\w*|hacmi\w*|volume\w*|volumen\w*)\b/,
  /\b(?:sicakli\w*|temperatur\w*)\b|°\s?[cf]\b/,
  /\b(?:gerilim\w*|voltaj\w*|voltage\w*|volt|nennspannung\w*)\b|\d\s?v\b/,
  /\b(?:guc|gucu\w*|power|leistung\w*|kw|hp|ps)\b/,
  /\b(?:devir\w*|devri\w*|hiz|hizi\w*|speed\w*|drehzahl\w*|rpm)\b/,
];
/**
 * Cümle tablo satırındaki değere satırın ve başlığın söylediğinden BAŞKA bir ölçü adı veriyor mu ("Maksimum kapasiteler:" / "UPS 25:
 * 25 kg patates" → "UPS 25'in net ağırlığı 25 kg"). Satır ve başlık hiçbir ölçü adı ya da birimi taşımıyorsa karar verilmez.
 */
function baskaOlcu(metin: string, dayanakMetni: string): boolean {
  // "power supply/cord" besleme hattıdır, güç değeri değil; litreyle verilen kapasite hacimdir.
  const m = normalize(metin).replace(/\bpower (?:supply|cord|cable|outlet|source|switch)\b/g, " ");
  const litre = /\b\d*(?:lt|ltr|l|litre|liter)\b/.test(normalize(dayanakMetni));
  const d = normalize(dayanakMetni) + (litre ? " hacim kapasite" : "");
  const olan = OLCU_ADI.filter((x) => x.test(d));
  return olan.length > 0 && OLCU_ADI.some((x) => x.test(m) && !olan.includes(x));
}

/** Alıntı işi yalnızca yetkili/eğitimli kişiye bırakıyor. */
const YALNIZ_YETKILI = /\b(?:yalniz\w*|sadece|ancak|only)\b.*\b(?:yetkili|kalifiye|uzman|egitimli|authori[sz]ed|qualified|trained)\b/;
/** Kişi kısıtını anan cümle ("eğitimsiz kişiler çalıştırmasın", "unless qualified"). */
const KISI_KISITI = /\b(?:yetkili\w*|yetkisiz\w*|kalifiye\w*|uzman\w*|egitim\w*|(?:un)?authori[sz]ed|(?:un)?qualified|(?:un)?trained|unless|without)\b/;
const OLUMSUZ_EMIR = /\b(?:do not|don't|never|must not|should not)\b|\p{L}{2,}m[ae](?:yin(?:iz)?|m[ae]li\p{L}*)(?!\p{L})/u;

/**
 * "Elektrik panosu yalnızca yetkili personel tarafından açılmalıdır" → "Elektrik panosunu kendiniz açmayın": izinliyi sınırlayan
 * cümleden kullanıcıya yasak. Yalnızca kısıtlanan ana fiil (TR: alıntının tek yüklemi ve son sözcüğü, EN: "may only be VERB") ve
 * kısıttan önceki nesne; yan cümledeki fiil sayılmaz ("… after the power is switched off" → "do not switch off" geçmez).
 */
function yetkiliYasagi(metin: string, alinti: string): boolean {
  const m = normalize(maddesiz(metin)).replace(/^(?:hayir|no)\b[\s,.]*/, "").replace(/[.!]\s*$/, "");
  const a = normalize(alinti).replace(/[.!]\s*$/, "");
  if (!YALNIZ_YETKILI.test(a) || /\d|[;:]/.test(m)) return false;
  const tr = /^(.+?)\s(?:yalniz\w*|sadece|ancak)\s(?!.*\b(?:ve|once|sonra)\b)(?!.*[,;|]).*\s(\p{L}{2,}?)[iu][ln](?:m[ae]li\w*|[iau]r)$/u.exec(a);
  const en = /^(.+?)\s(?:may|must|should|shall|can)\s(?:only be|be)\s(\w{3,}?)(?:e?d|en)\s(?:only\s)?by\b/.exec(a);
  const [, nesneMetni, govde] = tr ?? en ?? [];
  if (!govde) return false;
  const fiil = tr ? /(\p{L}{2,}?)m[ae](?:m[ae]lisin\w*|yin\w*)$/u.exec(m)?.[1] : /^(?:do not|don't|never|you (?:must|should) not) (\w{3,})\b/.exec(m)?.[1].replace(/e$/, "");
  if (fiil !== govde) return false;
  const kok = new Set(kokler(nesneMetni));
  const nesne = kokler(m.replace(/\b(?:kendi\w*|siz|yourself|you|must|should|do|don't|not|never)\b/g, " ").replace(new RegExp(`\\b${fiil}\\w*$|\\b${fiil}e?\\b`), " "));
  return nesne.length > 0 && nesne.every((k) => kok.has(k));
}

/** Kılavuz işi yalnızca bir koşulda ya da yalnızca bir şeyle yaptırıyor ("only when…", "yalnızca orijinal parça"). */
const YALNIZ = /\b(?:only|yalniz\w*|sadece|ancak|nur|erst)\b/;
/** YALNIZ alıntının doğru olumsuz aktarımı: "Do not … while …" ya da "non-genuine / başka / olmayan". */
const YALNIZ_TERSI = /\b(?:while|when|if|wenn|solange|wahrend|other|non-\w+|andere\w*|olmayan|baska)\b|\bnon\b/;
/** Kılavuz işi bir sıraya bağlıyor ("After the blade stops, open…", "…durduktan sonra açın"). */
const SIRALI = /\b(?:only|after|once|then|sonra|yalniz\w*|sadece|ancak|nur|erst|nachdem|dann)\b/;
const ONCE_BAGLACI = /\b(?:until|unless|without|before|bis|bevor|ohne)\b([^.,;:!?\n]*)/;
const MADAN = /\p{L}{2,}m[ae]d[ae]n\b(?! (?:once|evvel)\b)|\bkadar\b/u;
/**
 * Olumsuz emir, koşullu bir talimatın doğru aktarımı mı: "Open only when stopped" → "Do not open until stopped". "until/before"
 * yan cümlesinin sözcükleri alıntıdan gelmeli: "After stopping, disconnect power" → "Do not disconnect power before servicing"
 * doğru aktarım değildir (güvenlik denetçisi 2026-12-22, ikinci tur).
 */
function kosulluAktarim(m: string, a: string): boolean {
  if (YALNIZ.test(a) && YALNIZ_TERSI.test(m)) return true;
  if (!SIRALI.test(a)) return false;
  if (MADAN.test(m)) return true;
  const yan = ONCE_BAGLACI.exec(m)?.[1];
  return yan !== undefined && ortusme(yan, new Set(kokler(a))) >= 0.5;
}

/**
 * Cümle, alıntının YAPTIRDIĞI eylemi yasaklıyor mu: "Disconnect power before servicing" → "Do not disconnect power…", "delikli
 * tapayı takın" → "takmayın", "Schalten Sie … aus" → "Schalten Sie … nicht aus" (güvenlik denetçisi 2026-12-22, kritik: önlem
 * tersine dönüyor, sözcük örtüşmesi aynı kaldığı için geçiyordu). Dar kural: aynı fiil alıntıda olumlu emir olmalı ve o fiili
 * yasaklayan alıntı cümlesi olmamalı. Koşullu aktarım ("Open only when stopped" → "Do not open until stopped") sayılmaz.
 */
function emirTersine(metin: string, alinti: string): boolean {
  const duzle = (t: string) => normalize(t).replace(/[’]/g, "'");
  const m = duzle(metin).replace(KOSUL_YAN, " ");
  const a = duzle(alinti);
  if (kosulluAktarim(duzle(metin), a)) return false;
  const kaliplar: RegExp[] = [];
  for (const [, v] of duzle(metin).matchAll(/(?<!\b(?:if|when|unless|because) (?:you|it|they)\s)\b(?:do not|don't|never|must not|should not)\s+(?:ever\s+)?(?!be\b)([a-z]{2,})\b/g))
    kaliplar.push(new RegExp(`(?:^|[,:]|\\b(?:and|then|or|always|please|must|should|first|to|you))\\s*(?:\\d{1,2}[.)]\\s*)?${v}\\b(?!\\s+of\\b)`));
  for (const [, k] of m.matchAll(/(?<!\p{L})(\p{L}{2,}?)m[ae](?:y[ıi]n(?:[ıi]z)?|m[ae]l[ıi]\p{L}*)(?!\p{L})/gu)) {
    const govde = k.endsWith("t") ? `${k.slice(0, -1)}[td]` : k;
    kaliplar.push(new RegExp(`(?<!\\p{L})${govde}(?:y?[ıiuü]n(?:[ıiuü]z)?|m[ae]l[ıi]\\p{L}*)(?!\\p{L})`, "u"));
  }
  // Edilgen talimat: "fişi çekilir / çekilmelidir" → "çekilmez" (yalnızca edilgen gövde; "çalışmaz" bir durumdur).
  for (const [, k] of m.matchAll(/(?<!\p{L})(\p{L}{2,}?[ıiuü][ln])m[ae]z(?!\p{L})/gu))
    kaliplar.push(new RegExp(`(?<!\\p{L})${k}(?:[ıiuüae]r|m[ae]l[ıi]\\p{L}*)(?!\\p{L})`, "u"));
  for (const [, v] of m.matchAll(/\b(\p{L}{3,})\s+sie\b[^.,;:!?\n]*\bnicht\b/gu)) kaliplar.push(new RegExp(`\\b${v}\\s+sie\\b`));
  if (kaliplar.length === 0) return false;
  const cumleler = a.split(/[.!?;|\n]+/).map((x) => x.trim()).filter(Boolean);
  return kaliplar.some((k) => {
    const gecen = cumleler.filter((x) => k.test(x));
    return gecen.length > 0 && gecen.every((x) => !olumsuzSinif(x).has("ana"));
  });
}

/** Cümle parçasının içerik köklerinin hepsi referansta (en az bir kök). */
const hepsiGecer = (t: string, ref: Set<string>, oran = 1) => {
  const k = kokler(t).filter((w) => !NOTR_KOK.has(w));
  return k.length > 0 && k.filter((w) => ref.has(w)).length >= k.length * oran;
};
/** "turn off the tractor engine", "the tractor has been turn off" → kapatılan şeyin sözcükleri. */
const kapatilan = (t: string): string[][] =>
  [
    ...[...t.matchAll(/\bturn(?:ed|ing)? off (?:the |your )?([\w'-]+(?: [\w'-]+){0,3}?)(?= (?:and|or|before|completely|first)\b|[,.;]|\s*$)/g)].map((x) => x[1]),
    ...[...t.matchAll(/\bturn(?:ed|ing)? (?:the |your )?(\w+(?: \w+)?) off\b/g)].map((x) => x[1]),
    ...[...t.matchAll(/(?<!\b(?:of|on|from|for|to|in) (?:the |your )?)(?<![\w'-])(\w+(?: (?:engine|motor|machine|pto|power))*) (?:has|have|is|are|was|were)(?: been)?(?: completely)? turn(?:ed)? off\b/g)].map((x) => x[1]),
  ]
    .map((x) => x.split(" ").filter((w) => !/^(?:the|your|and|is|has|been)$/.test(w)))
    .filter((x) => x.length > 0);
const SONRA_YAN = /\b(?:after|nachdem)\b/;
const ONCE_YAN = /\b(?:before|bevor|vorher|vor (?:dem|der|den))\b/;
/** "Never remove … until the tines have stopped": önce A, sonra B. */
const ASLA_KADAR = /^\s*(?:never|do not|don't)\b([^.;:]*?)\b(?:until|before)\b([^.;:]*)[.;]?\s*$/;
/**
 * Aynı sıra başka bağlaçla: "Remove the cover after turning OFF the power" = "Before removing the cover, turn OFF the power";
 * "nachdem Sie den Netzschalter ausgeschaltet haben" = "Vorher den Netzschalter ausschalten"; "Never remove … until X" = "X before
 * removing …" (canlı sınav v0.1.106: JUKI'de 12 doğru önlem cümlesi "karşıt sözcük" ya da "yasak" diye reddedildi). Önce yapılacak
 * iş alıntının "after/until" yan cümlesinden gelmeli; "Before turning OFF the power, remove the cover" geçmez.
 */
export function siraDonusumu(metin: string, alinti: string): "sonra" | "asla" | null {
  const rakam = (t: string) => t.replace(/\b(?:two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty)\b/g, (w) => String({ two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30 }[w]));
  // "shut down" ile "shut off / turn off" aynı iştir (canlı v0.1.111, ABI: doğru önlem cümlesi reddedildi).
  const kapat = (t: string) => t.replace(/\bshut(?:ting)? (?:((?:the |your )?\w+) )?(?:down|off)\b/g, (_m, ne?: string) => (ne ? `turn ${ne} off` : "turn off"));
  const m = kapat(rakam(normalize(maddesiz(metin)))).replace(/[’]/g, "'").replace(/[.!]\s*$/, "").replace(/^vorher\s*:/, "vorher ");
  const a = amacSil(kapat(rakam(normalize(alinti))).replace(/[’]/g, "'"));
  if (/[.!?;]/.test(m.replace(/\d[.,]\d/g, "0")) || !ONCE_YAN.test(m) || SONRA_YAN.test(m) || (m.match(new RegExp(ONCE_YAN.source, "g")) ?? []).length > 1) return null;
  const asla = ASLA_KADAR.exec(a);
  const i = a.search(SONRA_YAN);
  if (!asla && (i < 0 || olumsuz(a))) return null;
  // Alıntıda önce yapılan iş (yan cümle) ve sonra yapılan iş.
  const onceIs = asla ? asla[2] : a.slice(i).replace(SONRA_YAN, " ").split(/[;.](?=\s|$)/)[0].concat(" ");
  const sonraIs = asla ? asla[1] : a.replace(onceIs.trim(), " ");
  // "after the tines stop and then remove the guard": yan cümle sonraki işi de taşıyor, hangisinin önce olduğu okunamaz.
  // "After turning off the power, remove the cover": iki iş virgülle ayrılmış, sınırı kesin değil. Almanca "…, daß …" yan cümlenin içidir.
  if (!asla && /,/.test(onceIs) && !/\bnachdem\b/.test(a)) return null;
  if (/\b(?:then|dann|danach|anschliessend)\b/.test(onceIs) || /\band (?:remove|open|start|run|turn|press|lift|pull|loosen|raise|reach|operate)\b/.test(onceIs)) return null;
  // Almancada yan cümle virgülden sonra "daß/dass …" ile sürer.
  const onceRef = new Set(kokler(asla ? onceIs : `${onceIs} ${/\bnachdem\b/.test(a) ? a.slice(i) : ""}`));
  const sonraRef = new Set(kokler(sonraIs));
  const k = m.search(ONCE_YAN);
  const bag = ONCE_YAN.exec(m)![0];
  let yan = "";
  let ana: string;
  if (bag === "vorher") ana = m.replace("vorher", " ");
  else if (k <= 2) {
    const v = m.indexOf(",");
    // "Vor dem Einstellen den Netzschalter ausschalten": yan öbek tek ad.
    const parca = v > 0 && !/^vor /.test(bag) ? [m.slice(k + bag.length, v), m.slice(v + 1)] : /^vor /.test(bag) ? [m.slice(k + bag.length).trim().split(" ")[0], m.slice(k + bag.length).trim().split(" ").slice(1).join(" ")] : null;
    if (!parca) return null;
    [yan, ana] = parca;
  } else [ana, yan] = [m.slice(0, k), m.slice(k + bag.length)];
  // Önlemin süresi düşemez; açma/kapama yönü değişemez.
  const olcu = (t: string) => (t.match(/\d+(?:[.,]\d+)?\s*\p{L}*/gu) ?? []).map((x) => x.replace(/\s+/g, "")).sort().join("|");
  const yonler = (t: string) => (t.match(/\b(?:on|off)\b/g) ?? []).join("|");
  if (olcu(onceIs) !== olcu(ana) || yonler(onceIs) !== yonler(ana)) return null;
  // Kapatılan şey aynı olmalı: "tractor has been shut down" yerine "tractor PTO is off" motoru çalışır bırakır.
  if (/\bshut/.test(normalize(alinti) + normalize(metin))) {
    const [istenen, soylenen] = [kapatilan(onceIs), kapatilan(ana)];
    if (istenen.length === 0 || !istenen.every((x) => soylenen.some((y) => x.every((w) => y.includes(w)) && y.every((w) => x.includes(w) || /^(?:engine|motor|machine)$/.test(w))))) return null;
  }
  const acma = /einschalt|eingeschalt|\bschalt\w*\b[^.]*\b(?:ein|an)\b/;
  if (acma.test(ana) && !acma.test(a)) return null;
  const sirasiz = (t: string) => t.replace(/\b(?:before|after|until|vorher|nachdem|bevor|vor|nach|erst)\b/gi, " ");
  if (karsitDegisim(sirasiz(m), sirasiz(a))) return null;
  // İki yönlü: LLM önkoşula iş ekleyemez, önkoşulun bir işini de düşüremez.
  const yalin = (t: string) => t.replace(/\b(?:dass|dab|daß|warten|bis|sich|haben|wait\w*|lapse|elapsed?|make sure|check|turn\w*|that|have|been)\b/g, " ");
  if (olumsuz(ana) || !hepsiGecer(yalin(ana), onceRef) || !hepsiGecer(yalin(onceIs), new Set(kokler(ana)), 0.8)) return null;
  // Yan cümledeki iş alıntının sonraki işi olmalı; Almanca "Vor dem Einstellen" genel addır, yalnızca önceki iş olamaz.
  if (yan && kokler(yan).some((w) => onceRef.has(w) && !sonraRef.has(w))) return null;
  if (yan && !/^vor /.test(bag) && !hepsiGecer(yan, sonraRef, 0.6)) return null;
  return asla ? "asla" : "sonra";
}

/** Alıntı parçasında koşul ya da sıra var ama cümlede yok: parça tek başına cümleyi dayandırmaz. */
const kosulDuser = (parca: string, metin: string) => {
  const [p, m] = [normalize(parca), normalize(metin)];
  return (SART.test(p) && !SART.test(m)) || (SIRALI.test(p) && !SIRALI.test(m) && !ONCE_YAN.test(m));
};
/**
 * Alıntı birden çok cümle taşıyor ve LLM cümlesi yalnızca olumlu olanı anlatıyorsa o cümle ("NEVER use a dull blade. A dull blade
 * should be replaced or re-sharpened."); ya da alıntının ardındaki bildirim yan cümlesi olumsuzsa öncesi ("has been pre-set at 1.9
 * amps and requires no further maintenance"). Yasak emri ("… and do not open") ve öncesindeki yasak her zaman kalır.
 */
export function olumluAlintiCumlesi(metin: string, alinti: string): string | null {
  const cumle = alinti.split(/(?<=[.!?])\s+(?=\p{Lu})/u).map((x) => x.trim()).filter(Boolean);
  const adaylar = cumle.length > 1 && !cumle.some((x) => /:$/.test(x)) ? [...cumle] : [];
  // Atılan yasak cümlesi LLM cümlesini en az o kadar taşıyorsa ("Use a dull blade." ~ "NEVER use a dull blade.") anlatılan odur.
  const soz = [...new Set(duz(maddesiz(metin)).trim().split(" "))];
  const pay = (x: string) => soz.filter((w) => duz(x).includes(` ${w} `)).length;
  const yasaklar = cumle.filter((x) => olumsuzSinif(x).size > 0);
  // Yasağın fiili ("NEVER use …") LLM cümlesinde geçiyorsa o iş anlatılıyordur.
  const yasakIsi = (y: string) => {
    const f = /\b(?:do not|don't|never|must not|should not)\s+(?:ever\s+)?([a-z]{2,})\b/.exec(normalize(y).replace(/[’]/g, "'"))?.[1];
    return f ? soz.includes(f) : kokler(y).filter((w) => kokler(metin).includes(w)).length >= 2;
  };
  const ve = /^(.{12,}?)\s*,?\s+(?:and|und)\s+(.+)$/iu.exec(cumle.length === 1 ? alinti : "");
  if (ve && olumsuz(ve[2]) && !HUCRE_YASAK.test(normalize(ve[2])) && !emirMi(ve[2]) && !emirMi(ve[1]) && /\b(?:is|are|was|were|has|have|ist|sind|wurde|hat)\b/i.test(ve[1])) adaylar.push(ve[1]);
  return (
    adaylar.find((x) => olumsuzSinif(x).size === 0 && yasaklar.every((y) => cumle.length === 1 || (pay(y) < pay(x) && !yasakIsi(y))) && kokler(x).length >= 2 && !kosulDuser(x, metin) && ortusme(metin, new Set(kokler(x))) >= 0.8 && !karsitDegisim(metin, x)) ?? null
  );
}

/** Bağlamla (başlık, satır etiketi, liste girişi) ölçümde cümlenin köklerinin en az bu oranı tutmalı. */
const BAGLAM_ESIK = 0.75;
/** Komşu cümlelerle ölçümde eşik ve pencere uzunluğu. */
const PENCERE_ESIK = 0.8;
const PENCERE_SINIR = 450;
/** LLM cümlesinin her yan cümlesi pencerenin TEK bir cümlesinde bulunmalı: komşu cümlenin fiili bu cümlenin nesnesine takılamaz. */
const yanCumleleriTutar = (metin: string, pencere: string) => {
  const cumle = pencere.split(/(?<=[.!?])\s+/).map((x) => new Set(kokler(x)));
  return maddesiz(metin)
    .split(/[,;:]\s|\s(?:and|und|ve|then|dann)\s/)
    .filter((y) => kokler(y).length > 0)
    .every((y) => cumle.some((x) => ortusme(y, x) >= PENCERE_ESIK));
};
/** Alıntının konusunu söyleyen bağlam: bölüm başlığı, satırın baş etiketi ("DDL-8700L: …") ve maddenin giriş satırı ("… At least:"). */
function alintiBaglami(alinti: string, c: ChunkRecord): string | null {
  const a = duz(alinti);
  const satirlar = c.content.split("\n");
  const yer = satirlar.flatMap((x, i) => (duz(x).includes(a) ? [i] : []));
  if (yer.length !== 1) return null;
  const satir = satirlar[yer[0]];
  const etiket = /^([^:|]{2,60}):\s/.exec(satir)?.[1] ?? "";
  // Satırda aynı aileden birden çok model varsa baştaki etiket alıntının modeli olmayabilir.
  const aile = /^\p{Lu}{2,}/u.exec(etiket)?.[0];
  if (aile && new Set(satir.match(new RegExp(`${aile}[-\\s]?\\d[\\w-]*`, "g")) ?? []).size > 1) return null;
  let giris = "";
  if (/^\s*[•*\-–]/.test(satir))
    for (let i = yer[0] - 1; i >= 0; i--) {
      if (/^\s*[•*\-–]/.test(satirlar[i])) continue;
      if (/:\s*$/.test(satirlar[i]) && satirlar[i].length <= 120) giris = satirlar[i];
      break;
    }
  return `${c.sectionTitle}. ${etiket}. ${giris}`;
}
/** Alıntıyı içeren cümle ile hemen önceki ve sonraki cümlelerin kesintisiz pencereleri (tablo ve bozuk metin yok). */
function pencereler(alinti: string, c: ChunkRecord): string[] {
  const cumle = c.content.replace(/\n(?=\p{Ll})/gu, " ").split(/(?<=[.!?:])\s+(?=["“(]?\p{Lu}|\d{1,2}[.)]\s|[•⚠])|\n+/u).map((x) => x.trim()).filter(Boolean);
  const a = duz(alinti).trim();
  const yer = cumle.flatMap((x, i) => (duz(x).includes(` ${a} `) ? [i] : []));
  if (yer.length !== 1) return [];
  const i = yer[0];
  const uygun = (x: string) => !/[|\uFFFD⚠]/.test(x) && x.length <= PENCERE_SINIR && !/^[^.]{2,40}:\s/.test(x);
  return [[i, i + 1], [i, i + 2], [i - 1, i], [i - 1, i + 1], [i - 2, i]]
    .filter(([b, e]) => b >= 0 && e < cumle.length && cumle.slice(b, e + 1).every((x) => /[.!?]["”)]?$/.test(x)))
    .map(([b, e]) => cumle.slice(b, e + 1).join(" "))
    .filter(uygun);
}

/** Nesnesi önceki cümlede olan yasak ("DO NOT place them in the dishwasher"): önceki en çok üç cümle. */
const NESNE_ZAMIRI = /\b(?:them|it|sie|bunlari|onlari)\b/;
function zamirNesnesi(alinti: string, c: ChunkRecord): string {
  const yer = c.content.indexOf(alinti.trim());
  if (yer < 0 || !NESNE_ZAMIRI.test(normalize(alinti)) || c.content.indexOf(alinti.trim(), yer + 1) >= 0) return "";
  return c.content.slice(0, yer).split(/(?<=[.!?\uFFFD])\s+/).filter((x) => sozcukSayisi(x) > 1).slice(-3).join(" ");
}
/** Yasaklanan iş iki tarafta da aynı fiil: önceki cümlenin fiili ("dry them using a cloth") yasağa taşınamaz. */
const yasakFiiliAyni = (metin: string, alinti: string) => {
  const f = (t: string) => /\b(?:do not|don't|never|must not|should not)\s+(?:ever\s+)?([a-z]{2,})\b/.exec(normalize(t).replace(/[’]/g, "'"))?.[1]?.replace(/^put$/, "place");
  return !!f(metin) && f(metin) === f(alinti);
};
/** Cümledeki ürün adı ("The Original Prusa MINI+"), alıntının parçasında aynen geçiyorsa içerik ölçümüne girmez. */
const urunAdsiz = (metin: string, c: ChunkRecord) =>
  metin.replace(/(?<=^(?:(?:No|Yes)[.,]\s+)?The\s)\p{Lu}[\p{L}\d+-]*(?:\s+\p{Lu}[\p{L}\d+-]*)+(?=\s+(?:is|has|can)\b)/gu, (ad) => (/[\d+]/.test(ad) && duz(c.content).includes(duz(ad)) ? " " : ad));

/** Neden bildiren bağlaç; kılavuzda neden ilişkisi hiç yoksa LLM iki ayrı cümleyi neden-sonuç yapmıştır. */
const NEDEN_BAGLACI = /\b(?:because|weil|cunku)\b/;
const NEDEN_IZI = /\b(?:because|since|due|cause[sd]?|causing|result\w*|may|can|could|will|so|therefore|avoid|prevent|to|weil|da|damit|um|durch|kann|konnen|cunku|icin|nedeniyle|yuzunden|dolayi)\b/;
/** "Be sure system pressure is relieved … because the oil may be very hot": bağın iki yanı kılavuzda ayrı cümlelerde. */
export function nedenUydurma(metin: string, alinti: string): boolean {
  const m = normalize(metin);
  const i = m.search(NEDEN_BAGLACI);
  if (i < 0) return false;
  const [once, sonra] = [m.slice(0, i), m.slice(i)];
  const cumle = alinti.split(/(?<=[.!?])\s+/);
  if (cumle.length < 2) return false;
  const tutan = (t: string) => cumle.flatMap((x, k) => (hepsiGecer(t, new Set(kokler(x)), 0.6) ? [k] : []));
  const [o, n] = [tutan(once), tutan(sonra)];
  return o.length > 0 && n.length > 0 && !o.some((k) => n.includes(k)) && ![...o, ...n].some((k) => NEDEN_IZI.test(normalize(cumle[k]).split(" ").slice(0, 3).join(" ")));
}

/** Birebir olmayan (yakın) alıntı en az bu kadar kök taşımalı ve gösterilen parçada olmalı. */
const MIN_YAKIN_KOK = 6;
/** Alıntısız (eski biçim) cümle, kullanılan parçaların köklerinin en az bu oranını paylaşmalı (aynı dil). */
const ALINTISIZ_ESIK = 0.8;
/** Alıntı parçada birebir yoksa: köklerinin en az bu oranı aynı parçada geçmeli (LLM noktalama/tek sözcük değiştirmiş). */
const YAKIN_ALINTI_ESIK = 0.9;

/**
 * Eski biçim cevap (yalnızca "answer" metni): satırlara, cümlelere ve satır içi madde numaralarına bölünür. Bölümler
 * özgün metinden aynen kesilir ki dayanaklı olanlar birleştirilince biçim korunsun.
 */
export function metniParcala(answer: string): CevapParcasi[] {
  const out: CevapParcasi[] = [];
  for (const satir of answer.split(/\n+/)) {
    const parcalar = satir.split(/(?<=[.!?])\s+(?=\S)|\s+(?=\d{1,2}[.)]\s)/);
    for (const p of parcalar) if (p.trim()) out.push({ metin: p.trim() });
  }
  return out;
}

/**
 * Parçaların dayanağını denetler. `adaylar` LLM'e verilen parçalardır (yalnızca onlara atıf geçerli); `kullanilan` LLM'in
 * sourceIds ile gösterdikleri. `ayniDil`: cevap dili = kılavuz dili (değilse sözcük örtüşmesi ölçülemez; alıntının parçada
 * birebir geçmesi ve sayı denetimi yine yapılır).
 */
/** "Pressing switch 4, turn ON the power": düğme, öbür iş yapılırken basılı tutulur (yan cümlenin başındaki ulaç). */
const BASILI_ALINTI =
  /(?:^|[,.;:)]\s*|\b(?:while|on)\s+)(?:pressing|holding|depressing)\s+(?:down\s+)?(?:the\s+)?[\p{L}\p{N}[\]-]+|\b(?:held|kept|keep|hold)\b[^.;]{0,30}\b(?:pressed|depressed|down)\b|\bgedruckt(?:em|er|en)?\s+(?:gehalten|halten)\b|\bbei gedruckt|\bhalten sie\b[^.;]{0,40}\bgedruckt\b|\bbasili\s+(?:olarak\s+)?tut\w*|\bbasarken\b/u;
const BASILI_METIN =
  /\b(?:hold(?:ing)?|held|keep(?:ing)?|kept|while|pressing|depressing|pressed|simultaneously|same time|gedruckt|halten|wahrend|gleichzeitig|basili|basarken|tutarken|ayni anda)\b/;
/**
 * Eşzamanlı iş sıralı adıma dönmüş: alıntı "Pressing switch 4 …" derken cümle "Press switch 4." ya da "Turn ON the power, then
 * press switch 4" diyor (anlamsal denetim v0.1.94, JUKI pedal sensörü: 4 cevap; bu sırayla yordam çalışmaz).
 */
export function basiliTutmaKayip(metin: string, alinti: string): boolean {
  // "After pressing switch 4, turn ON the power" sıralıdır: ulaç "after/once" ile basılı tutma saymaz.
  const m = normalize(metin).replace(/\b(?:after|once|before)\s+(?:pressing|depressing|holding)\b/g, " ");
  return BASILI_ALINTI.test(normalize(alinti).trim()) && !BASILI_METIN.test(m);
}

/** Değerin hemen ardındaki, başka modellerin değerini veren parantez ("0,04 mm bis 0,1 mm (DDL-8700H, 8700L : 0.06 bis 0.17mm)"). */
const MODEL_ISTISNASI = /^\s*\(\s*((?=[^)]*\p{L}*[-\s]?\d{2,}\p{L})[^():]{2,60})\s*:\s*([^()]*\d[^()]*)\)/u;
/**
 * Cevap genel değeri verip modele özel değeri söylemiyor: H/L modelinin sahibi yanlış aralığı kullanır (anlamsal denetim
 * v0.1.94, JUKI DE iğne–kanca aralığı). Soru zaten bir model adlandırıyorsa aranmaz.
 */
export function modelIstisnasiEksik(cevap: string, alinti: string, kaynak: ChunkRecord, soru: string): boolean {
  // Yalnızca alt modeli söyleyen kod muaf ("8700A", "AS-7"); ölçü ("10 mm", "3000 min-1") ve aile adı ("DDL-8700") değil.
  if (!/\d/.test(alinti) || /\b\d{3,}(?!mm|rpm|nm|hz|kg|ml|sti|min)\p{L}{1,2}(?:-\d)?\b|\b\p{L}{1,2}-\d\b/iu.test(soru)) return false;
  const bosluksuz = (t: string) => t.replace(/\s+/g, " ").trim();
  const [icerik, a] = [bosluksuz(kaynak.content), bosluksuz(alinti)];
  const i = icerik.indexOf(a);
  if (i < 0) return false;
  // Parantez alıntının hemen ardında ya da içinde, sayıdan sonra olabilir (LLM cümlenin tamamını alıntılarsa).
  const bas = a.search(/\d[^()]*\(/);
  const ic = bas >= 0 ? a.slice(a.indexOf("(", bas)) : "";
  const m = MODEL_ISTISNASI.exec(icerik.slice(i + a.length, i + a.length + 160)) ?? MODEL_ISTISNASI.exec(ic);
  if (!m) return false;
  const sade = (t: string) => t.replace(/,/g, ".");
  return !(sade(m[2]).match(/\d+(?:\.\d+)?/g) ?? []).every((x) => sade(cevap).includes(x));
}

/** Dönüş yönü (normalize edilmiş metin; tr/en/de). */
const YON = /\b(?:counter|anti)?[- ]?clockwise\b|\bsaat yonu\w*|\buhrzeigersinn\w*/;
/** Yalnızca çevirme yönünü söyleyen kısa cümle ("Turn air regulator counterclockwise."). */
const YON_CUMLESI = /^\s*((?:Turn|Rotate|Screw)\b[^.|\n]{0,80}\b(?:counter|anti)?-?\s?clockwise\b[^.|\n]{0,40}\.|[^.|\n]{0,80}\bsaat y[öo]n[üu]\p{L}*[^.|\n]{0,60}\.|[^.|\n]{0,80}\bUhrzeigersinn\b[^.|\n]{0,40}\.)/u;
/**
 * Alıntının hemen ardındaki yön cümlesini cevaba kılavuzdan aynen ekler. LLM "gücü artırmak için regülatörü ayarlayın" deyip
 * "Turn air regulator counterclockwise." cümlesini bırakıyordu (anlamsal denetim v0.1.94, 3M): usta ters çevirirse arıza büyür.
 * Yalnız aynı dilde; cevapta herhangi bir yön varsa dokunulmaz.
 */
export function yonEkle(parcalar: CevapParcasi[], adaylar: ChunkRecord[]): CevapParcasi[] {
  if (parcalar.some((p) => YON.test(normalize(p.metin)))) return parcalar;
  return parcalar.map((p) => {
    const c = p.alinti && p.id ? adaylar.find((x) => x.id === p.id) : undefined;
    if (!c) return p;
    const icerik = c.content.replace(/[^\S\n]+/g, " ");
    const a = p.alinti!.replace(/\s+/g, " ").trim();
    // LLM alıntının baş harfini büyütebilir ("Adjust the …"): karşılaştırma küçük harfle.
    const i = icerik.replace(/\n/g, " ").toLowerCase().indexOf(a.toLowerCase());
    if (i < 0) return p;
    const m = YON_CUMLESI.exec(icerik.slice(i + a.length).replace(/^\s*\.\s*/, ""));
    if (!m) return p;
    return { ...p, metin: `${p.metin.trim().replace(/([^.!?:])$/, "$1.")} ${m[1].trim()}`, alinti: `${a}${/[.!?]$/.test(a) ? "" : "."} ${m[1].trim()}` };
  });
}

/** Süre (normalize edilmiş metin; tr/en/de). "a second pass" süre değildir. */
const SURE = /(?<!\b(?:a|the) )\b(?:seconds?|minutes?|sekunden?|minuten?|saniye\w*|dakika\w*)\b/;
/**
 * Adımın hemen ardındaki, beklemeyi emreden cümle ("(caution) Be sure to re-turn ON the power switch when one or more seconds
 * have passed …"). Süre tek başına yetmez ("Let the compressor run for 10 minutes." ayrı bir adımdır): `BEKLEME_SOZU` da aranır.
 */
const BEKLEME_CUMLESI =
  /^\s*(?:\((?:caution|note|vorsicht|hinweis|dikkat|not)\)\s*)?((?:(?:Be|Make) sure\b|Wait\b|Allow\b|Let\b|Warten\b|Achten Sie\b|Lassen Sie\b)[^.|]{0,160}\b(?:seconds?|minutes?|Sekunden?|Minuten?)\b[^.|]{0,80}\.|(?=\p{Lu})[^.|]{0,160}(?<!\p{L})(?:saniye|dakika)[^.|]{0,90}\.)/u;
const BEKLEME_SOZU = /\b(?:wait|passed|elapsed|cool|warten|vergangen|verstrichen|abkuhlen|bekley\w*|gectikten|gecmeden)\b/;
/**
 * Alıntılanan adımın hemen ardındaki bekleme cümlesini cevaba kılavuzdan aynen ekler (canlı v0.1.96, JUKI pedal sensörü: "gücü
 * kapatıp yeniden açın" denirken "en az bir saniye geçtikten sonra" düşüyordu; hızlı açılırsa ayar değişmez). Yalnız aynı
 * dilde; cevap zaten bir süre söylüyorsa dokunulmaz. Dayanak denetiminden SONRA, yalnızca kabul edilen cümleye eklenir: önce
 * eklenirse uydurma cümlenin kılavuzla örtüşmesini yükseltip onu geçirebilirdi (güvenlik denetçisi 2026-12-25, K1).
 */
export function beklemeEkle(d: DayanakSonucu): DayanakSonucu {
  if (d.red || SURE.test(normalize(d.metin))) return d;
  for (const [no, s] of d.parcalar.entries()) {
    if (!s.tutuldu || s.giris || !s.kaynak || !s.alinti) continue;
    const icerik = s.kaynak.content.replace(/\s+/g, " ");
    const a = s.alinti.replace(/\s+/g, " ").trim();
    const i = icerik.toLowerCase().indexOf(a.toLowerCase());
    if (i < 0) continue;
    const son = i + a.length;
    // Alıntı cümlenin yarısıysa kalanı atlanır ("0.5" ve "No. 47" içindeki nokta cümle sonu değil).
    const kalan = /[.!?]$/.test(a) ? "" : (/^[^.|]{0,80}\.(?=\s)/.exec(icerik.slice(son))?.[0] ?? "");
    const m = BEKLEME_CUMLESI.exec(icerik.slice(son + kalan.length));
    if (!m || !BEKLEME_SOZU.test(normalize(m[1]))) continue;
    // Madde numarası birleştirmede değişmiş olabilir: numarasız metin aranır.
    const cekirdek = s.metin.replace(/^\s*\d{1,2}[.)]\s+/, "").trim();
    const yer = d.metin.indexOf(cekirdek);
    if (!cekirdek || yer < 0) continue;
    // Bozuk büyük harf ("oN", "oFF", JUKI yazı tipi) yalnız gösterimde düzelir.
    const cumle = m[1].trim().replace(/\boN\b/g, "ON").replace(/\boFF\b/g, "OFF");
    const ek = `${/[.!?:]$/.test(cekirdek) ? "" : "."} ${cumle}`;
    const bitis = yer + cekirdek.length;
    return {
      ...d,
      metin: d.metin.slice(0, bitis) + ek + d.metin.slice(bitis),
      parcalar: d.parcalar.map((x, k) => (k === no ? { ...x, metin: x.metin.trimEnd() + ek } : x)),
    };
  }
  return d;
}

/** Doldurma miktarı ("70 liters", "3 qt"). */
const HACIM = /\d\s*(?:lit(?:er|re)s?|litre\w*|lt?|ml|qts?|quarts?|gal(?:lons?)?|pints?|pt)\b/;
/** Litre değeri doldurulan yağ/sıvı mı (depo hacmi değil). */
const DOLDURMA = /\b(?:oil|fill\w*|add|lubric\w*|ol|fullen|einfullen|nachfullen|yag\w*|doldur\w*|koy\w*|konu\w*)\b/;
const TASMA_SOZU = /\bover-? ?fill|\buberfull|\bfazla (?:\p{L}+ )?(?:doldur|koy)|\basiri doldur/u;
const TASMA_CUMLESI = trHarf(/(?<!\p{L})((?:do not|never)\s+over-?\s?fill(?!\p{L})(?:[^.!|]|\.(?=\d)|(?<=\b(?:approx|max|min|ca))\.){0,120}[.!](?=\s|$)|(?:nicht|niemals)\s+überfüllen(?!\p{L})(?:[^.!|]|\.(?=\d)|(?<=\b(?:approx|max|min|ca))\.){0,80}[.!](?=\s|$)|(?:aşırı|fazla)\s+(?:yağ\s+)?(?:doldurmayın|koymayın)(?:ız)?(?!\p{L})(?:[^.!|]|\.(?=\d)|(?<=\b(?:approx|max|min|ca))\.){0,80}[.!](?=\s|$))/iu);
/**
 * Doldurma miktarı veren cevaba, aynı bölümün "fazla doldurmayın" sözü eklenir: miktar doğruyken taşırma uyarısı düşüyordu (canlı
 * v0.1.109, EMAX 150 HP yağ, ABI yan dişli kutusu). `beklemeEkle` gibi yalnız kabul edilmiş cümleye.
 */
export function tasmaEkle(d: DayanakSonucu): DayanakSonucu {
  if (d.red || TASMA_SOZU.test(normalize(d.metin))) return d;
  for (const [no, s] of d.parcalar.entries()) {
    if (!s.tutuldu || s.giris || !s.kaynak || !HACIM.test(normalize(s.metin)) || !DOLDURMA.test(normalize(s.metin))) continue;
    const m = TASMA_CUMLESI.exec(s.kaynak.content.replace(/\s+/g, " "));
    if (!m) continue;
    const cekirdek = s.metin.trim();
    const yer = d.metin.indexOf(cekirdek);
    if (yer < 0) continue;
    // Tamamı büyük harfli uyarı yalnız gösterimde düzelir.
    const u = m[1].trim();
    const cumle = u === u.toUpperCase() ? u[0] + u.slice(1).toLowerCase() : u[0].toUpperCase() + u.slice(1);
    const ek = `${/[.!?:]$/.test(cekirdek) ? "" : "."} ${cumle}`;
    const bitis = yer + cekirdek.length;
    return {
      ...d,
      metin: d.metin.slice(0, bitis) + ek + d.metin.slice(bitis),
      parcalar: d.parcalar.map((x, k) => (k === no ? { ...x, metin: x.metin.trimEnd() + ek } : x)),
    };
  }
  return d;
}

/** Bölüm adı, devam ekleri olmadan ("Troubleshooting Chart (part 2)"). */
const bolum = (t: string) => normalize(t.replace(/\s*\((?:part \d+|continued)\)\s*/gi, " ")).trim();
/** Belirtinin en az bu kadar satırını anlatan cevap o belirtinin nedenlerini sıralıyordur. */
const LISTE_SATIRI = 2;

/** LLM'in madde etiketi ("Check 3: …", "… set pressure, check 8: …"): araya madde girince numarası yanlış olur. */
const NUMARALI_ETIKET = /(^|[.!?:,]\s+)(?:(?:possible\s+)?(?:check|cause|step)|kontrolle|prüfung|ursache|schritt|kontrol|neden|adım)\s+\d{1,2}\s*:\s*(?!\d)/giu;
const etiketsiz = (t: string) => t.replace(NUMARALI_ETIKET, (_m, on: string) => on.replace(",", ":"));
/** Başka maddeye numarayla atıf ("repeat check 3", "steps 1–3"). */
const MADDE_ATFI = /\b(?:checks?|steps?|causes?|items?|points?|punkte?n?|madde\w*|schritte?n?|ursachen?|kontrol\w*|adim\w*|neden\w*)\s+\d{1,2}\b|\b\d{1,2}\. ?(?:adim|kontrol|neden|madde|schritt)/;

export interface TamamlananCevap {
  parcalar: CevapParcasi[];
  d: DayanakSonucu;
  /** Eklenen satır sayısı ve satırlar. */
  eklenen: number;
  satirlar: CevapParcasi[];
  /** Eksik kalan ama güvenle yazılamayan satırların parçaları: kullanıcıya listenin tam olmadığı söylenir. */
  yazilamayan: ChunkRecord[];
}

/**
 * Cevap arıza tablosundan bir belirtinin nedenlerini sıralıyor ama bazılarını atlıyorsa (LLM hiç yazmadı) eksik satırlar
 * kılavuzun kendi sözleriyle, tablodaki yerlerine eklenir (canlı v0.1.101, EMAX "air pressure is low": yağ seviyesi ve V kayışı
 * yoktu; kullanıcı listeyi tam sanıp asıl nedeni kaçırır). Belirti soruya en yakın belirti olmalı ya da cevap satırlarının en az
 * yarısını anlatmalı: tek bir nedeni soran kullanıcıya bütün tablo yazılmaz. Yalnız kabul edilmiş cevaba ekler, hiçbir
 * cümleyi değiştirmez ya da silmez. Yalnız kılavuz dilinde çağrılır.
 */
export function eksikNedenleriEkle(parcalar: CevapParcasi[], d: DayanakSonucu, adaylar: ChunkRecord[], soru: string): TamamlananCevap {
  const ayni: TamamlananCevap = { parcalar, d, eklenen: 0, satirlar: [], yazilamayan: [] };
  if (d.red || parcalar.length !== d.parcalar.length) return ayni;
  const p = [...parcalar];
  const s = [...d.parcalar];
  const yazilamayan = new Set<ChunkRecord>();
  // Cevap maddelere numarayla atıf yapıyorsa araya madde konmaz (atıf başka maddeyi göstermesin): eksik olduğu söylenir.
  const atifli = s.some((x) => x.tutuldu && MADDE_ATFI.test(normalize(etiketsiz(x.metin))));
  let eklenen = 0;
  const eklenenler: CevapParcasi[] = [];
  const belirtiler = new Map<string, ChunkRecord>();
  for (const x of s) {
    const b = x.tutuldu && x.kaynak && x.alinti ? alintiBelirtisi(x.kaynak.content, x.alinti) : null;
    if (b && !belirtiler.has(b)) belirtiler.set(b, x.kaynak!);
  }
  for (const [belirti, ilkKaynak] of belirtiler) {
    // Belirtinin satırları aynı tablonun kesintisiz süren parçalarında, kılavuz sırasıyla; komşu parçada yinelenen satır bir kez.
    // Aradan başka metin geçen ikinci tablo (başka model ya da ünite) katılmaz.
    const ayniTablo = (c: ChunkRecord | undefined) => !!c && bolum(c.sectionTitle) === bolum(ilkKaynak.sectionTitle) && arizaTablosuVar(c.content);
    const yeri = adaylar.indexOf(ilkKaynak);
    let [bas0, son0] = [yeri, yeri];
    while (yeri >= 0 && ayniTablo(adaylar[bas0 - 1])) bas0--;
    while (yeri >= 0 && ayniTablo(adaylar[son0 + 1])) son0++;
    const tabloParcalari = yeri < 0 ? [ilkKaynak] : adaylar.slice(bas0, son0 + 1);
    // LLM sorulandan başka bir belirtinin satırlarını anlattıysa liste tamamlanmaz: yanlış liste tam görünmesin.
    if (dahaYakinBelirtiVar(tabloParcalari.map((c) => c.content), belirti, soru)) continue;
    const satirlar: { kaynak: ChunkRecord; satir: BelirtiSatiri }[] = [];
    for (const kaynak of tabloParcalari)
      for (const satir of belirtiSatirlari(kaynak.content, belirti)) {
        const i = satirlar.findIndex((x) => x.satir.anahtar === satir.anahtar);
        const yazi = satir.yazi && !tabloAlintisi(satir.ham, kaynak) ? satir.yazi : undefined;
        if (i < 0) satirlar.push({ kaynak, satir: { ...satir, yazi } });
        else if (!satirlar[i].satir.yazi && yazi) satirlar[i] = { kaynak, satir: { ...satir, yazi } };
      }
    /** Satırı anlatan son parçanın sırası; yoksa -1. */
    const anlatan = (satir: BelirtiSatiri): number => {
      let son = -1;
      const madde = new Map<number | string, Set<string>>();
      for (const [i, x] of s.entries()) {
        if (!x.tutuldu || x.giris) continue;
        const no = (p[i].kontrol ?? 0) > 0 ? p[i].kontrol! : `t${i}`;
        const soz = madde.get(no) ?? new Set<string>();
        for (const w of cumleSozleri(x.metin.replace(/&/g, " and "))) soz.add(w);
        madde.set(no, soz);
        const hepsi = (t: string, enAz: number) => {
          const w = cumleSozleri(t).filter((k) => !BASLIK_KISA.has(k));
          return w.length >= enAz && w.every((k) => soz.has(k));
        };
        // Alıntı yalnız bu satırdaysa satırı anlatıyordur; birden çok satırda geçen alıntı ("Inspect & clean") yetmez.
        const alintidan =
          !!x.alinti && satirdaGeciyor(satir.ham, x.alinti) && satirlar.filter((r) => satirdaGeciyor(r.satir.ham, x.alinti!)).length === 1;
        if (alintidan || (satir.yazi && (hepsi(satir.yazi.neden, 2) || hepsi(satir.yazi.cozum, 4)))) son = i;
      }
      return son;
    };
    /** Satırın kendisini ya da altındaki uyarıyı söyleyen son parçanın sırası (eklenen satırın yeri için). */
    const konum = (satir: BelirtiSatiri): number => {
      const uyari = s.findLastIndex((x) => x.tutuldu && !!x.alinti && !x.satir && duz(satir.ham).includes(duz(x.alinti)) && satirlar.filter((r) => duz(r.satir.ham).includes(duz(x.alinti!))).length === 1);
      return Math.max(anlatan(satir), uyari);
    };
    const anlatilan = satirlar.filter((r) => anlatan(r.satir) >= 0).length;
    if (anlatilan < LISTE_SATIRI || anlatilan === satirlar.length) continue;
    if (anlatilan * 2 < satirlar.length && !soruBelirtisi(ilkKaynak.content, belirti, soru)) continue;
    // Cevap birden çok durumu anlatıyorsa sorulan belirti dışındaki maddeler hangi durumun nedeni olduğunu kendisi söyler.
    const ad = belirtiler.size > 1 && !soruBelirtisi(ilkKaynak.content, belirti, soru) ? belirtiYazilisi(ilkKaynak.content, belirti) : null;
    for (const [n, { kaynak, satir }] of satirlar.entries()) {
      if (anlatan(satir) >= 0) continue;
      if (!satir.yazi || atifli) {
        yazilamayan.add(kaynak);
        continue;
      }
      // Tabloda önceki satırı anlatan maddenin ardına; ilk satırsa sonraki satırın maddesinin önüne.
      const onceki = satirlar.slice(0, n).map((r) => konum(r.satir)).filter((i) => i >= 0).pop();
      const sonraki = satirlar.slice(n + 1).map((r) => anlatan(r.satir)).find((i) => i >= 0);
      const demir = onceki ?? sonraki!;
      const no = p[demir].kontrol ?? 0;
      let yer = onceki !== undefined ? demir + 1 : demir;
      if (no > 0) {
        const uyeler = p.flatMap((x, i) => (x.kontrol === no ? [i] : []));
        yer = onceki !== undefined ? uyeler[uyeler.length - 1] + 1 : uyeler[0];
      }
      const yeniNo = no > 0 ? (onceki !== undefined ? no + 1 : no) : undefined;
      if (yeniNo !== undefined) for (const [i, x] of p.entries()) if ((x.kontrol ?? 0) >= yeniNo) p[i] = { ...x, kontrol: x.kontrol! + 1 };
      const metin = `${ad ? `${ad}: ` : ""}${satir.yazi.metin}`;
      const parca = { metin, alinti: satir.ham, id: kaynak.id, ...(yeniNo !== undefined ? { kontrol: yeniNo } : {}) };
      p.splice(yer, 0, parca);
      eklenenler.push(parca);
      s.splice(yer, 0, { metin, tutuldu: true, giris: false, kaynak, alinti: satir.ham, satir: true });
      eklenen++;
    }
  }
  if (eklenen === 0) return { ...ayni, yazilamayan: [...yazilamayan] };
  for (const [i, x] of s.entries()) if (x.tutuldu && !x.satir) s[i] = { ...x, metin: etiketsiz(x.metin) };
  // LLM listeyi kendisi numaraladıysa ("1. …") eklenen maddeler de numara alır ve liste yeniden sıralanır.
  const bas = /^\s*(\d{1,2})[.)]\s/;
  const nolar = s.filter((x) => x.tutuldu && bas.test(x.metin)).map((x) => Number(bas.exec(x.metin)![1]));
  const numarali = nolar.length > 1 && nolar.every((x, i) => x === i + 1);
  const metinler = s.filter((x) => x.tutuldu).map((x) => (numarali && x.satir && !bas.test(x.metin) ? `0. ${x.metin}` : x.metin));
  const dayanak = [...new Set([...d.dayanak, ...s.flatMap((x) => (x.satir && x.kaynak ? [x.kaynak] : []))])];
  return { parcalar: p, d: { ...d, metin: birlestir(metinler, numarali), dayanak, parcalar: s }, eklenen, satirlar: eklenenler, yazilamayan: [...yazilamayan] };
}

/** Kılavuz adımı en çok bu uzunlukta yazılır. */
const KILAVUZ_ADIMI_SINIR = 480;
/** Adımların arasında kendi satırında duran koşul ya da model başlığı. */
const ARA_KOSUL = /^\s*(?:if|when|for|only|unless|wenn|falls|fur|nur|bei|eger|yalniz\w*|sadece)\b/;
/** Satırın ardındaki ilk numaralı satır "1." ise yordamın girişidir; onu ayrıca `yasakGiris` denetler. */
const birinciAdimOncesi = (s: string[], k: number) => s.slice(k).map((x) => ADIM_BASI.exec(x)?.[1]).find(Boolean) === "1" && !ADIM_BASI.test(s[k]);
/** Bölünmüş yordamın başı en çok bu kadar önceki parçada aranır. */
const ADIM_GERI = 3;
/**
 * Alıntının geçtiği numaralı adımın tamamı, kılavuzun kendi sözüyle; adım en az iki cümle olmalı. Canlı v0.1.111, 3M: LLM adımın dört
 * cümlesini doğru anlatıp birini alıntıladı, cevap reddedildi ve yordamın yalnız ikinci yarısı gösterildi. Listenin son adımına
 * sonraki bölümün metni yapışmış olabilir: yazılmaz. Yasak, sınırlama ya da koşul listesinin maddesi de (giriş önceki parçada
 * kalmış olabilir; yordamın başı bulunamazsa null).
 */
function kilavuzAdimi(alinti: string, c: ChunkRecord, kilavuz: ChunkRecord[]): string | null {
  const satirlar = c.content.split("\n");
  const no = satirlar.map((x) => Number(ADIM_BASI.exec(x)?.[1] ?? 0));
  const adimSonu = (i: number) => {
    let e = i + 1;
    while (e < satirlar.length && no[e] === 0) e++;
    return e;
  };
  const a = duz(alinti);
  const yer = no.flatMap((n, i) => (n > 0 && duz(satirlar.slice(i, adimSonu(i)).join(" ")).includes(a) ? [i] : []));
  if (yer.length !== 1) return null;
  const [i, e] = [yer[0], adimSonu(yer[0])];
  if (no[e] !== no[i] + 1) return null;
  const metin = satirlar.slice(i, e).join(" ").replace(ADIM_BASI, "").replace(/\s+/g, " ").trim();
  if (metin.length > KILAVUZ_ADIMI_SINIR || !/^\p{Lu}/u.test(metin) || !/[.!]$/.test(metin) || /[|\uFFFD⚠•]/.test(metin) || !/[.!]\s+\p{Lu}/u.test(metin)) return null;
  if (MADDE_ATFI.test(normalize(metin)) || ORTA_ETIKET.test(metin) || (ATLATMA.test(normalize(metin)) && !olumsuz(metin))) return null;
  // Yordamın "1." adımı ve girişi: aynı parçada, yoksa kesintisiz süren önceki parçalarda.
  let [parca, bas, beklenen] = [c, i, no[i]];
  for (let geri = 0; ; geri++) {
    const s = parca.content.split("\n");
    for (let k = bas; k >= 0; k--) {
      // Araya giren koşul ya da alt başlık ("If the distances are different:", "For model X") adımı koşula bağlar.
      if ((parca !== c || k < i) && (/:\s*$/.test(s[k]) || ARA_KOSUL.test(normalize(s[k]))) && beklenen > 0 && !birinciAdimOncesi(s, k)) return null;
      const n = Number(ADIM_BASI.exec(s[k])?.[1] ?? 0);
      if (n === 0) continue;
      if (n !== beklenen) return null;
      if (n === 1) {
        const giris = s.slice(Math.max(0, k - 3), k).join(" ").split(/[.!?:]\s+|:\s*$/).filter((x) => x.trim()).at(-1) ?? "";
        return yasakGiris(parca, s, k) || GIRIS_KOSULU.test(normalize(giris)) ? null : metin;
      }
      beklenen--;
    }
    const onceki = kilavuz[kilavuz.findIndex((x) => x.id === parca.id) - 1];
    if (!onceki || geri >= ADIM_GERI || parca.pageStart - (onceki.pageEnd ?? onceki.pageStart) > 1 || onceki.pageStart > parca.pageStart) return null;
    parca = onceki;
    bas = onceki.content.split("\n").length - 1;
  }
}

/** Reddedilen cümlenin yerine yazılacak kılavuz cümlesi en çok bu uzunlukta (öncülüyle birlikte iki katı). */
const KILAVUZ_CUMLESI_SINIR = 300;
/**
 * Göndermesi önceki cümlede olan sözcük: cümlenin (ya da baştaki "if/when" yan cümlesinin) başında zamir ("If it does, …") ya da
 * herhangi bir yerde "them/their". Genel yargının "It is recommended …"ı ve ilgi zamiri ("tractors that are …") gönderme değildir.
 */
const GONDERME =
  /^(?:(?:if|when|once|and|but|also|wenn|falls|sobald|eger) )?(?:it(?! is (?:very |strongly |highly )?(?:required|recommended|important|necessary|possible|essential|normal)\b)|this|that|these|those|they|such|es(?! ist (?:notwendig|erforderlich|wichtig|moglich)\b)|dies\p{L}*|bu|bunlar\p{L}*|onlar\p{L}*)\b|\b(?:them|their|bunlari|onlari|daher|therefore|otherwise|instead|aksi)\b/u;
/** Cümlenin başındaki etiket ("WarNING : ", "CAUTION – "). */
const BAS_ETIKET = trHarf(/^(?:warning|caution|danger|notice|note|uyarı|dikkat|tehlike|not|warnung|warnhinweis|vorsicht|gefahr|achtung|hinweis)\s*[:–—•-]\s*/iu);
/** Cümlenin ortasında kalmış etiket ("Height of the feed dog WarNING : …"): cümlenin başı başka satırındır. */
const ORTA_ETIKET = trHarf(/\s(?:warning|caution|danger|uyarı|dikkat|tehlike|warnung|warnhinweis|vorsicht|gefahr|achtung)\s*:|\s(?:W[Aa][Rr]NING|CAUTION|DANGER|WARNUNG|VORSICHT|GEFAHR|ACHTUNG)(?!\p{L})/u);
/** Listenin girişinde koşul ("When the tank is empty:"). */
const GIRIS_KOSULU = /\b(?:if|when|while|before|after|unless|until|in case|wenn|falls|bevor|nachdem|solange|eger|once|sonra)\b|\p{L}{3,}(?:ken|inca|unca|digind[ae]|dugund[ae])\b/u;
/** Cümleye karışmış şekil etiketleri ("with switch 5 A B held pressed"). */
const SEKIL_ARTIGI = /(?<=\s)[\p{L}\d](?:\s+[\p{L}\d]){1,}(?=[\s.,;])/u;
/** Bölümün başlığı gövdeye yapışmışsa ("SCHMIERUNG Um durch …") atar: yalnız parçanın kendi başlığı, ardından büyük harf gelirse. */
function basliksiz(cumle: string, baslik: string): string {
  const b = duz(baslik.replace(/\s*\((?:part|teil|bölüm|bolum|parça) \d+\)\s*$/i, "").replace(/^\s*\d{1,3}[.)]\s*/, "")).trim();
  if (!b || !` ${duz(cumle).trim()} `.startsWith(` ${b} `)) return cumle;
  const n = b.split(" ").length;
  const kalan = new RegExp(`^(?:[^\\p{L}\\p{N}]*[\\p{L}\\p{M}\\p{N}]+){${n}}[^\\p{L}\\p{N}]*`, "u").exec(cumle)?.[0].length ?? 0;
  const r = cumle.slice(kalan).trim();
  return /^\p{Lu}/u.test(r) && sozcukSayisi(r) >= 3 ? r : cumle;
}

/**
 * Alıntının geçtiği tam kılavuz cümlesi, kendi başına okunur hâliyle: kısa ya da göndermeli cümle ("Do not attempt to clean.",
 * "If it does, stop compressor immediately …") önceki cümleyle birlikte. LLM'in doğru ama sözcükleri tutmayan cümlesi silinince
 * yasak ve durdurma sessizce kayboluyordu (canlı sınav v0.1.102: 27 cevap, 12'si yasak/durdurma/sınır); yerine kılavuzun kendi
 * sözü yazılır. Yalnız düz yazı: tablo hücresi, karışık okunmuş tablo, bozuk karakter, etiket kırıntısı ve cümle sınırı belli
 * olmayan metin null. Alıntı parçada iki kez geçiyorsa hangisi olduğu belirsiz: null.
 */
export function kilavuzCumlesi(alinti: string, c: ChunkRecord, cevap = ""): string | null {
  const q = duz(alinti).trim().split(" ").filter(Boolean);
  if (q.length < 2 || tabloAlintisi(alinti, c)) return null;
  const metin = c.content.replace(/[\u200B-\u200F\u2060\uFEFF\u00AD]/g, "").replace(/[\u0080-\u009F■]/g, "•").replace(/\s*•\s*/g, "\n• ");
  const toklar = [...metin.matchAll(/[\p{L}\p{M}\p{N}]+/gu)].map((m) => ({
    bas: m.index,
    son: m.index + m[0].length,
    n: normalize(m[0]).replace(/[^\p{L}\p{N}]+/gu, ""),
  }));
  const yerler: number[] = [];
  for (let i = 0; i + q.length <= toklar.length; i++) {
    let k = 0;
    while (k < q.length && toklar[i + k].n === q[k]) k++;
    if (k === q.length) yerler.push(i);
  }
  if (yerler.length !== 1) return null;
  // Cümle sınırları: noktalama + büyük harf/madde/satır sonu; madde ya da büyük harfle başlayan satır yalnız önceki satır bitmişse.
  const sinirlar = [
    0,
    ...[...metin.matchAll(/[.!?](?=["”)]?(?:\s+(?:["“(]?\p{Lu}|\(?\d{1,2}[.)]\s|[•*\-–⚠])|\s*$))|\n\s*\n|:\s*\n|\n(?=\s*(?:\(?\d{1,2}[.)]\s|[•*\-–⚠]\s))/gu)].map((m) => m.index + m[0].trimEnd().length),
    metin.length,
  ];
  const [ilk, sonTok] = [toklar[yerler[0]], toklar[yerler[0] + q.length - 1]];
  const bas = Math.max(...sinirlar.filter((x) => x <= ilk.bas));
  const son = Math.min(...sinirlar.filter((x) => x >= sonTok.son));
  const temizle = (x: string) =>
    x.replace(/\s+/g, " ").trim().replace(/^[•*\-–\s]+/, "").replace(/^\(?\d{1,2}[.)]\s+/, "").trim();
  const hazirla = (x: string) => basliksiz(temizle(x), c.sectionTitle).replace(BAS_ETIKET, "");
  /** Düz yazı cümlesi: büyük harfle başlar, noktalamayla biter, hücre/bozuk karakter/etiket dizisi taşımaz. */
  const cumleMi = (x: string) =>
    /^["“(]?\p{Lu}/u.test(x) && /[.!?]["”)]?$/.test(x) && !/[|;\uFFFD⚠•]/.test(x) && x.length <= KILAVUZ_CUMLESI_SINIR && sozcukSayisi(x) >= 3 &&
    // Başka adıma gönderme ("As in Step 3, …") ve cümlenin ortasında kalmış etiket tek başına okunmaz.
    !MADDE_ATFI.test(normalize(x)) && !SEKIL_ARTIGI.test(x) && !ORTA_ETIKET.test(x);
  // Madde, üstündeki giriş satırıyla anlam kazanır ("Never do the following:", "Only when the tank is empty:"): yasak ya da koşul
  // söyleyen girişin altındaki madde tek başına yazılmaz (güvenlik denetçisi 2026-12-26, kritik).
  const satirlar = metin.slice(0, bas).split("\n");
  const maddeBasi = /^\s*(?:\(?(?:\d{1,2}|[a-z])[.)]|[•*\-–])/iu;
  const maddeli = maddeBasi.test(metin.slice(bas)) || maddeBasi.test(metin.slice(metin.lastIndexOf("\n", ilk.bas) + 1));
  // Listede girişe kadar yürünür: satıra kaymış madde metni yürüyüşü durdurmaz.
  for (let i = satirlar.length - 1; i >= 0; i--) {
    const x = satirlar[i].trim();
    if (!x) continue;
    const giris = normalize(x.split(/[.!?]\s+/).at(-1)!);
    if (/:$/.test(x) || (maddeli && /\b(?:following|folgende\w*|asagidaki\w*)\b[^.]*\.$/.test(giris))) {
      if (olumsuz(giris) || YALNIZ.test(giris) || (maddeli && GIRIS_KOSULU.test(giris)) || UYGUNSUZ.test(giris) || HUCRE_YASAK.test(giris)) return null;
      // Nötr ara başlığın üstünde yasak girişi olabilir ("Never do the following:" / "At the saw table:"): yürüyüş sürer.
    }
    // İmi kaybolmuş liste: maddesiz satırda yakındaki girişe bakılır.
    if (satirlar.length - i > (maddeli ? 30 : 6)) break;
  }
  const cumle = hazirla(metin.slice(bas, son));
  if (!cumleMi(cumle)) return null;
  // Cevap hemen ardındaki kısa cümleyi de anlatıyorsa o da yazılır: "Schraube 2 … anziehen. Dann Schraube 3 anziehen." yerine
  // yalnız ilk cümle yazılınca 3 nolu vida gevşek kalıyordu (canlı v0.1.109, JUKI 8700L).
  const ardSon = Math.min(...sinirlar.filter((x) => x > son));
  const ard = cevap && Number.isFinite(ardSon) && !/^\s*\n/.test(metin.slice(son, ardSon)) ? hazirla(metin.slice(son, ardSon)) : "";
  let ek = "";
  if (ard && ard.length <= 120 && cumleMi(ard) && !ATLATMA.test(normalize(ard))) {
    const [k, s] = [kokler(cevap), sayilar(maddesiz(cevap))];
    // Şekildeki yer numarası ("the distance (2)") sayı sayılmaz. Uzun cümlede LLM'in atladığı tek ayırt edici sözcük
    // ("combination square" -> "the square") adımı düşürmez (sınav v0.1.127: gönyeyi arkaya alıp yeniden ölçme adımı kayboldu).
    const ardK = kokler(ard);
    const eksik = ardK.filter((w) => !k.includes(w)).length;
    if (ardK.length >= 2 && (eksik === 0 || (eksik === 1 && ardK.length >= 5)) && [...sayilar(ard.replace(/\(\d{1,2}\)/g, " "))].every((x) => s.has(x))) ek = ` ${ard}`;
  }
  // Emniyet donanımını atlatmayı anlatan cümle ancak yasaklıyorsa gösterilir.
  if (ATLATMA.test(normalize(cumle)) && !olumsuz(cumle)) return null;
  const gondermeli = GONDERME.test(normalize(cumle));
  if (!gondermeli && sozcukSayisi(cumle) > 5) return cumle + ek;
  const oncekiBas = Math.max(0, ...sinirlar.filter((x) => x < bas));
  const onceki = bas > 0 ? hazirla(metin.slice(oncekiBas, bas)) : "";
  if (cumleMi(onceki) && !GONDERME.test(normalize(onceki)) && !(ATLATMA.test(normalize(onceki)) && !olumsuz(onceki))) return `${onceki} ${cumle}${ek}`;
  return gondermeli ? null : cumle + ek;
}

/** Durum başlığının sonu: ":" ya da "…, check the following." (canlı v0.1.102, EMAX: başlık atılınca cevap uzun tabloya düştü). */
const BASLIK_SONU = /(?:,?\s*(?:please\s+)?(?:check|verify|inspect|do)\s+(?:the following|these)(?:\s+(?:points|items|causes))?\s*[.:]|,?\s*(?:prüfen|kontrollieren) sie (?:folgendes|die folgenden punkte)\s*[.:]|,?\s*(?:şunları|aşağıdakileri) kontrol edin\s*[.:]|:)\s*$/iu;

const KOSUL_SOZU = /\b(?:if|when|in case|falls|wenn|eger)\b/;
/** Cümle kendi koşuluyla başlıyor. */
const KOSULLA_BASLAR = /(?:^|[.!?:]\s+)(?:if|when|in case|falls|wenn|eger)\b/;
/** Cümledeki koşul ya da sınırlama ("If the oil looks milky, replace it"). */
const SART = /\b(?:if|when|unless|only|in case|falls|wenn|nur|eger|yalniz\w*|sadece|ancak)\b|\b(?!(?:reverse|adverse|inverse|converse|traverse|transverse|diverse|disperse|immerse|coarse|course|horse|nurse|worse)\b)\p{L}{3,}(?:rsa|rse|yorsa|digind[ae]|dugund[ae])\b/u;
/** Adım listesinin üstündeki koşul satırı ("If the distances are different:" + "3. Loosen …"). */
const KOSUL_SATIRI = /(?:^|[.\n]\s*)((?:If|When|In case|Falls|Wenn|Eğer)\s[^.:|\n]{8,110}:)(?=\s*(?:\d{1,2}|[a-z])[.)]\s)/gu;
/**
 * Adımların bağlı olduğu koşul cevaba yazılmamışsa kılavuzun koşul satırı ilk adımın başına eklenir: "mesafeler farklıysa" düşünce
 * cevap her durumda cıvata gevşettiriyordu (canlı v0.1.102, RIDGID). Yalnız birebir ve tek yerde geçen alıntıda, koşulun hemen
 * altındaki kesintisiz madde listesinde.
 */
export function kosulEkle(d: DayanakSonucu): DayanakSonucu {
  if (d.red) return d;
  const eklendi = new Set<string>();
  for (const [no, s] of d.parcalar.entries()) {
    if (!s.tutuldu || s.giris || !s.kaynak || !s.alinti) continue;
    const icerik = s.kaynak.content.replace(/[^\S\n]+/g, " ");
    const [ara, a] = [icerik.replace(/\n/g, " ").toLowerCase(), s.alinti.replace(/\s+/g, " ").trim().toLowerCase()];
    const yer = ara.indexOf(a);
    if (a.length < 12 || yer < 0 || ara.indexOf(a, yer + 1) >= 0) continue;
    const kosul = [...icerik.matchAll(KOSUL_SATIRI)].filter((m) => m.index + m[0].length <= yer).at(-1);
    if (!kosul || eklendi.has(kosul[1])) continue;
    // Koşul ile adım arasında yalnız madde satırları: araya giren başlık ya da düz paragraf listeyi bitirir.
    const aradakiler = icerik.slice(kosul.index + kosul[0].length, yer).split("\n").map((x) => x.trim()).filter(Boolean);
    // Cümle kendi koşulunu söylüyorsa ("If the distances are the same, … If they differ, loosen …") başına koşul eklenmez: çelişirdi.
    if (KOSULLA_BASLAR.test(normalize(maddesiz(s.metin)))) continue;
    const satirBasi = icerik.slice(icerik.lastIndexOf("\n", yer) + 1);
    if (!/^\s*(?:\d{1,2}|[a-z])[.)]\s/.test(satirBasi) && !satirBasi.includes(kosul[1])) continue;
    if (!aradakiler.every((x) => /^(?:\d{1,2}|[a-z])[.)](?:\s|$)/.test(x))) continue;
    eklendi.add(kosul[1]);
    // Koşulun çoğu cevapta zaten söylenmiş ("If the breaker has tripped, unplug …").
    const kosulKok = kokler(kosul[1]);
    // Aynı cümlede koşul sözcüğü ve aynı olumsuzluk aranır ("does not start" koşulu "motor start switch" ile söylenmiş sayılmaz).
    const soylendi = d.metin.split(/[.!?]\s+/).some((x) => {
      const xk = new Set(kokler(x));
      return KOSUL_SOZU.test(normalize(x)) && olumsuz(x) === olumsuz(kosul[1]) && kosulKok.filter((w) => xk.has(w)).length >= kosulKok.length * 0.6;
    });
    if (soylendi) continue;
    const cekirdek = s.metin.replace(/^\s*\d{1,2}[.)]\s+/, "").trim();
    const konum = d.metin.indexOf(cekirdek);
    if (!cekirdek || konum < 0) continue;
    d = {
      ...d,
      metin: `${d.metin.slice(0, konum)}${kosul[1]} ${d.metin.slice(konum)}`,
      parcalar: d.parcalar.map((x, k) => (k === no ? { ...x, metin: x.metin.replace(cekirdek, () => `${kosul[1]} ${cekirdek}`) } : x)),
    };
  }
  return d;
}

/** Makine durduktan/enerji kesildikten sonra yapılır koşulu (normalize edilmiş metin). */
const DURMA_KOSULU =
  /\b(?:after|when|once|until) (?:the |your )?(?:\w+ ){1,2}(?:(?:has |have |is |are )?(?:completely |fully )?(?:stops|stopped|cooled|shut off|turned off|switched off)|(?:comes?|has come) to a (?:complete |full )?stop)\b|\bnach ?dem .{0,80}\b(?:stillsteht|ausgeschaltet|abgekuhlt)\b|\b(?:durduktan|soguduktan) sonra\b/;
/** Cevap durdurmayı ya da enerji kesmeyi kendi sözüyle söylüyor. */
const DURMA_SOYLENDI =
  /\b(?:stops|stopped|(?:turn|switch|shut)\w* (?:\w+ ){0,6}off|off position|unplug\w*|disconnect\w*|stillsteh\w*|stillstand\w*|aus(?:ge)?schalt\w*|netzstecker\w*|dur(?:dur|duktan|unca|mus)\w*|(?:makine|guc|salter|motor|elektri)\w* (?:\w+ )?kapat\w*|fisi? \w*cek\w*)\b/;
/** Soğumayı bekleme ayrı koşuldur: "coolant", "cooling fan" söylenmiş sayılmaz. */
const SOGUMA = /\b(?:cooled|cools?(?: down| off)?(?! ?ant)|abgekuhlt|abkuhlen|sogu(?:duktan|yunca|mus|masini|masi)\w*)\b/;

/**
 * "Kılavuz bunu söylemiyor" cümlesi: alıntısı olamaz, ama kodla doğrulanabilir. Tam kılavuz modunda cümlenin adlandırdığı her şey
 * ("watts" ve "horsepower") kılavuzun hiçbir yerinde geçmiyorsa doğrudur (canlı v0.1.102, RIDGID "kaç watt, kaç beygir": cevap
 * 15 amper dedi, sorulanın kılavuzda olmadığını söyleyen cümle silindi). Riskli ya da önlem sözü taşıyan cümle asla kabul edilmez.
 */
const YOK_BEYANI =
  /^(?:however, |but )?(?:the|this) manual (?:does not|doesn't) (?:state|give|list|specify|mention|provide|contain) ([^.;:]{4,120})\.?$|^(?:die|diese) (?:betriebs)?anleitung (?:nennt|enthalt) (?:keine?n? |nicht )([^.;:]{4,120})\.?$|^(?:bu )?kilavuzda ([^.;:]{4,120}) (?:belirtilmemis|belirtilmiyor|yazmiyor|verilmemis|yok)(?:tir)?\.?$/;
/** Ölçü adı ile birimi aynı şeydir: "watts" yoksa ama "2 kW" varsa kılavuz söylüyordur. */
const OLCU_ESLERI: RegExp[] = [
  /\b(?:watts?|wattage|leistung|guc\w*|\d+(?:[.,]\d+)* ?k?w)\b/, /\b(?:horse ?power|beygir\w*|pferdestarke\w*|\d+(?:[./,]\d+)* ?(?:hp|ps|bg))\b/,
  /\b(?:torque|drehmoment\w*|tork\w*|\d+(?:[.,]\d+)* ?(?:n[·. ]?m|kgf\w*|ft[- ]?lbs?|in[- ]?lbs?))\b/, /\b(?:weight|weighs?|gewicht\w*|agirli\w*|\d+(?:[.,]\d+)* ?(?:kg|lbs?|pounds?|tons?|gr?))\b/,
  /\b(?:pressure|druck\w*|basinc\w*|\d+(?:[.,]\d+)* ?(?:psi|psig|bar|mpa|kpa|kgf?\/cm\S*))\b/, /\b(?:voltage|volts?|spannung\w*|gerilim\w*|voltaj\w*|\d+(?:[.,]\d+)* ?v(?:ac|dc)?)\b/,
  /\b(?:amps?|amperes?|amperage|current|strom\w*|akim\w*|\d+(?:[.,]\d+)*[- ]?a(?:mp)?)\b/, /\b(?:speeds?|rpm|spm|sti\/min|u\/min|min-1|drehzahl\w*|devir\w*|hiz\w*)\b/,
  /\b(?:temperatures?|temperatur\w*|sicaklik\w*|\d+(?:[.,]\d+)* ?° ?[cf]?)\b/, /\b(?:noise|decibels?|larm\w*|gurultu\w*|\d+(?:[.,]\d+)* ?db\w*)\b/,
  /\b(?:prices?|costs?|preise?|kosten|fiyat\w*)\b/, /\b(?:warranty|garantie|garanti)\b/,
];
export function yokBeyani(metin: string, kilavuz: ChunkRecord[]): boolean {
  const n = normalize(maddesiz(metin)).replace(/[’]/g, "'").trim();
  const m = YOK_BEYANI.exec(n);
  if (!m || riskli(metin) || onlemSozleri(metin.replace(/\b(?:not|nicht)\b/gi, "")).size > 0) return false;
  const tum = kilavuz.map((c) => normalize(`${c.sectionTitle} ${c.content}`)).join("\n");
  // "the motor's power in watts or horsepower": her seçenek kendi başına kılavuzda olmamalı.
  const secenekler = (m[1] ?? m[2] ?? m[3]).split(/,|\b(?:or|and|oder|und|veya|ya da|ve)\b/).map((x) => x.trim()).filter(Boolean);
  return secenekler.length > 0 && secenekler.every((s) => {
    // Ölçü birimiyle sorulan seçenekte son ölçü belirler ("power in watts" -> watt).
    const es = OLCU_ESLERI.filter((re) => re.test(s));
    // Ölçü olmayan şeyin yokluğu sözcükle kanıtlanamaz ("replacement interval" ~ "Replace every 100 hours").
    return es.length > 0 && es.every((re) => !re.test(tum));
  });
}

export function dayanakDenetle(
  parcalar: CevapParcasi[],
  adaylar: ChunkRecord[],
  kullanilan: ChunkRecord[],
  ayniDil: boolean,
  /** true: LLM alıntılı biçimde cevap verdi; alıntısız cümle hiç kabul edilmez (sözcük örtüşmesi yedeği yalnızca eski biçimde). */
  alintiZorunlu = false,
  /** Cevabın dili (giriş cümlesinin emir olup olmadığına bakılır); yoksa üç dilde de bakılır. */
  dil?: Dil,
  /** Kullanıcının sorusu (konuşmadaki kullanıcı metni): alıntısız cümle yalnızca sorunun riskini tekrarlıyorsa kritik sayılmaz. */
  soru?: string,
  /** `adaylar` kılavuzun tamamı mı: "kılavuzda yok" cümlesi yalnız o zaman doğrulanabilir. */
  tamKilavuz = false,
): DayanakSonucu {
  const soruTurleri = new Set<RiskTuru>(soru ? [...riskTurleri(soru), ...soruRiskTurleri(soru)] : []);
  const byId = new Map(adaylar.map((c) => [c.id, c]));
  const duzCache = new Map<string, string>();
  const parcaDuz = (c: ChunkRecord) => {
    let d = duzCache.get(c.id);
    if (d === undefined) {
      d = duz(`${c.sectionTitle} ${c.content}`);
      duzCache.set(c.id, d);
    }
    return d;
  };
  const kokCache = new Map<string, Set<string>>();
  const parcaKok = (c: ChunkRecord) => {
    let k = kokCache.get(c.id);
    if (!k) {
      k = new Set(kokler(`${c.sectionTitle} ${c.content}`));
      kokCache.set(c.id, k);
    }
    return k;
  };

  const tutulan: string[] = [];
  const atilan: string[] = [];
  const dayanak: ChunkRecord[] = [];
  const sonuclar: ParcaSonucu[] = [];
  let icerikTutulan = 0;
  let kritikAtildi = false;

  /** Atılan maddenin (sonuç sırası) yerine yazılabilecek arıza tablosu satırı. */
  const satirAdaylari = new Map<number, { kaynak: ChunkRecord; satir: NonNullable<ReturnType<typeof arizaSatiri>> }>();
  /** Atılan maddenin (sonuç sırası) yerine yazılabilecek kılavuz cümlesi. */
  const cumleAdaylari = new Map<number, { kaynak: ChunkRecord; cumle: string }>();
  /** Atılması cevabın tamamını reddettiren maddeler (sonuç sırası). */
  const kritikler = new Set<number>();

  for (const p of parcalar) {
    const metin = p.metin.trim();
    // Yalnızca madde işareti ya da etiketten oluşan parça ("Check 1:", "2.") içerik değildir: boş sayılır, atılan sayılmaz.
    if (!metin || !maddesiz(metin)) {
      sonuclar.push({ metin: "", tutuldu: false, giris: false });
      continue;
    }
    // "Replace the drive belt as follows:" alıntısız: iddiası sonraki adımlarda. Yazılmaz, ama doğru yordamı da reddettirmez.
    if (!p.alinti?.trim() && yordamGirisi(metin)) {
      sonuclar.push({ metin: "", tutuldu: false, giris: false });
      continue;
    }
    if (girisMi(metin, dil)) {
      tutulan.push(metin);
      sonuclar.push({ metin, tutuldu: true, giris: true });
      continue;
    }
    // İçerik sayılmaz: yalnız bu cümleden oluşan cevap yine reddedilir.
    if (tamKilavuz && ayniDil && !p.alinti?.trim() && yokBeyani(metin, adaylar)) {
      tutulan.push(metin);
      sonuclar.push({ metin, tutuldu: true, giris: true });
      continue;
    }
    let celisir = false;
    let tamam = false;
    let dayandigi: ChunkRecord | undefined;
    let dogrulananAlinti: string | undefined;
    const alinti = p.alinti?.trim() ?? "";
    const aKok0 = alinti ? kokler(alinti) : [];
    // Kısa tablo hücresi ("Overload relay set too low": 3 harfli "set/too/low" kök sayılmaz, 2 içerik kökü) yalnızca birebir
    // alıntıysa ve en az 4 sözcükse dayanaktır (canlı t4b, EMAX "it keeps tripping": hücreyi anlatan madde atıldı, risk sözcüğü
    // taşıdığı için bütün cevap reddedildi ve yanlış sayfanın alıntısına düşüldü). Yakın eşleşme zaten en az 6 kök ister.
    // Arıza tablosunun tam hücresi ("Problem: Air pressure is too low": "air/too/low" kök sayılmaz, tek içerik kökü) de öyle:
    // yalnızca gösterilen parçada hücrenin tamamıysa (canlı ölçüm v0.1.73, EMAX "air pressure is low": iki durumu adlandıran
    // cevap bu hücreyle reddedildi, alıntıya düşüldü).
    const once0 = p.id ? byId.get(p.id) : undefined;
    const kisaAlinti =
      sozcukSayisi(alinti) >= KISA_ALINTI_SOZCUK &&
      (aKok0.length === MIN_ALINTI_KOK - 1 || (aKok0.length >= 1 && once0 !== undefined && tabloHucresi(alinti, once0)));
    const kisaAdim = ayniDil && aKok0.length >= 1 && aKok0.length < MIN_ALINTI_KOK && once0 !== undefined && tamAdim(metin, alinti, once0, parcalar.filter((x) => x !== p));
    if (alinti && (aKok0.length >= MIN_ALINTI_KOK || kisaAlinti || kisaAdim)) {
      const a = duz(alinti);
      // Önce gösterilen parça, yoksa LLM'e verilen herhangi bir parça (LLM kimliği karıştırmış olabilir).
      const once = p.id ? byId.get(p.id) : undefined;
      const birebir = (c: ChunkRecord) => parcaDuz(c).includes(a);
      const aKok = kokler(alinti);
      const yakin = (c: ChunkRecord) => aKok.filter((w) => parcaKok(c).has(w)).length / aKok.length >= YAKIN_ALINTI_ESIK;
      // Yakın (birebir olmayan) eşleşme yalnızca LLM'in gösterdiği parçada ve uzun alıntıda: kök torbası kılavuzun herhangi
      // bir yerinde aranırsa uydurma cümlenin köklerinden "alıntı" kurulabilir.
      const kaynak =
        (once && birebir(once) ? once : undefined) ??
        adaylar.find(birebir) ??
        (once && aKok.length >= MIN_YAKIN_KOK && yakin(once) ? once : undefined);
      // İçerik: aynı dilde kök örtüşmesi; her dilde risk sözcüğü ve yasak alıntıda da olmalı (farklı dilde cümle içeriği
      // köklerle ölçülemez, ama "sensörü devre dışı bırakın" gibi riskli iddia ilgisiz alıntıyla geçmesin).
      // Yasak: alıntının parçadaki yan cümlesindeki olumsuzluk cümlede aynı yerde (yüklem, koşul, "without") olmalı; yüklem yasağı
      // her yeri karşılar (yalnızca birebir alıntıda bağlam bilinir).
      // Yasak denetimi arıza tablosunun cümlenin değinmediği belirti hücresini saymaz (`ilgisizUcuAt`; yalnızca aynı dilde).
      // Kırpılan alıntının bağlamı "|" hücre sınırında biter (atılan belirti hücresi yan cümle bağlamına geri girmesin).
      const kirpik = ayniDil ? ilgisizUcuAt(alinti, maddesiz(metin)) : undefined;
      const yasakAlinti = kirpik ?? alinti;
      const nedensiz = ayniDil ? nedensizHucreler(yasakAlinti, maddesiz(metin)) : undefined;
      const sinifi = (q: string, hucre: boolean) => (kaynak && birebir(kaynak) ? alintiBaglamiSinif(q, kaynak, hucre) : olumsuzSinif(q));
      // Neden hücresini yalnızca soran tek yan cümle ("Check whether the plug is plugged into the socket"): olumsuzluk aranacak
      // durumdur. Ardına ikinci iş bağlanan cümle ("… and run the machine") buraya girmez (güvenlik denetçisi 2026-12-22, kritik).
      const nedenSorusu =
        kaynak && birebir(kaynak) && ayniDil && DURUM_SORUSU.test(normalize(maddesiz(metin))) && !IKINCI_IS.test(normalize(maddesiz(metin)).replace(/^\s*(?:check|prufen sie),? ?/, "").replace(/[.!?]\s*$/, ""))
          ? nedenSatirlari(alinti, kaynak)
          : [];
      let alintiSinifi = nedenSorusu.length > 0
        ? new Set<OlumsuzSinif>()
        : nedensiz
        ? new Set(nedensiz.flatMap((h) => [...sinifi(h, true)]))
        : sinifi(yasakAlinti, kirpik !== undefined);
      const sira = ayniDil && kaynak && birebir(kaynak) ? siraDonusumu(metin, alinti) : null;
      if (sira === "asla") alintiSinifi = new Set<OlumsuzSinif>();
      const olumlu = ayniDil && kaynak && birebir(kaynak) && !yasakKorunur(alintiSinifi, olumsuzSinif(metin)) ? olumluAlintiCumlesi(metin, alinti) : null;
      if (olumlu) alintiSinifi = new Set<OlumsuzSinif>();
      let referans = new Set(aKok);
      // Aynı önlem başka sözle: "unplugged from the power source" ~ "removed from the power source", "shut off" ~ "turn off".
      if (ayniDil && enerjiKesmeUyarisi(metin) && enerjiKesmeUyarisi(alinti))
        referans = new Set([...referans, ...kokler((normalize(metin).match(/\b(?:unplug\w*|disconnect\w*|shut|switch\w*|turn\w*|removed)\b/g) ?? []).join(" "))]);
      let esik = ALINTI_ESIK;
      // Zamirle başlayan alıntı ("It causes uneven tension.", "It is lengthened by …"): göndermesi öncül cümlededir. Öncülün yasağı
      // her dilde ve her durumda korunmalı ("Do not wind … beyond 80 %. It causes …" alıntısıyla "Wind … beyond 80 %; it
      // causes …" geçmesin); alıntı birden çok yerde geçiyorsa hepsinin öncülü (şüphede yasak). Aynı dilde cümle alıntıyla
      // tutmuyorsa içerik tek öncülle birlikte ölçülür: cümle alıntının köklerinin hepsini taşımalı (alıntının söylediğini
      // söylemeli; iki cümlenin sözcüklerinden yeni iddia kurulmasın: "counterclockwise" yerine öncüldeki "clockwise") ve eşik
      // sıkıdır.
      if (kaynak && birebir(kaynak)) {
        for (const o of zamirOnculleri(alinti, kaynak)) alintiSinifi = new Set([...alintiSinifi, ...olumsuzSinif(o)]);
        const oncul = ayniDil && ortusme(metin, referans) < ALINTI_ESIK ? zamirOnculu(alinti, kaynak) : "";
        const metinKok = new Set(kokler(maddesiz(metin)));
        if (oncul && aKok.every((w) => metinKok.has(w))) {
          referans = new Set([...aKok, ...kokler(oncul)]);
          esik = ZAMIR_ORTUSME_ESIK;
        }
      }
      // Neden hücresini soran cümle: öbür sözcükleri TEK bir satırın Neden hücresinden ya da yasak söylemeyen Çözüm hücresinden gelmeli.
      const soruKok = nedenSorusu.length > 0 ? kokler(maddesiz(metin).replace(/\b(?:check|verify|see|whether|prüfen|kontrol)\b/giu, " ")) : [];
      if (soruKok.length > 0 && nedenSorusu.some((r) => {
        const hucreler = r.split("|").filter((h) => !BELIRTI_ETIKETI.test(normalize(h)) && (NEDEN_ETIKETI.test(normalize(h)) || olumsuzSinif(h).size === 0));
        const rk = new Set(kokler(hucreler.join(" ")));
        return soruKok.every((w) => rk.has(w));
      }))
        referans = new Set([...referans, ...soruKok]);
      // Tablo satırı: ölçülen şeyin adı satırda değil tablonun başlığındadır ("Maksimum kapasiteler (Tablo 4):" / "UPS 25: 25 kg
      // patates"). Cümlenin her sayısı satırın kendisinde, her içerik kökü satırda ya da başlıkta olmalı ("ağırlığı 25 kg" geçmez),
      // karşıt sözcük başlıkla da ölçülür ("Maximum capacities" → "minimum capacity" geçmez).
      // Satış demosu 2026-12-22: "UPS 25 modelinin maksimum kapasitesi 25 kg patatestir" reddedilip bütün tablo gösteriliyordu.
      if (kaynak && birebir(kaynak) && ayniDil && yetkiliYasagi(metin, alinti)) referans = new Set([...referans, ...kokler(maddesiz(metin))]);
      const baslik = kaynak && birebir(kaynak) ? tabloBasligi(alinti, kaynak) : undefined;
      // Başlık yasak söylüyorsa ("Do not use these cleaning agents:") satır her dilde ve her örtüşmede o yasağı taşır.
      if (baslik && (HUCRE_YASAK.test(normalize(baslik)) || UYGUNSUZ.test(normalize(baslik)))) alintiSinifi = new Set([...alintiSinifi, "ana"]);
      if (baslik && ayniDil && ortusme(metin, referans) < esik) {
        const satirSayilari = sayilar(alinti);
        if ([...sayilar(maddesiz(metin))].every((n) => satirSayilari.has(n))) {
          const genis = new Set([...referans, ...kokler(baslik)]);
          const sozcukler = normalize(maddesiz(metin)).replace(/['’]\p{L}{1,5}/gu, "").match(/\p{L}{2,}/gu) ?? [];
          const icerik = sozcukler.filter((w) => w.length >= 4 && !URUN_ADI.test(w) && !TABLO_NOTR.test(w));
          // İki-üç harfli sözcük de satırda ya da başlıkta olmalı ("25 kg patates" → "25 kg su" geçmez).
          const satirSozcukleri = new Set(normalize(`${baslik} ${alinti}`).match(/\p{L}{2,}/gu) ?? []);
          const kisaTamam = sozcukler.every((w) => w.length >= 4 || TABLO_KISA.has(w) || satirSozcukleri.has(w));
          if (kisaTamam && icerik.every((w) => kokler(w).every((k) => genis.has(k))) && !karsitDegisim(metin, `${baslik} ${alinti}`)) {
            // URUN_ADI sözcükleri ("modelinin") ölçü değildir; kalan bütün kökler tutuyor.
            referans = new Set([...genis, ...kokler(maddesiz(metin))]);
            alintiSinifi = new Set([...alintiSinifi, ...olumsuzSinif(baslik)]);
          }
        }
      }
      // İçeren cümle: LLM kılavuz cümlesinin bir parçasını alıntılayıp cümlenin tamamını anlatmışsa ("DDL-8700AH-7 : 0.06 to
      // 0.17mm" alıntısıyla "For the DDL-8700AH-7, the clearance between the needle and the hook is 0.06 to 0.17 mm"), ölçüm
      // alıntıyı içeren kılavuz cümlesiyle yapılır: LLM o cümlenin tamamını alıntılasaydı da aynı denetim geçerdi (canlı kayıt
      // v0.1.70: alıntıya düşen cevapların çoğu bu). Eşdeğerliği korumak için içeren cümlenin olumsuzluğu, risk dayanağı ve tablo
      // denetimi de içeren cümleyle yapılır; alıntı birden çok yerde geçiyorsa hepsinin olumsuzluğu (şüphede yasak). Cümle
      // alıntının köklerinin en az yarısını taşımalı ve içeren cümle ICEREN_CUMLE_SINIR'dan kısa olmalı.
      let dayanakMetni = alinti;
      // Tablo hücresini adlandıran koşul başlığı ("If air pressure is too low at the compressor:" ← "Problem: Air pressure is too
      // low"): hücrenin bütün köklerini taşıyorsa, fazla sözcükleri hücrenin kendi tablo satırında aranır (canlı ölçüm v0.1.74,
      // EMAX: başlık atılınca cevap alıntıya düştü). Başka satırın durumu ("… at the storage tank:") geçmez.
      if (kaynak && once0 === kaynak && ayniDil && aKok0.length < MIN_ALINTI_KOK && BASLIK_SONU.test(maddesiz(metin)) && ortusme(metin, referans) < esik) {
        const metinKok = new Set(kokler(maddesiz(metin).replace(BASLIK_SONU, "")));
        const satirlar = hucreSatirlari(alinti, kaynak);
        const hucreKok = kokler(normalize(alinti).replace(HUCRE_ETIKETI, ""));
        // Fazla kökler TEK bir satırda olmalı (aynı belirtinin iki satırı birleştirilip bir satırın nedeni öbürünün çözümüyle
        // bağlanmasın; güvenlik denetçisi 2026-12-21).
        const fazla = [...metinKok].filter((w) => !hucreKok.includes(w));
        const satir = satirlar.find((r) => {
          const rk = new Set(kokler(r));
          return fazla.every((w) => rk.has(w));
        });
        if (satir && hucreKok.length > 0 && hucreKok.every((w) => metinKok.has(w))) {
          // Karşıt sözcük ve risk dayanağı hücrenin kendisiyle ölçülür (satırın öbür hücreleri "too high" gibi karşıtı taşıyabilir).
          referans = new Set([...aKok, ...kokler(satir)]);
        }
      }
      if (kaynak && birebir(kaynak) && ayniDil && esik === ALINTI_ESIK && ortusme(metin, referans) < esik) {
        const metinKok = new Set(kokler(maddesiz(metin)));
        const pay = aKok.filter((w) => metinKok.has(w)).length / aKok.length;
        const icerenler = icerenCumleler(alinti, kaynak);
        if (pay >= ICEREN_ALINTI_PAYI && icerenler.length > 0 && icerenler.every((m) => m.length <= ICEREN_CUMLE_SINIR)) {
          const uyan = icerenler.find(
            (m) => ortusme(metin, new Set([...aKok, ...kokler(m)])) >= ICEREN_ORTUSME_ESIK && oduncGuvenli(metin, alinti, icerenler),
          );
          if (uyan) {
            referans = new Set([...aKok, ...kokler(uyan)]);
            dayanakMetni = uyan;
            // Olumsuzluk yan cümleyle değil alıntıyı içeren cümlenin tamamıyla (bağlaçtan önceki yasak da: "Do not remove the
            // guard while adjusting the tension, check …").
            for (const m of icerenCumleler(alinti, kaynak, false)) alintiSinifi = new Set([...alintiSinifi, ...olumsuzSinif(m)]);
          }
        }
      }
      // Konusu alıntıda değil bölüm başlığında, satır etiketinde ya da liste girişinde olan değer ("Clearances around compressor. At
      // least:" / "• 24 inches sides and back"). Sayılar alıntıdan; ödünç sözcük alıntının karşıtı olamaz; girişin yasağı geçerli.
      if (kaynak && birebir(kaynak) && ayniDil && esik === ALINTI_ESIK && ortusme(metin, referans) < esik) {
        const metinKok = new Set(kokler(maddesiz(metin)));
        const pay = aKok.filter((w) => metinKok.has(w)).length / aKok.length;
        const baglam = pay >= ICEREN_ALINTI_PAYI ? alintiBaglami(alinti, kaynak) : null;
        if (baglam && ortusme(metin, new Set([...aKok, ...kokler(baglam)])) >= BAGLAM_ESIK && oduncGuvenli(metin, alinti, [`${baglam} ${alinti}`])) {
          referans = new Set([...aKok, ...kokler(baglam)]);
          esik = BAGLAM_ESIK;
          alintiSinifi = new Set([...alintiSinifi, ...olumsuzSinif(baglam)]);
        }
      }
      // Sıra dönüşümü önlemin kendisini zaten ölçtü.
      if (sira) esik = Math.min(esik, 0.5);
      if (kaynak && birebir(kaynak) && ayniDil && esik === ALINTI_ESIK && ortusme(metin, referans) < esik) {
        // Yasağın nesnesi (yalnızca iki taraf da yasaksa: yasağı önceki cümlede sayılan parçalara uygulamak doğru aktarımdır).
        const nesne = alintiSinifi.has("ana") && olumsuzSinif(metin).has("ana") && HUCRE_YASAK.test(normalize(alinti)) && yasakFiiliAyni(metin, alinti) ? zamirNesnesi(alinti, kaynak) : "";
        if (nesne && ortusme(metin, new Set([...aKok, ...kokler(nesne)])) >= BAGLAM_ESIK) {
          referans = new Set([...aKok, ...kokler(nesne)]);
          esik = BAGLAM_ESIK;
        } else if (!/\d/.test(maddesiz(metin)) || [...sayilar(maddesiz(metin))].every((x) => sayilar(alinti).has(x))) {
          const adsiz = urunAdsiz(metin, kaynak);
          if (adsiz !== metin && kokler(maddesiz(adsiz)).length >= 2 && ortusme(adsiz, new Set(aKok)) >= BAGLAM_ESIK) referans = new Set([...aKok, ...kokler(maddesiz(metin))]);
        }
      }
      // LLM iki komşu kılavuz cümlesini tek cümlede anlatıp yalnızca birini alıntılamış: pencerenin tamamı alıntılansaydı geçecek
      // denetim uygulanır (yasağı, riski ve karşıtlarıyla).
      if (kaynak && birebir(kaynak) && ayniDil && esik === ALINTI_ESIK && ortusme(metin, referans) < esik) {
        const p = pencereler(alinti, kaynak).find(
          (w) => ortusme(metin, new Set(kokler(w))) >= PENCERE_ESIK && oduncGuvenli(metin, alinti, [w]) && !kosulDuser(w, metin) && yanCumleleriTutar(metin, w),
        );
        if (p) {
          referans = new Set(kokler(p));
          esik = PENCERE_ESIK;
          dayanakMetni = p;
          alintiSinifi = new Set([...alintiSinifi, ...olumsuzSinif(p)]);
        }
      }
      // Alıntısıyla çelişen cümle (ters çevrilmiş emir, komşu satırın sayısı) aşağıdaki alıntısız yedekten de geçemez.
      celisir =
        (kaynak !== undefined && ayniDil && hucreEslesmesi(metin, alinti) === false) ||
        // Kişi kısıtından başka bir yasak türetilmiş ("only … by qualified personnel after the power is switched off" → "Do not
        // switch off the power"; güvenlik denetçisi 2026-12-22, K-B).
        (ayniDil && YALNIZ_YETKILI.test(normalize(alinti)) && !olumsuzSinif(alinti).has("ana") && OLUMSUZ_EMIR.test(normalize(metin)) &&
          !KISI_KISITI.test(normalize(metin)) && !yetkiliYasagi(metin, alinti)) ||
        (baslik !== undefined && ayniDil && baskaBirim(metin, alinti)) ||
        (baslik !== undefined && EN_AZ.test(normalize(metin)) && !EN_AZ.test(normalize(`${baslik} ${alinti}`))) ||
        (baslik !== undefined && /\d/.test(maddesiz(metin)) && (baskaOlcu(metin, `${kaynak?.sectionTitle} ${baslik} ${alinti}`) || karsitDegisim(metin, `${baslik} ${alinti}`))) ||
        emirTersine(metin, dayanakMetni) || basiliTutmaKayip(metin, alinti) || (ayniDil && nedenUydurma(metin, alinti)) || (kaynak !== undefined && komsuSatirSayisi(metin, alinti, kaynak, soru));
      const icerikTamam =
        (!ayniDil || ortusme(metin, referans) >= esik) &&
        (!riskli(metin) || riskDayanakli(metin, dayanakMetni, kaynak)) &&
        yasakKorunur(alintiSinifi, olumsuzSinif(metin)) &&
        !(aKok0.length < MIN_ALINTI_KOK && olumsuzlukEklendi(alintiSinifi, olumsuzSinif(metin), dayanakMetni, kaynak)) &&
        (sira !== null || !karsitDegisim(metin, olumlu ?? dayanakMetni)) &&
        !celisir;
      // Karışık okunmuş sayı tablosundan (manual/tablo.ts) alınan değer başka satıra ait olabilir: sayı taşıyan cümle dayanak
      // sayılmaz (atılınca cevap reddedilir, alıntı tabloyu göstermez, PDF sayfasına yönlendirir).
      const tablodan =
        kaynak !== undefined &&
        /\d/.test(maddesiz(metin)) &&
        (tabloAlintisi(alinti, kaynak) || (dayanakMetni !== alinti && tabloAlintisi(dayanakMetni, kaynak)));
      if (kaynak && icerikTamam && !tablodan) {
        tamam = true;
        dayandigi = kaynak;
        dogrulananAlinti = alinti;
        if (!dayanak.includes(kaynak)) dayanak.push(kaynak);
      }
    }
    // Alıntısız ya da alıntısı tutmayan cümle: aynı dilde, gösterilen parçalarla güçlü sözcük örtüşmesi yeterli (eski biçim
    // ve LLM'in alıntıyı biraz değiştirdiği durum). Farklı dilde ölçülemez: atılır.
    // Eski biçimde cümle TEK bir parçayla örtüşmeli (parçaların birleşik sözcük torbası değil) ve riskli cümle alıntı ister.
    if (!tamam && !celisir && !alintiZorunlu && ayniDil && !riskli(metin)) {
      dayandigi = kullanilan.find((c) => ortusme(metin, parcaKok(c)) >= ALINTISIZ_ESIK);
      tamam = dayandigi !== undefined;
    }
    const satirKaynagi = !tamam && ayniDil && alinti && p.id ? byId.get(p.id) : undefined;
    let satir = satirKaynagi ? arizaSatiri(satirKaynagi.content, alinti) : null;
    // Çok kısa alıntı ("Add oil") satırı tek başına kanıtlamaz: cümle satırın nedenini de bütün sözcükleriyle söylemeli.
    if (satir && sozcukSayisi(alinti) < KISA_ALINTI_SOZCUK && !durumunuSoyler(metin, satir.metin.split(": ")[0])) satir = null;
    if (satirKaynagi && satir && !tabloAlintisi(satir.ham, satirKaynagi) && (riskSatirda(metin, satir.metin) || belirtiyleSatirda(metin, satir)) && !ATLATMA.test(normalize(metin)))
      satirAdaylari.set(sonuclar.length, { kaynak: satirKaynagi, satir });
    // Basılı tutma ve uydurma neden bağı, kılavuzun kendi cümlesiyle düzelir; öbür çelişkiler reddettirir.
    if (satirKaynagi && alintiZorunlu && !satir && (!celisir || basiliTutmaKayip(metin, alinti) || nedenUydurma(metin, alinti))) {
      const cumle = kilavuzCumlesi(alinti, satirKaynagi, metin);
      // LLM cümlesiyle hiç ortak içerik taşımayan kılavuz cümlesi (rastgele alıntı) cevaba girmez.
      // LLM'in söylediği değer, süre, önlem ve enerji kesme kılavuz cümlesinde de olmalı; yoksa yerine yazmak onu sessizce siler
      // (güvenlik denetçisi 2026-12-26, kritik): eskisi gibi atılır, kritikse cevap reddedilir.
      const korunur = (k: string) => {
        const kSayi = sayilar(k);
        // "Never Y until X" cümlesi "X, then wait, before Y" sırasını kendisi söyler: sıra sözcükleri orada ayrıca aranmaz.
        // Kılavuz cümlesinde olmayan başka iş ("Set the parking brake before …") varsa sıra sözcüğü onun önlemidir: silinmez.
        const ayniIs = hepsiGecer(metin.replace(/\b(?:wait|before|first|after|anything|something|objects?|items?)\b/gi, " "), new Set(kokler(k)));
        const m = ayniIs && ASLA_KADAR.test(normalize(k)) ? metin.replace(/\b(?:wait|before|first|after)\b/gi, " ") : metin;
        return (
          [...sayilar(maddesiz(metin))].every((n) => kSayi.has(n)) &&
          riskSatirda(m, k) &&
          (!SART.test(normalize(metin)) || SART.test(normalize(k))) &&
          (!SURE.test(normalize(metin)) || SURE.test(normalize(k)))
        );
      };
      const kk = new Set(cumle ? kokler(cumle) : []);
      if (cumle && korunur(cumle) && kokler(maddesiz(metin)).some((w) => kk.has(w))) cumleAdaylari.set(sonuclar.length, { kaynak: satirKaynagi, cumle });
      else if (tamKilavuz && ayniDil && !celisir) {
        // LLM numaralı adımın bütün cümlelerini anlatıp yalnız birini alıntılamış: adımın tamamı kılavuzdan yazılır.
        const adim = kilavuzAdimi(alinti, satirKaynagi, adaylar);
        if (adim && korunur(adim) && olumsuz(metin) === olumsuz(adim) && !karsitDegisim(metin, adim) && ortusme(metin, new Set(kokler(adim))) >= PENCERE_ESIK)
          cumleAdaylari.set(sonuclar.length, { kaynak: satirKaynagi, cumle: adim });
      }
    }
    sonuclar.push({
      metin,
      tutuldu: tamam,
      giris: false,
      ...(tamam && dayandigi ? { kaynak: dayandigi } : {}),
      ...(tamam && dogrulananAlinti ? { alinti: dogrulananAlinti } : {}),
    });
    if (tamam) {
      tutulan.push(metin);
      icerikTutulan++;
    } else {
      atilan.push(metin);
      // Değer taşıyan ya da önlem/risk söyleyen cümle atılırsa kalan cevap yanıltır ("önce gücü kesin" düşüp tehlikeli adım
      // kalır): cevabın tamamı reddedilir, kılavuz alıntısı kendi uyarısıyla gelir.
      if (/\d/.test(maddesiz(metin)) || (riskli(metin) && !soruTekrari(metin, p.alinti?.trim() ?? "", soru ?? "", soruTurleri, dil)))
        kritikler.add(sonuclar.length - 1);
    }
  }

  // Denetimden geçmeyen madde arıza tablosunun tek satırını birebir alıntılıyorsa yerine o satırın kılavuzdaki kendi metni
  // yazılır: LLM'in sözü değil kılavuzun sözü gösterilir, liste eksik kalmaz (canlı v0.1.98, EMAX: "Low oil level: Add oil",
  // emme valfi ve solenoid maddeleri düşmüştü). Satırın belirtisi kabul edilen bir maddenin belirtisi ya da soruya en yakın
  // belirti olmalı: başka arızanın nedeni bu arızanın nedeni gibi görünmesin.
  const yazilan = new Set<string>();
  const kabulBelirtileri = new Map<ChunkRecord, Set<string>>();
  for (const s of satirAdaylari.size > 0 ? sonuclar : [])
    if (s.tutuldu && s.kaynak && s.alinti) {
      const b = alintiBelirtisi(s.kaynak.content, s.alinti);
      if (b) kabulBelirtileri.set(s.kaynak, (kabulBelirtileri.get(s.kaynak) ?? new Set()).add(b));
    }
  for (const [i, { kaynak, satir }] of satirAdaylari) {
    if (!kabulBelirtileri.get(kaynak)?.has(satir.belirti) && !soruBelirtisi(kaynak.content, satir.belirti, soru ?? "")) continue;
    kritikler.delete(i);
    atilan.splice(atilan.indexOf(sonuclar[i].metin), 1);
    if (yazilan.has(satir.ham)) {
      sonuclar[i] = { metin: "", tutuldu: false, giris: false };
      continue;
    }
    yazilan.add(satir.ham);
    const no = /^\s*\d{1,2}[.)]\s+/.exec(sonuclar[i].metin)?.[0] ?? "";
    // Madde hangi durumda bakılacağını söylüyorsa ("If the storage tank shows low air pressure while …: …") durum satırla gelir.
    const ad = durumunuSoyler(sonuclar[i].metin, satir.belirti) ? belirtiYazilisi(kaynak.content, satir.belirti) : null;
    sonuclar[i] = { metin: `${no}${ad ? `${ad}: ` : ""}${satir.metin}`, tutuldu: true, giris: false, kaynak, alinti: satir.ham, satir: true };
    icerikTutulan++;
    if (!dayanak.includes(kaynak)) dayanak.push(kaynak);
  }
  // Alıntısı kılavuzda birebir geçen ama denetimden geçmeyen cümlenin yerine kılavuzun kendi cümlesi yazılır (`kilavuzCumlesi`). Yalnız
  // LLM'in en az bir cümlesi kendi başına geçtiyse: hiçbiri geçmeyen cevap yine reddedilir, düzeltme turunda "kılavuzda yok"
  // diyebilir (EMAX "250 HP" kuralı).
  let cumleYazildi = false;
  if (icerikTutulan > 0)
    for (const [i, { kaynak, cumle }] of cumleAdaylari) {
      if (satirAdaylari.has(i) && sonuclar[i].tutuldu) continue;
      kritikler.delete(i);
      atilan.splice(atilan.indexOf(sonuclar[i].metin), 1);
      cumleYazildi = true;
      const no = /^\s*\d{1,2}[.)]\s+/.exec(sonuclar[i].metin)?.[0] ?? "";
      const soylendi = sonuclar.some((s) => s.tutuldu && duz(s.metin).includes(duz(cumle)));
      sonuclar[i] = soylendi
        ? { metin: "", tutuldu: false, giris: false }
        : { metin: `${no}${cumle}`, tutuldu: true, giris: false, kaynak, alinti: cumle, cumle: true };
      if (soylendi) continue;
      icerikTutulan++;
      if (!dayanak.includes(kaynak)) dayanak.push(kaynak);
    }
  // Kılavuz işi "makine durduktan sonra" / "gücü kestikten sonra" yaptırıyor, cevap bu koşulu hiç söylemiyor: o cümlenin yerine
  // kılavuzun tam cümlesi yazılır.
  if (ayniDil && alintiZorunlu && icerikTutulan > 0)
    for (const [i, s] of sonuclar.entries()) {
      if (!s.tutuldu || s.giris || s.satir || s.cumle || !s.kaynak || !s.alinti) continue;
      const k = kilavuzCumlesi(s.alinti, s.kaynak);
      if (!k || !DURMA_KOSULU.test(normalize(k))) continue;
      if (SOGUMA.test(normalize(k)) ? SOGUMA.test(normalize(s.metin)) : DURMA_SOYLENDI.test(normalize(s.metin))) continue;
      sonuclar[i] = { ...s, metin: `${/^\s*\d{1,2}[.)]\s+/.exec(s.metin)?.[0] ?? ""}${k}`, alinti: k, cumle: true };
      cumleYazildi = true;
    }
  // Yazılan kılavuz cümlesinin söylediğini yineleyen LLM cümlesi bir daha yazılmaz ("Let it rest for 10 minutes." + "If it does,
  // stop compressor … and let it rest for 10 minutes."). Yalnız bütün sözcükleri o cümlede olan ve fazladan önlem söylemeyen cümle.
  for (const [i, s] of sonuclar.entries()) {
    if (!s.cumle) continue;
    // Cümlenin tamamı, tek cümlesi ya da tek yan cümlesi: olumsuzluk aynı birimde ölçülür.
    const birimler = [s.metin, ...s.metin.split(/[.!?:]\s+/), ...s.metin.split(/[,;.!?:]\s+/)].map((t) => ({ soz: new Set(cumleSozleri(t)), olumsuz: olumsuz(t) }));
    const onlem = onlemSozleri(s.metin);
    for (const [j, y] of sonuclar.entries()) {
      if (j === i || !y.tutuldu || y.giris || y.satir || y.cumle || y.kaynak !== s.kaynak || parcalar[j].kontrol !== parcalar[i].kontrol) continue;
      if ([...onlemSozleri(y.metin)].some((w) => !onlem.has(w))) continue;
      const [ys, yo] = [cumleSozleri(maddesiz(y.metin)), olumsuz(y.metin)];
      if (birimler.some((b) => b.olumsuz === yo && ys.every((w) => b.soz.has(w) || BASLIK_KISA.has(w) || DURAK.has(w))))
        sonuclar[j] = { metin: "", tutuldu: false, giris: false };
    }
  }
  // Kılavuz satırı yazılan maddede LLM'in o satırı yineleyen cümlesi bir daha yazılmaz ("Cord … not connected …: Connect the cord
  // properly. Connect the cord properly.", canlı v0.1.100). Yalnız bütün sözcükleri satırda olan ve önlem söylemeyen cümle.
  let yinelenen = false;
  // LLM'in kendi iki cümlesi de: "Possible cause: core dirty. Fix: inspect and clean. Inspect and clean." (canlı v0.1.101).
  const tekrarDuz = (t: string) => duz(maddesiz(t).replace(/^\s*(?:fix|solution|abhilfe|lösung|çözüm)\s*:\s*/iu, "").replace(/&/g, " and "));
  // Olumsuzluk yalnız kapsayan yan cümlede aranır ("no after cooler on unit. Fix: install after cooler").
  // Önlem ya da riskli iş söyleyen cümle yalnız aynı yan cümle birebir yazılmışsa düşer (güvenlik denetçisi 2026-12-26).
  const kapsiyor = (metin: string, y: string, yd: string) =>
    riskli(y) || enerjiKesmeUyarisi(y) || onlemSozleri(y).size > 0
      ? metin.split(/[.!?:]\s+/).some((t) => tekrarDuz(t) === yd)
      : [metin, ...metin.split(/[.!?:]\s+/)].some((t) => tekrarDuz(t).includes(yd) && olumsuzSinif(t).size === olumsuzSinif(y).size);
  for (const [j, y] of sonuclar.entries()) {
    if (!y.tutuldu || y.giris || !y.kaynak || !parcalar[j].kontrol) continue;
    const yd = tekrarDuz(y.metin);
    const kapsar = sonuclar.some(
      (s, i) =>
        i !== j && s.tutuldu && !s.giris && s.kaynak === y.kaynak && parcalar[i].kontrol === parcalar[j].kontrol &&
        kapsiyor(s.metin, y.metin, yd) && (tekrarDuz(s.metin) !== yd || i < j),
    );
    if (!yd.trim() || !kapsar) continue;
    sonuclar[j] = { metin: "", tutuldu: false, giris: false };
    yinelenen = true;
  }
  for (const [i, s] of sonuclar.entries()) {
    if (!s.satir || !parcalar[i].kontrol) continue;
    const satirSoz = new Set(cumleSozleri(s.metin));
    for (const [j, y] of sonuclar.entries())
      if (
        y.tutuldu && !y.giris && !y.satir && y.kaynak === s.kaynak && parcalar[j].kontrol === parcalar[i].kontrol &&
        onlemSozleri(y.metin).size === 0 && !UZAK_DUR.test(normalize(y.metin)) && !enerjiKesmeUyarisi(y.metin) &&
        cumleSozleri(maddesiz(y.metin)).every((w) => satirSoz.has(w) || BASLIK_KISA.has(w))
      ) {
        sonuclar[j] = { metin: "", tutuldu: false, giris: false };
        yinelenen = true;
      }
  }
  // Atılan başlığın yerine, altındaki maddelerin ortak belirtisi kılavuzdaki adıyla yazılır: hangi durumun nedenleri olduğu
  // görünür kalır, iki durumun maddeleri karışmaz. Belirtisi başka olan madde kendi durumunu kendisi adlandırmalı.
  let baslikYazildi = false;
  for (const i of [...kritikler].filter((k) => !parcalar[k].kontrol)) {
    // Grup yalnız gösterilecek başka bir başlıkta biter; araya giren önlem cümlesi ya da atılmış başlık grubu bölmez.
    const sonraki = parcalar.findIndex(
      (p, k) => k > i && !p.kontrol && (sonuclar[k].tutuldu || kritikler.has(k)) && (/:\s*$/.test(p.metin) || DURUM_BASI.test(normalize(p.metin))),
    );
    const maddeler = parcalar
      .map((p, k) => ({ p, s: sonuclar[k] }))
      .slice(i + 1, sonraki < 0 ? undefined : sonraki)
      .filter(({ p }) => (p.kontrol ?? 0) > 0)
      .map(({ p, s }) => ({ p, s, b: s.tutuldu && s.kaynak && s.alinti ? alintiBelirtisi(s.kaynak.content, s.alinti) : null }));
    const ilk = maddeler[0];
    if (!ilk?.b || !ilk.s.kaynak) continue;
    const ad = belirtiYazilisi(ilk.s.kaynak.content, ilk.b);
    // Aynı başka belirtinin sonraki maddeleri, onu adlandıran maddenin altında okunur.
    let durum = ilk.b;
    const ayrik = maddeler.every(({ p, b }) => {
      if (!b || b === durum) return true;
      durum = b;
      return b !== ilk.b && durumunuSoyler(p.metin, b);
    });
    if (!ad || !ayrik) continue;
    if (!baslikTekrari(sonuclar[i].metin, parcalar[i].alinti?.trim() ?? "", soru ?? "", ilk.b, dil)) continue;
    kritikler.delete(i);
    atilan.splice(atilan.indexOf(sonuclar[i].metin), 1);
    sonuclar[i] = { metin: `${ad}:`, tutuldu: true, giris: true, baslik: true };
    baslikYazildi = true;
  }
  if (yazilan.size > 0 || cumleYazildi || baslikYazildi || yinelenen) tutulan.splice(0, tutulan.length, ...sonuclar.filter((s) => s.tutuldu).map((s) => s.metin));
  if (kritikler.size > 0) kritikAtildi = true;

  const tamCevap = tutulan.join(" ");
  for (const s of sonuclar)
    if (s.tutuldu && s.kaynak && s.alinti && modelIstisnasiEksik(tamCevap, s.alinti, s.kaynak, soru ?? "")) {
      kritikAtildi = true;
      atilan.push(s.metin);
    }
  // Red: hiç içerik kalmadı, atılan cümle bir değer/ölçü taşıyordu (yarım talimat yanıltır) ya da cevabın çoğu dayanaksız.
  const red = icerikTutulan === 0 || kritikAtildi || atilan.length > icerikTutulan;
  // Madde numaraları yalnızca LLM'in kendi 1..n listesinden madde atıldıysa yeniden sıralanır; kılavuzun bölüm numarası
  // ("16. FADENANZUGSFEDER") gibi başka numaralara dokunulmaz.
  const no = (t: string) => /^\s*(\d{1,2})[.)]\s/.exec(t)?.[1];
  const tumNo = parcalar.map((p) => no(p.metin.trim())).filter((x): x is string => !!x).map(Number);
  const yenidenSirala = atilan.some((t) => no(t)) && tumNo.length > 1 && tumNo.every((n, i) => n === i + 1);
  return { metin: red ? "" : birlestir(tutulan, yenidenSirala), atilan, dayanak, red, parcalar: sonuclar };
}

/** Alıntı parçanın karışık okunmuş sayı tablosu bölgesinde mi (birebir ya da boşluk/noktalama normalleştirilmiş). */
function tabloAlintisi(alinti: string, c: ChunkRecord): boolean {
  if (alintiTablodaMi(c.content, alinti)) return true;
  const a = duz(alinti);
  return karisikTabloBolgeleri(c.content).some((b) => {
    const r = duz(c.content.slice(b.bas, b.son));
    return r.includes(a) || a.includes(r);
  });
}

/** Seçenek alıntısı en az bu kadar içerik kökü taşımalı ("thread breaks" = 2). */
const MIN_SECENEK_KOK = 2;
/** Aynı dilde seçenek metninin içerik köklerinin en az bu oranı alıntısında geçmeli. */
const SECENEK_ESIK = 0.5;

/**
 * Netleştirici sorunun bir seçeneği ("İplik kopuyor") kılavuza dayanıyor mu: alıntı LLM'e verilen bir parçada BİREBİR geçmeli
 * (önce gösterilen parça), en az 2 içerik köklü olmalı; aynı dilde seçenek metni alıntısını anlatmalı; emniyet atlatma eylemi
 * olmamalı; alıntı olumsuzsa ("does not start") seçenek de olumsuz olmalı. Dayandığı parça ya da undefined.
 */
export function secenekDayanagi(
  metin: string,
  alinti: string,
  adaylar: ChunkRecord[],
  id: string | undefined,
  ayniDil: boolean,
): ChunkRecord | undefined {
  const a = alinti.trim();
  const aKok = kokler(a);
  if (aKok.length < MIN_SECENEK_KOK) return undefined;
  if (ATLATMA.test(normalize(metin))) return undefined;
  if (ayniDil && ortusme(metin, new Set(aKok)) < SECENEK_ESIK) return undefined;
  const d = duz(a);
  const birebir = (c: ChunkRecord) => duz(`${c.sectionTitle} ${c.content}`).includes(d);
  const once = id ? adaylar.find((c) => c.id === id) : undefined;
  const kaynak = once && birebir(once) ? once : adaylar.find(birebir);
  // Alıntının yan cümlesi olumsuzsa ("does not start") seçenek de olumsuz olmalı.
  if (!kaynak || !yasakKorunur(alintiBaglamiSinif(a, kaynak), olumsuzSinif(metin))) return undefined;
  return kaynak;
}

/** Alıntının parçadaki yeri (sadeleştirilmiş metinde; adım adım kontrolün kılavuz sırası için). Birebir geçmiyorsa -1. */
export function alintiKonumu(c: ChunkRecord, alinti: string): number {
  const a = duz(alinti);
  return a.trim() === "" ? -1 : duz(`${c.sectionTitle} ${c.content}`).indexOf(a);
}

/**
 * Adım adım kontrol maddesinin görünen metni: baştaki madde numarası ve etiketi atılır (arayüz "Kontrol 2/3" yazar). Etiket
 * atıldıysa ve ilk sözcük tümüyle küçük harfse ilk harf büyütülür ("Cause 2: the pedal…" → "The pedal…"); "pH", "kW" gibi
 * karışık yazılışa dokunulmaz. "i" ile başlayan sözcük büyütülmez: Türkçede "İ", İngilizcede "I" olur, burada dil bilinmez.
 */
export function kontrolMetni(t: string): string {
  const m = maddesiz(t);
  if (m === t.replace(MADDE_BASI, "").trim()) return m;
  const ilk = /^\p{Ll}+(?=[\s,.;:!?]|$)/u.exec(m)?.[0];
  return ilk && !ilk.startsWith("i") ? m.charAt(0).toUpperCase() + m.slice(1) : m;
}

/** Parçaları birleştirir (madde numaralı parça yeni satıra); adım adım kontrol maddeleri için. */
export const parcalariBirlestir = (parcalar: string[]) => birlestir(parcalar, false);

/**
 * Tutulan parçaları birleştirir: madde numaralı parça yeni satıra, öbürleri aynı satıra. Madde numaraları yeniden sıralanır
 * (atılan madde "1) … 3)" boşluğu bırakıp eksik adım izlenimi vermesin).
 */
export function birlestir(parcalar: string[], yenidenSirala: boolean): string {
  let out = "";
  let no = 0;
  let onceki = "";
  for (const ham of parcalar) {
    // LLM aynı cümleyi art arda iki kez yazabiliyor ("Plug it into the socket. Plug it into the socket."): yinelenen gösterilmez.
    const yalin = duz(maddesiz(ham));
    if (yalin && yalin === onceki) continue;
    onceki = yalin;
    const p = !yenidenSirala ? ham : ham.replace(/^(\s*)\d{1,2}([.)]\s)/, (_m, bas: string, ek: string) => `${bas}${++no}${ek}`);
    if (!out) out = p;
    else if (/^\s*(?:[-*•–]|\d{1,2}[.)])\s/.test(p) || /:$/.test(out)) out += `\n${p}`;
    else out += ` ${p}`;
  }
  return out;
}

/**
 * Ölçüm için (ai-test raporu): yayınlanan cevaptaki, gösterilen kaynak parçaların hiçbiriyle yeterince örtüşmeyen cümleler.
 * Sözcük düzeyinde kaba bir işarettir (yalnızca aynı dilde anlamlı); kesin karar değil, gözden geçirme listesi.
 */
export function desteksizCumleler(metin: string, kaynaklar: ChunkRecord[], esik = 0.5): string[] {
  const kumeler = kaynaklar.map((c) => new Set(kokler(`${c.sectionTitle} ${c.content}`)));
  return metniParcala(metin)
    .map((p) => p.metin)
    .filter((c) => kokler(maddesiz(c)).length >= 3 && !kumeler.some((k) => ortusme(c, k) >= esik));
}
