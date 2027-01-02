// Kılavuzun kendi uyarı cümleleri (kararlar.md 2026-12-10, kırmızı uyarı kılavuz uyarısına bağlanır).
// Bölüm düzeyindeki is_risk bayrağı uyarı kararı için yetersiz: otomatik işlenen kılavuzlarda bölümlerin %60-98'i riskli
// işaretli (bölüm bir kez risk sözcüğü geçirince tamamı riskli sayılıyor). Bu yüzden uyarı kararı CÜMLE düzeyinde, kılavuzun
// kendi uyarı/önlem cümlelerine dayanır: LLM cevabında yalnızca kullanıcıya yaptırdığı adıma uyan uyarıyı seçer (numarasıyla,
// sunucu doğrular); düz alıntıda gösterilen metin bir uyarı cümlesi içeriyorsa uyarı çıkar.
// Belirleyici ve saf: aynı metin her zaman aynı uyarıları verir (veritabanı/migration değişmez, yayındaki kılavuzlarda çalışır).
import { ekUyariVar } from "./ek-uyari-isareti";
import { cevapRiskli, detectRisk, riskTurleri, type RiskTuru } from "./risk";
import { normalize, trHarf } from "./text";
import { adimListeleri } from "./adim-listesi";
import type { ChunkRecord } from "./store";

export interface KilavuzUyarisi {
  /** Kılavuzdaki cümle (özgün dilinde, olduğu gibi). */
  metin: string;
  sayfa: number;
  /** Parça birden çok sayfaya yayılıyorsa son sayfası: cümle hangi sayfada bilinmez, aralık gösterilir. */
  sayfaBitis?: number;
  /** Cümlenin geldiği parça. */
  parcaId: string;
  /** O parçanın bölüm başlığı: şeritte cümleye yapışmış kendi başlığı atılabilsin diye (uyariGosterimi). */
  bolum?: string;
  /** Şeritte gösterilecek biçim: uyarı tek başına anlaşılmıyorsa kılavuzdaki komşu cümlesiyle (birebir, bitişik). */
  gosterim?: string;
  /** Gösterim yalnız ilk maddeyi taşıyor, listenin devamı var. */
  eksik?: true;
  turler: RiskTuru[];
}

/** Uyarı işaret sözcükleri (ANSI Z535 / ISO 3864 sinyal sözcükleri ve tr/de karşılıkları; ek uyarı etiketleri dahil). */
const ISARET = /\b(warning|caution|danger|uyari|dikkat|tehlike|warnung|warnhinweis|vorsicht|gefahr|achtung)\b/;
const ISARET_TUM = new RegExp(ISARET.source, "g");

/** Önlem/yasak/sonuç kalıpları: tehlike sözcüğüyle aynı cümlede geçerse cümle uyarıdır ("Touching heated parts may lead to burns"). */
const ONLEM = [
  // en
  /\b(never|do not|don'?t|must|always|avoid|before|make sure|ensure|keep (your )?(hands|fingers|body|clothing|hair)|keep away|wear|careful|risk|hazard|injur\w*|burns?|shock|only (when|after|by)|could (cause|lead|result)|(may|can|will) (cause|lead|result)|(may|can|will) (get|become|be) (very |extremely )?hot|exercise caution|unplug|disconnect)\b/,
  // "take extreme caution not to allow your fingers to come in contact with the hook" (JUKI yağ miktarı ayarı, canlı ölçüm
  // 2026-12-14: uyarı ayıklanmıyordu, çağanoza parmak değmesi uyarısız kaldı).
  /\b((take|use|exercise) (extreme |great |special |particular |due )?(care|caution)|not to (allow|let) (your )?(hands?|fingers?|body|clothing|hair))\b/,
  // tr (normalize: ı->i, ü->u, ö->o, ç->c, ş->s, ğ->g)
  /\b(asla|kesinlikle|mutlaka|ancak|once|dikkat|tehlike|yaralan\w*|yanik\w*|carp\w*|takin|giyin|emin olun|sakin|uzak tut\w*|fisten cek\w*|fisini cek\w*|enerji\w* kes\w*)\b/,
  /\w(mayin|meyin|mayiniz|meyiniz)\b/,
  // de
  /\b(nie|niemals|nicht|keine?[nmrs]?|bevor|vor dem|vor der|immer|stets|vorsicht|gefahr|verletz\w*|verbrenn\w*|tragen|sicherstellen|achten sie|trennen|sperren|abkuhlen|abgekuhlt|ziehen sie den netzstecker)\b/,
  // Ünlemle biten tehlike cümlesi ("…may get very hot!")
  /!\s*$/,
];

/** Yaralanma/ölüm sonucu ("could cause serious injury or death", "Verletzungsgefahr", "yaralanmaya yol açabilir"). */
export const SONUC = /\b(injur\w*|death|fatal|kill\w*|burns?|shock|electrocut\w*|amputat\w*|blind\w*|verletz\w*|tod\w*|todlich\w*|verbrenn\w*|stromschlag|yaralan\w*|olum\w*|olume|yanik\w*|carpilma\w*|elektrik carp\w*)\b/;

/**
 * Cümle başında uyarı etiketi ("CAUTION – Machine weighs 208 kg", "WARNING:", "UYARI:"). Parantezli "(caution)" sayılmaz:
 * JUKI gibi kılavuzlar onu bilgi notu için kullanır ("(caution) the pedal sensor does not work properly").
 */
const ETIKET = /^\s*(warning|caution|danger|uyari|dikkat|tehlike|warnung|warnhinweis|vorsicht|gefahr|achtung)\b/;
/** Cümle içinde noktalamalı uyarı etiketi ("… Page 13 WARNING – Turn …", "… head WarNING : Be sure …"); grup 1 öncesi. */
const ORTA_ETIKET =
  trHarf(/(^|.*?\s)(?=(warning|caution|danger|uyari|uyarı|dikkat|tehlike|tehlİke|warnung|warnhinweis|vorsicht|gefahr|achtung)\s*[:–—-]\s)/iu);
/** Yalnız mala zarar/arıza bildiren not (ANSI Z535 NOTICE): "(caution) When the value is excessively small, malfunction will be caused." */
const MAL_ZARARI =
  /\b(malfunction\w*|damage\w*|breakage|loss of power|overheat\w*|(does|will) not work|not work properly|failure of motion|electrical failures?|beschadig\w*|fehlfunktion\w*|uberhitz\w*|ariza\w*|hasar\w*|bozul\w*|asiri isin\w*)\b/;
/** İnsana yönelik tehlike ifadesi: mala zarar sözcüğü geçse de cümle uyarıdır ("dangerous overheating, electrical and fire hazards"). */
const INSAN_TEHLIKESI =
  /\b(injur\w*|death|fatal|burns?|shock|electrocut\w*|hazard\w*|danger\w*|fire|risk\w*|personal|operator|safety|bypass\w*|by-pass\w*|override|atlat\w*|uberbruck\w*|emniyet|guvenlik|sicherheit|verletz\w*|gefahr\w*|brand\w*|stromschlag|verbrenn\w*|yaralan\w*|olum\w*|yanik\w*|tehlik\w*|yangin\w*|carpilma\w*)\b/;
/** Bilgi notu ya da tanıtım cümlesi ("Note – The air valve has provisions for lock out", "our firmware goes through testing"). */
const BILGI =
  /^\s*(note|notes|hinweis|bilgi)\b|\b(provisions? for|goes through|is equipped with|verfugt uber|save these instructions|bewahren sie diese|bu talimatlari saklayin)\b/;
/** Sinyal sözcüğü tanımı ("WARNING indicates a potentially hazardous situation which … could result in death") ve işaret
 * açıklaması ("BU İŞARETİ GÖRDÜĞÜNÜZ YERDE … TEHLİKESİ VARDIR"): uyarı değil. */
const TANIM =
  /\bindicates (an? |the )?(imminently |immediate |potentially )?hazardous situation\b|\b(bezeichnet|kennzeichnet) eine (moglich\w* |unmittelbar\w* )?gefahr|^[^;,]*\bbu isareti gordugunuz yerde\b[^;,]*\bvardir\W*$/;
/**
 * Kurulum/arıza denetimi talimatı: "Check for correct voltage and make sure all fuses are functioning", "Make sure you
 * connected all the cables leading to the electronics box correctly". Tehlike sözcüğü (gerilim, kablo) ve "make sure" taşır
 * ama bir tehlikeye karşı önlem değil, doğru kurulumu doğrulama adımıdır. Topraklama ve emniyet donanımı hariç.
 */
const DOGRULAMA = /^\s*(\d+[.)]\s*)?(also,?\s+)?(check|verify|kontrol edin|prufen sie)\b|\b(correctly|properly|is set|are functioning|is correct|dogru (takil|baglan)\w*|richtig angeschlossen)\b/;
const DOGRULAMA_ISTISNA = /\b(ground\w*|earth\w*|topraklam\w*|geerdet|erdung|guard\w*|shield\w*|koruyucu|schutz\w*|safety|emniyet|sicherheit)\b/;

/**
 * Yalnız veri/ayar kaybı notu (tam kılavuz denemesi 2026-12-10, JUKI): "(caution) If the power is turned OFF before carrying
 * out this procedure, the changed content is not updated", "Do not turn OFF the power on the way of initializing operation".
 * Gücü KAPATMAMAYI söyler, insana tehlike söylemez.
 */
const VERI_KAYBI =
  /\b(not (be )?updated|(is|are|will be) (lost|erased|cleared)|program (may|can|will) be (broken|damaged|destroyed)|(do not|don'?t|never) (turn|switch) off (the )?power|(do not|don'?t|never) (turn|switch) (the )?power off|on the way of initializ\w*|veri\w* kaybol\w*|daten\w* (gehen )?verloren)\b/;
/**
 * Hareketli parça ya da el/parmak: veri kaybı kalıbına uysa da insana tehlikedir (A'nın emniyet incelemesi 2026-12-11:
 * "Keep hands away during initialization, the needle bar moves.").
 */
const HAREKET =
  /\b(hands?|fingers?|touch\w*|keep away|stay clear|moves?|moving|rotat\w*|needle|blade|belt|pulley|el(ler)?inizi|parmak\w*|dokunma\w*|hareket\w*|donen|hand(e|en)?|finger\w*|beweg\w*|drehend\w*)\b/;

/** Cam/seramik kırılması ya da sıcak yüzey: "thermal shock" bu cümlelerde malzeme notu değil, kesilme/yanık riskidir. */
const KIRILMA = /\b(glass|ceramic|shatter\w*|crack\w*|hot|glas|keramik|zerspring\w*|heiss\w*|cam|seramik|kirilabilir|catla\w*|sicak)\b/;

/** Koruyucu donanım tavsiyesi kendi başına uyarıdır ("Wearing gloves is recommended - melted material may pour out"). */
const KORUYUCU =
  /\b(gloves|goggles|safety glasses|eye protection|ear protection|hearing protection|face shield|respirator|protective (clothing|equipment)|eldiven|koruyucu gozluk|kulak koruyucu|maske|schutzhandschuh\w*|handschuh\w*|schutzbrille|gehorschutz|atemschutz)\b/;

/** Enerji kilitleme (LOTO) talimatı kendi başına önlemdir ("Makineyi durdurun ve enerjiyi kilitleyin (LOTO)."). */
const KILITLEME = /\b(loto|lockout|tagout|lock out|tag out|kilitleyin|kilitleme|freischalten|sperren sie)\b/;

/**
 * Enerjiyi kesme talimatı kendi başına önlemdir ("Be sure the grinder is unplugged.", "ensure the unit is removed from the power
 * source"). İş bitene kadar fişi takılı TUTMAMAK da öyledir (2026-12-15, JUKI "8. Lubrication": "Do not connect the power plug
 * until the lubrication has been completed").
 */
const ENERJI_KES_ESKI =
  /\b(unplug\w*|disconnect\w* (the )?(power|mains|plug|cord|unit|machine)|(removed|disconnected|unplugged) from (the )?(power|mains|outlet|socket)|turn (the )?power off|power (is )?(off|disconnected)|fisten cek\w*|fisini cek\w*|fisi cek\w*|enerji\w* kes\w*|netzstecker zieh\w*|vom netz (ge)?trenn\w*|stromlos|spannungsfrei)\b|\b(do not|don'?t|never) (connect|insert|plug in) (the )?(power )?(plug|cord|power supply|power)\b.{0,60}\buntil\b|\bbefore (connecting|plugging in|inserting) (the )?(power|plug|cord|machine|unit)\b/;
/**
 * Almanca ve Türkçe emir/zorunluluk biçimleri (dördüncü güvenlik incelemesi, 2026-12-15): "Ziehen Sie den Stecker", "Trennen Sie
 * die Maschine vom Netz", "ist vom Netz zu trennen", "Hauptschalter auf AUS", "Strom abschalten", "Önce elektriği kesin", "Güç
 * kesilmelidir", "Fişi prizden çekin" tanınmıyordu: düzeltme turu bu önlemi koruyamıyordu. Edilgen zorunluluk da talimattır
 * ("Der Netzstecker muss … gezogen werden", "The power supply has to be disconnected", "Fişin çekilmesi zorunludur"). Durum ve
 * zaman biçimleri ("Der Stecker ist gezogen", "elektrik kesildikten sonra") bilerek yok: enerji kesme sayılırlarsa önkoşul uyarısı
 * bastırılır.
 */
const ENERJI_KES_TR_DE =
  /\b(?:netz)?stecker (?:\p{L}+ ){0,3}zieh(?:en|t|e)\b|\b(?:netz)?stecker (?:\p{L}+ ){0,4}gezogen (?:werden|sein)\b|\b(?:power(?: supply| cord)?|mains(?: supply)?|plug|machine|unit) (?:must|should|shall|has to|have to|needs? to|is to|are to) be (?:disconnected|switched off|turned off|shut off|isolated)\b|\bzieh(?:en|e) sie (?:\p{L}+ ){0,2}(?:netz)?stecker\b|\btrenn(?:en|e) sie (?:\p{L}+ ){0,3}vom (?:strom)?netz\b|\bvom (?:strom)?netz (?:zu |ge)?trenn\w*|\b(?:haupt|netz)schalter (?:\p{L}+ ){0,2}auf (?:aus|0|off)\b|\bstrom (?:\p{L}+ ){0,2}ab(?:schalten|zuschalten)\b|\bschalten sie (?:\p{L}+ ){0,3}strom ab\b|\b(?:elektrig\w*|elektrik\w*|enerji\w*|gucu|guc|akimi|akim) (?:\p{L}+ ){0,3}(?:kesin|kesiniz|kesilmeli\w*|kesilmis olmali\w*|kesilmesi (?:gerek|zorunlu|sart)\w*|kesmeniz gerek\w*)\b|\bfis(?:i|in|ini|leri|lerin|lerini) (?:\p{L}+ ){0,2}cek(?:in|iniz|ilmeli\w*|ilmis olmali\w*|ilmesi (?:gerek|zorunlu|sart)\w*)\b|\bprizden (?:\p{L}+ ){0,1}cek(?:in|iniz|ilmeli\w*)\b/u;
const ENERJI_KES = { test: (n: string) => ENERJI_KES_ESKI.test(n) || ENERJI_KES_TR_DE.test(n) };
/**
 * Olumsuzlanmış enerji kesme ("Do not turn OFF the power on the way of initializing operation", "Güncelleme sırasında fişi
 * çekmeyin", "Der Netzstecker darf während des Updates nicht gezogen werden") önlem değil, veri kaybı notudur. Yalnız kesme fiilleri için: "Do not connect the power plug until …" fişi çekili
 * tutmayı söyler, önlemdir; "fişi çekmeden temizlemeyin" de önlemdir ("-meden" listede yok).
 */
const OLUMSUZ_KESME =
  /\b(do not|don'?t|never|nie|niemals|nicht|asla)\s+(\p{L}+\s+){0,2}(turn|switch|shut|disconnect|unplug|ausschalten|abschalten|kapat\w*)|\b(?:fis\w*|elektrig\w*|elektrik\w*|enerji\w*|gucu|guc|akimi|salteri|makineyi|motoru)\s+(?:\p{L}+\s+){0,3}(?:cekmeyin\w*|cekmemeli\w*|kesmeyin\w*|kesmemeli\w*|kapatmayin\w*|kapatmamali\w*)\b|\b(?:nicht|nie|niemals)\s+(?:\p{L}+\s+){0,3}(?:gezogen|ziehen|getrennt|trennen)\b|\b(?:zieh|trenn)\w* sie (?:\p{L}+ ){0,4}(?:nicht|nie|niemals) (?:\p{L}+ ){0,2}(?:(?:netz)?stecker|vom (?:strom)?netz)\b/u;
/**
 * Geniş enerji kesme: makineyi/motoru/gücü kapatma, kontak anahtarını alma ("Turn off tractor engine and remove key", "turn
 * unit off and disconnect it from power source before cleaning"). Sıradan işletme adımı da olabilir ("When cut is complete,
 * turn saw OFF", "Turn OFF the power switch, and turn ON the power switch again"): uyarı sayılması için önlem bağlamı gerekir
 * (`ONLEM_BAGLAMI`); bilinen uyarı cümlesinin türünü belirlemede (`enerjiKesmeUyarisi`) bağlamsız kullanılır.
 */
const ENERJI_KES_GENIS =
  /\b(turn|switch|shut) (off|down) (the )?(main )?(power( switch| supply)?|machine|unit|engine|motor|compressor|tractor( engine)?|printer|saw|electrical (power|supply|and air supplies)|air (and electrical )?supply)\b|\b(turn|switch|shut) (the )?(main )?(power( switch)?|machine|unit|engine|motor|compressor|tractor( engine)?|printer|saw) (off|down)\b|\bremove (the )?(ignition |tractor )?key\b|\b(schalten sie|den|die) (\p{L}+ ){0,2}(netzschalter|hauptschalter|maschine|motor) aus\b|\b(netzschalter|hauptschalter|motor|maschine) aus(schalten|geschaltet|zuschalten)\b|\b(gucu|makineyi|motoru|salteri|kontagi|ana salteri) kapat\w*|\bkontak anahtarini (cikar|al)\w*/u;
/** Önlem bağlamı: "before …", "until … completed", "be sure", "always", kontak anahtarını alma, soğumasını/durmasını bekleme. */
const ONLEM_BAGLAMI =
  /\b(before|prior to|until \p{L}+ (\p{L}+ )?(has been |is |are )?(completed|finished)|be sure|make sure|always|remove (the )?(ignition |tractor )?keys?|allow (it|the \p{L}+|\p{L}+) to (cool|stop|come to a (complete )?stop)|let (it|the \p{L}+) cool)\b/u;
/** Cümle enerji kesme önlemi mi (olumsuzlanmış kesme hariç; geniş kalıp yalnız önlem bağlamıyla). */
function enerjiKes(n: string): boolean {
  if (OLUMSUZ_KESME.test(n)) return false;
  return ENERJI_KES.test(n) || (ENERJI_KES_GENIS.test(n) && ONLEM_BAGLAMI.test(n));
}

/**
 * Cümle sınırı: satır sonu ya da nokta/ünlem/soru işaretinden sonra büyük harf, rakam ya da madde işareti. U+FFFD: bozuk
 * glifli PDF'lerde (Avantco) nokta yerine geçen karakter.
 */
// Madde imi: "•", Windows-1252'den kalan U+0095 (ABI: ". \x95 Do not operate unless …" 514 karakterlik tek "cümle" oluyor, şeritte
// 240 karakterde kesilince yasak kayboluyordu) ve "■" (JUKI DE).
export const CUMLE =
  /\n+|(?<=[.!?�])\s+(?=[\p{Lu}\d"„“(•\u0095\u25a0\-–])|(?<!\b(?:WARNING|Warning|CAUTION|Caution|DANGER|Danger|NOTE|Note|NOTICE|Notice|IMPORTANT|Important|WARNUNG|Warnung|VORSICHT|Vorsicht|GEFAHR|Gefahr|ACHTUNG|Achtung|HINWEIS|Hinweis|UYARI|Uyarı|DİKKAT|Dikkat|TEHLİKE|Tehlike|NOT|Not)\s*[:!–-]?)\s+(?=[•\u0095\u25a0]\s)/u;

/**
 * Satır sonunda tek başına duran, iki nokta üst üste ya da tireyle biten uyarı etiketi ("8. Lubrication WarNING :", "… power
 * switch cover. WarNING :"): kılavuz uyarının maddelerini alt satırlara numaralı yazmıştır. Noktalamasız satır sonu etiketi
 * ("… Wash hands after handling. WARNING") sayılmaz: EMAX gibi kılavuzlarda etiket kutusu uyarı metninden SONRA okunur ve
 * alttaki satırlar sıradan adımlardır ("Drain oil completely.", arıza tablosu satırları).
 */
const SON_ETIKET = trHarf(/(^|[\s.:;)])(warning|caution|danger|uyar[iı]|dikkat|tehlike|warnung|warnhinweis|vorsicht|gefahr|achtung)\s*[:：–—-]\s*$/iu);

/** Cümle içindeki her noktalamalı etiketin başı (bölme sınırı). */
const ETIKET_SINIRI = trHarf(/(?<=\s)(?=(?:warning|caution|danger|uyarı|dikkat|tehlike|warnung|warnhinweis|vorsicht|gefahr|achtung)\s*[:–—-]\s)/iu);

/** Etiketin önündeki Türkçe yasak/durdurma ("çalıştırılmaz", "durdurun"): `ONLEM` bu biçimleri tanımaz. */
const ON_YASAK = /\w(?:maz|mez)\b|\b(?:durdur|kapat)\w*/;

/** Metnin sonunda kalan yalın etiket ("They are defined as follows: DANGER"): kendi başına uyarı değildir. */
const SONDAKI_ETIKET = trHarf(/\s*(?<!\p{L})(?:warning|caution|danger|uyarı|dikkat|tehlike|warnung|warnhinweis|vorsicht|gefahr|achtung)\s*$/iu);

/** Satırın madde biçimi: "1." / "1)" / madde işareti; değilse null. */
function maddeBicimi(satir: string): string | null {
  const m = /^\s*(?:\d{1,2}([.)])\s|([•▪●])\s?)/u.exec(satir);
  if (!m) return null;
  return m[2] ? "•" : (m[1] ?? null);
}

/**
 * Metni cümlelere böler (CUMLE sınırıyla) ve her cümleye etiket kapsamını işler: satır sonundaki tek başına etiketin hemen
 * altındaki aynı biçimli madde satırlarının ilk cümlesi etiketlidir; biçim değişince ya da maddesiz satır
 * gelince kapsam biter (JUKI "8. Lubrication": üç uyarı maddesinden sonra "1) Before starting…" adımları başlar).
 * 2026-12-15: canlı ölçüm t1a, JUKI yağlama sorusunda "fişi yağlama bitene kadar takmayın" uyarısı ayıklanmıyordu.
 */
function etiketKapsamliCumleler(metin: string): { ham: string; etiketli: boolean }[] {
  const sonuc: { ham: string; etiketli: boolean }[] = [];
  /** null: kapsam yok; "": etiket görüldü, biçim ilk maddeyle belirlenecek; diğer: kapsamdaki madde biçimi. */
  let kapsam: string | null = null;
  for (const satir of metin.split(/\n+/)) {
    const bicim = maddeBicimi(satir);
    if (kapsam !== null && bicim !== null && (kapsam === "" || bicim === kapsam)) kapsam = bicim;
    else kapsam = null;
    // Yalnızca maddenin ilk cümlesi etiketlidir: PDF okuması maddenin ardına sonraki paragrafı/şekil yazısını aynı satıra
    // ekleyebiliyor ("• … before handling the devices. Following connectors are prepared on the front face of MAIN board.").
    // Cümle sınırı madde numarasını ayrı parçaya böler ("2." + "To prevent …"): numara parçası sayılmaz.
    let ilk = kapsam !== null;
    for (const ham of satir.split(CUMLE)) {
      const yalnizNumara = /^\s*(\d{1,2}[.)]|[•▪●])?\s*$/u.test(ham);
      sonuc.push({ ham, etiketli: ilk && !yalnizNumara });
      if (!yalnizNumara) ilk = false;
    }
    if (SON_ETIKET.test(satir.trim())) kapsam = "";
  }
  return sonuc;
}

/**
 * Düzleşmiş tablo (arıza tablosu, menü ağacı, parça/etiket listesi, kapasite tablosu): PDF okumasında hücreler noktalamasız tek
 * "cümle" olur ve başka hücrelerden tehlike + önlem sözcüğü toplar (3M s.32 "Troubleshooting Guide Problem Drive belts do not
 * convey boxes … Electrical disconnect …", Prusa menü ağacı, JUKI işlev tablosu, EMAX yağ kapasiteleri, 3M etiket takımı).
 * Kırmızı şeritte anlamsızdır, uyarı değildir. Yalnız şeritte zaten kesilecek uzunlukta (> 240 karakter): 100 sözcükte 3'ten az
 * noktalama ya da sözcüklerin dörtte biri sayı. Uyarı etiketiyle başlayan, eklenmiş uyarı ("⚠ …") ya da ilk 150 karakterinde
 * yaralanma/ölüm söyleyen metin tablo sayılmaz (şüphede uyar). Tablodaki tehlikeli adım uyarısız talimat olarak kalır: emniyet
 * ağı ve yayın öncesi eksik uyarı denetimi onu yine görür.
 */
export function tabloBlogu(cumle: string): boolean {
  const c = cumle.replace(/\s+/g, " ").trim();
  if (c.length <= 240 || c.startsWith("⚠")) return false;
  if (ETIKET.test(normalize(c)) || SONUC.test(normalize(c.slice(0, 150)))) return false;
  const tok = c.split(" ");
  const noktalama = (c.match(/[.!?;:,]/g) ?? []).length;
  const sayi = tok.filter((t) => /^\d/.test(t)).length;
  return noktalama / tok.length < 0.03 || sayi / tok.length >= 0.25;
}

/** Düzleşmiş tablonun içindeki BÜYÜK HARF uyarı etiketi dizisi ("CAUTION NOTICE", "WARNUNG:"); sonuncusundan sonrası uyarı adayı. */
const TABLO_SONU_ETIKET =
  /(?:(?<!\p{L})(?:WARNING|CAUTION|DANGER|NOTICE|IMPORTANT|WARNUNG|VORSICHT|GEFAHR|ACHTUNG|HINWEIS|WICHTIG|UYARI|DİKKAT|DIKKAT|TEHLİKE|TEHLIKE|ÖNEMLİ|ONEMLI)(?!\p{L})[\s:!–—-]*)+/gu;

/** Bir metnin uyarı cümleleri (özgün biçimiyle, sırayla, yinelenmeden). */
/** Arıza tablosu satırında yasak ("never touch", "do not open", "nicht berühren", "asla"). */
const TABLO_YASAK =
  /\b(?:do not|don'?t|never|must not|nicht|niemals|asla|sakin|kesinlikle|yasak\w*|eldiven\w*|gozlu[kg]\w*|kilitleyin(?:iz)?|\w+(?:mayin|meyin)(?:iz)?|\w+(?:mamali|memeli)\w*)\b/;
/** Arıza tablosu satırının belirti hücresi ("Problem:", "Symptom:", "Störung:", "Arıza:"), satır başında. */
const ARIZA_SATIRI = trHarf(/^(?:[^|]{0,60}\s)?(?:problem|symptom|fault|trouble|störung|fehler|arıza|sorun|belirti)\s*:/iu);
/** Arıza tablosu satırının belirti hücresi ("Belirti: Metalik ses | Neden: …" -> "Metalik ses"); satır değilse null. */
export function arizaBelirtisi(cumle: string): string | null {
  const m = ARIZA_SATIRI.exec(cumle);
  if (!m || !cumle.includes("|")) return null;
  return cumle.slice(m.index + m[0].length).split("|")[0].trim();
}
export function uyariCumleleri(metin: string): string[] {
  const goruldu = new Set<string>();
  const sonuc: string[] = [];
  /** Etiketin önünde kalan metnin kendi uyarısı kaybolmaz (emniyet incelemesi 2026-12-25: "Sıcak yüzeye dokunmayın DİKKAT: …"). */
  const ekle = (parca: string): number => {
    const bulunan = uyariCumleleri(parca);
    for (const u of bulunan) {
      const k = ` ${normalize(u)} `;
      if (!goruldu.has(k)) sonuc.push(u);
      goruldu.add(k);
    }
    return bulunan.length;
  };
  for (const { ham, etiketli } of etiketKapsamliCumleler(metin)) {
    let c = ham.replace(/\s+/g, " ").trim();
    // Etiket cümlenin ortasındaysa önündeki başlık/içindekiler kırıntısı atılır: "TAPE WEB ALIGNMENT – Section II, Page 11
    // … WARNING – Turn air supply … off", "Figure 4-1 – Frame Lubrication Points WARNING – Turn off …".
    const etiket = ORTA_ETIKET.exec(c);
    // Yalnızca büyük harfle başlayan etiket ("WARNING –", "WarNING :"); düz yazıdaki "must exercise caution - consult" değil.
    // "⚠ EK UYARI:" (denetimde eklenen uyarı) olduğu gibi kalır.
    if (etiket?.[1] && !c.startsWith("⚠") && /\p{Lu}/u.test(c[etiket[1].length] ?? "")) {
      const on = etiket[1].trim().replace(SONDAKI_ETIKET, "");
      // Önündeki metin önlem/yasak taşıyor ama tek başına uyarı sayılmıyorsa ("Kapağa su dökmeyin DİKKAT – …") cümle bölünmez.
      const kuyruk = c.slice(etiket[1].length);
      const nOn = ` ${normalize(on)} `;
      const onUyari = ekle(on) > 0;
      if (uyariCumleleri(kuyruk).length > 0) {
        if (onUyari || !(ON_YASAK.test(nOn) || ONLEM.some((re) => re.test(nOn)))) c = kuyruk;
        else {
          // Kuyruk zaten uyarı: bütün cümle gösterilir, öndeki sözcük ("Avoid damage WARNING – high voltage") onu süzgeçte düşürmesin.
          const k = ` ${normalize(c)} `;
          if (!goruldu.has(k)) sonuc.push(c);
          goruldu.add(k);
          continue;
        }
      } else {
        // Kuyruk tek başına uyarı değil: içindeki sonraki etiketler ayrı denenir; hiçbir parça uyarı vermezse cümle kesilmez.
        const sonraki = kuyruk.split(ETIKET_SINIRI).slice(1).map((x) => ekle(x.trim()));
        if (onUyari || sonraki.some((x) => x > 0) || etiketli) c = kuyruk;
      }
    }
    if (tabloBlogu(c)) {
      // Tablo hücrelerinin ardına yapışmış BÜYÜK HARF uyarı etiketi ("… 175 – 200 HP – 80 liters (21 gal) CAUTION NOTICE DO NOT
      // OVERFILL."): etiketten sonrası uyarı adayıdır, tablo kısmı atılır (emniyet incelemesi 2026-12-15, D1).
      const etiketler = [...c.matchAll(TABLO_SONU_ETIKET)];
      const son = etiketler.at(-1);
      if (!son || son.index === undefined) continue;
      // Son etiketten önceki etiketlerin metni de uyarı adayıdır ("… DİKKAT KAPAĞI AÇMAYIN … ÖNEMLİ: …").
      etiketler.slice(0, -1).forEach((e, i) => ekle(c.slice(e.index, etiketler[i + 1].index).trim()));
      c = c.slice(son.index).trim();
      if (tabloBlogu(c)) continue;
    }
    if (c.length < 12) continue;
    // Şekil etiketleri çift okunmuş ("ON ON OFF OFF LOCK LOCK OUT OUT", RIDGID Şekil 43): cümle değildir. Etiketler
    // gerçek uyarının sonuna yapışmışsa uyarı kalır: yalnızca sözcüklerin çoğu ikiliyse atılır.
    const ikili = (normalize(c).match(/\b(\p{L}{2,}) \1\b/gu) ?? []).length;
    if (ikili >= 3 && ikili * 2 >= (normalize(c).match(/\p{L}{2,}/gu) ?? []).length * 0.7) continue;
    // Arıza tablosu satırı ("Problem: Black residue on belt guards | Possible cause 3: … | Resolution 3: Replace belts") uyarı
    // değil, belirti-neden-çözüm satırıdır; işaret sözcüğü (WARNING, CAUTION…) taşımıyorsa sayılmaz (canlı ölçüm v0.1.73: EMAX
    // "air pressure is low" cevabının şeridinde bu satır kılavuz uyarısı diye gösterildi). Satırın adımı önkoşul ve tehlikeli
    // adım denetiminde yine görülür.
    // Sonuç (yanık, çarpılma, yaralanma), yasak ya da enerji kesme söyleyen satır uyarı olarak kalır (güvenlik denetçisi
    // 2026-12-21, B4: "Resolution: Let cool; never touch, burns may result").
    let satirYasagi = false;
    if (ARIZA_SATIRI.test(c) && c.includes("|")) {
      const na = ` ${normalize(c)} `;
      satirYasagi = TABLO_YASAK.test(na) || KILITLEME.test(na) || KORUYUCU.test(na) || /\bmakine\w* durdur\w*/.test(na);
      if (!ISARET.test(na) && !SONUC.test(na) && !enerjiKes(na) && !satirYasagi) continue;
    }
    // "thermal shock" malzeme gerilmesidir, elektrik çarpması değil ("The heated bed … reduce the thermal shock on the filament").
    // Cam/seramik kırılması ya da sıcak yüzey söz konusuysa kesilme/yanık riskidir, değiştirilmez (emniyet incelemesi 2026-12-11).
    const n0 = ` ${normalize(c)} `;
    // "Warning sound "blips"", "warning lamp", "Warnton": makinenin sinyali, işaret sözcüğü değil (canlı v0.1.96, JUKI).
    // Büyük harfli etiket ("WARNING Light from the arc may cause blindness") işaret sözcüğü olarak kalır (güvenlik denetçisi, Ö1).
    const n1 = /\b(?:WARNING|CAUTION)\b/.test(c) ? n0 : n0.replace(/\b(?:warning|caution) (sounds?|tones?|beeps?|buzzers?|lamps?|lights?|signals?|messages?|displays?)\b/g, "$1");
    const n = KIRILMA.test(n0) ? n1 : n1.replace(/\b(thermal|thermischer?|termal) (shock|schock|sok)\b/g, "$1 stress");
    // Yalnızca işaret sözcüğü ya da tablo kırıntısı ("(caution) 1.", "Black 3 WARNING :") uyarı cümlesi değildir.
    const sozcuk = n.replace(ISARET_TUM, " ").match(/\p{L}{2,}/gu) ?? [];
    if (sozcuk.length < 2) continue;
    // Uyarı olmayanlar (canlı ölçüm 2026-12-10): bilgi notu; insana tehlike söylemeyen mala zarar notu ("voltage drop will
    // … overheat the motor", "Avoid overheating blade tips"); kurulum doğrulama talimatı ("make sure all fuses are functioning").
    // Koruyucu donanım, LOTO ve enerji kesme her zaman uyarıdır.
    // LOTO düzeneğinden söz eden bilgi notu ("provisions for lock out") talimat değildir; enerji kesme ve koruyucu donanım kalır.
    if (TANIM.test(n)) continue;
    if (BILGI.test(n) && !SONUC.test(n) && !KORUYUCU.test(n) && !enerjiKes(n)) continue;
    const kesin = KORUYUCU.test(n) || KILITLEME.test(n) || enerjiKes(n);
    if (!kesin && !SONUC.test(n)) {
      // Basınç, kimyasal, hareketli parça ve emniyet iptali mala zarar cümlesinde de insana tehlikedir ("do not open while under
      // pressure, the seal may be damaged"). Elektrik/sıcak türü burada sayılmaz: "voltage drop will overheat the motor" mal notudur.
      const insanaRisk = riskTurleri(c).some((t) => t === "basinc" || t === "kimyasal" || t === "hareketli" || t === "emniyet");
      // Yasak taşıyan arıza satırında "Arıza:" etiketi mala zarar sözcüğü sayılmaz.
      if (!satirYasagi && MAL_ZARARI.test(n) && !INSAN_TEHLIKESI.test(n) && !DOGRULAMA_ISTISNA.test(n) && !insanaRisk) continue;
      // Risk sözlüğü (basınç, gerilim, sıcak yüzey/buhar, kimyasal, beklenmedik çalışma…) da tutarsa veri notu değil uyarıdır.
      if (VERI_KAYBI.test(n) && !INSAN_TEHLIKESI.test(n) && !HAREKET.test(n) && !detectRisk(c)) continue;
      if (DOGRULAMA.test(n) && !DOGRULAMA_ISTISNA.test(n) && !etiketli && !ETIKET.test(n)) continue;
    }
    const icerik = kesin || (detectRisk(c) && ONLEM.some((re) => re.test(n)));
    // İşaret sözcüğü tek başına yetmez: "E220 Grease-up warning", "warning sound", "(caution) malfunction will be caused"
    // güvenlik uyarısı değildir (ANSI Z535: mala zarar NOTICE). İşaretli cümle tehlike, yaralanma sonucu ya da önlem/yasak taşımalı.
    // Ayrı satırdaki etiketin altındaki madde etiketlidir: "WarNING :" + "1. Do not connect the power plug until …".
    const uyari =
      icerik ||
      ((etiketli || ISARET.test(n)) &&
        // Türkçe yasak iki sözcükle tamdır ("DİKKAT: ELİNİZİ SOKMAYIN").
        (sozcuk.length >= 3 || /\w(?:mayin|meyin)(?:iz)?\b/.test(n)) &&
        (etiketli || detectRisk(c) || SONUC.test(n) || ONLEM.some((re) => re.test(n)) || ETIKET.test(n)));
    if (uyari && !goruldu.has(n)) {
      goruldu.add(n);
      sonuc.push(c);
    }
  }
  return sonuc;
}

/**
 * Gösterimin asla kırpmadığı içerik (başta ya da atılacak kuyrukta geçerse metin olduğu gibi kalır): uyarı işareti, olumsuzlama ve
 * yasak, kip ve önlem fiilleri (tr/en/de), tehlikenin adı. Emniyet incelemesi 2026-12-15: "LASER RADIATION Do not look into the
 * beam." tehlikenin adını, "ALLOW MACHINE TO COOL BEFORE TOUCHING …" önlemi, "… when oper- 1 2 3 Keep bystanders away." kuyruktaki
 * emri kaybetmesin. Liste bilerek geniştir: yanlış pozitif yalnızca çirkin ama eksiksiz gösterim demektir.
 */
const KORUNAN =
  /\b(warning|caution|danger|notice|note|important|attention|uyari|dikkat|tehlike|onemli|not|warnung|warnhinweis|vorsicht|gefahr|achtung|hinweis|wichtig|never|no|do|does|don'?t|doesn'?t|cannot|can'?t|won'?t|always|must|only|keep|stop|wear|wait|allow|avoid|ensure|make sure|unplug|disconnect|lock\w*|switch\w*|turn\w*|shut\w*|before|until|while|nie|niemals|nicht|kein\w*|ohne|verboten|immer|stets|nur|muss\w*|tragen|halten|warten|bevor|ausschalten|abschalten|trennen|asla|mutlaka|daima|sakin\w*|yasak\w*|yalnizca|sadece|hicbir|once\w*|bekle\w*|kapat\w*|cek\w*|\w+(ma|me)(yin|yiniz|mali|meli|malidir|melidir)|hazard\w*|gefahr\w*|tehlik\w*|sharp|scharf\w*|keskin|laser|radiat\w*|strahl\w*|explo\w*|patla\w*|fire|feuer\w*|brand\w*|yangin\w*|burn\w*|verbrenn\w*|yanik\w*|shock\w*|schlag\w*|carp\w*|crush\w*|quetsch\w*|ezil\w*|sikis\w*|entangl\w*|einzug\w*|kickback\w*|ruckschlag\w*|cut\w*|schnitt\w*|schneid\w*|kesi\w*|fall\w*|sturz\w*|slip\w*|rutsch\w*|pinch\w*|einklemm\w*|noise|larm\w*|gurultu\w*|dust|staub\w*|fume\w*|dampf\w*|buhar\w*|steam|toxic|gift\w*|zehir\w*|chemi\w*|kimya\w*)\b/;
/** Gösterimin kırpabileceği metin mi: korunan sözcük de risk sözlüğü de tutmuyor. */
/** Metin kırpılabilir mi: yasak/olumsuzlama, kip, önlem fiili, tehlike adı ya da risk taşımıyorsa (şerit gösterimi ve kısaltma). */
export const kirpilabilir = (t: string) => !KORUNAN.test(normalize(t)) && !detectRisk(t);
/** Bölüm başlığının karşılaştırma biçimi: baştaki numara ve devam eki atılır ("6. SCHMIERUNG (part 2)" = "schmierung"). */
const baslikBicimi = (t: string) =>
  normalize(t)
    .replace(/^\s*\d{1,3}[.)]\s*/, "")
    .replace(/\s*\((part|teil|bolum|continued|fortsetzung|devam)(\s*\d+)?\)\s*$/g, "")
    .replace(/\s+/g, " ")
    .trim();
/** Kesik sözcükten sonra atılan bağlaç/dolgu sözcükleri ("… ausgeschaltet und sich vergewis-" → "… ausgeschaltet …"). */
const SON_DOLGU = /(?:[\s,;:–—-]+(?:und|oder|sich|die|der|das|den|dem|and|or|the|a|an|to|ve|veya|ile))+[\s,;:–—-]*$/iu;

/**
 * Uyarının şeritte gösterilen biçimi (yalnız gösterim: ayıklama, eşleştirme ve kayıt özgün metinle yapılır). PDF okumasının
 * cümleye kattığı başlık ve şekil artığı atılır (canlı ölçüm 2026-12-15: JUKI DE'nin her uyarısı şeritte "NADEL-GREIFER-BEZIEHUNG
 * Um durch … und sich vergewis- 1 4 3 5 A B 2 C D A B 0.04 -…" görünüyordu; 647 uyarının 22'si). Kurallar dar ve tutucudur
 * (emniyet incelemesi 2026-12-15):
 * (1) Baştaki BÜYÜK HARF metin yalnızca parçanın KENDİ bölüm başlığıysa atılır (`bolum`; verilmezse baş hiç atılmaz) ve ardından
 *     büyük harfle başlayan olağan bir sözcük gelmelidir. Uyarı işareti, yasak, kip/önlem fiili ya da tehlikenin adını taşıyan
 *     başlık atılmaz ("KICKBACKS Kickbacks can …" olduğu gibi kalır).
 * (2) Satır sonunda bölünmüş sözcüğün devamı küçük harfle başlamıyorsa (devamı PDF'te kaybolmuş, ardından şekil etiketleri ya da
 *     sonraki bölümün metni gelmiş) metin bölünmüş sözcükten önce kesilir ve "…" eklenir. Atılan kuyruk korunan bir sözcük ya da
 *     risk taşıyorsa, kalan metin kısalıyorsa ya da ardından olağan bir sözcük geliyorsa ("Sicherheits- Hinweise") kesilmez.
 * Gösterim hiçbir zaman bir yasağı, önlemi ya da tehlikenin adını gizlemez; yalnız baştan ve sondan kırpar, metin eklemez.
 */
export function uyariGosterimi(metin: string, bolum?: string): string {
  let s = metin.replace(/\s+/g, " ").trim();
  const bas = /^(?:\d{1,3}[.)]\s*)?((?:[\p{Lu}\d(][\p{Lu}\d()/&'’.-]*\s+){1,6})(?=\p{Lu}\p{Ll})/u.exec(s);
  if (bas && bolum && baslikBicimi(bas[1]) !== "" && baslikBicimi(bas[1]) === baslikBicimi(bolum)) {
    const sozcukler = bas[1].trim().split(" ");
    const buyuk = sozcukler.every((w) => (w.match(/\p{Lu}/gu) ?? []).length >= 2 || /^[\d()/.-]+$/.test(w));
    const harf = (bas[1].match(/\p{Lu}/gu) ?? []).length;
    if (buyuk && harf >= 4 && kirpilabilir(bas[1])) s = s.slice(bas[0].length);
  }
  // Sonraki maddenin harfi cümlenin ardına yapışmış ("… may cause serious injury. k.").
  s = s.replace(/(?<=[.!?])\s+[a-z][.)]$/u, "");
  // Biten uyarı cümlesinin ardındaki şekil etiketleri ve şekle ait metin ("… sewing machine. a C b 1 c 1 B A a Moving knife …"):
  // yalnız kalan kısım kendi başına uyarıysa ve atılan kısım uyarı değilse.
  const sekil = /(?<=[.!?])\s+(?=(?:[\p{L}\d]\s+){5,})/u.exec(s);
  if (sekil && uyariCumleleri(s.slice(0, sekil.index)).length > 0 && uyariCumleleri(s.slice(sekil.index)).length === 0) s = `${s.slice(0, sekil.index)}…`;
  const kesik = /(?<=\s)\p{L}*\p{Ll}\p{Ll}-(?:\s+(?=[^\p{Ll}\s])(?!\p{Lu}\p{Ll})|\s*$)/u.exec(s);
  if (kesik) {
    const kalan = s.slice(0, kesik.index).replace(SON_DOLGU, "").trimEnd();
    const atilan = s.slice(kalan.length);
    if (kalan.length >= 40 && kalan.length >= s.length * 0.4 && kirpilabilir(atilan)) s = `${kalan}…`;
  }
  return s;
}

/** Kendi başına anlamı olmayan uyarı: neyin yasak olduğu önceki cümlede ("Doing so will VOID YOUR WARRANTY and may cause fire"). */
export const ONCEKINE_BAGLI = trHarf(/^(?:doing (?:so|this)|failure to do (?:so|this)|otherwise|this (?:can|may|will|could)|andernfalls|ansonsten|sonst|bei nichtbeachtung|dies kann|aksi (?:halde|takdirde|durumda)|bunu yapmak)(?!\p{L})/iu);
const YASAK_SOZU = /\b(?:never|do not|don.?t|must not|cannot|avoid|only|nie|niemals|nicht|keine?[nmrs]?|nur|asla|yalnizca|sadece)\b|\w(?:mayin|meyin)(?:iz)?\b/;
/** Cümle ne yapılacağını kendisi söylüyor (tehlikenin adı yetmez). */
export const KENDI_ONLEMI = /\b(?:never|do not|don.?t|must|always|avoid|make sure|be sure|ensure|keep|wear|unplug|disconnect|turn|before|after|not to|careful|nie|niemals|nicht|immer|stets|bevor|vor|tragen|sicherstellen|asla|mutlaka|once|sonra|sakin|emin olun)\b|\w(?:mayin|meyin)(?:iz)?\b/;
/** İşaretin ardından yalnızca tehlikeyi söyleyen cümle ("(caution) This work poses a risk of electric shock."). */
const ONLEM_CUMLESI = trHarf(/^(?:be sure|make sure|do not|never|always|wait|ensure|nicht|niemals|unbedingt|stellen sie sicher|mutlaka|asla)(?!\p{L})/iu);
/**
 * Şeritte gösterilecek bağlam (yalnız gösterim; eşleştirme ve kayıt `metin` ile): bağlı uyarının önceki cümlesi, önlem söylemeyen
 * işaretli uyarının hemen ardındaki önlem cümlesi. Anlamsal denetim v0.1.94: "Doing so will … cause fire" uyarısı "fişe takın"
 * cevabının üstünde fişe takmayı yasaklıyor gibi okunuyordu; sigorta uyarısı "LED 3 sönünce çıkarın" cümlesini göstermiyordu.
 */
export function baglamliGosterim(metin: string, sirali: string[], icerik: string): { gosterim?: string; eksik?: true } {
  const i = sirali.findIndex((x) => x === metin || x.endsWith(metin));
  if (i < 0) return {};
  // Kılavuzda birebir ve bitişik geçmeyen birleşim gösterilmez (araya başka metin girmiş olabilir).
  const bitisik = (x: string) => (icerik.replace(/\s+/g, " ").includes(x) ? { gosterim: x } : {});
  const uygun = (x: string | undefined): x is string => !!x && !ekUyariVar(x) && !ekUyariVar(metin) && x.length >= 8 && x.length <= 300 && !tabloBlogu(x);
  // Önceki cümle yasağı kendisi söylemeli: "Never do any of the following: • Run the motor with the cover removed. Doing so …"
  // listesinde madde tek başına emir gibi okunur, eklenmez (güvenlik denetçisi).
  if (ONCEKINE_BAGLI.test(metin) && uygun(sirali[i - 1]) && YASAK_SOZU.test(normalize(sirali[i - 1]))) return bitisik(`${sirali[i - 1]} ${metin}`);
  // Yalnızca giriş ("To reduce the risk of serious injury:", "… unplug machine from electrical power:"): ne yapılacağı ilk maddededir.
  if (/:$/.test(metin) && uygun(sirali[i + 1])) {
    const duz = icerik.replace(/\s+/g, " ");
    const yer = duz.indexOf(metin);
    const m = yer < 0 ? null : /^\s*(?:(?:\d{1,2}|[a-z])[.)]|[•●▪-])?\s*/u.exec(duz.slice(yer + metin.length));
    const bas = yer + metin.length + (m?.[0].length ?? 0);
    if (yer >= 0 && duz.startsWith(sirali[i + 1], bas)) return { gosterim: duz.slice(yer, bas + sirali[i + 1].length), ...(sirali[i + 2] ? { eksik: true as const } : {}) };
  }
  const n = normalize(metin);
  if (ISARET.test(n) && !KENDI_ONLEMI.test(n) && !enerjiKes(n) && uygun(sirali[i + 1]) && ONLEM_CUMLESI.test(sirali[i + 1]))
    return bitisik(`${metin} ${sirali[i + 1]}`);
  return {};
}

/** "(part 2)" gibi devam ekini atar: aynı bölümün parçaları aynı ada iner. */
export function bolumAdi(baslik: string): string {
  return baslik
    .replace(/\s*\((part|teil|bölüm|bolum)\s*\d+\)\s*$/i, "")
    .trim()
    .toLowerCase();
}

/**
 * Bir parçaya uygulanan kılavuz uyarıları: parçanın kendi uyarı cümleleri + aynı bölümün HEMEN ÖNCEKİ parçasınınkiler
 * (uzun bölüm bölününce başındaki uyarı sonraki parçadaki adımlara da uyar). Daha geriye gidilmez: otomatik işlemede
 * yanlış birleşen dev "bölümler" (EMAX: bir başlık kılavuzun tamamını kapsıyor) her parçaya tüm uyarıları taşımasın.
 * `tum` sayfa + özgün sırayla olmalı (store böyle verir).
 */
export function parcaUyarilari(parca: ChunkRecord, tum: ChunkRecord[]): KilavuzUyarisi[] {
  const i = tum.findIndex((c) => c.id === parca.id);
  const onceki = i > 0 && bolumAdi(tum[i - 1].sectionTitle) === bolumAdi(parca.sectionTitle) ? [tum[i - 1]] : [];
  const sonuc: KilavuzUyarisi[] = [];
  const goruldu = new Set<string>();
  for (const c of [...onceki, parca]) {
    const sirali = cumleler(c.content).map((x) => x.replace(/\s+/g, " ").trim());
    for (const metin of uyariCumleleri(c.content)) {
      const k = normalize(metin);
      if (goruldu.has(k)) continue;
      goruldu.add(k);
      sonuc.push({
        metin,
        sayfa: c.pageStart,
        ...(c.pageEnd !== undefined && c.pageEnd > c.pageStart ? { sayfaBitis: c.pageEnd } : {}),
        parcaId: c.id,
        bolum: c.sectionTitle,
        ...baglamliGosterim(metin, sirali, c.content),
        turler: riskTurleri(metin),
      });
    }
  }
  return sonuc;
}

/** Kapatılınca enerjiyi kesen şey ("the power switch", "the saw", "tractor engine"): "-ed/-ing" kapatma biçimi yalnız bunlarla sayılır. */
const KAPATILAN =
  "(?:the |its |your |this |all )?(?:main |electrical |electric |sewing |tractor )?(?:power(?: switch| supply| source| cord)?|main switch|switch|machine|unit|engine|motor|compressor|saw|tractor|printer|equipment|tool|appliance|mains|supply|breaker|electricity)";
/** Önlem, yasak ya da uyarı işareti: basınç boşaltma, soğuma, koruyucu donanım dahil (tr/en/de, normalize metin; güvenlik incelemesi 2026-12-21). */
export const ONLEM_SOZU =
  /\b(?:never|not|cannot|don'?t|can'?t|mustn'?t|shouldn'?t|avoid|before|until|warning|caution|danger|important|reliev\w*|releas\w*|depressur\w*|vent|bleed|drain\w*|cool\w*|hot|wear|gloves?|glasses|goggles|qualified|nicht|niemals|nie|kein\w*|bevor|vor|bis|warnung|achtung|vorsicht|gefahr|wichtig|entlast\w*|ablassen|abkuhl\w*|heiss\w*|handschuh\w*|schutz\w*|fachkraft|asla|sakin|once|kadar|uyari|dikkat|tehlike|onemli|bosalt\w*|tahliye|sogu\w*|sicak\w*|eldiven\w*|gozluk\w*|koruyucu\w*|yasak\w*|yetkili)\b|\p{L}+m[ae](?:y[iu]n(?:[iu]z)?|m[ae]l[iu]\w*)\b/u;
/** ONLEM_SOZU dışında kalan uzak durma, bekleme, önkoşul ve tehlikeli durum sözleri. */
export const UZAK_DUR = /\b(?:keep|stay|clear of|away|precaution\w*|hazard\w*|injur\w*|lock\w*|tag|guard\w*|under (?:pressure|tension|load)|high voltage|burn\w*|only|first|authori[sz]ed|fernhalten|fern|unter (?:druck|spannung)|hochspannung|nur|zuerst|wait\w*|after|without|discharg\w*|empty|warten|nachdem|ohne|drucklos|spannungsfrei|olmadan|bekle\w*|sonra|uzak|altinda|yalnizca|sadece|mutlaka)\b/;

/**
 * Enerji kesme ya da kilitleme (LOTO) uyarısı mı: bakım adımlarının genel önlemi. Bilinen uyarı cümlesinin türü içindir. Emir
 * biçimi ("Turn off …", "Shut off compressor …") her nesneyle sayılır; "-ed/-ing" biçimi ise yalnız gücü kesen bir nesneyle (JUKI EN
 * s.49 "remove the cover after turning OFF the power switch", RIDGID "without first turning off the saw"). "Do not touch the nozzle
 * after the heater has been turned off" ya da "the fan is turned off" enerji kesme önlemi değildir (emniyet incelemesi
 * 2026-12-15): sayılsaydı cevabın elle iş adımı için "önce gücü kesin" önkoşul uyarısı bastırılırdı.
 */
export function enerjiKesmeUyarisi(metin: string): boolean {
  const n = ` ${normalize(metin)} `;
  if (OLUMSUZ_KESME.test(n)) return false;
  return (
    ENERJI_KES.test(n) ||
    ENERJI_KES_GENIS.test(n) ||
    KILITLEME.test(n) ||
    /\bpower off\b|(?<!\b(?:is|are|was|were|be|been|being|has|have|had|get|gets|got|after|when|once|while|until)\s)\b(switch|turn|shut) off\b/.test(n) ||
    new RegExp(`\\b(switch(ed|ing)|turn(ed|ing)|shut(ting)?) off ${KAPATILAN}\\b|\\b${KAPATILAN} (?:(?:is|are|was|were|be|been|being|gets?|should|must|shall|will|can|has|have|needs? to|has to)\\s+){0,3}(switched|turned|shut) off\\b`).test(n)
  );
}

/** Bekleme süresi söyleyen uyarı. */
const SURELI = /(?:wait|lapse|let|wart|bekle)[^.]{0,60}\d+\s*(?:minutes?|minuten?|dakika)|\d+\s*(?:minutes?|minuten?|dakika)[^.]{0,30}(?:elapse|wart|bekle)/i;
/** Kısa uyarı yalnız elektriği kesiyorsa kapsanır: "Shut off the gas supply." başka bir kaynaktır. */
const ELEKTRIK_KES = /^(?!.* (?:gas|water|fuel|oil|steam|hydraul\w*|pneumat\w*|wasser|dampf|druck\w*|su|gaz\w*|yakit) ).* (?:power|strom\w*|netz\w*|elektri\w*|electric\w*|guc\w*|salter\w*) /;
/** Uyarıyı belli bir işe, koşula ya da başka bir eyleme bağlayan sözcük. */
const ISE_BAGLI = / (?:before|after|when|while|until|if|and|then|only|never|not|plug|unplug|disconnect|lock|tag|air|bevor|vor|nach|wenn|und|erst|nicht|once|sonra|ve|eger|asla) /;

/**
 * Şeride en çok `n` uyarı (emniyet incelemesi 2026-12-15, Ö1): sıraya bakmadan ilk n'i almak, gösterilenler arasında olduğu için
 * önkoşul eklenmesini bastırmış enerji kesme (LOTO) uyarısını düşürebiliyordu. Öncelik: listenin ilki (önkoşul ya da LLM'in ilk
 * seçimi), ilk enerji kesme uyarısı, henüz kapsanmamış risk türü, kalanlar. Gösterim sırası listedeki sıradır. Düşenler `kalan`da
 * (şerit sayfalarını "kılavuzda başka uyarılar da var" diye yazar).
 */
export function seritUyarilari(liste: KilavuzUyarisi[], n: number, cevap = ""): { secilen: KilavuzUyarisi[]; kalan: KilavuzUyarisi[] } {
  if (liste.length <= n) return { secilen: liste, kalan: [] };
  // Cevapta zaten yazan uyarı yer kaplamaz: canlı v0.1.107, JUKI sigorta: "Press the OFF button …" (cevabın 1. adımı) yüzünden
  // "Be sure to remove the fuses after LED 3 has completely gone out" şeride sığmıyordu. Aynen, tek cümlede aranır.
  if (cevap) {
    const yalin = (t: string) => ` ${normalize(t).replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
    const cumle = cumleler(cevap).map(yalin);
    const yazili = (u: KilavuzUyarisi) => {
      // Bitişik ve olumsuzsuz: sözcük torbası "do not run; touch the belt" cümlesini "do not touch the belt" sayardı.
      const k = yalin(u.gosterim ?? u.metin);
      // "Gücü kapatın"dan ibaret uyarıyı, süresini de söyleyen enerji kesme uyarısı kapsar.
      if (enerjiKesmeUyarisi(u.metin) && k.trim().split(" ").length <= 14 && !ISE_BAGLI.test(k) && ELEKTRIK_KES.test(k) && liste.some((x) => x !== u && enerjiKesmeUyarisi(x.metin) && SURELI.test(x.metin))) return true;
      return k.trim() !== "" && cumle.some((c) => c.includes(k) && !/ (?:not|never|no|don t|nicht|nie|kein\w*|asla) /.test(c.slice(0, c.indexOf(k) + 1)));
    };
    const yazilmayan = liste.filter((u) => !yazili(u));
    const r = yazilmayan.length >= n && yazilmayan.length < liste.length ? seritUyarilari(yazilmayan, n) : null;
    // Yalnız önkoşul ya da yasak söyleyen uyarı öne geçer: "nozul sıcaktır" yerine "kablolar kolay kopar" gösterilmez.
    const eski = seritUyarilari(liste, n).secilen;
    if (r && (!eski.some((u) => enerjiKesmeUyarisi(u.metin)) || r.secilen.some((u) => enerjiKesmeUyarisi(u.metin))) && r.secilen.some((u) => !eski.includes(u) && /\b(?:after|until|before|unless|do not|don't|never|must not|erst|nachdem|bevor|nicht|nie|sonra|once|asla)\b/.test(normalize(u.gosterim ?? u.metin)))) {
      return { secilen: r.secilen, kalan: liste.filter((u) => !r.secilen.includes(u)) };
    }
  }
  const sec = new Set<KilavuzUyarisi>();
  const ekle = (u?: KilavuzUyarisi) => {
    if (u && sec.size < n) sec.add(u);
  };
  ekle(liste[0]);
  // Bekleme süresi söyleyen enerji kesme uyarısı önce ("after … a lapse of 5 minutes"): kısa olanı süreyi gizler (JUKI sigorta).
  const enerji = liste.filter((u) => enerjiKesmeUyarisi(u.metin));
  ekle(enerji.find((u) => SURELI.test(u.metin)) ?? enerji[0]);
  for (const u of liste) if (u.turler.some((t) => ![...sec].some((s) => s.turler.includes(t)))) ekle(u);
  for (const u of liste) ekle(u);
  return { secilen: liste.filter((u) => sec.has(u)), kalan: liste.filter((u) => !sec.has(u)) };
}

/** Metnin cümleleri (uyarı ayıklayıcıyla aynı sınır). */
export function cumleler(metin: string): string[] {
  return metin
    .split(CUMLE)
    .map((c) => c.replace(/\s+/g, " ").trim())
    .filter((c) => c.length >= 12);
}

// "complete/finish/perform/repeat": işi süre ya da tekrarla anlatan adım ("Complete the hook oil amount check within five
// seconds"); canlı ölçüm v0.1.71'de talimat sayılmadığı için el teması uyarısı kaçtı.
/** Talimat cümlesi mi: emir kipi (tr -In/-ın…, de "… Sie", en cümle ya da yan cümle başı fiil, "please check") ya da "you must". */
const EN_FIIL =
  "open|remove|disconnect|connect|replace|check|clean|adjust|loosen|tighten|insert|push|pull|heat|touch|lift|unscrew|screw|install|uninstall|detach|attach|reach|turn|switch|press|hold|drain|refill|fill|grease|oil|lubricate|cut|unload|load|place|put|take|release|bleed|reset|start|run|operate|power|plug|unplug|disassemble|assemble|wipe|spray|apply|use|set|move|slide|rotate|bend|change|repair|inspect|service|wait|let|keep|make|raise|lower|clamp|measure|mark|allow|align|secure|fasten|mount|dismount|unclamp|sharpen|grind|saw|drill|weld|tilt|feed|thread|wind|tension|cool|clear|flush|empty|refit|reinstall|reassemble|realign|shorten|trim|swap|stop|reduce|increase|decrease|shut|close|relieve|vent|depressurize|discharge|isolate|lock|unlock|engage|disengage|block|support|chain|wash|hose|rinse|blow|dry|tip|carry|ground|earth|complete|finish|perform|repeat";
/** Fiilden önceki zarf ("Slightly open the drain valve", "Then close it", "First relieve the pressure"). */
const EN_ZARF = "(?:(?:slightly|carefully|gently|firmly|slowly|then|first|now|always|next|finally|again|also)\\s+)?";
const EN_TALIMAT = new RegExp(`(^|[,;:]\\s*)(please\\s+)?${EN_ZARF}(${EN_FIIL})\\b`);
export function talimatMi(cumle: string, dil: "tr" | "en" | "de"): boolean {
  const n = normalize(cumle).replace(/^[\s\d.)•*\-–:]+/, "").trim();
  if (dil === "en") return EN_TALIMAT.test(n) || /\byou (must|should|need to|have to)\b/.test(n);
  // tr: cümle ya da yan cümle emirle BİTER ("sökün.", "açınız", "bekleyin;"); "gergin kayış" gibi sıfat emir sayılmaz
  if (dil === "tr") return /\p{L}{2,}(in|un|iniz|unuz)\s*([.!;,:]|$)/u.test(n.replace(/\b(icin|once|sonra|kadar)\b/g, ""));
  // de: "Öffnen Sie …", "… ist zu verwenden", mastarla biten adım ("Die Feststellschraube 1 lösen.")
  return (
    /^\p{L}+(en|n) sie\b/u.test(n) ||
    // Koşulun ardından emir ("Wenn die Drehrichtung umgekehrt ist, ändern Sie …"; canlı v0.1.79, Bosfor DE); ", können Sie …" izindir.
    /[,;:]\s*(?!(?:konnen|durfen|haben|sind|werden|wollen|mochten|konnten|wurden|hatten|waren) sie\b)\p{L}+(en|n) sie\b/u.test(n) ||
    /\b(mussen|sollten) sie\b/.test(n) ||
    /\bist zu \p{L}+en\b/u.test(n) ||
    /\p{L}{3,}(en|ern|eln)\s*[.:;!]?$/u.test(n)
  );
}

/**
 * Tehlike sözcüğü taşıyan talimat cümleleri (uyarı cümlesi olmayanlar): kılavuz bu adımı uyarısız anlatıyor.
 * Sohbette düz alıntıda emniyet ağıdır ("kılavuzda ayrı uyarı yok" uyarısı); yayın öncesi eksik uyarı denetiminin adayıdır.
 */
export function tehlikeliTalimatlar(metin: string, dil: "tr" | "en" | "de"): string[] {
  const uyarilar = new Set(uyariCumleleri(metin));
  const sonuc: string[] = [];
  for (const ham of metin.split(CUMLE)) {
    const c = ham.replace(/\s+/g, " ").trim();
    if (c.length < 12 || uyarilar.has(c) || sonuc.includes(c)) continue;
    if (talimatMi(c, dil) && (detectRisk(c) || cevapRiskli(c))) sonuc.push(c);
  }
  return sonuc;
}
/** Faz kablosu değiştirme adımı (`normalize` edilmiş metin; "fazla" değil). */
const FAZ_ISI = /\bfaz (?:kablo|uc|yer|sira)\w*|\bfazlarin\b|\bphased? (?:wire|cable|conductor|lead)s?\b|\b(?:two|2) phases\b|\bphasen(?:draht|leiter|kabel)?\w*/;
const UZMAN_KISI = /\b(?:uzman|yetkili|yetkin|kalifiye|ehliyetli|qualified|authori[sz]ed|skilled|licensed|qualifiziert\w*|autorisiert\w*|fachpersonal|fachkraft|fachkrafte\w*|elektrofach\w*)\b/;
const ELEKTRIK_SOZU = /\belektri\w*|\belectric\w*|\bpower (?:supply|connection)\w*|\bstrom\w*|\bwiring\b|\bnetzanschluss\w*/;
/**
 * Cevap kullanıcıya faz kablosu değiştirtiyor ama ne cevap ne de gösterilen uyarı bu işi uzmanın yapacağını söylüyor: kılavuzun
 * elektrik bağlantısını uzmana veren cümlesi (uyarı etiketi olmasa da), sayfasıyla. Yoksa null. Canlı v0.1.79: Almanca cevap
 * "ändern Sie die Position der zwei Phasendrähte" diyordu, kılavuzun "vom qualifizierten Fachpersonal" şartı görünmüyordu.
 */
export function fazUzmanUyarisi(talimatlar: string[], gosterilen: string, chunks: ChunkRecord[]): KilavuzUyarisi | null {
  if (!talimatlar.some((t) => FAZ_ISI.test(normalize(t)))) return null;
  const uzman = (t: string) => UZMAN_KISI.test(t) && ELEKTRIK_SOZU.test(t);
  if (cumleler(gosterilen).some((c) => uzman(normalize(c)))) return null;
  for (const c of chunks)
    for (const ham of cumleler(c.content)) {
      const metin = ham.replace(/^[-*•–]\s*/, "");
      if (metin.includes("|") || !uzman(normalize(metin))) continue;
      return {
        metin,
        sayfa: c.pageStart,
        ...(c.pageEnd !== undefined && c.pageEnd > c.pageStart ? { sayfaBitis: c.pageEnd } : {}),
        parcaId: c.id,
        bolum: c.sectionTitle,
        turler: ["elektrik"],
      };
    }
  return null;
}
/**
 * Önkoşul uyarısı (2026-12-15; canlı ölçüm t1a, usta seti: 10 kaçan uyarının 5'i). Kılavuzlar enerji kesme önkoşulunu çoğu
 * zaman işi anlatan yerde değil, bölüm başında ya da ayrı bir bölümde yazar: 3M "Turn air supply and electrical power off …
 * before beginning adjustments" (s.28, Adjustments), Prusa "disconnected from the power supply before performing any kind of
 * service" (s.6), ABI kavrama ayarında 1. adım "Turn off tractor engine and remove key". Arıza tablosundaki "Adjust centering
 * guides" ya da "Lubricate column bearings" cevabı bu önkoşulu taşımıyordu.
 * Kural: cevap kullanıcıya makine üzerinde elle bir iş yaptırıyorsa (ayar, yağlama, temizlik, parça sökme/değiştirme) ve
 * gösterilen uyarılar arasında enerji kesme yoksa, önce dayandığı bölümün kendi enerji kesme cümlesi (uyarı ya da adım), yoksa
 * kılavuzun kapsamı bu işi adlandıran enerji kesme uyarısı gösterilir. Menü/ayar ekranı işi ve sarf malzemesi (filament, USB,
 * kâğıt, kutu…) sayılmaz: "Unload the filament" ısıtılmış makinede yapılır, "fişi çekin" demek çelişki olur.
 */
export type IsTuru = "ayar" | "yaglama" | "temizlik" | "degistirme" | "baglanti";

/** İş fiilleri (normalize edilmiş metin; tr/en/de). */
const IS_FIILLERI: [IsTuru, RegExp][] = [
  [
    "ayar",
    /\b((?:raise|lower|reduce|increase|change|set) (?:the )?(?:\w+ ){0,2}(?:depth|height|angle)|(?:derinli\w*|yuksekli\w*) (?:artir\w*|azalt\w*|dusur\w*|yukselt\w*)|(?:tiefe|hohe) (?:verstell\w*|erhoh\w*|verringer\w*)|adjust\w*|readjust\w*|re-adjust\w*|realign\w*|align (the|both|each|it)\b|level(?:ing)? (?:the|both|each|it)\b|tension\w*|re-tension\w*|tighten\w*|retighten\w*|loosen\w*|reposition\w*|ayarla\w*|ayarini yap\w*|hizala\w*|gerdir\w*|sikin\w*|sikiniz|sikilastir\w*|gevset\w*|ortala\w*|konumlandir\w*|einstell\w*|einzustellen|eingestellt|justier\w*|ausricht\w*|ausgerichtet|nachstell\w*|nachspann\w*|spannen|gespannt|anziehen|angezogen|nachziehen|losen|gelost|zentrier\w*)\b/,
  ],
  [
    "yaglama",
    /\b(lubricat\w*|greas(e|ing)|oil (the|it|all|both|each)\b|(add|refill|top up|fill)\w* (some |the |more )?(oil|grease|gear oil|oil pan|gearbox\w*|reservoir)|yagla\w*|yag (ekle|doldur|koy|ilave)\w*|yagi (ekle|doldur|koy)\w*|doldurun\w*|schmier\w*|olen|geolt|ol (nach)?fullen|ol (ein)?fullen|nachfull\w*|auffull\w*)\b/,
  ],
  ["temizlik", /\b(clean\w*|wipe\w*|wash\w*|flush\w*|blow (out|off)|rinse\w*|temizle\w*|yikay\w*|yikayin|reinig\w*|abwisch\w*|sauber\w*|ausblas\w*)\b/],
  [
    "degistirme",
    /\b(replac\w*|install\w*|remov\w*|disassembl\w*|reassembl\w*|dismantl\w*|repair\w*|swap\w*|take (it |them )?(off|apart|out)|degistir\w*|sokun\w*|sokup|takin|takiniz|cikarin|cikariniz|cikartin|cikartiniz|onar\w*|monte edin\w*|ersetz\w*|austausch\w*|tauschen|wechseln|gewechselt|ausbau\w*|einbau\w*|demontier\w*|montier\w*|reparier\w*|abnehmen|entfern\w*)\b/,
  ],
  // Makinenin iç kablosu/konnektörü (canlı ölçüm v0.1.95, JUKI kaldırıcı: "Connect the cord properly" cevabı, kılavuzun s.56
  // "turn the power OFF, unplug … before connecting the connectors" uyarısı olmadan "ayrı uyarı yok" diyordu).
  [
    "baglanti",
    /\b(?:re-?connect|connect|disconnect|unplug|plug in|re-?seat|insert|attach|detach|unhook|remov|pull(?: out| off)?|chang|set|mov)(?:e|es|ed|ing|s|ting)?\b[^.;]{0,50}\b(?:connectors?|cords?|cables?|wires?|wiring|harness(?:es)?|jumpers?|plugs?|terminals?|cn ?\d+)\b|\b(?:connectors?|cords?|cables?|wires?|jumpers?|cn ?\d+)\b[^.;]{0,30}\b(?:be|is|are) (?:properly |correctly |firmly )?(?:re|dis)?connected\b|\b(?:kon+ektor|kablo|soket|jumper|klemens)\p{L}*[^.;]{0,50}\b(?:bagla|tak(?!im|ip et)|cikar|sok(?:un|up|unuz|mel|ul)|degistir|ayir)\p{L}*|\b\p{L}*(?:stecker|kabel|steckverbind\p{L}*|leitung(?:en)?|jumper|klemmen?)\p{L}*\b[^.;]{0,50}\b(?:anschlie\p{L}*|angeschlossen|einsteck\p{L}*|eingesteckt|verbinden|abzieh\p{L}*|abgezogen|trennen|umsteck\p{L}*|absteck\p{L}*|losen|stecken|abklemm\p{L}*)\b|\b(?:schlie(?:ss|ß)en|verbinden|stecken|ziehen|trennen|losen|klemmen) sie\b[^.;]{0,50}\b\p{L}*(?:stecker|kabel|leitung|jumper|klemmen?)\p{L}*/u,
  ],
];

/**
 * Besleme fişi/kablosu ve veri kablosu makinenin iç bağlantısı değildir: "Plug in the power cord", "fişi prize takın", "connect
 * the USB cable" işinde "önce fişi çekin" çelişki olur; "disconnect the power cord" ise zaten önlemin kendisidir.
 * Prize takma ("connect the cord to a grounded outlet", "kabloyu prize takın") da aynı.
 */
const PRIZE = /\b(?:in|into|to) (?:(?!and\b|then\b)\p{L}+ ){0,3}(?:outlets?|receptacles?|wall sockets?|mains|power source)\b|\bpriz(?:e|ine|lere)\b|\b(?:in|an) (?:die|eine|der|einer) \p{L}*steckdose\b/u;
const BESLEME_VERI_KABLOSU =
  /\b(?:(?:power|supply|mains|electrical|extension|usb|ethernet|network|lan|hdmi|data)[ -]+(?:supply )?(?:cords?|cables?|plugs?|wires?)|(?:elektrik|guc|besleme|sebeke|uzatma|usb|ag|veri) (?:kablo|fis)\p{L}*|(?:netz|strom|usb|daten|verlangerungs|netzwerk)-?(?:stecker|kabel)\p{L}*)/gu;

/**
 * Menü/ekran/parametre işi: makine üzerinde elle iş değildir ("Adjust Live Z", "set function setting No. 37"). Ekran yalnızca
 * gösterge bağlamında ("on the screen", "the display shows", "ekranda", "auf dem Bildschirm"): "Clean the intake screen",
 * "Replace the display panel" elle iştir (güvenlik incelemesi 2026-12-15, madde 6).
 */
const YAZILIM_ISI =
  /\b(menu\w*|settings|parameter\w*|function setting|lcd|plc|firmware|software|app|password|g-?code|live z|calibrat\w*|wizard|touch ?screen|on-?screen|(on|from|in) the (screen|display)|(screen|display) (shows|displays|reads|indicates)|ekranda\w*|ekrandan|ekranin\w*|parametre\w*|menude|menuden|menusu\w*|einstellungen|(auf|in) (der anzeige|dem bildschirm|dem display)|im display|parameter)\b/;
/**
 * Sarf malzemesi/ürünle yapılan iş: fiil + (en çok birkaç belirleyici) + nesne öbeği çıkarılır, cümlenin kalanı yine taranır
 * ("Remove the filament" ısıtılmış makinede yapılır, "fişi çekin" demek çelişki olur; "Adjust the oil … on three sheets of
 * paper" ise ayardır).
 */
const SARF_NESNE =
  /\b(remov\w*|replac\w*|insert\w*|load\w*|unload\w*|clean\w*|wipe\w*|chang\w*|take out|pull out|entfern\w*|wechsel\w*|einleg\w*|reinig\w*)\s+((the|a|an|your|any|all|old|new|stuck|jammed|den|die|das|einen|eine|ein|alte\w*|neue\w*)\s+)*(filament\w*|usb\w*|sd card\w*|flash drive\w*|memory card\w*|paper\w*|papier\w*|print sheet\w*|steel sheet\w*|build plate\w*|druckplatte\w*|printed part\w*|print\b|spool\w*)\b|\b(filament\w*|usb\w*|sd kart\w*|kagit\w*|baski plaka\w*|makara\w*)\s+(\p{L}+\s+)?(cikar\w*|degistir\w*|tak\w*|temizle\w*|sil\w*)/gu;

/**
 * İngilizce kılavuz alıntısında işin kendisi emirle başlamalı ("Adjust the blade height …", "If …, adjust its height …"):
 * anlatı içindeki amaç yan cümlesi ("Use the cleaning wipe … to clean it before you start") iş saymaz. Emrin önündeki "Always",
 * "Never", "Be sure to", "You must", "Remember to", "Every 50 hours" de emir başıdır (güvenlik incelemesi 2026-12-15, madde 4:
 * "Always lubricate the pivot points …" iş sayılmıyordu). Diğer dillerde ve LLM cevabında bu süzgeç yok (şüphede uyar).
 */
const EN_IS_EMRI =
  /(^|[,;:]\s*|\b(?:and|then|first|next|now|finally|also|always|never|you must|you should|you need to|you have to|be sure to|make sure to|make sure you|remember to|do not forget to|it is necessary to|(?:every|each)\s+(?:\d+\s+)?[a-z]+)\s+)(?:\d{1,2}[.)]\s*|[•▪●*\-–]\s*)?(?:please\s+)?(?:[a-z]+ly\s+)?(adjust|readjust|re-adjust|realign|align|re-tension|tension|retighten|tighten|loosen|reposition|lubricate|grease|oil|add|refill|top up|fill|clean|wipe|wash|flush|blow|rinse|replace|install|remove|disassemble|reassemble|dismantle|repair|swap|take|connect|reconnect|disconnect|unplug|plug in|reseat|re-seat|attach|detach|unhook|pull|change|set|move|insert)\b/;
export function isEmriBasta(cumle: string, dil: "tr" | "en" | "de"): boolean {
  return dil !== "en" || EN_IS_EMRI.test(normalize(cumle).trim());
}

/** Talimat cümlelerinin yaptırdığı elle iş türleri (yoksa boş küme). */
/** "Fişi prize takın" parça takma/değiştirme değildir (yanında "önce fişi çekin" önkoşulu istemez). */
const FISE_TAKMA = /\b(?:elektrik )?fis(?:i|ini)? (?:prize|prizine|yerine) tak\w*/g;
export function isTurleri(talimatlar: string[]): Set<IsTuru> {
  const sonuc = new Set<IsTuru>();
  for (const t of talimatlar) {
    const n = ` ${normalize(t)} `;
    if (YAZILIM_ISI.test(n)) continue;
    const kalan = n.replace(SARF_NESNE, " ").replace(FISE_TAKMA, " ");
    for (const [tur, re] of IS_FIILLERI) {
      if (tur === "baglanti" && PRIZE.test(kalan)) continue;
      if (re.test(tur === "baglanti" ? kalan.replace(BESLEME_VERI_KABLOSU, " ") : kalan)) sonuc.add(tur);
    }
  }
  return sonuc;
}

/** Önkoşulun bağlandığı an: "before", "prior to", "during", "until … completed", "önce", "sırasında", "vor", "bei", "während". */
const ONKOSUL_ANI =
  /\b(before|prior to|when|while|during|until|once|oncesinde|sirasinda|yaparken|baslamadan|vor|vorher|bevor|bei|wahrend)\b/;
/** Önkoşulun kapsadığı iş: genel bakım/servis her işi kapsar; "adjustments" yalnız ayarı. */
const KAPSAM_GENEL =
  /\b(maintenance|servic\w*|repair\w*|inspection\w*|any work|working on|work on|bakim\w*|servis\w*|onarim\w*|wartung\w*|instandhalt\w*|reparatur\w*|inspektion\w*|arbeiten an)\b/;
const KAPSAM: [IsTuru, RegExp][] = [
  ["ayar", /\b(adjust\w*|ayar\w*|einstell\w*|justier\w*)\b/],
  ["yaglama", /\b(lubricat\w*|oiling|yaglama\w*|schmier\w*)\b/],
  ["temizlik", /\b(clean\w*|temizl\w*|reinig\w*)\b/],
  ["degistirme", /\b(replac\w*|install\w*|disassembl\w*|chang\w* (the )?(blades?|belts?|needles?|filters?|accessor\w*|part\w*)|degistir\w*|sokme\w*|montaj\w*|austausch\w*|wechsel\w*|montage\w*|demontage\w*)\b/],
  [
    "baglanti",
    /\b(?:(?:dis|re)?connecting (?:the |any |a )?(?:\w+ )?(?:connectors?|cords?|cables?|wires?|wiring)|(?:konnektor|kablo|soket)\p{L}* (?:\p{L}+ )?(?:bagla|tak|cikar|sok)\p{L}*|anschlie\p{L}* (?:der|des|von) \p{L}*(?:stecker|kabel)\p{L}*|\p{L}*(?:stecker|kabel)\p{L}* (?:\p{L}+ )?(?:anschlie|verbind|einsteck|abzieh)\p{L}*)/u,
  ],
];

/** Enerji kesme uyarısının kapsadığı işler: "hepsi" (bakım/servis), işler kümesi ya da önkoşul değilse null. */
export function onkosulKapsami(metin: string): "hepsi" | Set<IsTuru> | null {
  if (!enerjiKesmeUyarisi(metin)) return null;
  const n = ` ${normalize(metin)} `;
  if (VERI_KAYBI.test(n) || !ONKOSUL_ANI.test(n)) return null;
  if (KAPSAM_GENEL.test(n)) return "hepsi";
  const turler = new Set(KAPSAM.filter(([t, re]) => re.test(t === "baglanti" ? n.replace(BESLEME_VERI_KABLOSU, " ") : n)).map(([t]) => t));
  return turler.size > 0 ? turler : null;
}

/** Basit İngilizce çoğul eki atma ("blades" → "blade", "brushes" → "brush", "glasses" → "glass"); eşleşme sözcük başıyla yapılır. */
function tekilAd(w: string): string {
  return w.replace(/(ss|x|z|ch|sh)es$/, "$1").replace(/([^s])s$/, "$1");
}

/**
 * Önkoşulun kapsam öğeleri (yalnız İngilizce söz dizimi): tetikleyiciden ("before", "when" …) sonraki her iş fiili kendi
 * yan cümlesiyle okunur, tür ve nesne aynı öğeden gelir. "… when removing the table insert, changing the saw blade or making
 * adjustments to the riving knife … or saw blade guard" → değiştirme: insert · değiştirme: blade · ayar: knife, guard (bıçak
 * yüksekliği ayarı bu uyarıyı almaz: ayar ile bıçak ayrı öğelerde). Fiil biçimi nesneyi doğrudan alır ("before replacing the
 * needle"), ad biçimi yalnız edatla ("adjustments to the riving knife"; "until the lubrication has been completed" nesnesiz).
 * Bağlı fiil sonrakinin nesnesini paylaşmaz ("removing or adjusting the guard": sökme nesnesiz). Makinenin kendisi, aleti, aksesuarı ve
 * belirleyici nesne değildir ("changing accessories, or storing power tools" nesnesiz); nesnesiz öğe türle eşleşir (şüphede uyar).
 * Türkçe/Almanca metinde nesne fiilden önce gelir: öğeler yalnız türdür.
 */
export type KapsamOgesi = { tur: IsTuru; nesneler?: string[] };
const EN_TETIK = /\b(before|prior to|when|while|during|until|once)\b/;
const EN_KAPSAM_FIILI = /\b(adjust\w*|lubricat\w*|oiling|greasing|clean\w*|replac\w*|install\w*|chang(?:e|es|ing)|remov\w*|disassembl\w*)\b/g;
/** Ad biçimi (adjustments, lubrication, installation, removal): nesnesini edatla alır. */
const AD_BICIMI = /(ments?|tions?|als?)$/;
/** Öğe sınırı: noktalama, yan cümle bağlacı ya da yeni eylem ("changing the saw blade or making adjustments …"). */
const OGE_SINIRI =
  /[.;:()]|\s(before|after|to|when|while|until|so|in order|if|because|unless|during|by|from|on|at|into|with|making|performing|doing|beginning|starting|carrying|attempting|working|conducting|undertaking|storing|using|operating|leaving|transporting)\s/;
const BELIRLEYICI = new Set(["the", "a", "an", "any", "your", "all", "both", "each"]);
const GENEL_NESNE = new Set([
  "machine", "machines", "unit", "units", "saw", "printer", "compressor", "tiller", "tractor", "grinder", "equipment", "product",
  "device", "accessory", "accessories", "part", "parts", "tool", "tools", "and", "or", "of", "on", "in", "it", "them", "this",
  "that", "these", "any", "work", "with", "from", "for", "the", "to", "when", "while", "procedure", "procedures", "has",
  "have", "had", "is", "are", "was", "were", "been", "will", "must", "should", "can", "may", "not", "both", "each", "every",
  "other",
]);
function enKapsamTuru(fiil: string): IsTuru {
  if (fiil.startsWith("adjust")) return "ayar";
  if (/^(lubricat|oiling|greasing)/.test(fiil)) return "yaglama";
  if (fiil.startsWith("clean")) return "temizlik";
  return "degistirme";
}
/** Yan cümle metninden baş adlar ("the blade guard, pawls or riving knife" → guard, pawl, knife). */
function basAdlar(oge: string): string[] | undefined {
  const metin = ` ${oge} `;
  const sinir = OGE_SINIRI.exec(metin);
  const adlar = metin
    .slice(0, sinir ? sinir.index : undefined)
    .split(/,|\s(?:or|and)(?=\s|$)/)
    .map((p) => p.trim().split(/\s+/).filter((w) => w && !BELIRLEYICI.has(w)))
    .map((ws) => ws[ws.length - 1])
    .filter((w): w is string => !!w && /^[a-z]{3,}$/.test(w) && !GENEL_NESNE.has(w))
    .map(tekilAd);
  return adlar.length > 0 ? adlar : undefined;
}
export function onkosulOgeleri(metin: string): "hepsi" | KapsamOgesi[] | null {
  const kapsam = onkosulKapsami(metin);
  if (kapsam === null || kapsam === "hepsi") return kapsam;
  const n = ` ${normalize(metin)} `;
  const t = EN_TETIK.exec(n);
  const ogeler: KapsamOgesi[] = [];
  if (t) {
    const kuyruk = n.slice(t.index);
    const fiiller = [...kuyruk.matchAll(EN_KAPSAM_FIILI)];
    for (let i = fiiller.length - 1; i >= 0; i--) {
      const f = fiiller[i];
      const oge = kuyruk.slice(f.index + f[0].length, i + 1 < fiiller.length ? fiiller[i + 1].index : undefined);
      let nesneler: string[] | undefined;
      // Bağlı fiil ("removing or adjusting the guard") sonrakinin nesnesini paylaşmaz: nesnesiz kalır (şüphede uyar; virgüllü
      // listede ilk fiil de nesnesizdi, güvenlik incelemesi 2026-12-15, madde 7).
      if (/^[\s,]+(or|and)?\s*$/.test(oge)) nesneler = undefined;
      else if (AD_BICIMI.test(f[0])) {
        const edat = /^\s+(to|of|on)\s/.exec(oge);
        nesneler = edat ? basAdlar(oge.slice(edat[0].length)) : undefined;
      } else nesneler = basAdlar(oge);
      ogeler.unshift({ tur: enKapsamTuru(f[0]), ...(nesneler ? { nesneler } : {}) });
    }
  }
  for (const tur of kapsam) if (!ogeler.some((o) => o.tur === tur)) ogeler.push({ tur });
  return ogeler;
}

type KapsamliOnkosul = { uyari: KilavuzUyarisi; kapsam: "hepsi" | Set<IsTuru> };
/** Kılavuz başına kapsamlı önkoşul uyarıları (parça dizisi değişmedikçe bir kez hesaplanır). */
const kapsamliOnbellek = new WeakMap<ChunkRecord[], KapsamliOnkosul[]>();
function kapsamliOnkosullar(tum: ChunkRecord[]): KapsamliOnkosul[] {
  const hazir = kapsamliOnbellek.get(tum);
  if (hazir) return hazir;
  const sonuc: KapsamliOnkosul[] = [];
  for (const c of tum) {
    for (const metin of uyariCumleleri(c.content)) {
      const kapsam = onkosulKapsami(metin);
      if (!kapsam) continue;
      sonuc.push({ uyari: uyariNesnesi(c, metin), kapsam });
    }
  }
  kapsamliOnbellek.set(tum, sonuc);
  return sonuc;
}

export function uyariNesnesi(c: ChunkRecord, metin: string): KilavuzUyarisi {
  return {
    metin,
    sayfa: c.pageStart,
    ...(c.pageEnd !== undefined && c.pageEnd > c.pageStart ? { sayfaBitis: c.pageEnd } : {}),
    parcaId: c.id,
    bolum: c.sectionTitle,
    turler: riskTurleri(metin),
  };
}

/** Basınç taşıyan parça (normalize edilmiş metin; tr/en/de). */
const BASINCLI_PARCA =
  /\b(?:air|pressure|drain|discharge|oil) (?:line|hose|pipe|piping|tank|trap|valve|filter)s?\b|\b(?:suction|check|solenoid|relief|safety|unloader|intake|inlet) valves?\b(?! clearance)|\bdrip leg\b|\b(?:moisture |air ?\/? ?oil )?separators?\b|\bafter ?coolers?\b|\b(?:drain|trap) (?:trap|drain|piping|line)\b|\bhava (?:hatti|hortumu|tanki|filtresi)\w*|\bbasinc\w* (?:hat|hortum|tank|valf)\w*|\b(?:su|nem|yag) (?:ayirici|tutucu)\w*|\btahliye (?:vana|hat|valf|kapan)\w*|\b(?:druckluft|luft|druck|kondensat|ablass)(?:leitung|schlauch|tank|behalter|filter|ventil|ableiter)\w*|\b(?:wasser|ol)abscheider\w*/;
/** Basıncı boşaltma önlemi. */
const BASINC_BOSALT = /\b(?:reliev\w*|releas\w*|bleed\w*|vent\w*|discharg\w*)\b[^.;]{0,40}\bpressure\b|\bpressure (?:is |has been |must be )?(?:relieved|released)\b|\bbasinc\w* (?:\w+ )?(?:bosalt|tahliye|dusur)\w*|\bdruck\b[^.;]{0,40}\b(?:ablass|abgelass|abbau|abgebau|entlast)\w*/;

/** Bir bölümün en çok bu kadar önceki parçasına bakılır (yanlış birleşmiş dev bölümler bütün kılavuzu taşımasın). */
const BOLUM_GERI = 6;

/**
 * Cevabın talimatlarının yaptırdığı işe uygulanan enerji kesme önkoşulu (yalnız kılavuzun kendi uyarı cümleleri,
 * `uyariCumleleri`): önce kullanılan parçaların bölümündeki (parçanın kendisi ve aynı bölümün önceki en çok 6 parçası) enerji
 * kesme uyarısı ("1. Turn off tractor engine and remove key"); yoksa kılavuzun, kapsamı bu işi adlandıran enerji kesme
 * uyarısı. İşe özgü kapsam aynı talimatta aynı türden işi (ve nesnesi varsa aynı nesneyi) ister; önce işe özgü, sonra genel
 * bakım kapsamı; eşitlikte kullanılan parçaya sayfaca en yakın. Talimatlar elle iş yaptırmıyorsa ya da uyan önkoşul yoksa
 * undefined.
 */
export function onkosulUyarisi(
  used: ChunkRecord[],
  tum: ChunkRecord[],
  talimatlar: string[],
  nesne: NesneKaynagi = {},
  uygun: (u: KilavuzUyarisi) => boolean = () => true,
): KilavuzUyarisi | undefined {
  const isler = isListesi(talimatlar, nesne);
  if (isler.length === 0 || used.length === 0) return undefined;
  // Basınçlı hat, filtre, tahliye gibi basınç taşıyan parçada iş: kılavuz genel bakım için hem enerjiyi kesmeyi hem basıncı
  // boşaltmayı istiyorsa o cümle bölümün kendi enerji kesme cümlesinden önce gelir. EMAX "hava hattından su geliyor" cevabı
  // ayırıcıyı söktürüyor, şeritte yalnız "TURN OFF POWER before attempting to move pump" çıkıyordu (anlamsal denetim v0.1.94).
  if (isler.some((x) => BASINCLI_PARCA.test(x.n))) {
    const basinc = kapsamliOnkosullar(tum).find((k) => k.kapsam === "hepsi" && BASINC_BOSALT.test(normalize(k.uyari.metin)) && uygun(k.uyari));
    if (basinc) return basinc.uyari;
  }
  for (const u of used) {
    const i = tum.findIndex((c) => c.id === u.id);
    if (i < 0) continue;
    const bolum: ChunkRecord[] = [tum[i]];
    for (let j = i - 1; j >= 0 && j >= i - BOLUM_GERI && bolumAdi(tum[j].sectionTitle) === bolumAdi(u.sectionTitle); j--) bolum.unshift(tum[j]);
    for (const c of bolum)
      for (const metin of uyariCumleleri(c.content))
        if (enerjiKesmeUyarisi(metin) && !VERI_KAYBI.test(` ${normalize(metin)} `) && onkosulIseUyar(metin, isler, true) && uygun(uyariNesnesi(c, metin)))
          return uyariNesnesi(c, metin);
  }
  const adaylar = kapsamliOnkosullar(tum).filter((k) => onkosulIseUyar(k.uyari.metin, isler, false) && uygun(k.uyari));
  if (adaylar.length === 0) return undefined;
  const sayfa = Math.min(...used.map((c) => c.pageStart));
  const genel = (k: KapsamliOnkosul) => (k.kapsam === "hepsi" ? 1 : 0);
  adaylar.sort((a, b) => genel(a) - genel(b) || Math.abs(a.uyari.sayfa - sayfa) - Math.abs(b.uyari.sayfa - sayfa));
  return adaylar[0].uyari;
}

/** Kablo dışında parça değişimi de anlatan fiil. */
const PARCA_DEGISIMI = /\b(?:replac|install|degistir|ersetz|austausch|wechsel|tausch|repair|onar)\p{L}*/u;

/** Artık gerilimin boşalması ya da soğuma için bekleme süresi ("wait for five minutes or more", "a lapse of 5 minutes"). */
const BEKLEME_SURESI = /\b(?:minutes?|minuten?|dakika\w*)\b/;
/** İş ile uyarı arasında ortaklık sayılmayan genel sözcükler (makine, güç, genel iş fiilleri). */
const BEKLEME_GENEL =
  /^(?:machin|sewing|power|turn|switch|unplug|wait|before|after|with|from|sure|minute|more|the[mny]|this|that|when|replac|remov|adjust|clean|maschin|netz|stecker|minute|nach|einem|einer|eine|wechsel|ersetz|reinig|warten|makine|elektri|enerji|dakika|sonra|once|bekle|degistir|temizle|ayarla|kapat|fisi|icin)/;
/**
 * Bu işi adlandıran enerji kesme uyarısı bekleme süresi de istiyorsa ve gösterilenlerin hiçbiri süre söylemiyorsa o uyarı (canlı
 * v0.1.96, JUKI: kablo takma cevabında s.52'nin kısa "gücü kapatın" uyarısı s.56'nın "fişi çekin, beş dakika bekleyin"
 * uyarısını bastırıyordu). Genel bakım kapsamı ("hepsi") sayılmaz; eşitlikte kullanılan parçaya sayfaca en yakın.
 */
export function beklemeliOnkosul(
  used: ChunkRecord[],
  tum: ChunkRecord[],
  talimatlar: string[],
  nesne: NesneKaynagi,
  gosterilen: KilavuzUyarisi[],
  /** Başka belirtinin arıza satırı şeride girmesin. */
  uygun: (u: KilavuzUyarisi) => boolean = () => true,
): KilavuzUyarisi | undefined {
  const sureli = (t: string) => {
    const n = normalize(t);
    // Süre bekleme anlatmalı: "run the pump for 5 minutes, then turn off the power" sayılmaz.
    return enerjiKesmeUyarisi(t) && BEKLEME_SURESI.test(n) && /\b(?:wait\w*|lapse|elapsed?|passed|cool\w*|bekle\w*|sonra|gec\w*|warten|vergangen|abkuhlen)\b/.test(n);
  };
  const isler = isListesi(talimatlar, nesne);
  if (isler.length === 0 || used.length === 0 || gosterilen.some((u) => sureli(u.metin))) return undefined;
  // Tr/de kapsamda nesne ayrıştırılmaz: uyarı işle en az bir sözcük paylaşmalı (kayış işinde "meme değişiminden önce" çıkmasın).
  const kokler = (t: string) =>
    (normalize(t).match(/\p{L}{4,}/gu) ?? []).filter((x) => !BEKLEME_GENEL.test(x)).map((x) => x.slice(0, 5));
  const isKok = new Set(isler.flatMap((x) => kokler(x.n)));
  const ortak = (t: string) => isler.some((x) => x.joker) || kokler(t).some((x) => isKok.has(x));
  const sayfa = Math.min(...used.map((c) => c.pageStart));
  const dogrudan = kapsamliOnkosullar(tum)
    .filter((k) => k.kapsam !== "hepsi" && sureli(k.uyari.metin) && onkosulIseUyar(k.uyari.metin, isler, false) && ortak(k.uyari.metin) && uygun(k.uyari))
    .sort((a, b) => Math.abs(a.uyari.sayfa - sayfa) - Math.abs(b.uyari.sayfa - sayfa))[0]?.uyari;
  if (dogrudan) return dogrudan;
  // Anlatılan işten önceki adım başka bölüme gönderiyorsa ('3) Open the cover referring to "13. removing the rear cover"') o bölümün
  // süreli önlemi bu işin de önkoşuludur; cevap gönderen adımı atlasa bile (canlı v0.1.114, JUKI sigorta: 5 dakika bekleme yoktu).
  const ad = (t: string) => normalize(t).replace(/[^\p{L}\p{N}]+/gu, " ").replace(/^[\s\d]+/, "").trim();
  const yalin = (t: string) => normalize(t).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  for (const c of used)
    for (const liste of adimListeleri(c.content)) {
      const son = Math.max(-1, ...isler.flatMap((x) => liste.flatMap((a, i) => ((nesne.metinler ?? []).some((q) => yalin(q).split(" ").length >= 3 && x.n.includes(normalize(q)) && yalin(a.metin).includes(yalin(q))) ? [i] : []))));
      for (const a of liste.slice(0, Math.max(0, son)))
        for (const [, baslik] of a.metin.matchAll(/["“„]([^"“”„\n]{6,90})["”“]/gu)) {
          if (ad(baslik).split(" ").length < 3) continue;
          const hedef = tum.filter((t) => t.id !== c.id && ad(t.sectionTitle.replace(/\(part \d+\)/i, "")) === ad(baslik));
          for (const t of hedef)
            for (const metin of uyariCumleleri(t.content)) if (sureli(metin) && uygun(uyariNesnesi(t, metin))) return uyariNesnesi(t, metin);
        }
    }
  return undefined;
}

/**
 * Önkoşulun nesnesi nerede aranır (güvenlik incelemesi 2026-12-15, madde 2). Talimat cevap dilindedir, kapsam nesnesi kılavuz
 * dilinde ("needle"): TR/DE cevapta nesne, talimatın dayandığı kılavuz alıntısında (`metinler[i]`, kılavuz dilinde) aranır;
 * alıntı yoksa ve dil farklıysa (`joker[i]`) nesne şartı aranmaz (şüphede uyar).
 */
export type NesneKaynagi = { metinler?: string[]; joker?: boolean[] };
type Is = { talimat: string; n: string; turler: Set<IsTuru>; joker: boolean };
function isListesi(talimatlar: string[], nesne: NesneKaynagi): Is[] {
  return talimatlar
    .map((t, i) => ({
      talimat: t,
      n: ` ${normalize(t)} ${normalize(nesne.metinler?.[i] ?? "")} `,
      turler: isTurleri([t]),
      joker: nesne.joker?.[i] === true,
    }))
    .filter((x) => x.turler.size > 0);
}

/**
 * Gösterilen bir uyarı bu işlerin enerji kesme önkoşulunu zaten karşılıyor mu (önkoşul eklenmez): enerji kesme ya da kilitleme
 * cümlesi, veri kaybı notu değil ve kapsamı bu işlerden birine uyuyor (kapsamsız "Turn off the power switch" uyar; "… before
 * replacing the nozzle" kayış ayarını karşılamaz). Güvenlik incelemesi 2026-12-15, madde 3: herhangi bir enerji kesme uyarısı
 * önkoşulu bastırıyordu.
 */
export function onkosulKarsilaniyor(metin: string, talimatlar: string[], nesne: NesneKaynagi = {}): boolean {
  if (!enerjiKesmeUyarisi(metin) || VERI_KAYBI.test(` ${normalize(metin)} `)) return false;
  // Uyarının cevapta ya da adımın alıntısında yazılı kendi cümlesi iş değildir: "… before opening the electrical panel" kendi
  // "panel"iyle eşleşip vana sökme ve kayış ayarının önlemini karşılanmış saydırıyordu (canlı v0.1.111, EMAX).
  const sade = (t: string) => ` ${normalize(t).replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
  const kendisi = (x: Is) => sade(metin).includes(sade(x.talimat));
  const uyariN = normalize(metin);
  const tumu = isListesi(talimatlar, nesne).map((x) => ({ ...x, n: kendisi(x) ? x.n : x.n.replaceAll(uyariN, " ") }));
  const hepsi = tumu.every(kendisi) ? tumu : tumu.filter((x) => !kendisi(x));
  // Karışık işte ("Replace the needle and reconnect the cable") yalnız kabloyu kapsayan uyarı öteki işi karşılamış sayılmaz.
  // "Kabloyu takın", "remove the connector" sökme/takma fiiliyle de yalnız kablo işidir.
  const yalnizKablo = (x: Is) => x.turler.has("baglanti") && [...x.turler].every((t) => t === "baglanti" || (t === "degistirme" && !PARCA_DEGISIMI.test(x.n)));
  const oteki = hepsi.filter((x) => !yalnizKablo(x));
  const isler = oteki.length > 0 ? oteki.map((x) => ({ ...x, turler: new Set([...x.turler].filter((t) => t !== "baglanti")) })) : hepsi;
  return isler.length === 0 || onkosulIseUyar(metin, isler, true);
}

/** "before beginning adjustments" gibi hafif fiil: asıl iş nesnede, kapsam `KAPSAM`'la okunur. */
const HAFIF_FIIL = /^(beginning|starting|performing|doing|carrying|attempting|working|making|conducting|undertaking)$/;
/**
 * Önkoşul bu işe uygulanır mı: genel bakım kapsamı her işe; işe özgü kapsam aynı talimatta aynı türden işe (nesnesi varsa
 * aynı nesneyle). Bölüm içinde (`yerel`) kapsamsız önkoşul da uygulanır ("Turn off tractor engine and remove key", "before
 * the following work"), yeter ki açıkça başka bir nesneye bağlı olmasın ("… before checking the wiring" kayış ayarına değil).
 */
function onkosulIseUyar(metin: string, isler: Is[], yerel: boolean): boolean {
  const ogeler = onkosulOgeleri(metin);
  if (ogeler === "hepsi") return true;
  if (ogeler) {
    const uyar = ogeler.some((o) =>
      isler.some(
        (x) => x.turler.has(o.tur) && (x.joker || !o.nesneler || o.nesneler.some((ad) => new RegExp(`\\b${ad}`).test(x.n))),
      ),
    );
    // Yalnız kabloyu adlandıran önkoşul bölüm içinde kapsamsız gibi de okunur ("Turn the printer off and unplug it before
    // checking or reconnecting the wiring" aynı bölümdeki fan değişimine de uygulanır; güvenlik denetimi 2026-12-25, kritik).
    if (uyar || !yerel || !ogeler.every((o) => o.tur === "baglanti")) return uyar;
  }
  if (!yerel) return false;
  // "TURN OFF POWER before attempting to move pump": önkoşul başka bir işe bağlı.
  const baska = /\bbefore (?:attempting|trying) to ([a-z]+) (?:(?:the|a|an|any|your)\s+)?([a-z]{3,})\b/.exec(` ${normalize(metin)} `);
  if (baska && !GENEL_NESNE.has(baska[2])) return isler.some((x) => x.joker || new RegExp(`\\b${tekilAd(baska[2])}`).test(x.n));
  const m = /\bbefore ([a-z]+ing) ((the|a|an|any|your|all)\s+)?([a-z]{3,})\b/.exec(` ${normalize(metin)} `);
  if (!m || HAFIF_FIIL.test(m[1]) || GENEL_NESNE.has(m[4])) return true;
  const kok = tekilAd(m[4]);
  return isler.some((x) => x.joker || new RegExp(`\\b${kok}`).test(x.n));
}

/** El/parmak ya da hareketli parçayla temas uyarısı ("take extreme caution not to allow your fingers to come in contact with the hook"). */
export function elTemasUyarisi(u: KilavuzUyarisi): boolean {
  if (u.turler.includes("sicak") || u.turler.includes("kimyasal")) return false;
  return u.turler.includes("hareketli") || EL_PARMAK.test(` ${normalize(u.metin)} `);
}
/**
 * El teması uyarısının nesnesi: elin/parmağın değmemesi gereken parça ("… fingers to come in contact with the hook" → hook,
 * "keep hands away from the blade" → blade). Yalnız İngilizce söz dizimi; makinenin kendisi ve genel adlar nesne sayılmaz.
 * Bağımsız sınav v0.1.59 (JUKI): "Place the paper under the hook immediately after the machine stops running" cevabı uyarısızdı;
 * aynı prosedürün kanca uyarısı vardı ama adım risk sözcüğü taşımadığı için seçilmedi.
 */
/** Temas kalıbından sonra gelen ama parça olmayan sözcükler ("clear of free …"). */
const TEMAS_DISI = new Set(["free", "all", "other", "each", "operation", "area", "way"]);
export function temasNesneleri(metin: string): string[] {
  const n = ` ${normalize(metin)} `;
  const re =
    /\b(?:contact with|touch(?:ing)?|away from|clear of|out of|near|close to|into|under|inside|reach (?:into|under)|caught (?:in|by)|catching in|between)\s+(?:(?:the|a|an|any|your|moving|rotating|running|sharp|hot|cutting|drive)\s+)*([a-z]{3,})\b/g;
  const adlar = [...n.matchAll(re)]
    .map((m) => m[1])
    .filter((w) => !GENEL_NESNE.has(w) && !TEMAS_DISI.has(w) && !EL_PARMAK.test(` ${w} `));
  return [...new Set(adlar.map(tekilAd))];
}

/** El/parmak/vücut sözcüğü (tr/en/de). Yalnız "dokunmayın" yetmez: "Sıcak nozula dokunmayın" sıcak yüzey uyarısıdır. */
const EL_PARMAK = /\b(hands?|fingers?|body|clothing|hair|parmak\w*|el(ler)?(inizi|iniz)|hand(e|en)?|finger\w*|kleidung|haare)\b/;
