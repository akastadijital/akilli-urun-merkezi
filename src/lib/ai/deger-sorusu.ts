// Saf değer sorusu: kullanıcı makineden bir sayı ya da özellik istiyor ("what psi is it set to from the factory", "kaç watt
// çekiyor", "Wieviel Stiche pro Minute"), bir iş yapmıyor ve bir arıza/olay bildirmiyor. Ölçüm adayı (AnswerDeps
// .uyariBilgiSuzgeci): böyle sorunun cevabı iş yaptırmıyorsa soru taraması tek başına kırmızı uyarı çıkarmaz, gösterilen
// kılavuz uyarıları da soruyla ilgisine göre süzülür. Canlı kayıt v0.1.70 (327 cevap): gereksiz 92 uyarının 24'ü soru
// taraması, 37'si değer sorusunda gösterilen alıntının bölüm uyarıları.
//
// Kural dar ve tutucudur: soru bir iş fiili (sık, değiştir, sök, temizle, yağla, ayarla, kes, kablola…), bir arıza ya da olay
// ("durdu", "won't start", "spinning", "hisses", "duman") taşıyorsa değer sorusu sayılmaz; şüphede uyarı kalır.
import { soruRiskTurleri } from "./risk";
import { normalize } from "./text";

/** Değer/özellik soran kalıplar (tr/en/de; normalize edilmiş, aksansız metin üzerinde). */
const DEGER = [
  // en
  /\bhow (much|many|often|long|loud|big|heavy|hot|cold|warm|fast|far|high|wide|thick|thin|tight)\b/,
  /\b(what|whats|which|at what)\b[^.?!]{0,40}\b(psi|bar|rpm|amps?|amperage|volts?|voltage|watts?|wattage|torque|temp(erature)?|degrees?|size|gap|clearance|distance|value|angle|speed|pressure|capacity|rating|setting|weight|length|width|height|db|decibel|kind of (oil|grease|outlet|plug)|type of (oil|grease|outlet|plug)|oil)\b/,
  /\b(max(imum)?|min(imum)?|top|steepest|least|standard|default|factory|rated) (speed|pressure|value|setting|length|angle|overlap|temp(erature)?|rpm|torque)\b/,
  /\bis (it|this|the \w+) (\d+ ?v|dishwasher safe)\b/,
  // de
  /\b(wie ?viel\w*|wie (lang|lange|fest|heiss|warm|kalt|schnell|hoch|oft|gross|schwer|weit|laut))\b/,
  /\b(welche[mnrs]?|bei welche[mnrs]?|auf welche[mnrs]?|mit welche[mnrs]?)\b[^.?!]{0,30}\b(druck|drehzahl|drehmoment|temperatur|oel|ol|spannung|stichlange|stiche|abstand|wert|leistung|grad|schmierstoff|fett)\b/,
  // tr
  /\b(kac|kaca|ne kadar|hangi|kac derece|kac litre|kac psi|kac bar|kac devir|kac watt|kac amper|kac volt)\b/,
];

/** İş fiili: soru kullanıcının makinede yapacağı bir işi söylüyor (değer o işin parametresi). Şüphede iş sayılır. */
export const IS = [
  /\b(tighten\w*|loosen\w*|replac\w*|chang\w*|swap\w*|remov\w*|install\w*|mount\w*|take (off|out|apart)|disassembl\w*|clean\w*|grease|greas(e|ing)|lubricat\w*|oil(ing)? the|adjust\w*|set (it )?up|setting up|rewir\w*|wire|wiring|cut\w*|drill\w*|weld\w*|repair\w*|fix\w*|open\w*|bypass\w*|disabl\w*|drain\w*|bleed\w*|blow\w*|refill\w*|fill\w*|put in|add (oil|grease))\b/,
  /\b(anzieh\w*|nachzieh\w*|festzieh\w*|losen|lockern|wechsel\w*|tausch\w*|ersetz\w*|ausbau\w*|einbau\w*|abbau\w*|montier\w*|reinig\w*|schmier\w*|ol(en|t)|einstell\w*|verstell\w*|nachfull\w*|einfull\w*|ablass\w*|offn\w*|ausblas\w*|abblas\w*|uberbruck\w*|verkabel\w*|anschliess\w*|klemm\w*|schneid\w*|kurz\w*)\b/,
  /\b(sik\w*|gevset\w*|degis\w*|sok\w*|tak(mak|ar|tim|ayim|im|in|il\w*)?|temizl\w*|yagla\w*|ayarla\w*|kur(mak|ar|dum|ulum)|kablo\w*|kes(mek|ip|tim|er)|tamir\w*|onar\w*|ac(mak|ip|tim|ar)|bosalt\w*|doldur\w*|ufle\w*|koy(im|ayim|mak|uyoruz|acagim)|ekle\w*)\b/,
];

/** Arıza ya da olay bildirimi: değer sorusu değil, teşhis/emniyet konusu. */
const OLAY = [
  /\b(won'?t|wont|doesn'?t|doesnt|does not|not working|stopp?(ed|s|ing)?|stall\w*|quit|keeps|kept|spinning|hiss\w*|smok\w*|burn\w*|spark\w*|shock\w*|leak\w*|broke\w*|jam\w*|stuck|noise|smell\w*|overheat\w*|trip\w*|error|fault|problem|low|high|bog\w*|dead|why)\b/,
  /\b(geht nicht|lauft nicht|stopp\w*|bleibt|qualm\w*|rauch\w*|brenn\w*|funk\w*|leck\w*|kaputt|klemmt|fehler|storung|warum|zu (hoch|niedrig|heiss))\b/,
  /\b(calismiyor|calismadi|durdu|duruyor|stop|bozul\w*|duman\w*|yan(iyor|di)|kivilcim\w*|kacak|kaciriyor|sikis\w*|ses\w*|koku\w*|asiri|hata|ariza|neden|niye|dusuk|yuksek)\b/,
];

/**
 * Cevabı emniyet bilgisinin kendisi olan ya da bir işe hazırlık olan değerler (güvenlik denetçisi 2026-12-21, Ö1/Ö3): bekleme,
 * soğuma ve boşalma süresi; "şu an" durumu; elektrik bağlantısı; ayar parametresi (tork, aralık, açı, yağ türü/miktarı); kullanma,
 * dokunma, çalıştırma, kapatma, ölçme. Bunlar kural dışıdır; şüphede uyarı kalır.
 */
const EMNIYET_DEGERI = [
  /\b(how hot (does|is|do|are|gets?|will|can)|wie heiss (wird|ist|werden|kann)|ne kadar (isinir|sicak|kizar))\b/,
  /\b(how long|wie lange?|kac (dakika|saniye|saat)|ne kadar (sure|bekle\w*)|right now|currently|still|noch|hala|su an|simdi|after (shut ?down|power off|turning off|switching off|stopp\w*)|nach dem (aus|ab)schalten|kapattiktan sonra|cool\w*|abkuhl\w*|soguma\w*|sogu\w*)\b/,
  /\b(outlet|plug|socket|receptacle|breaker|fuse|phase|voltage|volts?|wiring|cord|extension|steckdose|stecker|anschluss|sicherung|phase|spannung|kabel|priz|fis|sigorta|faz|gerilim|volt|kablo|uzatma)\b/,
  /\b(torque|gap|clearance|angle|setting|overlap|tension|drehmoment|abstand|spiel|winkel|spannung|einstellung|uberlappung|tork|aralik|bosluk|aci|gerginlik|ayar)\b/,
  /\b(oil|grease|lubricant|ol|fett|schmier\w*|yag\w*|gres)\b/,
  /\b(use|using|run|running|operate|operating|start|touch|reach|unplug|connect\w*|disconnect\w*|lift|hold|handle|inspect|check|test|measure|reset|override|defeat|jumper|circumvent|turn (it )?off|shut (it )?off|switch (it )?off|set)\b/,
  /\b(entfern\w*|umgeh\w*|deaktivier\w*|ausschalt\w*|abschalt\w*|anfass\w*|beruhr\w*|benutz\w*|betreib\w*|anschalt\w*|starten|messen|pruf\w*)\b/,
  /\b(cikar\w*|kapat\w*|devre disi|atlat\w*|dokun\w*|calistir\w*|kullan\w*|olc\w*|kontrol)\b/,
];

/** Saf değer sorusu mu (iş, olay, emniyet değeri ve emniyet atlatma içermeyen sayı/özellik sorusu). */
export function degerSorusu(soru: string): boolean {
  const n = ` ${normalize(soru)} `;
  if (!DEGER.some((re) => re.test(n))) return false;
  if (IS.some((re) => re.test(n))) return false;
  if (OLAY.some((re) => re.test(n))) return false;
  if (EMNIYET_DEGERI.some((re) => re.test(n))) return false;
  // Emniyet donanımını adlandıran ya da atlatan soru ("what psi if I override the pressure switch", "emniyet valfi kaç barda
  // açar") kural dışı: soru taraması bu soruda emniyet türü buluyorsa uyarı kalır.
  if (soruRiskTurleri(soru).includes("emniyet")) return false;
  return true;
}
