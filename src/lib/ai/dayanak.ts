// Sahip: A. Cümle düzeyinde dayanak denetimi (kararlar.md 2026-12-14). LLM'in yazdığı her adım/cümle, dayandığı kılavuz
// parçasından BİREBİR alıntıyla gelir; sunucu alıntının o parçada gerçekten geçtiğini ve cümlenin alıntıyı anlattığını
// denetler. Dayanaksız cümle cevaptan atılır; çok şey atılacaksa ya da atılan cümle sayı taşıyorsa cevabın tamamı reddedilir
// (çağıran kılavuz alıntısına düşer). Canlı ölçüm v0.1.47 taraması: LLM kılavuzda olmayan "bağlaç adımlar" ekliyordu
// ("3) Restart and test the result.", "Make small adjustments and test-seal a half-empty box.").
import type { ChunkRecord } from "./store";
import { normalize, stem } from "./text";
import { cevapRiskli, detectRisk, riskTurleri, soruRiskli, soruRiskTurleri, type RiskTuru } from "./risk";
import { talimatMi } from "./kilavuz-uyarisi";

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
  const n = normalize(t);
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
 */
const MADDE_ETIKETI =
  /^(?:(?:possible\s+)?(?:check|cause|step)|kontrolle|prüfung|(?:mögliche\s+)?ursache|schritt|kontrol|(?:olası\s+)?neden|adım)\s*\d{1,2}\s*[:.)–-](?!\s*\d)\s*/iu;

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
  return (e === m ? m : e.replace(/^[*_\s]+/u, "")).trim();
};

/** Cümle bir risk/önlem ifadesi taşıyor mu (kılavuz sözlüğü, soru kalıbı ya da cevap önlem sözlüğü; dilden bağımsız). */
const riskli = (t: string) => detectRisk(t) || soruRiskli(t) || cevapRiskli(t);

/**
 * Kısa giriş cümlesi ("Follow these steps:", "Lütfen şu adımları izleyin:") kılavuz iddiası taşımaz: denetlenmez. Yalnızca
 * iki nokta üst üsteyle biten, rakamsız ve risk sözcüğü taşımayan cümle; ayrıca ya yalnızca genel sözcüklerden oluşur ya da
 * en çok 2 içerik köklüdür ve emir değildir. "Bypass the sensor." gibi kısa emir cümlesi ve "Open the cabinet:" gibi iş yaptıran
 * kısa giriş alıntı ister (güvenlik incelemesi 2026-12-14, Ü1).
 */
function girisMi(metin: string, dil?: Dil): boolean {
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
 */
const OLUMSUZ =
  /\b(?:not|no|never|don'?t|doesn'?t|mustn'?t|cannot|can'?t|(?:is|are|was|were|did|wo|would|should|could|need|has|have|had)n'?t|without|avoid|refrain|prohibited|forbidden|stay (?:clear|away)|keep (?:(?:your|hands?|fingers?|hair|body|clothing|feet|face|children|bystanders|people|others|yourself|loose|long|all)\s+){0,3}(?:away|clear|out)|nicht|kein\w*|nie|niemals|ohne|verboten|untersagt|vermeid\w*|unterlass\w*|fernhalten|fernzuhalten|fern halten|degil|asla|hicbir|yasak\w*|kacinin\w*|sakinin\w*|uzak (?:durun|durunuz|tutun|tutunuz))\b|\p{L}{2,}m[ae](?:y[ıi]n(?:[ıi]z)?|d[ae]n|z(?:s[ae](?:n[ıi]z)?)?|mal[ıi](?:d[ıiu]r)?|mel[ıi](?:d[ıiu]r)?|y[ıi]n[ıi]z|s[ıi]n|m[ae]s[ıi](?:n(?:[ıi]|[ae]|d[ae]n?))?|m[ae]k(?:t[ae]n?|l[ae])?|y[ae]c[ae]k\p{L}*|m[ıiuü][sş]\p{L}*)\b|\p{L}{2,}m[ıiuü]yor\p{L}*/u;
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
const SONUC_ING = new Set(["overheating", "hearing", "moving", "rotating", "flying", "falling", "clogging", "jamming", "freezing", "rusting", "tipping", "slipping"]);
function amacSil(n: string): string {
  return n.replace(AMAC_KACIN, (tam: string, bas: string, obek: string) => {
    const eylem = (obek.match(/\p{L}+/gu) ?? []).some(
      (w) => /^(?:contact\w*|touch\w*|reach\w*)$/.test(w) || (/ing$/.test(w) && !SONUC_ING.has(w)),
    );
    return eylem ? tam : `${bas} `;
  });
}
const olumsuz = (t: string) => OLUMSUZ.test(amacSil(normalize(t).replace(/[’]/g, "'")));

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
  let n = amacSil(normalize(t).replace(/[’]/g, "'")).replace(TR_ONCE, " ");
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
export function alintiBaglamiSinif(alinti: string, c: ChunkRecord): Set<OlumsuzSinif> {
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
    return /[.!?;:,]/.test(ara) || (/\n/.test(ara) && !/^\p{Ll}/u.test(toklar[j].ham));
  };
  const sinif = new Set<OlumsuzSinif>();
  let bulundu = false;
  for (let i = 0; i + q.length <= toklar.length; i++) {
    let tutar = true;
    for (let k = 0; k < q.length && tutar; k++) tutar = toklar[i + k].n === q[k];
    if (!tutar) continue;
    bulundu = true;
    let bas = i;
    while (bas > 0 && i - bas < 40 && !sinir(bas)) bas--;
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

/** Alıntının ardındaki bağlamı kesen bağlaçlar ("Check the fuse if the machine does not start": koşul alıntıyı olumsuzlamaz). */
const BAGLAC = new Set(
  "and or but then if when unless while until before after because so und oder aber dann wenn falls bevor nachdem weil ve veya ama ancak eger sonra once".split(" "),
);

/** Cümlenin içerik köklerinin kaçta kaçı referansta geçiyor (0-1). */
function ortusme(metin: string, referans: Set<string>): number {
  const k = kokler(maddesiz(metin));
  if (k.length === 0) return 1;
  return k.filter((w) => referans.has(w)).length / k.length;
}

/** Alıntı en az bu kadar içerik kökü taşımalı (tek sözcüklük "alıntı" her parçada bulunur). */
const MIN_ALINTI_KOK = 3;
/** Bir kök eksik kısa alıntı (tablo hücresi) yalnızca birebir eşleşir ve en az bu kadar sözcük taşırsa kabul edilir. */
const KISA_ALINTI_SOZCUK = 4;
const sozcukSayisi = (t: string) => (normalize(t).match(/[\p{L}\p{N}]+/gu) ?? []).length;
/** Cümle, alıntısının köklerinin en az bu oranını paylaşmalı (aynı dil). */
const ALINTI_ESIK = 0.6;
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

  for (const p of parcalar) {
    const metin = p.metin.trim();
    // Yalnızca madde işareti ya da etiketten oluşan parça ("Check 1:", "2.") içerik değildir: boş sayılır, atılan sayılmaz.
    if (!metin || !maddesiz(metin)) {
      sonuclar.push({ metin: "", tutuldu: false, giris: false });
      continue;
    }
    if (girisMi(metin, dil)) {
      tutulan.push(metin);
      sonuclar.push({ metin, tutuldu: true, giris: true });
      continue;
    }
    let tamam = false;
    let dayandigi: ChunkRecord | undefined;
    let dogrulananAlinti: string | undefined;
    const alinti = p.alinti?.trim() ?? "";
    const aKok0 = alinti ? kokler(alinti) : [];
    // Kısa tablo hücresi ("Overload relay set too low": 3 harfli "set/too/low" kök sayılmaz, 2 içerik kökü) yalnızca birebir
    // alıntıysa ve en az 4 sözcükse dayanaktır (canlı t4b, EMAX "it keeps tripping": hücreyi anlatan madde atıldı, risk sözcüğü
    // taşıdığı için bütün cevap reddedildi ve yanlış sayfanın alıntısına düşüldü). Yakın eşleşme zaten en az 6 kök ister.
    const kisaAlinti = aKok0.length === MIN_ALINTI_KOK - 1 && sozcukSayisi(alinti) >= KISA_ALINTI_SOZCUK;
    if (alinti && (aKok0.length >= MIN_ALINTI_KOK || kisaAlinti)) {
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
      const alintiSinifi = kaynak && birebir(kaynak) ? alintiBaglamiSinif(alinti, kaynak) : olumsuzSinif(alinti);
      const icerikTamam =
        (!ayniDil || ortusme(metin, new Set(aKok)) >= ALINTI_ESIK) &&
        (!riskli(metin) || riskDayanakli(metin, alinti, kaynak)) &&
        yasakKorunur(alintiSinifi, olumsuzSinif(metin));
      if (kaynak && icerikTamam) {
        tamam = true;
        dayandigi = kaynak;
        dogrulananAlinti = alinti;
        if (!dayanak.includes(kaynak)) dayanak.push(kaynak);
      }
    }
    // Alıntısız ya da alıntısı tutmayan cümle: aynı dilde, gösterilen parçalarla güçlü sözcük örtüşmesi yeterli (eski biçim
    // ve LLM'in alıntıyı biraz değiştirdiği durum). Farklı dilde ölçülemez: atılır.
    // Eski biçimde cümle TEK bir parçayla örtüşmeli (parçaların birleşik sözcük torbası değil) ve riskli cümle alıntı ister.
    if (!tamam && !alintiZorunlu && ayniDil && !riskli(metin)) {
      dayandigi = kullanilan.find((c) => ortusme(metin, parcaKok(c)) >= ALINTISIZ_ESIK);
      tamam = dayandigi !== undefined;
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
        kritikAtildi = true;
    }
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
function birlestir(parcalar: string[], yenidenSirala: boolean): string {
  let out = "";
  let no = 0;
  for (const ham of parcalar) {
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
