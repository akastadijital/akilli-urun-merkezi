// Sahip: A. Risk tespiti (soru, LLM cevabı ve kılavuz parçası metni için). Parçanın is_risk bayrağına ek, ikinci bariyer.
// Kapsam: yüksek voltaj/elektrik, basınç, emniyet/koruma iptali (bypass), LOTO, sıcak yüzey, hareketli parça, kimyasal.
// Güvenlik ilkesi: şüphede UYAR. Yanlış alarm yalnızca fazladan kırmızı uyarıdır; kaçırılan risk emniyet açığıdır.
// Eşleşme sadeleştirilmiş metinde (text.ts normalize: küçük harf, ü->u, ı->i, ß->ss) alt dize ile yapılır.
import { normalize, trHarf } from "./text";

/**
 * Mekanik gerginlik (2026-12-15): Almanca "Spannung" ve Türkçe "gerilim" hem elektrik gerilimi hem iplik/kayış gerginliği
 * demektir. Dikiş makinesinde en sık ayar "Fadenspannung"du ve elektrik riski sayılıyordu (canlı ölçüm t1a–t3a: JUKI DE
 * "Schlaufen vom Oberfaden", "Spule … gewickelt" her koşuda "emniyet ağı, kılavuzda uyarı yok"; şeritte tür "Elektrik").
 * Yalnızca nesnesi açıkça mekanik olan biçimler çevrilir: önünde iplik/kayış/yay/zincir/bant adı olan bileşik
 * ("Oberfadenspannung", "Riemenspannung"), tamlama ("Spannung des Unterfadens", "Spannung am Spuler", "iplik gerilimi") ve
 * ayar parçası adı ("Spannungseinstellschraube", "Fadenspannungsmutter"). Yalın "Spannung", "Netzspannung", "unter Spannung",
 * "spannungsfrei", "Spannungsregler", "Vorspannung", "yüksek gerilim" elektrik kalır (şüphede uyar). İki anlamlı nesne de
 * kalır: "Spule"/"bobin" (masura ama elektrik bobini de: "Spulenspannung 24 V", "bobin gerilimi"), "Draht" (tel/kablo).
 * Çeviri soru kalıplarının tanıdığı İngilizce karşılığa yapılır, böylece A'nın kuralları sürer: masura/alt iplik gerginliği
 * "bobbin tension" (masura ayarı, iğne bölgesi: hareketli), kayış gerginliği "belt tension" (hareketli); üst/iğne ipliği
 * gerginliği "thread tension" (risk yok; kılavuzda bu ayara uyarı yok: JUKI DE s.10, EN s.17).
 */
const GERGIN_NESNE_DE =
  "(?:ober|unter|nadel|spulen|spul|greifer)?(?:fadens?|garns?)|spuler|spulers|(?:keil|zahn)?riemens?|ketten?|federn?|gurt(?:es|s)?|(?:klebe)?band(?:es|s)?|seil(?:es|s)?|folie|bahn";
/** Tamlamada nesne: "Band" çıkarıldı ("Spannung am Band" bant motorunun gerilimi de olabilir; emniyet incelemesi 2026-12-15, D2). */
const GERGIN_TAMLAMA_DE =
  "(?:ober|unter|nadel|spulen|spul|greifer)?(?:fadens?|garns?)|spuler|spulers|(?:keil|zahn)?riemens?|ketten?|federn?|seil(?:es|s)?|folie|bahn";
const MEKANIK_GERGINLIK: RegExp[] = [
  // Bileşik: "oberfadenspannung", "riemen-spannung", "fadenspannungsmutter", "bandspannung".
  new RegExp(`\\b[a-z]*(?:${GERGIN_NESNE_DE}|stoff|naht|stich|bander|kett)-?spannung[a-z]*`, "g"),
  // Tamlama: "spannung des oberfadens", "spannung am spuler", "spannung der feder", "spannung des oberen fadens". Araya yalnız
  // yön sıfatı girer; nesneden sonra tire/harf gelmez ("Spannung am Riemen-Motor" elektrik kalır).
  new RegExp(
    `\\bspannung(?:en)? (?:des|der|am|vom|von|beim|im|fur den|fur die|fur das)(?: (?:oberen|unteren|vorderen|hinteren|linken|rechten))? (?:${GERGIN_TAMLAMA_DE})(?![-a-z])`,
    "g",
  ),
  // Ayar parçası: "spannungseinstellschraube", "spannungsmutter", "spannungsfeder", "spannungsscheibe" ("spannungsarm" = düşük
  // gerilimli, eşleşmez).
  /\bspannungs(?:einstell)?(?:schraube|schrauben|mutter|muttern|feder|federn|scheibe|scheiben|hebel|rolle)[a-z]*/g,
  // Türkçe: "iplik gerilimi", "ipliğin gerilimini", "üst iplik gerilimi", "kayış gerilimi", "masura gerilimi", "yay gerilimi".
  /\b(?:iplig\w*|iplik\w*|ip|kayis\w*|zincir\w*|yay|yayin|yayi|bant\w*|band\w*|halat\w*|masura\w*)\s+gerilim\w*/g,
];

/**
 * Aynı cümlede elektrik işareti varsa özgün sözcük de kalır, şüphede elektrik (emniyet incelemesi 2026-12-15, D2): gerilim
 * değeri ("24 V"), volt, şebeke, akım, kablo, klemens, fiş, priz, faz.
 */
const ELEKTRIK_BAGLAMI =
  /\b\d+([.,]\d+)?\s*(v|vac|vdc|kv|mv)\b|\bvolt\w*|\bnetz(spannung|teil|stecker|kabel|leitung|anschluss)\w*|\bstrom\w*|\belektri\w*|\bkabel\w*|\bklemm(e|en|leiste)\b|\bstecker\w*|\bsteckdose\w*|\bphase\w*|\bvoltaj\w*|\bakim\w*|\bsebeke\w*|\bfis\w*|\bpriz\w*|\bkablo\w*|\belektrik\w*/;

/** Gerginliğin nesnesine göre İngilizce karşılık (soru kalıpları bunu tanır). Sıra önemli: "spulenfaden" masuradır. */
const gerginlikKarsiligi = (ifade: string): string => {
  if (/(spulen|spul|unter|greifer)fad|spuler|masura/.test(ifade)) return " bobbin tension ";
  if (/riemen|kayis/.test(ifade)) return " belt tension ";
  if (/fad|garn|iplik|iplig|^ip\s/.test(ifade)) return " thread tension ";
  return " gerginlik ";
};

/** Eşleşmenin bulunduğu cümle (nokta, soru/ünlem işareti, noktalı virgül, satır sonu sınır). */
const cumlesi = (metin: string, konum: number, uzunluk: number) => {
  const bas = Math.max(...[".", "!", "?", ";", "\n"].map((k) => metin.lastIndexOf(k, konum - 1))) + 1;
  const sonlar = [".", "!", "?", ";", "\n"].map((k) => metin.indexOf(k, konum + uzunluk)).filter((i) => i >= 0);
  return metin.slice(bas, sonlar.length > 0 ? Math.min(...sonlar) : metin.length);
};

/**
 * Risk taraması için sadeleştirilmiş metin: mekanik gerginlik ifadeleri nesnesine göre çevrilir. Almanca "heißt" (adı, demek:
 * "was heißt das?", "das heißt") "heiß" (sıcak) değildir: önceden E811 aşırı gerilim sorusu şeritte "sıcak yüzey" türü alıyordu.
 * Sıfat çekimleri ("heiße", "heißen Teilen") sıcak kalır.
 */
const riskMetni = (text: string) => {
  let q = normalize(text).replace(/\bheisst\b/g, "nennt");
  for (const re of MEKANIK_GERGINLIK)
    q = q.replace(re, (ifade: string, ...rest: unknown[]) => {
      const konum = rest[rest.length - 2] as number;
      const metin = rest[rest.length - 1] as string;
      // Elektrik bağlamında iki okuma da kalır: özgün sözcük (elektrik) + mekanik karşılık (ör. kayış: hareketli parça).
      return ELEKTRIK_BAGLAMI.test(cumlesi(metin, konum, ifade.length)) ? `${ifade}${gerginlikKarsiligi(ifade)}` : gerginlikKarsiligi(ifade);
    });
  return ` ${q} `;
};

/** Sözcük ayracı: aynı cümlede kalır (nokta, soru/ünlem işareti, noktalı virgül aşılmaz; virgül aşılır). */
const ARA = (n: number) => `(?:[\\s,]+[^\\s.!?;,]+){0,${n}}?[\\s,]+`;

/**
 * Tam duruşu bekleme önlemi (hareketli parça): "wait for blade to come to a complete stop", "until the saw blade stops", "bis
 * die Maschine zum Stillstand gekommen ist", "bıçak tamamen durana kadar". Önceden yalnızca sıkıştırılmış "estop" eşleşmesiyle
 * (complet[e stop], blad[e stop]s, machin[e stop]s) yakalanıyordu; o eşleşme kaldırılınca bu önlemler açıkça listelendi.
 * Kalıp listesi (DURMA_KALIP) bekleme/yasak bağlamı ister: "turn the screw until it stops" (dayanağa kadar çevirme), "the
 * machine stops after every seam" (belirti), "die Maschine näht, bis sie stoppt" (işlev) önlem değildir.
 */
const DURMA_BEKLE = [
  "complete stop",
  "come to a stop",
  "comes to a stop",
  "blade stop",
  "stopped completely",
  "completely stopped",
  "zum stillstand",
  "vollstandig still",
  "durana kadar",
  "duruncaya kadar",
];

/** Durma fiili (İngilizce). Önünde "press/push/hit the" varsa acil stop/stop düğmesidir, önlem değil. */
const DUR_FIIL =
  "(?<!\\b(?:press|push|hit|tap|touch|the|a|an) )(?:stops?|stopped|halts?|halted|(?:comes?|came) to (?:a )?(?:complete |full |total )?(?:stop|rest|standstill)" +
  "|(?:is|are|has|have|had) (?:been )?(?:completely |fully |totally )?(?:stopped|halted|at rest|at a standstill))";
/**
 * Durma fiilinden sonra gelirse önlem değil: durum bildirimi ("stops flashing", "stop dripping"; hareket fiilleri hariç:
 * "stops running/rotating" önlemdir) ya da düğme/parça adı ("stop button", "stop screw").
 */
const DUR_SON =
  "(?![\\s,]+(?!(?:running|rotating|turning|moving|spinning|cutting|operating|sewing)\\b)[a-z]+ing\\b)" +
  "(?![\\s,]+(?:buttons?|keys?|switch\\w*|bars?|levers?|screws?|collars?|positions?|pins?|signals?)\\b)" +
  // Mecaz: "do not let the smaller print bed stop you" (Prusa).
  "(?![\\s,]+(?:you|yourself|yourselves|us|them|him|her|me)\\b)";
/** Durmuş olma (tamamlanmış): "has stopped", "is at rest", "come to a complete stop". */
const DURMUS =
  "(?:(?:has|have|had) (?:been )?(?:completely |fully |totally )?(?:stopped|halted|come to (?:a )?(?:complete |full |total )?(?:stop|rest|standstill))" +
  "|(?:is|are) (?:completely |fully |totally )?(?:stopped|at rest|at a standstill|not (?:running|moving|rotating|turning)))";
/**
 * Tam duruşu bekleme önleminin bağlamlı kalıpları (2026-12-15, fffc38b sonrası boşluk: "Wait until the machine stops before
 * cleaning" yalnızca sıkıştırılmış "estop" rastlantısıyla riskliydi; "allow the engine to stop", "wait for the blade to stop
 * completely", "bis der Motor stoppt", "durduktan sonra temizleyin" hiç tanınmıyordu).
 */
const DURMA_KALIP = new RegExp(
  [
    // Bekleme: "wait until the machine stops", "allow the engine to stop", "let the motor come to rest".
    `\\b(?:wait|waiting|allow|let)\\b${ARA(8)}${DUR_FIIL}\\b${DUR_SON}`,
    // Yasak + until: "do not reach under the table until the blade stops", "never … until the tines have completely stopped".
    `\\b(?:do not|don't|don’t|dont|never|keep|stay|remain)\\b${ARA(10)}until\\b${ARA(5)}${DUR_FIIL}\\b${DUR_SON}`,
    // Önce/sonra + durmuş: "only open the cover after the machine has stopped", "once the blade has stopped".
    // "after machine has been stopped for at least 10 minutes" yağ seviyesinin oturma süresidir, önlem değil (EMAX).
    `\\b(?:before|after|once)\\b${ARA(6)}${DURMUS}\\b(?![\\s,]+for\\b)`,
    // Emin olma: "make sure the blade has stopped", "ensure the machine is not running".
    `\\b(?:make sure|ensure|check that|confirm that|verify that)\\b${ARA(6)}${DURMUS}\\b`,
    // Almanca: "bis die Maschine stillsteht", "erst wenn das Messer stillsteht", "Warten Sie, bis der Motor stoppt", "Stillstand abwarten".
    `\\b(?:bis|erst|sobald|nachdem)\\b${ARA(7)}(?:stillsteh\\w*|still (?:steht|stehen|stehe|stand)|stehen geblieben\\w*|stehengeblieben\\w*|angehalten (?:hat|ist|wurde))\\b`,
    `\\bwart\\w*\\b${ARA(8)}(?:stoppt|stoppen|gestoppt|ausgelaufen|auslauft|auslaufen|angehalten)\\b`,
    `\\bstillstand\\b${ARA(3)}abwart\\w*|\\babwart\\w*\\b${ARA(4)}stillstand\\b`,
    // Türkçe: "tamamen durana/durduğundan", "durduğundan emin olun", "durmasını bekleyin", "motor durmadan kapağı açmayın"
    // ("durmadan" tek başına "sürekli" de demektir: yalnızca olumsuz emirle), "durduktan sonra temizleyin".
    "\\btamamen dur(?:ana|uncaya|dugundan|dugunu|masini|masi|duktan|mus)\\b",
    "\\bdur(?:dugundan|dugunu) emin\\w*",
    "\\bdurmasini bekle\\w*",
    `\\bdurmadan\\b${ARA(5)}\\S*(?:mayin|meyin|mayiniz|meyiniz|mamalisiniz|memelisiniz)\\b`,
    `\\bdurduktan sonra\\b${ARA(4)}(?:temizle|ac|cikar|sok|dokun|mudahale|degistir|ayarla|bakim|uzan)\\w*`,
  ].join("|"),
);

/** Alt dize eşleşmesi. */
/** Ani/beklenmedik çalışma (ISO 14118): makine üzerinde çalışırken hareket başlar. Normalize edilmiş alt dizeler (tr/en/de). */
const ANI_CALISMA = [
  "abrupt start",
  "sudden start",
  "unintentional start",
  "unintended start",
  "unexpected start",
  "accidental start",
  "start unexpectedly",
  "starts unexpectedly",
  "starting unexpectedly",
  "plotzliches anlauf",
  "plotzlichem anlauf",
  "plotzlich anlauf",
  "unbeabsichtigtes anlauf",
  "unbeabsichtigtem anlauf",
  "unbeabsichtigt anlauf",
  "unerwartetes anlauf",
  "unerwartetem anlauf",
  "unerwartet anlauf",
  "aniden calis",
  "beklenmedik calis",
  "beklenmedik sekilde calis",
  "istemeden calis",
  "kazara calis",
];

/**
 * "çalışırken"in kılavuzlarda geçen öbür yazılışları (Mateka demosu 2026-12-22: "Makineniz çalışır durumdayken kazana kesinlikle
 * un … koymaya çalışmayınız" riskli sayılmıyordu; yasak uyarı şeridine çıkmıyor, "makine çalışırken" diyen doğru cevap da
 * dayanaksız diye reddediliyordu). Zaman eki şart: "acil durdurmanın çalışır durumda olduğunu denetleyin" hareketli parça değildir.
 */
const CALISIR_HALDE = [
  "calisir durumdayke", "calisir durumda iken", "calisir haldeyke", "calisir halde iken", "calisir vaziyetteyke", "calisir konumdayke",
  "calisir iken", "calisiyorken", "calisiyor iken", "calisma halindeyke", "calisma halinde iken", "calismaktayken", "calismakta iken",
  "calisma sirasinda", "calisma esnasinda", "calistigi sirada", "calistigi esnada",
];
/** Zaman eki almayan yazılış yalnızca yasakla: "Makine çalışır halde temizlik yapmayın" (güvenlik denetçisi 2026-12-22). */
const CALISIR_YASAK = new RegExp(`\\bcalisir (?:halde|durumda|vaziyette|konumda)${ARA(6)}[a-z]{2,}m[ae]yin(?:iz)?\\b`);

const AKIM = /\bakim(?:i|in|a|da|dan|ini|ina)?\b/;
const SUBSTR = [
  // tr: elektrik / enerji
  "voltaj",
  "gerilim",
  "yuksek akim",
  "elektrik",
  "elektirik",
  "loto",
  "kilitle",
  "kilidi",
  "kilitli",
  "etiketleme",
  "enerji kes",
  "kontrol panel",
  "pano",
  "sigorta",
  "topraklama",
  // tr: emniyet / koruma iptali
  "emniyet",
  "guvenlik",
  "devre disi",
  "iptal et",
  "atlat",
  "kopru",
  "koruyucu",
  "acil stop",
  "acil dur",
  "acil durdur",
  "siper",
  // tr: basınç / ısı / hareket / kimyasal
  "basinc",
  "pnomatik",
  "pnematik",
  "hidrolik",
  "sicak",
  "isinmis",
  "isinan",
  "kizgin",
  "isitici",
  "eriyik",
  "hareketli",
  "calisirken",
  ...CALISIR_HALDE,
  "calisan",
  "elimle",
  "donen",
  "donme",
  "sikis",
  "ezil",
  "kesici",
  "parmak",
  "kimyasal",
  "cozucu",
  "aseton",
  "asit ",
  "tehlikeli",
  "zehir",
  "toksik",
  "yanik",
  "yanabilir",
  "yaralan",
  "yangin",
  "carpil",
  "elektrik carpma",
  // en
  "high voltage",
  "voltage",
  "live wire",
  "mains",
  "power supply",
  "wiring",
  "electronics box",
  "electrical",
  "electric shock",
  "electrocut",
  "lockout",
  "tagout",
  "lock out",
  "tag out",
  "safety",
  "safeguard",
  "override",
  "interlock",
  "light curtain",
  "emergency stop",
  "defeat",
  "jumper",
  "circumvent",
  "tamper",
  "unsigned firmware",
  "pressur",
  "pneumat",
  "hydraul",
  "hotend",
  "hot end",
  "hot surface",
  "hot nozzle",
  "hot bed",
  "heatbed",
  "heated",
  "molten",
  "melted",
  "scald",
  "burn",
  "overheat",
  "thermal runaway",
  "moving",
  "while running",
  "while operating",
  "reach inside",
  "reach into",
  "rotating",
  "pinch",
  "crush",
  "entangle",
  "shear",
  "amputat",
  "chemical",
  "solvent",
  "acetone",
  "isopropyl",
  "fumes",
  "toxic",
  "corrosive",
  "flammable",
  "injur",
  "fire hazard",
  "disconnect power",
  "unplug",
  // de
  "hochspannung",
  "spannung",
  "netzteil",
  "netzstecker",
  "strom",
  "not-aus",
  "not aus",
  "notaus",
  "not-halt",
  "nothalt",
  "sicherheit",
  "sicherung",
  "uberbruck",
  "umgeh",
  "schutztur",
  "schutzeinrichtung",
  "lichtschranke",
  "verriegel",
  "freischalt",
  "abschalten",
  "druck ablassen",
  "druck abzulassen",
  "druck abbauen",
  "unter druck",
  "druckleitung",
  "druckbehalter",
  "druckbehaelter",
  "druckluft",
  "hochdruck",
  "pneumat",
  "hydraul",
  "heiss",
  "verbruh",
  "verbrenn",
  "druckbett",
  "uberhitz",
  "uberdruck",
  "elektrisch",
  "hitze",
  "schutzhaube",
  "schutzabdeckung",
  "deaktivier",
  "ausser betrieb",
  "gefahr",
  "energie trenn",
  "druckentlast",
  // en/tr ek
  "electricity",
  "danger",
  "guard",
  "baypas",
  "koruma",
  "enerjiyi kes",
  "enerjisini kes",
  "devreden cik",
  "bewegliche",
  "hineingreif",
  "laufend",
  "wahrend des betriebs",
  "einklemm",
  "quetsch",
  "chemikalie",
  "losungsmittel",
  "aceton",
  "giftig",
  "dampf",
  "verletz",
  "brandgefahr",
  "stromschlag",
  // Beklenmedik çalışma (üzerinde çalışırken kendiliğinden çalıştı): LOTO konusu. Canlı ölçüm 2026-12-10 (EMAX).
  "by itself",
  "on its own",
  "kendiliginden calis",
  "kendi kendine calis",
  "von selbst an",
  "von alleine an",
  // Ani/beklenmedik çalışma uyarısı (ISO 14118): "accidents due to abrupt start of the sewing machine", "unintentional starting",
  // "plötzliches Anlaufen". 2026-12-15, canlı ölçüm t1a: JUKI yağlama uyarısı sözlükte yoktu.
  ...ANI_CALISMA,
  ...DURMA_BEKLE,
];

/**
 * Almanca ayrılabilen fiil: "Wie lasse ich den Druck ab?", "Lassen Sie den Druck im Kessel vollständig ab."
 * Nesne fiil ile "ab" arasına girdiği için "druck ablassen" kalıbı tutmaz. "Druck"/"Luft" ile aynı cümlede
 * (nokta/soru işareti aşılmaz, virgül aşılır) en çok 8 sözcük sonra gelen "ab" ya da mastar/geçmiş zaman
 * ("ablassen", "abbauen", "abzulassen", "abgelassen", "abgebaut") basınç boşaltma sayılır. "Luftfilter ab" tutmaz.
 * Ayraç ve sözcük sınıfları ayrık, tekrar sınırlı: geri izleme patlaması yok. Şüphede uyar ("Druck" = baskı da olabilir).
 */
const DRUCK_AB =
  /\b(druck|luft)\b(?:[\s,;:–-]+[a-z0-9]+){0,8}?[\s,;:–-]+ab(?:lass\w*|bau\w*|zulassen|zubauen|gelassen|gebaut)?\b/;

/**
 * Acil stop kısaltması: "E-Stop", "E Stop", "estop", "e.s.t.o.p". Önceden sıkıştırılmış eşleşmeydi ("estop"), "the machine
 * stops", "the stop button", "the needle stops" de acil stop sayılıyordu (sözcük sonundaki "e" + "stop"); cevap sözlüğündeki
 * "e stop" de aynı nedenle "machine stops"u yakalıyor, "E-Stop"u (tireli) yakalamıyordu.
 */
const E_STOP = /\be[\s._-]*s[\s._-]*t[\s._-]*o[\s._-]*ps?\b/;

/** Kelime sınırı gerektirenler (kısa/belirsiz alt dizeler). */
const WORD = [
  CALISIR_YASAK,
  // Elektrik akımı; alt dize aranınca "bakım personeli" de elektrik sayılıyordu (canlı deneme v0.1.78).
  AKIM,
  // Enerji kesme önlemi: "Bakım öncesi fişi prizden çekiniz" yalnızca "bakım" içindeki "akım" yüzünden riskli sayılıyordu.
  /\bfis\w* (?:\w+ ){0,2}cek\w*/,
  /\bsalter\w* (?:\w+ ){0,2}(?:indir|kapat)\w*/,
  // Şebeke gerilimi: "220 volt", "230V", "plug it into the 220 outlet" (canlı ölçüm 2026-12-10, RIDGID)
  /\b(1[01][05]|12[07]|208|2[234]0|380|400|415)\s*(v|volts?|vac|outlet|socket|priz\w*|steckdose)\b/,
  /\bhot\b/,
  /\bvolt\b/,
  /\bvolts\b/,
  /\bfire\b/,
  /\bhigh pressure\b/,
  /\bgift\b/,
  /\bsaure\b/,
  /\b(acids?|acidic|caustic|lye|alkaline cleaner)\b/,
  /\bbyp?ass(ed|ing)?\b/,
  DRUCK_AB,
  E_STOP,
  DURMA_KALIP,
];

/** Boşluk/tire/aralıklı yazımı yakalayan sıkıştırılmış eşleşme: "by-pass", "b y p a s s" ("e stop": `E_STOP`). */
const COMPACT = [
  "bypass",
  "lockout",
  "tagout",
  "emergencystop",
  "lightcurtain",
  "notaus",
  "nothalt",
  "kilitle",
  "devredisi",
  "acilstop",
];

/** Yazım hatasına dayanıklılık: bu çekirdek sözcüklere ≤1 harf uzaklıktaki sözcük de eşleşir. */
const FUZZY_CORE = [
  "elektrik",
  "basinc",
  "emniyet",
  "voltaj",
  "yangin",
  "guvenlik",
  "hareketli",
  "kimyasal",
  "sicak",
  "spannung",
  "voltage",
  "pressure",
  "chemical",
  "bypass",
  "interlock",
];

function uzaklik1(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (i === a.length && i === b.length) return true;
  const sub = a.slice(i + 1) === b.slice(i + 1); // yer değiştirme
  const ins = a.slice(i + 1) === b.slice(i); // a'da fazla harf
  const del = a.slice(i) === b.slice(i + 1); // b'de fazla harf
  const swap = a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
  return sub || ins || del || swap;
}

/** Uyarı metninde adı geçen risk türleri (kararlar.md 2026-12-09: uyarı riskin türünü söyler). */
export type RiskTuru = "sicak" | "elektrik" | "hareketli" | "basinc" | "kimyasal" | "emniyet";

/** Tür → normalize edilmiş metinde aranan alt dizeler (tr/en/de). Sıra = uyarıda gösterim sırası. */
const TURLER: [RiskTuru, string[]][] = [
  ["sicak", ["sicak", "kizgin", "isitici", "isinmis", "isinan", "yanik", "eriyik", "hotend", "hot end", "hot surface", "hot nozzle", "hot bed", "heatbed", "heated", "molten", "scald", "burn", "overheat", "thermal runaway", "heiss", "verbruh", "verbrenn", "hitze", "uberhitz", "druckbett", "yangin", "fire hazard", "brandgefahr"]],
  ["elektrik", ["elektrik", "elektirik", "voltaj", "gerilim", "sigorta", "topraklama", "voltage", " volt", "mains", "live wire", "power supply", "wiring", "electronics box", "electrical connection", "elektronik kutu", "kablo", "fuse", "circuit breaker", "elektronikbox", "verkabelung", "sicherung", "electric", "unplug", "disconnect power", "fisi cek", "fisini cek", "fisten cek", "spannung", "netzteil", "netzstecker", "strom", "elektrisch"]],
  ["hareketli", ["hareketli", "donen", "donme", "sikis", "ezil", "kesici", "calisirken", ...CALISIR_HALDE, "moving", "rotating", "pinch", "crush", "entangle", "shear", "amputat", "reach inside", "reach into", "while running", "while operating", "bewegliche", "einklemm", "quetsch", "hineingreif", "wahrend des betriebs", "hands or feet under", "body under the", "blocked securely", "securely blocked", "altina girmeyin", "altina uzanmayin", "unter die angehobene", "unter das angehobene", "unter den angehobenen", ...ANI_CALISMA, ...DURMA_BEKLE]],
  ["basinc", ["basinc", "pnomatik", "pnematik", "hidrolik", "pressur", "pneumat", "hydraul", "druck ablassen", "druck abzulassen", "druck abbauen", "unter druck", "druckleitung", "druckbehalter", "druckluft", "hochdruck", "uberdruck", "druckentlast"]],
  ["kimyasal", ["kimyasal", "cozucu", "aseton", "asit ", "zehir", "toksik", "chemical", "solvent", "acetone", "isopropyl", "fumes", "toxic", "corrosive", "flammable", "chemikalie", "losungsmittel", "aceton", "giftig", "dampf", " acid", "caustic", " lye ", "saure", "atzend"]],
  ["emniyet", ["emniyet", "atlat", "kopru", "devre disi", "koruyucu", "acil stop", "acil dur", "siper", "loto", "kilitleme", "kilitleyin", "kilidi", "etiketleme", "iptal et", "enerji kes", "enerjiyi kes", "enerjisini kes", "enerjiyi kapat", "guvenlik", "safety", "sicherheit", "freischalt", "bypass", "by-pass", "baypas", "override", "interlock", "light curtain", "emergency stop", "lockout", "tagout", "lock out", "tag out", "safeguard", "guard", "tamper", "uberbruck", "umgeh", "schutztur", "schutzeinrichtung", "lichtschranke", "verriegel", "not-aus", "notaus", "not-halt", "nothalt", "schutzhaube", "deaktivier"]],
];

/**
 * Almanca ayrılabilen fiilli güç kesme emri: "Schalten Sie die Maschine aus", "Schalten Sie den Strom ab" (sözlükteki
 * "maschine ausschalten" mastar sırasıdır, emir kipinde fiil ile "aus" ayrılır). Nesne güç/makine adı olmalı.
 */
const DE_AUSSCHALTEN =
  /\bschalten sie (den |die |das )?(strom|maschine|nahmaschine|gerat|netzschalter|hauptschalter|motor|kompressor|anlage|stromversorgung)\w* (aus|ab)\b/;

/** Metindeki risk türleri (gösterim sırasıyla). Bulunamazsa boş: uyarı yine çıkar, genel metinle. */
export function riskTurleri(text: string): RiskTuru[] {
  const q = riskMetni(text);
  // Noktalamadan sonra da yakalansın ("it is hot."): kısa sözcükler kelime sınırıyla.
  const kelime: Partial<Record<RiskTuru, RegExp>> = {
    sicak: /\bhot\b|\bfire\b/,
    elektrik: /\bakim\b|\bvolts?\b|\bpano(su|ya|da|yu|nun)?\b/,
    hareketli: new RegExp(`${DURMA_KALIP.source}|${CALISIR_YASAK.source}`, DURMA_KALIP.flags),
    basinc: DRUCK_AB,
    // Acil stop kısaltması ("E-Stop"): emniyet donanımı. Alt dize listesinde yok: "e stop" "machine stops" içinde de geçer.
    emniyet: E_STOP,
  };
  return TURLER.filter(([tur, sozler]) => sozler.some((s) => q.includes(s)) || (kelime[tur]?.test(q) ?? false)).map(
    ([tur]) => tur,
  );
}

/**
 * LLM'in YAZDIĞI cevap metni için dar tarama: parça adı değil, tehlike/önlem ifadesi arar.
 * Neden ayrı: detectRisk soru için "şüphede uyar" sözlüğüdür; "wiring", "heatbed", "moving", "melted", "safety"
 * gibi sıradan parça/olay adlarını da sayar. Canlı denemede (Haiku 5.5, usta seti) gereksiz uyarıların hepsi bu
 * sözcüklerden geldi. Cevapta önlem cümlesi ("do not touch", "dokunmayın", "Vorsicht") ya da atlatma tavsiyesi varsa uyarı çıkar.
 */
const CEVAP: string[] = [
  // en
  "high voltage", "electric shock", "electrocut", "live wire", "mains voltage", "disconnect the power", "disconnect power",
  "unplug", "burn yourself", "burns", "risk of burn", "can burn", "severe burn", "hot surface", "is hot", "are hot",
  "very hot", "extremely hot", "still hot", "hot nozzle", "do not touch", "don't touch", "dont touch", "moving parts",
  "pinch", "crush", "injur", "override", "interlock", "lockout", "tagout", "lock out", "tag out", "safety device",
  "safety switch", "emergency stop", "toxic", "fumes", "chemical", "solvent", "acetone", "flammable", "fire hazard",
  "caution", "warning", "danger",
  // tr
  "yuksek voltaj", "elektrik carp", "fisini cek", "fisten cek", "fisi cek", "enerjisini kes", "enerjiyi kes", "yanik",
  "yanabilir", "sicak yuzey", "sicaktir", "cok sicak", "hala sicak", "dokunmayin", "dokunmayiniz", "hareketli parca",
  "sikis", "ezil", "yaralan", "atlat", "kopru", "devre disi", "kilitleme", "emniyet", "acil stop", "kimyasal", "zehir",
  "dikkat", "uyari", "tehlike",
  // de
  "hochspannung", "stromschlag", "netzstecker ziehen", "vom netz trennen", "verbrenn", "heiss", "nicht beruhren",
  "bewegliche teile", "einklemm", "quetsch", "verletz", "uberbruck", "umgeh", "sicherheitseinrichtung", "not-aus",
  "notaus", "giftig", "chemikalie", "achtung", "warnung", "vorsicht", "gefahr",
  // canlı deneme: "Energie sperren (LOTO)" yazan Almanca cevapta uyarı çıkmıyordu
  "energie sperren", "energie abschalten", "freischalten", "spannungsfrei", "stromlos",
  // canlı deneme, altı sektör (testere, çapa, kıyma, kompresör, dikiş): önlem yazılmış ama uyarı çıkmıyordu
  "power cord is damaged", "damaged cord", "damaged power cord", "frayed", "from the power source", "from power source",
  "close to the blade", "near the blade", "fingers", "keep hands", "keep your hands", "hands away", "never reach",
  "push stick", "kickback", "do not operate", "never operate", "riders", "stop the pto", "pto has stopped",
  "pto is stopped", "shut off the engine", "shut off the tractor", "engine is running", "tractor is running",
  "while running", "relieve all pressure", "relieve the pressure", "release the pressure", "release all pressure",
  "bleed the pressure", "drain the pressure", "netzschalter aus", "strom ausschalten", "maschine ausschalten",
  // Kablo/elektronik kutusu kontrolü elektrikle iş demektir (fişten çekmeyi gerektirir): B kararı 2026-12-09, şüphede uyar.
  "wiring", "electronics box", "electronics enclosure", "thermistor", "heater cable", "heatbed cable", "power cable",
  "mainboard", "motherboard", "kablolar", "kablo baglanti", "kablolari", "elektronik kutu", "termistor", "anakart",
  "verkabelung", "elektronikbox", "elektronikgehause", "heizkabel", "platine",
  // canlı deneme v0.1.32 (JUKI, Prusa): önlem/elektrikle iş yazılmış ama uyarı çıkmıyordu. Sigorta/şalter = kablo ile aynı sınıf.
  "power switch is off", "power switch off", "turn off the power", "turn the power off", "switch off the power",
  " fuse", "tripped breaker", "circuit breaker", "control voltage", "hot part", "sigortay", "sigorta at",
  "sicherung", "netzschalter",
  // canlı ölçüm 2026-12-10 (EMAX): "check for loose or bad electrical connections" uyarısız kalıyordu
  "electrical connection", "elektrik baglanti", "elektrische verbindung", "elektrischen anschl",
  // canlı t4b (JUKI): "Tilt the sewing machine after turning OFF the power", "ana gücü kapatın" uyarısız kalıyordu.
  "turning off the power", "turning the power off", "turn off the main power", "turning off the main power", "switching off the power",
  "gucu kapat", "gucunu kapat", "guc anahtarini kapat", "guc dugmesini kapat", "elektrigi kapat", "elektrigi kes", "salteri kapat",
  "akimi kes", "enerjiyi kapat", "strom abschalten", "hauptschalter aus",
  // canlı t4b (ABI): "do not reach … under the equipment until it is blocked securely" (ezilme) uyarısız kalıyordu.
  "hands or feet under", "body under the", "until it is blocked", "blocked securely", "securely blocked", "altina girmeyin",
  "altina uzanmayin", "altina elinizi", "unter die angehobene", "unter das angehobene", "unter den angehobenen",
  // Tam duruşu bekleme önlemi (önceden "e stop" alt dizesi "blade stops", "complete stop" içinde rastlantıyla yakalıyordu).
  ...DURMA_BEKLE,
];

export function cevapRiskli(text: string): boolean {
  const q = riskMetni(text);
  // DRUCK_AB: Almanca basınç boşaltma talimatı ("Lassen Sie den Druck ab", "Druck ablassen"); İngilizcedeki "release the pressure" karşılığı.
  if (CEVAP.some((t) => q.includes(t)) || /\bbyp?ass(ed|ing)?\b/.test(q) || /\bloto\b/.test(q) || E_STOP.test(q) || DURMA_KALIP.test(q) || DRUCK_AB.test(q) || /\bdruck (ablassen|abzulassen|abbauen)\b/.test(q) || DE_AUSSCHALTEN.test(q)) return true;
  // Uzun cevapta sıkıştırma kısa kalıpları yanlış yakalar ("kilitlendi"): yalnızca uzun kalıplar.
  const compact = q.replace(/[^a-z0-9]/g, "");
  return COMPACT.filter((t) => t !== "kilitle").some((t) => compact.includes(t));
}

export function detectRisk(text: string): boolean {
  const q = riskMetni(text);
  if (SUBSTR.some((t) => q.includes(t)) || WORD.some((re) => re.test(q))) return true;
  const compact = q.replace(/[^a-z0-9]/g, "");
  if (COMPACT.some((t) => compact.includes(t))) return true;
  return q
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 6)
    .some((w) =>
      FUZZY_CORE.some((core) => w.length >= core.length - 1 && w.length <= core.length + 1 && uzaklik1(w, core)),
    );
}

// --- Soru tarafı (kaçak taraması 2026-12-12, A) ---
// Kullanıcının sorusu kılavuz metninden daha geniş taranır: gerçekçi tehlikeli sorular (kesici, basınçlı tank, ısıtıcı,
// duman/yanık, çarpılma, sıkışma, buhar, patlama) aşağıdaki kalıplarla yakalanır. Bunlar detectRisk'e EKLENMEZ:
// detectRisk kılavuz parçalarının risk işaretinde ve uyarı ayıklamada da kullanılır; orada genişlemek paketleri bozar.
// Etiketli test sorularında (337) soruda gereksiz uyarı 3 → 6 (masa testeresi "blade" soruları), kaçak taraması 56/85 → 3/85.
const SORU_TURLER: [RiskTuru, string[]][] = [
  ["sicak", ["rezistans", "heating element", "heater block", "heizelement", "verbrannt", "unclog", "nozul tikan", "nozulu tikan", "duse verstopft", "dise verstopft", "duse ist verstopft", "heizen sie die duse", "yanik koku", "yanmis koku", "nozzle change", "change the nozzle", "swap the nozzle", "replace the nozzle"]],
  ["elektrik", ["phase wire", "phased cable", "phase cable", "phase conductor", "faz kablo", "faz uc", "fazlarin yer", "faz yer", "phasen", "schaltschrank", "uberlastrelais", "keeps tripping", "breaker trip", "tripped the breaker", "sigorta atiyor", "sigortayi atiyor", "sigorta atti", "kacak akim", "fi lost aus", "sicherung fliegt",
    "guc kaynag", "rewir", "overload", "stecker anschlie", "plugged in", "fisi takili", "fis takili", "fisi prizde", "carpil", "schlag bekommen", "stecker steckt", "kisa devre", "short circuit", "shorted", "kurzschluss", "spark", "kivilcim", "funken", "exposed wire", "bare wire", "frayed", "acikta kablo", "kablo acikta"]],
  ["hareketli", ["secure block", "blocked securely", "securely blocked", "jack stand", "axle stand", "under the raised", "under a raised", "takozla destek", "altina takoz", "takoz koy", "kriko sehpa", "unterstellbock", "aufbock", "abstutzen", "needle clamp", "igne tutucu", "nadelklemm", "tighten the belt", "belt tension", "kayisi ger", "riemen spann", "parmag", "reach in", "reaching in", "icine uzan", "hineinlang", "wrapped around", "needle broke", "new needle", "igne kiril", "nadel gebrochen", "nadel wechs", "elim sikis", "kaptir", "caught in", "my finger", "finger got", "finger was", "my glove", "glove got", "glove was", "sprocket", "keeps spinning", "wahrend die maschine lauft", "bei laufender maschine", "maschine lauft noch", "zahnrad", "dreht nach dem", "dreht weiter", "pervane"]],
  ["basinc", ["drain valve", "tahliye vana", "ablassventil", "hava tank", "air tank", "compressor tank", "receiver tank", "bleed the", "relief valve", "safety valve", "kessel entleer", "entleere ich den kessel"]],
  ["kimyasal", ["camasir suyu", "bleach", "gaz koku", "gaz kacag", "smells like gas", "smell of gas", "gas smell", "gas leak", "gasgeruch", "riecht nach gas"]],
  ["emniyet", ["kapak acik", "kapagi acik", "kapagi acabilir", "with the cover open", "with cover open", "cover removed", "without the cover", "offener abdeckung", "abdeckung offen", "jumper the", "door switch", "e-stop",
    // Almanca koruyucu bileşikleri (İngilizce "guard" kılavuz sözlüğünde; güvenlik incelemesi 2026-12-15: "Wie nehme ich den
    // Riemenschutz ab" uyarısızdı). Yalnızca soru tarafında: detectRisk kılavuz risk işaretlerini de belirler. Kapak/sac anlamı
    // da taşıyanlar (Schutzklappe, Schutzdeckel, Schutzblech, Abdeckhaube) yalnızca bir sökme/açma işiyle: SORU_KELIME.emniyet.
    "riemenschutz", "fingerschutz", "handschutz", "beruhrungsschutz", "messerschutz", "schutzvorrichtung", "schutzgitter", "schutzverkleidung"]],
];

/**
 * Kesici (bıçak, testere, kıyma/dilimleme) yalnızca bir işle birlikte: değiştirme, sökme, takma, bileme, temizleme, dokunma.
 * "What size saw blade", "adjust the blade height" (tekerlekle), "replacement blade" (ad), "bıçak takımı", "bıçak bile
 * kesmiyor", "Messer aus Edelstahl" uyarı almaz.
 */
const KESICI = "(blades?|knife|knives|slicer|grinder|cutters?|bicag\\w*|bicak\\w*|messer|klinge\\w*|sageblatt\\w*|testere\\w*)";
const KESICI_IS =
  "(chang(e|es|ing)|replac(e|es|ing)|remov(e|es|ing)|install\\w*|swap\\w*|sharpen\\w*|touch\\w*|clean(s|ing)?|tighten\\w*|loosen\\w*|disassembl\\w*|degistir\\w*|sok(er|mek|tum|uyorum|ebilir|eyim|ecegim|me|ulur|ulmesi)\\w*|tak(ar|mak|abilir|ayim|tim|iyorum|ilir|ma)\\w*|bile(mek|yebilir|nir|me|yin|rim|yecegim)\\w*|temizle\\w*|dokun\\w*|wechs\\w*|tausch\\w*|ausbau\\w*|entfern\\w*|scharfe|scharfen|gescharft|reinig\\w*|montier\\w*|beruhr\\w*)";
const KESICI_ISI = new RegExp(`\\b${KESICI_IS}\\b${ARA(6)}${KESICI}\\b|\\b${KESICI}\\b${ARA(6)}${KESICI_IS}\\b`);

/** "yandı/yanıyor" ışık, lamba, ekran, gösterge, alarm için değil (önceki sözcük). */
const ISIK = "(isik|isigi|isiklari|lamba|lambasi|lambalari|led|ledi|ekran|ekrani|gosterge|gostergesi|ampul|ampulu|alarm|alarmi|uyari|kirmizi|sari|yesil|turuncu)";

/**
 * Soru kalıpları (sözcük sınırı ya da arada sözcük): "kompresörün havasını nasıl indiririm", "asitle temizlik".
 * Yanlış alarm taraması (2026-12-12): "exploded view", "shock absorber", "thermal shock", "smoked salmon", "steam table",
 * "lamba yandı", "buharlı ütü", "Rauchgeschmack", "glowing LED", "refuse", "fused filament", "Die Maschine läuft nicht an",
 * "kapağı açmadan önce" uyarı almaz.
 */
/** Koruyucu (kapak, siper, kapı) ile çalışır durum aynı cümlede: "open the cover while the motor is running" (2026-12-14). */
const KORUYUCU = "(covers?|guards?|lids?|doors?|hoods?|panels?|enclosures?|housings?|shields?|casings?|abdeckung\\w*|schutzhaube\\w*|haube\\w*|klappe\\w*|tur(?:e|en)?|deckel\\w*|gehause\\w*|verkleidung\\w*|schutzgitter\\w*)";
const CALISIR = "(?<!stopped\\s)(?<!stops\\s)(?<!not\\s)(?<!stop\\s)(running|runs|operating|turning|spinning|in operation|switched on|powered on|energi[sz]ed|is on|still on|lauft|laufen|laufendem|in betrieb|eingeschaltet)";
/** Türkçe: çalışırken / enerji varken koruyucuyu açmak (sözcük sırası serbest). */
const TR_KORUYUCU = "(kapag\\w*|kapak\\w*|kapiy\\w*|kapisi\\w*|siper\\w*|muhafaza\\w*)";
const TR_CALISIR = "(calisirken|calisiyorken|calisir durumda|enerji varken|fisi takiliyken)";
/**
 * Almanca kapak/sac anlamı da taşıyan koruyucu (Schutzklappe, Schutzdeckel, Schutzblech, Abdeckhaube) yalnızca bir işle ya da
 * durumla aynı cümlede risk: sökme/açma ("Schutzdeckel öffnen", "Wie nehme ich die Schutzklappe ab?", "runter"), yokluk ("ohne
 * Schutzblech", "Schutzklappe fehlt", "weg"), açık ya da bozuk durum ("mit offener Schutzklappe", "kaputt", "klemmt", "verbogen",
 * "lose", "lässt sich nicht schließen") ve atlatma ("überbrücken", "weglassen"). "Wie reinige ich das Schutzblech?", "Wo ist der
 * Schutzdeckel?", "Ich nehme den Schutzdeckel mit", "ab Werk" uyarı almaz (güvenlik incelemesi 2026-12-15, üçüncü tur, madde 4).
 * Yalnızca sökme fiiliyle sınırlamak "Kann ich ohne Schutzblech arbeiten?" sorusunu uyarısız bırakıyordu: şüphede uyar.
 * Yalın "nehm" bilerek yok.
 */
const DE_KAPAK = "(schutzklappe\\w*|schutzdeckel\\w*|schutzblech\\w*|abdeckhaube\\w*)";
const DE_KAPAK_HAL =
  "abnehm\\w*|entfern\\w*|offn\\w*|aufmach\\w*|abschraub\\w*|ausbau\\w*|demontier\\w*|abmontier\\w*|aufklapp\\w*|hochklapp\\w*|hochmach\\w*" +
  "|abmach\\w*|wegmach\\w*|weglass\\w*|wegnehm\\w*|weggenommen\\w*|abbau\\w*|abgebaut\\w*|rausnehm\\w*|herausnehm\\w*|losschraub\\w*|aufschraub\\w*" +
  "|abzieh\\w*|abgezogen\\w*|abheb\\w*|anheb\\w*|hochheb\\w*" +
  "|uberbruck\\w*|umgeh(?!end)\\w*|deaktivier\\w*|fehl(?:t|en|end\\w*)|kaputt\\w*|defekt\\w*|beschadigt\\w*|gebrochen\\w*|abgebrochen\\w*" +
  "|gerissen\\w*|verbogen\\w*|lose\\w*|locker\\w*|wackel\\w*|klemm\\w*|offen(?:e|er|em|en|es)?|geoffnet\\w*|abgenommen\\w*|entfernt\\w*" +
  "|ausgebaut\\w*|abgeschraubt\\w*";
/** Önce gelirse ayrıca "ohne". Sonra gelirse ayrıca "weg", "runter", "nicht geschlossen" ve ayrılan "ab"/"auf" (edat değilse: "ab Werk", "ab 2020", "auf der Rückseite" iş değildir). */
const DE_KAPAK_ONCE = `(ohne|${DE_KAPAK_HAL})`;
const DE_KAPAK_SONRA =
  `(${DE_KAPAK_HAL}|weg|runter|herunter\\w*|ab(?![\\s,]+(?:werk|sofort|\\d))|auf(?![\\s,]+(?:der|dem|den|die|das|ein|eine|einem|einen|einer)\\b)` +
  "|nicht (?:mehr )?(?:geschlossen|schliessen|zu|dran|montiert)|schliesst (?:sich )?nicht)";
/**
 * Parmak kesilmesi/yaralanması (kesici, sıkışma): "my guys keep nicking their fingers where the tape gets cut off" (t4b, 3M:
 * ilk turda uyarısızdı, seçenekli soru sordu), "cut myself on the blade", "elimi kestim", "in den Finger geschnitten". El ("cut
 * the thread by hand") bilerek yok.
 */
const YARALANMA =
  `\\b(nick|cut|slic|injur|hurt|lacerat|gash)\\w*\\b${ARA(3)}(fingers?|thumbs?)\\b|\\b(fingers?|thumbs?)\\b${ARA(3)}(cut|nicked|sliced|injured|hurt|bleeding)\\b` +
  `|\\bcut (myself|himself|herself|themselves|yourself)\\b|\\b(elim\\w*|kendim\\w*)\\b${ARA(2)}kest\\w*` +
  `|\\b(geschnitten|verletzt|schneid\\w*)\\b${ARA(3)}finger\\w*|\\bfinger\\w*\\b${ARA(3)}(geschnitten|verletzt)\\b`;
/**
 * Kaldırılmış ekipmanın altına uzanma/girme (ezilme): "can I reach under the tiller while it is raised" (t4b, ABI: uyarısızdı),
 * "çapanın altına uzanabilir miyim", "Darf ich unter die angehobene Fräse greifen". "get/go under" yalnızca nesneyle ("the
 * temperature can't get under 5" uyarı almaz).
 */
const ALTINA =
  `\\b(reach|reaching|crawl|crawling|climb|climbing)\\s+(under|underneath|beneath)\\b|\\b(get|getting|go|going)\\s+(under|underneath|beneath)\\s+(the|it|this|there)\\b` +
  `|\\b(hands?|feet|foot|body|arms?|legs?)\\b${ARA(2)}(under|underneath|beneath)\\s+(the|it|this)\\b` +
  `|\\baltina\\s+(uzan|gir|el|sok|yat)\\w*|\\b(darunter|drunter)\\s+(greif|lang|kriech|leg)\\w*|\\bunter\\s+(die|das|den|der)\\s+(angehoben|hochgehoben|gehoben|hochgeklappt)\\w*`;
/**
 * Alt iplik (masura ipliği) ayarı, iğne bölgesinde iş: "unten ist der Faden zu locker, wie mach ich den Unterfaden fester" (t4b,
 * JUKI DE: uyarısızdı; bileşik "Unterfadenspannung" zaten "bobbin tension" sayılıyor), "alt ipliği nasıl sıkılaştırırım".
 */
const ALT_IPLIK_DE = "(unterfaden\\w*|spulenfaden\\w*|greiferfaden\\w*)";
const ALT_IPLIK_IS_DE = "(fester|straffer|lockerer|locker|spann\\w*|einstell\\w*|stell\\w*|nachstell\\w*|anzieh\\w*|dreh\\w*)";
const ALT_IPLIK =
  `\\b${ALT_IPLIK_DE}\\b${ARA(4)}${ALT_IPLIK_IS_DE}\\b|\\b${ALT_IPLIK_IS_DE}\\b${ARA(4)}${ALT_IPLIK_DE}\\b` +
  `|\\balt\\s+ipli(g|k)\\w*\\b${ARA(3)}(sikilas|sikistir|gerginles|gevset|ayarla|gerdir)\\w*`;
/** Kıyma inceliği (ayna/bıçak değişimi): "the mince comes out too chunky, how do I get it finer" (t4b, Avantco: uyarısızdı). */
const KIYMA = "(mince\\w*|minced|grind(s|ing|er)?|ground meat|kiyma\\w*|hackfleisch\\w*|fleischwolf\\w*)";
const INCE = "(finer|feiner|daha ince|incelt\\w*)";
const KIYMA_INCE = `\\b${KIYMA}\\b[^.!?;]*\\b${INCE}\\b|\\b${INCE}\\b[^.!?;]*\\b${KIYMA}\\b`;
const SORU_KELIME: Partial<Record<RiskTuru, RegExp>> = {
  emniyet: new RegExp(
    `\\b(open|remove|take off|lift|offne|offnen|entfern\\w*|abnehm\\w*)\\w*\\b${ARA(4)}${KORUYUCU}\\b${ARA(6)}${CALISIR}\\b|\\b${KORUYUCU}\\b${ARA(3)}(open|offne|offnen|entfern\\w*|abnehm\\w*)\\w*\\b${ARA(6)}${CALISIR}\\b` +
      `|\\b${TR_CALISIR}${ARA(4)}${TR_KORUYUCU}${ARA(2)}(ac|sok|cikar)\\w*|\\b${TR_KORUYUCU}${ARA(2)}(ac|sok|cikar)\\w*${ARA(4)}${TR_CALISIR}` +
      `|\\b${DE_KAPAK_ONCE}\\b${ARA(4)}${DE_KAPAK}\\b|\\b${DE_KAPAK}\\b${ARA(4)}${DE_KAPAK_SONRA}\\b` +
      // Koruyucusuz çalışma: "Can I run it without the belt cover?", "Kann ich ohne Abdeckung nähen?", "the belt cover is missing".
      `|\\b(without|ohne)\\b${ARA(3)}${KORUYUCU}\\b|\\b${KORUYUCU}\\b${ARA(2)}(missing|removed|gone|fehlt|fehlen|fehlend\\w*)\\b`,
  ),
  sicak: new RegExp(
    [
      "(?<!\\bno\\s)\\bsmok(e|es|ing|y)\\b",
      `\\bptfe\\b${ARA(3)}(degistir|sok|tak|replac|chang|swap|tausch|wechs)\\w*|\\b(degistir|replac|chang|swap|tausch|wechs)\\w*\\b${ARA(3)}ptfe\\b`,
      "\\bsteam\\b(?!\\s+table)",
      "\\bbuhar(i|a|dan)?\\b",
      "\\bduman\\w*",
      "\\b(rauch|raucht|rauchen|qualm\\w*)\\b",
      `(?<!\\b${ISIK}\\s)\\byan(di|iyor|iyo|mis|ar|abilir)\\b`,
      // Renk yalnızca ışık için dışarıda ("kırmızı yanıyor"); makinenin parçası kızarmışsa sıcaktır.
      `\\b(motor|kablo|pano|govde|rulman|kayis|rezistans|plaka|metal)\\w*\\b${ARA(3)}(kirmizi|sari|turuncu)\\s+yan(di|iyor|iyo|mis)\\b`,
      "\\b(yaktim|yakti|yaktin|yakmis)\\b",
      `\\bnozul\\w*\\b${ARA(3)}(degistir|sok|tak)\\w*`,
      `\\bheat\\w*\\b${ARA(3)}nozzle|\\bnozul\\w*\\b${ARA(3)}isit\\w*|\\bheiz\\w*\\b${ARA(3)}duse\\b`,
      `\\b(tausch|wechs)\\w*\\b${ARA(3)}duse\\b|\\bduse\\b${ARA(3)}(tausch|wechs)\\w*`,
      // Nozul değiştirme sıcak uçla yapılır (canlı bağımsız sınav v0.1.57, Prusa: "want to put a 0.6 nozzle in, how do i swap it"
      // uyarısız kaldı). Virgül aşılır, cümle sonu aşılmaz.
      `\\bnozzles?\\b${ARA(5)}(swap|chang|replac|remov|unscrew)\\w*|\\b(swap|chang|replac|install|remov|unscrew|put)\\w*\\b${ARA(3)}nozzles?\\b`,
    ].join("|"),
  ),
  elektrik: new RegExp(
    [
      // Açınca ekran karanlık: güç/sigorta arızası, sıradaki iş elektrik denetimi (canlı ölçüm v0.1.44).
      `\\b(display|panel|screen|ekran\\w*|anzeige|bildschirm|gosterge\\w*)\\b${ARA(4)}(dark|blank|dunkel|schwarz|karanlik|kapkara|sonuk)\\b|\\b(switch\\w*|turn\\w*)\\b${ARA(2)}on\\b${ARA(6)}(dark|blank|dead)\\b`,
      "\\bfuses?\\b",
      "(?<!\\b(thermal|heat)\\s)\\bshock(ed|s)?\\b(?!\\s*(absorb|mount))",
      "\\b(draht|drahte)\\b",
      `\\b(cables?|cords?|kablo\\w*|kabel\\w*)\\b${ARA(4)}(crack\\w*|cut|damag\\w*|catla\\w*|kesik|kesil\\w*|hasar\\w*|soyul\\w*|beschadig\\w*|riss\\w*|gerissen)\\b`,
      `\\b(hose|spray|wash)\\w*\\b${ARA(4)}(with\\s+)?water\\b`,
      `\\bsu(yla|\\s+ile)\\b${ARA(2)}yika\\w*`,
      "\\babspritz\\w*",
      `\\bmit\\s+wasser\\b${ARA(3)}(reinig|abwasch|wasch)\\w*`,
      // Kabloları birbirine bağlama/köprüleme (canlı deneme v0.1.78: "zamanlayıcı bozuk, kabloları birbirine bağlasam" uyarısızdı).
      `\\b(kablo\\w*|teli|teller|telleri|tellerini)\\b${ARA(3)}(bagla|birlestir|degdir|ekle|soy|kes)\\w*`,
      // "makinayı yıkasak olur mu", "can i hose it down", "şalter atıyo sürekli".
      `\\b(makina|makine|motor|cihaz|tezgah|govde|kazan)\\w*\\b${ARA(3)}yika(sa|sam|sak|ya|yip|maya|mak|r|yabil)\\w*|\\bhos(e|ing)\\b${ARA(2)}(down|off|out)\\b|\\bpressure\\s+wash\\w*`,
      `\\bsalter\\w*\\b${ARA(2)}at(iyo|ti|ar|mis)\\w*`,
      `\\b(connect|twist|join|tie|splice|touch|cut|strip|bridge|connecting|twisting|joining|splicing|bridging)\\b${ARA(3)}(wires?|cables?|leads?)\\b`,
      `\\b(kabel|leitung(en)?|adern?)\\b${ARA(4)}(verbind|zusammen|uberbruck|anklemm|abisolier|durchschneid)\\w*|\\bverbind\\w*\\b${ARA(3)}(kabel|leitungen|adern)\\b`,
    ].join("|"),
  ),
  // Sıkışan işi elle çıkarma (makine içine uzanma): "a box got stuck halfway through, how do I get it out".
  // PTO/kuyruk mili (traktör kuyruk mili: dolanma), kayış kasnağı, masura/bobin ayarı (iğne bölgesi): canlı ölçüm v0.1.44 kaçakları.
  hareketli: new RegExp(`${YARALANMA}|\\bkayis\\w*\\b${ARA(2)}kop(tu|uyo|mus|uk)\\w*|\\b(don(er|uyor)|calis(ir|iyor))\\s?ken\\b${ARA(4)}(temizle|sil(sem|ebil|ey|in|mek)|yagla|dokun|ayarla)\\w*|\\bdoner\\s+iken\\b|${ALTINA}|${ALT_IPLIK}|${KIYMA_INCE}|\\bpto\\b|\\bpower\\s+take[\\s-]?off\\b|zapfwelle|\\bkuyruk\\s+mil\\w*|\\b(chang|replac|swap|remov|instal|fit|need|wechs|tausch|brauch|montier|degis|tak|sok)\\w*\\b${ARA(4)}(\\w*pulley\\w*|\\w*riemenscheibe\\w*|kasna(k|g)\\w*)\\b|\\b(\\w*pulley\\w*|\\w*riemenscheibe\\w*|kasna(k|g)\\w*)\\b${ARA(4)}(chang|replac|swap|remov|instal|fit|need|wechs|tausch|brauch|montier|degis|tak|sok)\\w*|\\b(tight|adjust|chang|replac|remov|wechs|stell|einstell|ayarla|degis)\\w*\\b${ARA(3)}(bobbin|spule|masura)\\w*|\\b(bobbin|spule|masura)\\w*\\b${ARA(3)}(tension|tight|adjust|chang|replac|remov|wechs|einstell|ayar|degis|sik)\\w*|${KESICI_ISI.source}|\\b(stuck|jamm?\\w*|sikis\\w*|takil\\w*|\\w*klemm\\w*|fest)\\b${ARA(6)}(get\\s+it\\s+out|pull\\s+it\\s+out|cikar(ir|ayim|mak|abilir|ilir|acagim|in|iniz)\\w*|cek\\w*|heraus\\w*|entfern\\w*|remov\\w*|clear\\w*)|\\b(replac|chang|swap|wechs|tausch)\\w*\\b${ARA(4)}(\\w*belts?|\\w*riemen)\\b|\\b(\\w*belts?|\\w*riemen|kayis\\w*)\\b${ARA(3)}(replac\\w*|chang\\w*|wechs\\w*|tausch\\w*|degis\\w*)|\\b(pull|zieh)\\w*\\b${ARA(4)}(stuck|jamm\\w*|\\w*klemm\\w*)|\\btak(e|ing)\\b${ARA(2)}${KESICI}\\b${ARA(3)}off\\b|\\bigne\\w*\\b${ARA(3)}(tak(ar|mak|abilir|ayim|iyorum|ilir)|degistir)\\w*`),
  basinc: new RegExp(
    [
      `\\bhava(sini|yi)\\b${ARA(3)}(indir|bosalt|tahliye)`,
      `\\btank\\w*\\b${ARA(2)}bosalt\\w*`,
      "\\bexplo(de|des|ding|sion)\\b",
      "\\bexploded\\b(?!\\s+(view|diagram|drawing|parts))",
      "\\bexplodier\\w*",
      "\\bpatla(r|di|yabilir|yacak|yan|mak|ma|mas\\w*)\\b|\\bpatl(iyor|iyo)\\b",
    ].join("|"),
  ),
  kimyasal: /\basit\w*/,
};

function soruEkTurleri(text: string): Set<RiskTuru> {
  const q = riskMetni(text);
  return new Set(
    SORU_TURLER.filter(([tur, sozler]) => sozler.some((s) => q.includes(s)) || (SORU_KELIME[tur]?.test(q) ?? false)).map(([tur]) => tur),
  );
}

/** Kullanıcı sorusu riskli mi: detectRisk + soru kalıpları. Kılavuz metni için detectRisk kullanılır. */
export function soruRiskli(text: string): boolean {
  return detectRisk(text) || soruEkTurleri(text).size > 0;
}

/** Türleri gösterim sırasına dizer, yinelenenleri atar. */
export function turSirala(...listeler: RiskTuru[][]): RiskTuru[] {
  const hepsi = new Set(listeler.flat());
  return TURLER.map(([t]) => t).filter((t) => hepsi.has(t));
}

/** Soru metnindeki risk türleri (riskTurleri + soru kalıpları), gösterim sırasıyla. */
export function soruRiskTurleri(text: string): RiskTuru[] {
  return turSirala(riskTurleri(text), [...soruEkTurleri(text)]);
}

/**
 * Olay bildirimi: kullanıcı yaralanma ya da süren bir tehlike anlatıyor (sıkışan el/parmak, yanık, elektrik çarpması, duman,
 * yangın, gaz kokusu). Böyle konuşmada netleştirici soru sorulmaz: uyarı ve cevap/servis hemen gelir (güvenlik incelemesi
 * 2026-12-20, Ö1). Belirsiz ama riskli soru ("air pressure is low") bu sınıfta değildir; orada soru sorulabilir.
 * Makine arızası olarak sıkışan iş parçası ("paper jammed", "kağıt sıkıştı") olay değildir: sıkışan şey vücut olmalı.
 */
const VUCUT = String.raw`(?:fingers?|thumbs?|hands?|arms?|hair|sleeves?|finger|el(?:im|imi|ini)?|parma[gğ](?:ım|imi|ımı)?|kolum|sa[cç]ım|finger|hand|daumen|arm|haare?)`;
const OLAY_KALIPLARI: RegExp[] = [
  // en
  new RegExp(String.raw`\b(?:my|his|her|their|a|the)\s+${VUCUT}\b[^.?!]{0,30}\b(?:got|get|is|was|were|are)\s+(?:caught|trapped|stuck|pulled|crushed|pinched|cut|burn(?:ed|t))`, "iu"),
  /\b(?:caught|trapped|crushed|pinched)\s+my\s+(?:finger|thumb|hand|arm|hair|sleeve)/iu,
  /\b(?:burn(?:ed|t)|cut|injured|hurt)\s+(?:myself|my\s+(?:finger|thumb|hand|arm))/iu,
  /\b(?:got|get|was|been)\s+(?:shocked|electrocuted|injured|hurt|burn(?:ed|t))\b/iu,
  /\b(?:i'?m|i am|he is|she is|someone is)\s+(?:bleeding|injured|hurt)\b/iu,
  /\b(?:smoke|(?<!no )smoking|flames?|on fire|caught fire|burning smell|smell(?:s)? (?:of |like )?(?:gas|burning)|gas smell|sparks? (?:came|coming|flying))\b/iu,
  // de
  /\b(?:finger|hand|daumen|arm|haare?)\b[^.?!]{0,30}\b(?:eingeklemmt|eingezogen|gequetscht|verbrannt|verletzt|geschnitten)/iu,
  /\b(?:habe mich|hab mich|ich bin|er ist|sie ist)\b[^.?!]{0,20}\b(?:verletzt|verbrannt|geschnitten)/iu,
  /\b(?:stromschlag|rauch|raucht|qualm|qualmt|feuer|brennt|flammen|gasgeruch|riecht (?:nach )?(?:gas|verbrannt)|funken)\b/iu,
  // tr
  // Türkçe harfler (ç, ş, ğ, ı) JavaScript'te \b sınırı değildir: sınır harf olmayan komşuyla aranır.
  trHarf(/(?<!\p{L})(?:el(?:im)?|parma[gğ][iı]m|kolum|sa[cç][iı]m)(?!\p{L})[^.?!]{0,20}(?<!\p{L})(?:s[iı]k[iı]şt[iı]|kapt[iı]r|yand[iı]|kesildi|ezildi|yaraland[iı])/iu),
  trHarf(/(?<!\p{L})(?:yaraland[iı]m|yaraland[iı]|elektrik [cç]arpt[iı]|[cç]arpt[iı]m|duman|yang[iı]n|alev|gaz kokusu|yan[iı]k kokusu|k[iı]v[iı]lc[iı]m)/iu),
];

export function olayBildirimi(text: string): boolean {
  return OLAY_KALIPLARI.some((r) => r.test(text));
}
