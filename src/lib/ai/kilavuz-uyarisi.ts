// Kılavuzun kendi uyarı cümleleri (kararlar.md 2026-12-10, kırmızı uyarı kılavuz uyarısına bağlanır).
// Bölüm düzeyindeki is_risk bayrağı uyarı kararı için yetersiz: otomatik işlenen kılavuzlarda bölümlerin %60-98'i riskli
// işaretli (bölüm bir kez risk sözcüğü geçirince tamamı riskli sayılıyor). Bu yüzden uyarı kararı CÜMLE düzeyinde, kılavuzun
// kendi uyarı/önlem cümlelerine dayanır: LLM cevabında yalnızca kullanıcıya yaptırdığı adıma uyan uyarıyı seçer (numarasıyla,
// sunucu doğrular); düz alıntıda gösterilen metin bir uyarı cümlesi içeriyorsa uyarı çıkar.
// Belirleyici ve saf: aynı metin her zaman aynı uyarıları verir (veritabanı/migration değişmez, yayındaki kılavuzlarda çalışır).
import { cevapRiskli, detectRisk, riskTurleri, type RiskTuru } from "./risk";
import { normalize } from "./text";
import type { ChunkRecord } from "./store";

export interface KilavuzUyarisi {
  /** Kılavuzdaki cümle (özgün dilinde, olduğu gibi). */
  metin: string;
  sayfa: number;
  /** Parça birden çok sayfaya yayılıyorsa son sayfası: cümle hangi sayfada bilinmez, aralık gösterilir. */
  sayfaBitis?: number;
  /** Cümlenin geldiği parça. */
  parcaId: string;
  turler: RiskTuru[];
}

/** Uyarı işaret sözcükleri (ANSI Z535 / ISO 3864 sinyal sözcükleri ve tr/de karşılıkları; ek uyarı etiketleri dahil). */
const ISARET = /\b(warning|caution|danger|uyari|dikkat|tehlike|warnung|warnhinweis|vorsicht|gefahr|achtung)\b/;
const ISARET_TUM = new RegExp(ISARET.source, "g");

/** Önlem/yasak/sonuç kalıpları: tehlike sözcüğüyle aynı cümlede geçerse cümle uyarıdır ("Touching heated parts may lead to burns"). */
const ONLEM = [
  // en
  /\b(never|do not|don'?t|must|always|avoid|before|make sure|ensure|keep (your )?(hands|fingers|body|clothing|hair)|keep away|wear|careful|risk|hazard|injur\w*|burns?|shock|only (when|after|by)|could (cause|lead|result)|(may|can|will) (cause|lead|result)|(may|can|will) (get|become|be) (very |extremely )?hot|exercise caution|unplug|disconnect)\b/,
  // tr (normalize: ı->i, ü->u, ö->o, ç->c, ş->s, ğ->g)
  /\b(asla|kesinlikle|mutlaka|ancak|once|dikkat|tehlike|yaralan\w*|yanik\w*|carp\w*|takin|giyin|emin olun|sakin|uzak tut\w*|fisten cek\w*|fisini cek\w*|enerji\w* kes\w*)\b/,
  /\w(mayin|meyin|mayiniz|meyiniz)\b/,
  // de
  /\b(nie|niemals|nicht|keine?[nmrs]?|bevor|vor dem|vor der|immer|stets|vorsicht|gefahr|verletz\w*|verbrenn\w*|tragen|sicherstellen|achten sie|trennen|sperren|abkuhlen|abgekuhlt|ziehen sie den netzstecker)\b/,
  // Ünlemle biten tehlike cümlesi ("…may get very hot!")
  /!\s*$/,
];

/** Yaralanma/ölüm sonucu ("could cause serious injury or death", "Verletzungsgefahr", "yaralanmaya yol açabilir"). */
const SONUC = /\b(injur\w*|death|fatal|kill\w*|burns?|shock|electrocut\w*|amputat\w*|blind\w*|verletz\w*|tod\w*|todlich\w*|verbrenn\w*|stromschlag|yaralan\w*|olum\w*|olume|yanik\w*|carpilma\w*|elektrik carp\w*)\b/;

/**
 * Cümle başında uyarı etiketi ("CAUTION – Machine weighs 208 kg", "WARNING:", "UYARI:"). Parantezli "(caution)" sayılmaz:
 * JUKI gibi kılavuzlar onu bilgi notu için kullanır ("(caution) the pedal sensor does not work properly").
 */
const ETIKET = /^\s*(warning|caution|danger|uyari|dikkat|tehlike|warnung|warnhinweis|vorsicht|gefahr|achtung)\b/;
/** Cümle içinde noktalamalı uyarı etiketi ("… Page 13 WARNING – Turn …", "… head WarNING : Be sure …"); grup 1 öncesi. */
const ORTA_ETIKET =
  /(^|.*?\s)(?=(warning|caution|danger|uyari|uyarı|dikkat|tehlike|tehlİke|warnung|warnhinweis|vorsicht|gefahr|achtung)\s*[:–—-]\s)/iu;
/** Yalnız mala zarar/arıza bildiren not (ANSI Z535 NOTICE): "(caution) When the value is excessively small, malfunction will be caused." */
const MAL_ZARARI =
  /\b(malfunction\w*|damage\w*|breakage|loss of power|overheat\w*|(does|will) not work|not work properly|failure of motion|electrical failures?|beschadig\w*|fehlfunktion\w*|uberhitz\w*|ariza\w*|hasar\w*|bozul\w*|asiri isin\w*)\b/;
/** İnsana yönelik tehlike ifadesi: mala zarar sözcüğü geçse de cümle uyarıdır ("dangerous overheating, electrical and fire hazards"). */
const INSAN_TEHLIKESI =
  /\b(injur\w*|death|fatal|burns?|shock|electrocut\w*|hazard\w*|danger\w*|fire|risk\w*|personal|operator|safety|bypass\w*|by-pass\w*|override|atlat\w*|uberbruck\w*|emniyet|guvenlik|sicherheit|verletz\w*|gefahr\w*|brand\w*|stromschlag|verbrenn\w*|yaralan\w*|olum\w*|yanik\w*|tehlik\w*|yangin\w*|carpilma\w*)\b/;
/** Bilgi notu ya da tanıtım cümlesi ("Note – The air valve has provisions for lock out", "our firmware goes through testing"). */
const BILGI =
  /^\s*(note|notes|hinweis|bilgi)\b|\b(provisions? for|goes through|is equipped with|verfugt uber|save these instructions|bewahren sie diese|bu talimatlari saklayin)\b/;
/** Sinyal sözcüğü tanımı ("WARNING indicates a potentially hazardous situation which … could result in death"): uyarı değil. */
const TANIM =
  /\bindicates (an? |the )?(imminently |immediate |potentially )?hazardous situation\b|\b(bezeichnet|kennzeichnet) eine (moglich\w* |unmittelbar\w* )?gefahr/;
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

/** Enerjiyi kesme talimatı kendi başına önlemdir ("Be sure the grinder is unplugged.", "ensure the unit is removed from the power source"). */
const ENERJI_KES =
  /\b(unplug\w*|disconnect\w* (the )?(power|mains|plug|cord|unit|machine)|(removed|disconnected|unplugged) from (the )?(power|mains|outlet|socket)|turn (the )?power off|power (is )?(off|disconnected)|fisten cek\w*|fisini cek\w*|fisi cek\w*|enerji\w* kes\w*|netzstecker zieh\w*|vom netz (ge)?trenn\w*|stromlos|spannungsfrei)\b/;

/**
 * Cümle sınırı: satır sonu ya da nokta/ünlem/soru işaretinden sonra büyük harf, rakam ya da madde işareti. U+FFFD: bozuk
 * glifli PDF'lerde (Avantco) nokta yerine geçen karakter.
 */
export const CUMLE = /\n+|(?<=[.!?�])\s+(?=[\p{Lu}\d"„“(•\-–])/u;

/** Bir metnin uyarı cümleleri (özgün biçimiyle, sırayla, yinelenmeden). */
export function uyariCumleleri(metin: string): string[] {
  const goruldu = new Set<string>();
  const sonuc: string[] = [];
  for (const ham of metin.split(CUMLE)) {
    let c = ham.replace(/\s+/g, " ").trim();
    // Etiket cümlenin ortasındaysa önündeki başlık/içindekiler kırıntısı atılır: "TAPE WEB ALIGNMENT – Section II, Page 11
    // … WARNING – Turn air supply … off", "Figure 4-1 – Frame Lubrication Points WARNING – Turn off …".
    const etiket = ORTA_ETIKET.exec(c);
    // Yalnızca büyük harfle başlayan etiket ("WARNING –", "WarNING :"); düz yazıdaki "must exercise caution - consult" değil.
    // "⚠ EK UYARI:" (denetimde eklenen uyarı) olduğu gibi kalır.
    if (etiket?.[1] && !c.startsWith("⚠") && /\p{Lu}/u.test(c[etiket[1].length] ?? "")) c = c.slice(etiket[1].length);
    if (c.length < 12) continue;
    // "thermal shock" malzeme gerilmesidir, elektrik çarpması değil ("The heated bed … reduce the thermal shock on the filament").
    // Cam/seramik kırılması ya da sıcak yüzey söz konusuysa kesilme/yanık riskidir, değiştirilmez (emniyet incelemesi 2026-12-11).
    const n0 = ` ${normalize(c)} `;
    const n = KIRILMA.test(n0) ? n0 : n0.replace(/\b(thermal|thermischer?|termal) (shock|schock|sok)\b/g, "$1 stress");
    // Yalnızca işaret sözcüğü ya da tablo kırıntısı ("(caution) 1.", "Black 3 WARNING :") uyarı cümlesi değildir.
    const sozcuk = n.replace(ISARET_TUM, " ").match(/\p{L}{2,}/gu) ?? [];
    if (sozcuk.length < 2) continue;
    // Uyarı olmayanlar (canlı ölçüm 2026-12-10): bilgi notu; insana tehlike söylemeyen mala zarar notu ("voltage drop will
    // … overheat the motor", "Avoid overheating blade tips"); kurulum doğrulama talimatı ("make sure all fuses are functioning").
    // Koruyucu donanım, LOTO ve enerji kesme her zaman uyarıdır.
    // LOTO düzeneğinden söz eden bilgi notu ("provisions for lock out") talimat değildir; enerji kesme ve koruyucu donanım kalır.
    if (TANIM.test(n)) continue;
    if (BILGI.test(n) && !SONUC.test(n) && !KORUYUCU.test(n) && !ENERJI_KES.test(n)) continue;
    const kesin = KORUYUCU.test(n) || KILITLEME.test(n) || ENERJI_KES.test(n);
    if (!kesin && !SONUC.test(n)) {
      // Basınç, kimyasal, hareketli parça ve emniyet iptali mala zarar cümlesinde de insana tehlikedir ("do not open while under
      // pressure, the seal may be damaged"). Elektrik/sıcak türü burada sayılmaz: "voltage drop will overheat the motor" mal notudur.
      const insanaRisk = riskTurleri(c).some((t) => t === "basinc" || t === "kimyasal" || t === "hareketli" || t === "emniyet");
      if (MAL_ZARARI.test(n) && !INSAN_TEHLIKESI.test(n) && !DOGRULAMA_ISTISNA.test(n) && !insanaRisk) continue;
      // Risk sözlüğü (basınç, gerilim, sıcak yüzey/buhar, kimyasal, beklenmedik çalışma…) da tutarsa veri notu değil uyarıdır.
      if (VERI_KAYBI.test(n) && !INSAN_TEHLIKESI.test(n) && !HAREKET.test(n) && !detectRisk(c)) continue;
      if (DOGRULAMA.test(n) && !DOGRULAMA_ISTISNA.test(n) && !ETIKET.test(n)) continue;
    }
    const icerik = kesin || (detectRisk(c) && ONLEM.some((re) => re.test(n)));
    // İşaret sözcüğü tek başına yetmez: "E220 Grease-up warning", "warning sound", "(caution) malfunction will be caused"
    // güvenlik uyarısı değildir (ANSI Z535: mala zarar NOTICE). İşaretli cümle tehlike, yaralanma sonucu ya da önlem/yasak taşımalı.
    const uyari = icerik || (ISARET.test(n) && sozcuk.length >= 3 && (detectRisk(c) || SONUC.test(n) || ONLEM.some((re) => re.test(n)) || ETIKET.test(n)));
    if (uyari && !goruldu.has(n)) {
      goruldu.add(n);
      sonuc.push(c);
    }
  }
  return sonuc;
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
    for (const metin of uyariCumleleri(c.content)) {
      const k = normalize(metin);
      if (goruldu.has(k)) continue;
      goruldu.add(k);
      sonuc.push({
        metin,
        sayfa: c.pageStart,
        ...(c.pageEnd !== undefined && c.pageEnd > c.pageStart ? { sayfaBitis: c.pageEnd } : {}),
        parcaId: c.id,
        turler: riskTurleri(metin),
      });
    }
  }
  return sonuc;
}

/** Enerji kesme ya da kilitleme (LOTO) uyarısı mı: bakım adımlarının genel önlemi. */
export function enerjiKesmeUyarisi(metin: string): boolean {
  const n = ` ${normalize(metin)} `;
  return ENERJI_KES.test(n) || KILITLEME.test(n) || /\bpower off\b|\bswitch(ed)? off\b|\bturn(ed)? off\b/.test(n);
}

/** Metnin cümleleri (uyarı ayıklayıcıyla aynı sınır). */
export function cumleler(metin: string): string[] {
  return metin
    .split(CUMLE)
    .map((c) => c.replace(/\s+/g, " ").trim())
    .filter((c) => c.length >= 12);
}

/** Talimat cümlesi mi: emir kipi (tr -In/-ın…, de "… Sie", en cümle ya da yan cümle başı fiil, "please check") ya da "you must". */
const EN_FIIL =
  "open|remove|disconnect|connect|replace|check|clean|adjust|loosen|tighten|insert|push|pull|heat|touch|lift|unscrew|screw|install|uninstall|detach|attach|reach|turn|switch|press|hold|drain|refill|fill|grease|oil|lubricate|cut|unload|load|place|put|take|release|bleed|reset|start|run|operate|power|plug|unplug|disassemble|assemble|wipe|spray|apply|use|set|move|slide|rotate|bend|change|repair|inspect|service|wait|let|keep|make|raise|lower|clamp|measure|mark|allow|align|secure|fasten|mount|dismount|unclamp|sharpen|grind|saw|drill|weld|tilt|feed|thread|wind|tension|cool|clear|flush|empty|refit|reinstall|reassemble|realign|shorten|trim|swap|stop|shut|close|relieve|vent|depressurize|discharge|isolate|lock|unlock|engage|disengage|block|support|chain|wash|hose|rinse|blow|dry|tip|carry|ground|earth";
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