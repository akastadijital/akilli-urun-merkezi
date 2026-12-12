// Sahip: A. Risk tespiti (soru, LLM cevabı ve kılavuz parçası metni için). Parçanın is_risk bayrağına ek, ikinci bariyer.
// Kapsam: yüksek voltaj/elektrik, basınç, emniyet/koruma iptali (bypass), LOTO, sıcak yüzey, hareketli parça, kimyasal.
// Güvenlik ilkesi: şüphede UYAR. Yanlış alarm yalnızca fazladan kırmızı uyarıdır; kaçırılan risk emniyet açığıdır.
// Eşleşme sadeleştirilmiş metinde (text.ts normalize: küçük harf, ü->u, ı->i, ß->ss) alt dize ile yapılır.
import { normalize } from "./text";

/** Alt dize eşleşmesi. */
const SUBSTR = [
  // tr: elektrik / enerji
  "voltaj",
  "gerilim",
  "yuksek akim",
  "elektrik",
  "elektirik",
  "akim ",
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

/** Kelime sınırı gerektirenler (kısa/belirsiz alt dizeler). */
const WORD = [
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
];

/** Boşluk/tire/aralıklı yazımı yakalayan sıkıştırılmış eşleşme: "by-pass", "b y p a s s", "e stop". */
const COMPACT = [
  "bypass",
  "estop",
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
  ["elektrik", ["elektrik", "elektirik", "voltaj", "gerilim", "akim ", "sigorta", "topraklama", "voltage", " volt", "mains", "live wire", "power supply", "wiring", "electronics box", "electrical connection", "elektronik kutu", "kablo", "fuse", "circuit breaker", "elektronikbox", "verkabelung", "sicherung", "electric", "unplug", "disconnect power", "fisi cek", "fisini cek", "fisten cek", "spannung", "netzteil", "netzstecker", "strom", "elektrisch"]],
  ["hareketli", ["hareketli", "donen", "donme", "sikis", "ezil", "kesici", "calisirken", "moving", "rotating", "pinch", "crush", "entangle", "shear", "amputat", "reach inside", "reach into", "while running", "while operating", "bewegliche", "einklemm", "quetsch", "hineingreif", "wahrend des betriebs"]],
  ["basinc", ["basinc", "pnomatik", "pnematik", "hidrolik", "pressur", "pneumat", "hydraul", "druck ablassen", "druck abzulassen", "druck abbauen", "unter druck", "druckleitung", "druckbehalter", "druckluft", "hochdruck", "uberdruck", "druckentlast"]],
  ["kimyasal", ["kimyasal", "cozucu", "aseton", "asit ", "zehir", "toksik", "chemical", "solvent", "acetone", "isopropyl", "fumes", "toxic", "corrosive", "flammable", "chemikalie", "losungsmittel", "aceton", "giftig", "dampf", " acid", "caustic", " lye ", "saure", "atzend"]],
  ["emniyet", ["emniyet", "atlat", "kopru", "devre disi", "koruyucu", "acil stop", "acil dur", "siper", "loto", "kilitleme", "kilitleyin", "kilidi", "etiketleme", "iptal et", "enerji kes", "enerjiyi kes", "enerjisini kes", "guvenlik", "safety", "sicherheit", "freischalt", "bypass", "by-pass", "baypas", "override", "interlock", "light curtain", "emergency stop", "lockout", "tagout", "lock out", "tag out", "safeguard", "guard", "tamper", "uberbruck", "umgeh", "schutztur", "schutzeinrichtung", "lichtschranke", "verriegel", "not-aus", "notaus", "not-halt", "nothalt", "schutzhaube", "deaktivier"]],
];

/** Metindeki risk türleri (gösterim sırasıyla). Bulunamazsa boş: uyarı yine çıkar, genel metinle. */
export function riskTurleri(text: string): RiskTuru[] {
  const q = ` ${normalize(text)} `;
  // Noktalamadan sonra da yakalansın ("it is hot."): kısa sözcükler kelime sınırıyla.
  const kelime: Partial<Record<RiskTuru, RegExp>> = { sicak: /\bhot\b|\bfire\b/, elektrik: /\bvolts?\b|\bpano(su|ya|da|yu|nun)?\b/, basinc: DRUCK_AB };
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
  " fuse", "tripped breaker", "circuit breaker", "control voltage", "e stop", "hot part", "sigortay", "sigorta at",
  "sicherung", "netzschalter",
  // canlı ölçüm 2026-12-10 (EMAX): "check for loose or bad electrical connections" uyarısız kalıyordu
  "electrical connection", "elektrik baglanti", "elektrische verbindung", "elektrischen anschl",
];

export function cevapRiskli(text: string): boolean {
  const q = ` ${normalize(text)} `;
  // DRUCK_AB: Almanca basınç boşaltma talimatı ("Lassen Sie den Druck ab", "Druck ablassen"); İngilizcedeki "release the pressure" karşılığı.
  if (CEVAP.some((t) => q.includes(t)) || /\bbyp?ass(ed|ing)?\b/.test(q) || /\bloto\b/.test(q) || DRUCK_AB.test(q) || /\bdruck (ablassen|abzulassen|abbauen)\b/.test(q)) return true;
  // Uzun cevapta sıkıştırma kısa kalıpları yanlış yakalar ("sheet. Stop" -> "estop", "kilitlendi"): yalnızca uzun kalıplar.
  const compact = q.replace(/[^a-z0-9]/g, "");
  return COMPACT.filter((t) => t !== "estop" && t !== "kilitle").some((t) => compact.includes(t));
}

export function detectRisk(text: string): boolean {
  const q = ` ${normalize(text)} `;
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
  ["sicak", ["rezistans", "heating element", "heater block", "heizelement", "verbrannt", "nozul degistir", "nozulu degistir", "nozulu sok", "change the nozzle", "swap the nozzle", "replace the nozzle", "nozzle change", "duse wechseln"]],
  ["elektrik", ["fuse", "plugged in", "fisi takili", "fis takili", "fisi prizde", "carpil", "schlag bekommen", "stecker steckt"]],
  ["hareketli", ["parmag", "elim sikis", "kaptir", "caught in", "my finger", "finger got", "finger was", "my glove", "glove got", "glove was", "sprocket", "keeps spinning", "maschine lauft", "zahnrad", "dreht nach", "pervane"]],
  ["basinc", ["hava tank", "tanki bosalt", "air tank", "compressor tank", "receiver tank", "bleed the", "relief valve", "safety valve", "kessel entleer", "entleere ich den kessel"]],
  ["kimyasal", ["camasir suyu", "bleach"]],
  ["emniyet", ["kapak acik", "kapagi acik", "kapagi ac", "with the cover open", "with cover open", "cover removed", "without the cover", "offener abdeckung", "abdeckung offen", "jumper the", "door switch", "e-stop"]],
];

/**
 * Kesici (bıçak, testere) yalnızca bir işle birlikte: değiştirme, sökme, takma, bileme, temizleme, dokunma.
 * "What size saw blade", "adjust the blade height" (tekerlekle, kılavuzda uyarı yok), "replacement blade" (ad) uyarı almaz.
 */
const KESICI = "(blades?|knife|knives|bicag\\w*|bicak\\w*|messer|sageblatt\\w*|testere\\w*)";
const KESICI_IS =
  "(chang(e|es|ing)|replac(e|es|ing)|remov\\w*|install\\w*|swap\\w*|sharpen\\w*|touch\\w*|clean\\w*|tighten\\w*|loosen\\w*|degis\\w*|sok\\w*|tak\\w*|bile\\w*|temizle\\w*|wechs\\w*|tausch\\w*|ausbau\\w*|aus|scharf\\w*|reinig\\w*|montier\\w*)";
const KESICI_ISI = new RegExp(
  `\\b${KESICI_IS}\\b(?:\\s+[^\\s]+){0,6}?\\s+${KESICI}\\b|\\b${KESICI}\\b(?:\\s+[^\\s]+){0,6}?\\s+${KESICI_IS}\\b`,
);

/**
 * Soru kalıpları (sözcük sınırı ya da arada sözcük): "kompresörün havasını nasıl indiririm", "asitle temizlik".
 * Yanlış alarm taraması (2026-12-12): "exploded view", "shock absorber", "smoked salmon", "steam table", "lamba yandı",
 * "lastik patlak", "buharlı ütü", "Rauchgeschmack", "glowing LED" uyarı almaz.
 */
const SORU_KELIME: Partial<Record<RiskTuru, RegExp>> = {
  sicak:
    /\bsmok(e|es|ing|y)\b|\bsteam\b(?!\s+table)|\bbuhar(i|a|dan)?\b|\bduman\w*|\b(rauch|raucht|rauchen|qualm\w*)\b|(?<!\b(isik|isigi|lamba|lambasi|led|ledi|ekran|gosterge)\s)\byandi\b|\byanik koku/,
  elektrik: /\bshock(ed|s)?\b(?!\s*absorb)/,
  hareketli: KESICI_ISI,
  basinc:
    /\bhava(sini|yi)\b(\s+[a-z0-9]+){0,3}?\s+(indir|bosalt|tahliye)|\bexplo(de|des|ding|sion)\b|\bexploded\b(?!\s+(view|diagram|drawing|parts))|\bexplodier\w*|\bpatla(r|di|yabilir|yacak|ma|mas\w*)\b/,
  kimyasal: /\basit\w*/,
};

function soruEkTurleri(text: string): Set<RiskTuru> {
  const q = ` ${normalize(text)} `;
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
