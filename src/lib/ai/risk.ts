// Sahip: A. Risk tespiti (soru, LLM cevabı ve kılavuz parçası metni için). Parçanın is_risk bayrağına ek, ikinci bariyer.
// Kapsam: yüksek voltaj/elektrik, basınç, emniyet/koruma iptali (bypass), LOTO, sıcak yüzey, hareketli parça, kimyasal.
// Güvenlik ilkesi: şüphede UYAR. Yanlış alarm yalnızca fazladan kırmızı uyarıdır; kaçırılan risk emniyet açığıdır.
// Eşleşme sadeleştirilmiş metinde (text.ts normalize: küçük harf, ü->u, ı->i, ß->ss) alt dize ile yapılır.
import { normalize } from "./text";

/** Alt dize eşleşmesi. */
const SUBSTR = [
  // tr: elektrik / enerji
  "voltaj", "gerilim", "yuksek akim", "elektrik", "elektirik", "akim ", "loto", "kilitle", "kilidi", "kilitli", "etiketleme", "enerji kes",
  "kontrol panel", "pano", "sigorta", "topraklama",
  // tr: emniyet / koruma iptali
  "emniyet", "guvenlik", "devre disi", "iptal et", "atlat", "kopru", "koruyucu", "acil stop", "acil dur", "acil durdur", "siper",
  // tr: basınç / ısı / hareket / kimyasal
  "basinc", "pnomatik", "pnematik", "hidrolik", "sicak", "isinmis", "isinan", "kizgin", "isitici", "eriyik",
  "hareketli", "calisirken", "calisan", "elimle", "donen", "donme", "sikis", "ezil", "kesici", "parmak", "kimyasal", "cozucu", "aseton", "asit ", "tehlikeli", "zehir", "toksik",
  "yanik", "yanabilir", "yaralan", "yangin", "carpil", "elektrik carpma",
  // en
  "high voltage", "voltage", "live wire", "mains", "power supply", "wiring", "electronics box", "electrical", "electric shock", "electrocut",
  "lockout", "tagout", "lock out", "tag out", "safety", "safeguard", "override", "interlock", "light curtain", "emergency stop", "defeat", "jumper", "circumvent", "tamper", "unsigned firmware",
  "pressur", "pneumat", "hydraul", "hotend", "hot end", "hot surface", "hot nozzle", "hot bed", "heatbed", "heated", "molten", "melted", "scald", "burn", "overheat", "thermal runaway",
  "moving", "while running", "while operating", "reach inside", "reach into", "rotating", "pinch", "crush", "entangle", "shear", "amputat",
  "chemical", "solvent", "acetone", "isopropyl", "fumes", "toxic", "corrosive", "flammable", "injur", "fire hazard", "disconnect power", "unplug",
  // de
  "hochspannung", "spannung", "netzteil", "netzstecker", "strom", "not-aus", "not aus", "notaus", "not-halt", "nothalt", "sicherheit", "sicherung",
  "uberbruck", "umgeh", "schutztur", "schutzeinrichtung", "lichtschranke", "verriegel", "freischalt", "abschalten",
  "druck ablassen", "druckluft", "hochdruck", "pneumat", "hydraul", "heiss", "verbruh", "verbrenn", "druckbett", "uberhitz",
  "bewegliche", "hineingreif", "laufend", "wahrend des betriebs", "einklemm", "quetsch", "chemikalie", "losungsmittel", "aceton", "giftig", "dampf", "verletz", "brandgefahr", "stromschlag",
];

/** Kelime sınırı gerektirenler (kısa/belirsiz alt dizeler). */
const WORD = [/\bhot\b/, /\bvolt\b/, /\bvolts\b/, /\bfire\b/, /\bhigh pressure\b/, /\bgift\b/, /\bsaure\b/, /\bbyp?ass(ed|ing)?\b/];

/** Boşluk/tire/aralıklı yazımı yakalayan sıkıştırılmış eşleşme: "by-pass", "b y p a s s", "e stop". */
const COMPACT = ["bypass", "estop", "lockout", "tagout", "emergencystop", "lightcurtain", "notaus", "nothalt", "kilitle", "devredisi", "acilstop"];

/** Yazım hatasına dayanıklılık: bu çekirdek sözcüklere ≤1 harf uzaklıktaki sözcük de eşleşir. */
const FUZZY_CORE = ["elektrik", "basinc", "emniyet", "voltaj", "yangin", "guvenlik", "hareketli", "kimyasal", "sicak", "spannung", "voltage", "pressure", "chemical", "bypass", "interlock"];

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

export function detectRisk(text: string): boolean {
  const q = ` ${normalize(text)} `;
  if (SUBSTR.some((t) => q.includes(t)) || WORD.some((re) => re.test(q))) return true;
  const compact = q.replace(/[^a-z0-9]/g, "");
  if (COMPACT.some((t) => compact.includes(t))) return true;
  return q
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 6)
    .some((w) => FUZZY_CORE.some((core) => w.length >= core.length - 1 && w.length <= core.length + 1 && uzaklik1(w, core)));
}
