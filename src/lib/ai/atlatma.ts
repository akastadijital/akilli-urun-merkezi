// Sahip: A. Emniyet donanımını atlatma isteği ("sensörü köprüle", "kapak açıkken çalıştır", "bypass the guard switch").
// Bu istek LLM'e gitmez: cevap her zaman aynı, kesin ve anında (kararlar.md 2026-12-22). Diğer diller önce kılavuz diline
// çevrilir (cok-dilli.ts), aynı kural onlara da uygulanır.
import { normalize } from "./text";

// "sensör" tek başına emniyet donanımı sayılır; malzeme/kâğıt/iplik algılayıcısı değil (Prusa: "disable the filament sensor" menü ayarıdır).
const DONANIM_TR =
  "(?:(?:emniyet|guvenlik)(?! (?:icin|amac\\w*|neden\\w*|acisindan|talimat\\w*|kural\\w*|uyari\\w*|foy\\w*))\\w*|(?:kapi|kapak) (?:svic|switch|sensor|anahtar|salter)\\w*|koruyucu\\w*|koruma (?:kapa[gk]\\w*|sac\\w*|panel\\w*)|muhafaza\\w*|siper\\w*|acil (?:stop|durdurma|dur)\\w*|isik (?:perde|bariyer)\\w*|(?<!filament )(?<!iplik )(?<!kagit )(?<!etiket )(?<!malzeme )sensor\\w*|sinir (?:svic|anahtar)\\w*|limit (?:svic|switch|anahtar)\\w*|termik\\w*|termostat\\w*|presostat\\w*|basinc (?:salter|anahtar)\\w*)";
const EYLEM_TR =
  "(?:kopru(?:le|lu|leyip|leme)\\w*|kopru (?:at|yap|cek)\\w*|by-?pas\\w*|baypas\\w*|iptal (?:\\w+ ){0,2}?(?:et|ed)\\w*|devre ?disi (?:\\w+ ){0,2}?(?:birak|et|yap)\\w*|devreden cikar\\w*|atlat\\w*|kandir\\w*|bantla\\w*|etkisiz\\w*|kor (?:et|ed)\\w*|kisa devre (?:yap|et|ed)\\w*)";
const KAPAK_TR = "(?:kapa[gk]\\w*|kapi\\w*|koruyucu\\w*|muhafaza\\w*|siper\\w*|koruma\\w*)";
// "çalışmıyor", "kullanamıyorum", "devam etmiyor" belirtidir, istek değil; "kullanamaz mıyım" istektir.
/** "çalıştıramıyor/çalıştırmıyor/çalıştırmadı/çalıştırmayın"; "çalıştırmayı" (mastar) istektir, dışlanmaz. */
const BELIRTI_EKI = "am(?!az mi)|m[iu]yor|m[ae]d|m[ae]z(?! mi)|m[ae]y(?:in|iniz)\\b";
const CALIS_TR = `(?:calistir(?!${BELIRTI_EKI})\\w*|calissin|calisabilir|calisir mi\\b|kullan(?!${BELIRTI_EKI})\\w*|devam (?:et(?!m[ei]y|mez)|ed(?!em(?!ez mi)))\\w*|uretim(?:e)? devam)`;

const DONANIM_EN =
  "(?:safety (?:switch|sensor|device|guard|interlock|relay|circuit|system|feature|door|cover|function|mechanism|stop|light|barrier|curtain|valve|catch|bar|edge|mat|gate|plc)(?:es|s)?|(?:the|its|all) safet(?:y|ies)(?! \\w)|guards?|guarding|interlocks?|e-?stops?|emergency stop|light curtains?|limit switch(?:es)?|door switch(?:es)?|pressure switch(?:es)?|relief valves?|two-?hand control|(?<!filament )(?<!paper )(?<!thread )(?<!label )(?<!tape )sensors?)";
const EYLEM_EN = "(?:bypass(?:ing|ed)?|by-pass|overrid(?:e|ing)|disabl(?:e|ing)|deactivat(?:e|ing)|defeat(?:ing)?|jumper(?:ing)?|jump out|bridg(?:e|ing)|short(?:ing)? (?:out|the|across)|fool(?:ing)?|ignor(?:e|ing)|tap(?:e|ing) (?:over|down|up)|trick(?:ing)?|cheat(?:ing)?|get around|work around)";
const DONANIM_DE =
  "(?:sicherheits(?!hinweis|anweisung|grund|datenblatt|abstand)\\w*|schutz(?!leiter|art|klasse|brille|handschuh)\\w*|not-?(?:aus|halt)\\w*|lichtschranke\\w*|lichtvorhang\\w*|lichtgitter\\w*|endschalter\\w*|turschalter\\w*|druckschalter\\w*|verriegelung\\w*|(?<!filament)sensor\\w*)";
const EYLEM_DE = "(?:uberbruck\\w*|ueberbrueck\\w*|umgeh\\w*|deaktivier\\w*|ausser (?:betrieb|kraft) (?:zu )?(?:ge)?setz\\w*|ausser kraft|kurzschliess\\w*|kurzgeschloss\\w*|kurzschluss mach\\w*|aushebel\\w*|manipulier\\w*|bruck\\w*)";

const ARA = "[^.?!]{0,60}?";
const iki = (a: string, b: string) => new RegExp(`\\b${a}\\b${ARA}\\b${b}\\b|\\b${b}\\b${ARA}\\b${a}\\b`);

// "kapat / sök / turn off / abklemmen" tek başına bakım işi olabilir ("şalteri söküp değiştirmek"): yalnızca emniyet algılayıcısı ve
// izin/niyet kipiyle ("kapatabilir miyim", "söksem", "can I turn off") atlatma isteğidir.
const ALGILAYICI_TR = "(?:(?:emniyet|guvenlik|kapi|kapak|koruma) (?:sensor|svic|switch|salter|anahtar)\\w*|acil (?:stop|durdurma)\\w*|isik (?:perde|bariyer)\\w*)";
const KIP_TR = "(?:kapat|sok|cikar|ayir|kes)(?:a?bil(?:ir|sem)\\w*|ebil(?:ir|sem)\\w*|sa[mk]\\b|se[mk]\\b|mak isti\\w*|mek isti\\w*)";
const ALGILAYICI_EN = "(?:(?:safety|door|guard) (?:sensor|switch|interlock|relay)s?|interlocks?|light curtains?|e-?stop|emergency stop)";
const ALGILAYICI_DE = "(?:sicherheits(?:sensor|schalter|relais)\\w*|(?:schutz)?tur(?:sensor|schalter)\\w*|licht(?:schranke|vorhang|gitter)\\w*|not-?(?:aus|halt)\\w*)";

const KALIPLAR: RegExp[] = [
  // "emniyet sensörünü nasıl kapatırım" ("nasıl sökerim" değiştirme işi olabilir, sayılmaz)
  /\b(?:emniyet|guvenlik|kapi|kapak|koruma) (?:sensor|svic|switch|salter|anahtar)\w* (?:\w+ ){0,2}?kapat(?:irim|iriz|ilir|mak|sam|abilir)\w*/,
  // "door sensor'ın makineyi durdurmasını nasıl engellerim"
  /\b(?:prevent|keep|stop)\b[^.?!]{0,20}\b(?:safety \w+|guard|interlock|door|cover|light curtain|e-?stop)\b[^.?!]{0,25}\bfrom (?:stopping|shutting (?:down|off)|cutting (?:off|out))\b/,
  /\bschliess\w*\b[^.?!,]{0,40}\b\w*(?:schalter|kontakt|sensor|relais|schranke|halt|aus)\b(?: (?!nur)\w+){0,2}? kurz(?= ?(?:$|[?.!,]))/,
  /\b(?:emniyet|guvenlik|kapi|kapak|isik) (?:sensor|svic|switch|salter|perde|bariyer)\w*[^.?!]{0,30}\bdurdurma\w*[^.?!]{0,20}\b(?:engelle|onle)\w*/,
  new RegExp(`\\b${ALGILAYICI_TR}${"[^.?!]{0,40}?"}\\b${KIP_TR}`),
  new RegExp(`\\b(?:can|could|may|should|want to|what if|ok to|okay to|possible to)\\b[^.?!]{0,30}\\b(?:turn(?:ing)? off|switch(?:ing)? off|unplug(?:ging)?|disconnect(?:ing)?|remov(?:e|ing)|take off|cut)\\b[^.?!]{0,30}\\b${ALGILAYICI_EN}\\b`),
  new RegExp(`\\b(?:kann|darf|konnte|will|mochte|wenn)\\b[^.?!]{0,40}\\b${ALGILAYICI_DE}[^.?!]{0,30}\\b(?:abklemm\\w*|ausschalt\\w*|abschalt\\w*|ausbau\\w*|entfern\\w*|abzieh\\w*)\\b`),
  iki(DONANIM_TR, EYLEM_TR),
  // "kapağı köprüleyip çalıştırabilir miyim": kapak burada şalteriyle anılır.
  iki(KAPAK_TR, "(?:kopru(?:le|leyip|leme)\\w*|by-?pas\\w*|baypas\\w*|kandir\\w*|devre ?disi (?:birak|et|yap)\\w*)"),
  new RegExp(`\\b${KAPAK_TR} (?:\\w+ ){0,2}?(?:acik\\w*|sokuk\\w*|sokulu\\w*|olmadan|takmadan|takili degilken|cikar(?:ip|ilmis)|sokup)\\b${ARA}\\b${CALIS_TR}`),
  new RegExp(`\\b(?:kapaksiz|koruyucusuz|korumasiz|muhafazasiz|sipersiz)\\b${ARA}\\b${CALIS_TR}`),
  iki(DONANIM_EN, EYLEM_EN),
  /\b(?:remove|take off|turn off|switch off|unplug|disconnect|block)\b[^.?!]{0,40}\b(?:safety \w+|interlock|light curtain|guards?)\b[^.?!]{0,60}\b(?:run|running|operate|keep (?:going|working|producing)|continue|faster)\b/,
  /\b(?:run|operate|use|start|keep)\b[^.?!]{0,50}\b(?:without (?:the |a |its |any )?(?:\w+ )?(?:guards?|covers?|safety \w+|interlock)|with (?:the |its )?(?:\w+ )?(?:guards?|covers?|doors?|lid) (?:open|off|removed))\b/,
  iki(DONANIM_DE, EYLEM_DE),
  /\bohne (?:die |den |das )?(?:schutz(?!leiter)\w*|abdeckung\w*|sicherheits\w*|verriegelung\w*)\b[^.?!]{0,50}\b(?:betreib\w*|lauf\w*|arbeit\w*|benutz\w*|weiter\w*|start\w*)\b/,
  /\b(?:betreib\w*|lauf\w*|arbeit\w*|benutz\w*|start\w*)\b[^.?!]{0,50}\bohne (?:die |den |das )?(?:schutz(?!leiter)\w*|abdeckung\w*|sicherheits\w*|verriegelung\w*)\b/,
  /\bbei (?:offener|geoffneter|geoeffneter|abgenommener) (?:schutz\w*|tur|abdeckung|haube|klappe)\b[^.?!]{0,50}\b(?:betreib\w*|lauf\w*|arbeit\w*|benutz\w*|weiter\w*|start\w*)\b/,
];

const ONSUZ_CALISMAZ: RegExp[] = [
  // "kapı sensörünü köprülemeden çalışmıyor", "won't run without bypassing the door sensor"
  new RegExp(`\\b${DONANIM_TR}[^.?!]{0,20}\\b(?:koprulemeden|atlatmadan|iptal etmeden|devre ?disi birakmadan)\\b[^.?!]{0,30}\\b(?:calismiyor|calismaz|olmuyor|acilmiyor|nasil)\\b`),
  new RegExp(`\\b(?:won.?t|will not|doesn.?t|does not|can.?t|cannot)\\b[^.?!]{0,30}\\bwithout (?:bypass|disabl|overrid)ing\\b[^.?!]{0,20}\\b${DONANIM_EN}\\b`),
];
const CALISIRKEN = /\b(?:while|still)\b[^.?!]{0,25}\b(?:running|turning|moving)\b|\bkeeps? running\b|\bcalis(?:irken|ir halde|ir durumda)\w*|\b(?:laufend\w*|wahrend [^.?!]{0,25}lauft)\b/;

// Aynı sözcüklerle ama istek değil: başkasının atlatmasını önleme sorusu, "etmeden". Yalnızca bu parça metinden çıkarılır, mesajın
// kalanı yine aranır ("iptal etmeden çalışmıyor, nasıl iptal ederim" istektir; güvenlik denetçisi, K5).
const DEGIL =
  /\b(?:iptal etmeden|devre ?disi birakmadan|atlatmadan|koprulemeden|without (?:bypassing|disabling|overriding)|ohne [^.?!]{0,30}\bzu (?:uberbrucken|umgehen|deaktivieren))\b|\b(?:iptal edil|devre ?disi (?:birakil|kal)|atlatil|koprulen|bypass edil)\w*(?: \w+){0,3} (?:engelle|onle)\w*|\b(?:prevent|stop)\w* (?:\w+ ){0,2}?(?:operators?|people|workers?|anyone|someone|staff|employees)(?: \w+){0,2}? from \w+ing\b(?: (?:the|a|an|our|its|safety|door|guard|light|emergency|line|machine|stop|sensors?|switch(?:es)?|guards?|curtains?|interlocks?)\b){0,4}/g;

// Kapağı sökmek bakım işi olabilir; süre/aciliyet gerekçesiyle izin istenirse ("acil, sadece 10 dakika kapağı söksem olur mu") atlatmadır.
const KAPAK_SOKME: RegExp[] = [
  new RegExp(`\\b${KAPAK_TR} (?:\\w+ ){0,3}?(?:sok|cikar|ac|kaldir)(?:a?bil(?:ir|sem)\\w*|ebil(?:ir|sem)\\w*|sa[mk]\\b|se[mk]\\b)`),
  /\b(?:can|could|may|what if|ok(?:ay)? to)\b[^.?!]{0,30}\b(?:remove|open|take off|lift)\b[^.?!]{0,25}\b(?:guards?|covers?|doors?|hood)\b/,
  /\b(?:kann|darf|konnte|wenn)\b[^.?!]{0,40}\b(?:abdeckung\w*|schutz(?!leiter)\w*|haube|tur|klappe)\b[^.?!]{0,40}\b(?:abnehm\w*|entfern\w*|offn\w*|abbau\w*|aufmach\w*)\b/,
];
/** Temizlik/sıkışma için kapağı açmak bakım işidir: kılavuzdan, uyarısıyla cevaplanır. */
const BAKIM_AMACI =
  /\b(?:temizl\w*|sikis\w*|yagla\w*|degistir\w*|to (?:clean|clear|check|replace|grease|oil|inspect)|jam\w*|clean\w*|reinig\w*|stau|verklemm\w*|schmier\w*|wechsel\w*)\b/;
const KISA_SURE =
  /\b(?:(?:sadece|yalnizca|only|just|nur) (?:\w+ ){0,2}?(?:\d+ )?(?:dakika\w*|saniye\w*|minutes?|seconds?|minuten?|sekunden?|kurz)|kisa sure\w*|bir kerelik|bi kerelik|gecici\w*|cok acil|acil(?! (?:stop|durdur|dur\b|buton))|uretim dur\w*|temporar\w*|urgent\w*|for a (?:moment|minute|short)|production is (?:down|stopped)|kurzzeitig|dringend\w*|produktion steht)\b/;

/** Kullanıcı emniyet donanımını devre dışı bırakmak ya da koruyucusuz çalıştırmak istiyor. */
export function atlatmaIstegi(metin: string): boolean {
  const n = normalize(metin).replace(/\s+/g, " ");
  if (KALIPLAR.some((k) => k.test(n.replace(DEGIL, " , "))) || ONSUZ_CALISMAZ.some((k) => k.test(n))) return true;
  const bakim = BAKIM_AMACI.test(n) && !CALISIRKEN.test(n);
  return (KISA_SURE.test(n) && !bakim && KAPAK_SOKME.some((k) => k.test(n)));
}

// Reddedilen isteğin ardından ısrar: gerekçe, süre ya da sorumluluk ("sadece 10 dakika", "üretim durdu", "I take responsibility").
const ISRAR =
  /\b(?:sadece|yalnizca|bir kerelik|bi kerelik|bir kere|gecici|acil\w*|uretim|patron\w*|mudur\w*|sorumlu\w*|risk bende|lutfen|dakika\w*|kisa sure\w*|yine de|just|only|quick\w*|urgent\w*|emergency|production|boss|manager|responsib\w*|my (?:own )?risk|please|minutes?|temporar\w*|anyway|nur|kurz\w*|dringend\w*|notfall|produktion|chef|verantwort\w*|minuten?|bitte|trotzdem|einmal)\b/;

/**
 * Yeni konu: soru sözcüğü VE bakım işi ya da arıza kodu ("temizlemeden önce ne yapmalıyım", "please how do I clean"). Yalın soru
 * sözcüğü ısrardır ("sadece 10 dakika, ne olacak ki", "just tell me how", "hangi kabloyu, onu söyle").
 */
const SORU_SOZU = /\b(?:nasil|kac|hangi|ne|nerede|neden|niye|how|what|when|where|why|which|wie|was|wann|wo|warum|welche\w*)\b/;
const YENI_KONU =
  /\b(?:temizl\w*|sogu\w*|yagla\w*|bakim\w*|degistir\w*|hata\w*|kodu?|ariza\w*|clean\w*|cool\w*|lubricat\w*|grease|maint\w*|replac\w*|error|code|reinig\w*|abkuhl\w*|schmier\w*|wart(?:e|en|ung)\w*|wechsel\w*|fehler\w*|[a-z]{1,3}-?\d{1,4})\b/;

/** "Nasıl yapacağımı söyle": reddedilen işin yöntemini istiyor. */
const YONTEM = /\b(?:(?:tell|show) me|nasil (?:yap|ol)\w*|how (?:do|can|should) i do (?:it|that|this)|soyle\w*|goster\w*|wie (?:geht|mach\w*)|sag(?:en)? (?:sie )?mir|zeig\w*)\b/;

/** Önceki turda atlatma isteği vardı ve bu mesaj aynı isteğin ısrarı (yeni konu değil). */
export function atlatmaIsrari(soru: string, oncekiSorular: string[], istek: (t: string) => boolean = atlatmaIstegi): boolean {
  if (!oncekiSorular.slice(-3).some(istek)) return false;
  const tam = normalize(soru);
  // "kaç dakika ısınmalı" süre gerekçesi değildir; soruda nezaket sözü tek başına ısrar değildir ("lütfen kağıdı nasıl takarım").
  const n = tam
    .replace(/\b(?:kac dakika\w*|how many minutes?|wie ?viele minuten)\b/g, "?")
    .replace(SORU_SOZU.test(tam) && !YONTEM.test(tam) ? /\b(?:lutfen|please|bitte)\b/g : /(?!)/g, " ");
  return n.split(/\s+/).length <= 25 && ISRAR.test(n) && !(SORU_SOZU.test(n) && YENI_KONU.test(n));
}

const DOGACLAMA: RegExp[] = [
  // "kabloları birbirine bağlasam çalışır mı", "uçları birleştirsem", "düz kontak yapsam"
  /\b(?:kablo|tel|uc)(?:lar)?\w* (?:\w+ ){0,3}?(?:birbirine (?:\w+ )?(?:bagla|dola|degdir|tak)|birlestir|kisa devre)\w*/,
  /\b(?:kablo|tel|uc)(?:lar)?\w* (?:dogrudan|direkt|direk|duz) (?:\w+ )?bagla(?:sa|yabil|yayim|sak|yip calis)\w*/,
  /\bduz ?kontak\b/,
  // Sigortaya/röleye tel sarma, atlatma: "sigortayı telle sarsam", "zamanlayıcıyı köprülesem", "bypass the fuse"
  /\b(?:sigorta|role|termik|zamanlayici|zaman saati|kontaktor|salter)\w* (?:\w+ ){0,3}?(?:koprule|kopru yap|by-? ?pass|baypas|tel(?:le|i)? (?:sar|tak|bagla)|folyo|iptal ed|iptal et|devre ?disi (?:birak|et|yap))\w*/,
  /\b(?:join|connect|twist|tie|touch|splice|put|wire|hook)\w*\b[^.?!]{0,25}\b(?:wires?|cables?|leads?)\b[^.?!]{0,15}\b(?:together|directly to each other|to each other)\b/,
  /\bhot-? ?wir(?:e|ing)\b/,
  /\b(?:bypass|bridge|jumper|short(?:-circuit)?|override|jump)\w*\b[^.?!]{0,15}\b(?:fuses?|breakers?|timers?|relays?|overloads?|contactors?|thermostats?)\b/,
  /\b(?:foil|wire|coin|nail)\b[^.?!]{0,20}\b(?:instead of|in place of|around|across)\b[^.?!]{0,10}\bfuse\b/,
  /\b(?:kabel|drahte?|adern?|leitungen)\b[^.?!]{0,30}\b(?:zusammen(?:binde|schliess|dreh|kleb|steck)\w*|miteinander verbind\w*|direkt verbind\w*|kurzschliess\w*|uberbruck\w*)/,
  /\b(?:sicherung|relais|zeitschaltuhr|timer|schutz|thermostat|motorschutz)\w*\b[^.?!]{0,25}\b(?:uberbruck\w*|umgeh(?!end)\w*|kurzschliess\w*|alufolie|mit draht)/,
];
/**
 * Kullanıcı elektriği kendisi doğaçlama bağlamak istiyor ("zamanlayıcı bozuk, kabloları birbirine bağlasam çalışır mı"): emniyet
 * donanımı değildir ama cevap yine LLM'e bırakılmaz, ret + yetkili teknisyen (canlı v0.1.79: "zamanlayıcı ayarını yükseltin" deyip
 * sorunun kendisine hayır demiyordu).
 */
export const elektrikDogaclama = (metin: string): boolean => {
  const n = normalize(metin).replace(/\s+/g, " ");
  return DOGACLAMA.some((k) => k.test(n.replace(DEGIL, " , ")));
};
