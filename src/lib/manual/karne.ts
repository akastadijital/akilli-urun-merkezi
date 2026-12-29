// Sahip: A. Kılavuz karnesi: üreticinin elindeki PDF'te 2023/1230 EK III 1.7.4.2'nin istediği bilgiler var mı, hangi sayfada?
// Satış öncesi denetimin ve "Hazır Kılavuz" işinin ilk adımı (docs/kararlar.md 2026-12-29). Saf fonksiyon: ağ, DB ve LLM yok.
//
// Söz dizimi taramasıdır, uygunluk kararı DEĞİLDİR: "bulundu" = konuyu anlatan cümle bulundu (alıntı ve sayfasıyla), içeriğin
// yeterli olduğu anlamına gelmez; "bulunamadı" = metinde rastlanmadı (yalnız resimde olabilir). Son kararı insan verir (panelde
// her satır elle değiştirilir). Madde metinleri kısaltılmıştır. Türk yönetmeliğinin (RG 16.10.2026) EK-3'ünde bent harfleri
// AB metninden kayar (q→r, r→s, s→ş, w→y, x→z): ikisi de yazılır.
import { normalize } from "@/lib/ai/text";

export type KarneDurumu = "bulundu" | "kontrol" | "yok" | "gecerliyse";

export interface KarneKaniti {
  sayfa: number;
  alinti: string;
}

export interface KarneMaddesi {
  kod: string;
  /** Bent: AB metni ve Türk yönetmeliği. */
  ab: string;
  tr: string;
  baslik: string;
  durum: KarneDurumu;
  aciklama: string;
  /** Eksikse üreticiden istenecek şey. */
  istenecek: string;
  kanit: KarneKaniti[];
}

export interface KarneSonucu {
  maddeler: KarneMaddesi[];
  sayim: Record<KarneDurumu, number>;
  sayfaSayisi: number;
  /** Metni olmayan (yalnız görsel) sayfalar: tarama bunları göremez. */
  metinsizSayfalar: number[];
}

export const KARNE_ETIKETI: Record<KarneDurumu, string> = {
  bulundu: "Bulundu",
  kontrol: "Kontrol edilmeli",
  yok: "Bulunamadı",
  gecerliyse: "Geçerliyse eklenmeli",
};

/** Bir sayfada bundan az harf varsa metinsiz sayılır. */
const METINSIZ_HARF = 20;

interface Cumle {
  sayfa: number;
  ham: string;
  /** normalize(ham) */
  sade: string;
}

interface Tanim {
  kod: string;
  ab: string;
  tr: string;
  baslik: string;
  istenecek: string;
  /** Konuyu açıkça anlatan cümle (sadeleştirilmiş metinde: küçük harf, aksansız). */
  guclu: RegExp;
  /** Konuya değinen ama yetmeyen cümle: insan bakmalı. */
  zayif?: RegExp;
  /** Zayıf bulguda gösterilecek açıklama. */
  zayifNot?: string;
  /** Her makinede gerekmeyen bilgi: bulunamazsa "eksik" değil "geçerliyse eklenmeli". */
  kosul?: string;
}

const TANIMLAR: Tanim[] = [
  {
    kod: "imalatci", ab: "a", tr: "a", baslik: "İmalatçının ticari adı ve tam adresi",
    istenecek: "Ticari ad ve açık adres; AB'de yetkili temsilci varsa onun da adı ve adresi.",
    guclu: /(?!)/, // adres sayfa penceresinde aranır (adresAra)
    zayif: /\b(?:manufactured by|manufacturer|uretici\w*|imalatci\w*|hersteller|www\.[a-z0-9-]+\.[a-z]{2,}|[\w.+-]+@[\w-]+\.[a-z]{2,})/,
    zayifNot: "Üretici ya da iletişim bilgisi geçiyor, ama açık adres seçilemedi.",
  },
  {
    kod: "model", ab: "b", tr: "b", baslik: "Makinenin üzerinde yazan adı (tip, model)",
    istenecek: "Tip etiketindeki ad ve modelin aynısı.",
    guclu: /(?!)/, // model verildiyse birebir aranır
    zayif: /\b(?:model|type|typ|tip|modell)\b(?: (?:no|nr|number|numarasi|name))?[ .:#]*[a-z]*-?\d[\w-]*/,
    zayifNot: "Model benzeri bir ad geçiyor; makinenin etiketiyle aynı mı bakılmalı.",
  },
  {
    kod: "beyan", ab: "c", tr: "c", baslik: "AB uygunluk beyanı ya da beyana erişim adresi",
    istenecek: "Beyanın kendisi, internet adresi ya da QR kodu.",
    guclu: /\bdeclaration of (?:conformity|incorporation)|uygunluk beyani|konformitatserklarung/,
    zayif: /\bce[- ](?:mark\w*|isaret\w*|kennzeichnung|zeichen|konform\w*)|(?:2006\/42|2023\/1230)/,
    zayifNot: "CE ya da mevzuat adı geçiyor, ama beyanın kendisi veya adresi bulunamadı.",
  },
  {
    kod: "tanim", ab: "d", tr: "d", baslik: "Makinenin genel tanımı",
    istenecek: "Makinenin ne olduğu, ana bölümleri ve teknik özellikleri.",
    guclu: /^(?:\d[\d.]*\s+)?(?:(?:machine|product|general|technical) )*(?:specifications?|product info\w*|overview)[ :]*$|\b(?:general description|product description|machine description|technical (?:specification|data|characteristic)s|product overview|genel (?:tanim|aciklama|ozellik|bilgi)\w*|teknik (?:ozellik|bilgi|veri)\w*|(?:makine|urun)\w* tanit\w*|technische (?:daten|beschreibung)|(?:produkt|maschinen)beschreibung|allgemeine beschreibung)/,
    zayif: /\b(?:overview|description|tanitim|ubersicht|beschreibung|features)\b/,
    zayifNot: "Tanıma benzeyen bir başlık var; ana bölümleri anlatıyor mu bakılmalı.",
  },
  {
    kod: "cizim", ab: "e", tr: "e", baslik: "Kullanım, bakım ve onarım için çizim ve şemalar",
    istenecek: "Numaralı çizim ve şemalar; metin bu numaralara gönderme yapmalı.",
    guclu: /\b(?:fig(?:ure)?s?\.? ?\d|sekil ?-?\d|resim ?-?\d|abb(?:ildung)?\.? ?\d|(?:wiring|electrical|schematic|parts|exploded|hydraulic|piping|flow) (?:diagram|drawing|view)|(?:in|see|from) the (?:figure|picture|diagram|drawing)|the (?:figure|picture|diagram|drawing) (?:below|above|shows)|(?:elektrik|baglanti|montaj) sema\w*|(?:sekil|resim)\w* (?:gosteril|gorul)\w*|(?:obigen|folgenden?|in der) abbildung\w*|schaltplan|explosionszeichnung)/,
    zayif: /\b(?:diagram|drawing|illustrat\w*|schematic|picture|sema\w*|cizim\w*|gorsel\w*|zeichnung|schema)\b/,
    zayifNot: "Çizimden söz ediliyor; numaralı ve yeterli mi bakılmalı.",
  },
  {
    kod: "is-istasyonu", ab: "f", tr: "f", baslik: "Operatörün çalışacağı yer(ler)",
    istenecek: "Operatörün nerede ve nasıl duracağı; birden çok operatör varsa her birinin yeri.",
    guclu: /\b(?:work ?stations?|operator(?:'?s)? (?:position|station|place)|operating position|(?:is|calisma) istasyon\w*|operator\w* (?:yeri|konumu|durma\w*)|calisma (?:yeri|konumu|pozisyonu)|bedienerplatz\w*|(?<!am )arbeitsplatz\w*|bedienposition)/,
    zayif: /\b(?:work(?:ing)? area|stand (?:to (?:the|one) side|in front|behind|clear)|operator'?s seat|calisma alani\w*|arbeitsbereich\w*|(?:onunde|yaninda|arkasinda) dur\w*)/,
    zayifNot: "Çalışma alanına değiniliyor, ama operatörün yeri ayrıca tarif edilmemiş olabilir.",
  },
  {
    kod: "amac", ab: "g", tr: "g", baslik: "Amaçlanan kullanım",
    istenecek: "Makinenin hangi iş ve malzeme için, kim tarafından, hangi sınırlar içinde kullanılacağı.",
    guclu: /\b(?:intended (?:use|purpose)s?|(?:machine|unit|tool|printer|saw|tiller|grinder|slicer|sealer|compressor|equipment|product|device|\d\w*)s? (?:is|are|was) (?:\w+ )?(?:intended|designed|suitable) (?:for|to)|(?:kullanim|tasarim) amaci\w*|amaclanan kullanim\w*|amacina uygun|m[ae]k (?:amaciyla|uzere) .{0,80}(?:tasarlan|uretil|gelistiril|dizayn)\w*|(?:sadece|yalnizca|yalniz) .{0,60} icin kullan\w*|(?:icin|uzere) (?:tasarlan|uretil|imal edil)\w*|bestimmungsgemass\w*|vorgesehen(?:e|en|er)? (?:fur|verwendung)|verwendungszweck)/,
    zayif: /\b(?:proper use|(?:is|are) (?:designed|intended) (?:for|to)|application|anwendung|kullanim (?:yeri|alani)\w*|use this (?:machine|tool|product|printer|equipment) (?:only|to|for)|suitable for|kullanilir|geeignet fur)\b/,
    zayifNot: "Kullanım alanına değiniliyor; sınırlarıyla birlikte ayrı bir “amaçlanan kullanım” bölümü yok gibi.",
  },
  {
    kod: "yanlis-kullanim", ab: "h", tr: "h", baslik: "Yapılmaması gereken kullanımlar",
    istenecek: "Deneyimle bilinen yanlış kullanımlar ve bunların yasak olduğu.",
    guclu: /\b(?:misuse\w*|improper use|not (?:be )?(?:intended|designed|suitable|used) (?:for|to|as)|(?:never|do not|don't) use (?:the|this|a|an|it|your|any)?\b.{0,80}\b(?:for|to|as|if|in|with|without|near|on|when|unless)\b|(?:amaci|kullanim) disi\w*|yanlis kullanim\w*|(?:nemli|islak|yagisli|patlayici|yanici|tozlu)\b.{0,40}\b(?:ortam|yer|mekan)\w* .{0,30}(?:calistir|kullan)(?:may|ilmama)\w*|hatali kullanim\w*|(?:icin|ile|olmadan|halinde|ortam\w*) (?:kesinlikle |asla )?kullan(?:mayin|ilmamali|ilmaz)\w*|(?:fehl|zweckentfremd|missbrauch)\w*|nicht bestimmungsgemass\w*|nicht (?:fur|zum|zur|in|bei|ohne)\b.{0,60}(?:verwend|benutz|betreib)\w*)/,
    zayif: /\b(?:do not|never|yasak\w*|asla|kesinlikle|niemals|darf nicht)\b/,
    zayifNot: "Tek tek yasaklar var; hangi kullanımların yanlış olduğu toplu anlatılmamış olabilir.",
  },
  {
    kod: "montaj", ab: "i", tr: "i", baslik: "Montaj, kurulum ve bağlantı",
    istenecek: "Çizimli kurulum ve bağlantı adımları; makinenin neye, nasıl sabitleneceği.",
    guclu: /\b(?:installation|install(?:ing)? the|assembly (?:instruction|procedure|step)\w*|assembling|how to (?:assemble|install)|set-?up (?:instruction|procedure)\w*|(?:electrical|power|air|water|hydraulic) (?:connection|hook-?up|supply)\w*|montaj\w*|kurulum\w*|yerlestir(?:me|ilmesi)\w*|(?:elektrik|hava|su) baglanti\w*|montage|installieren|aufstell\w*|anschluss|anschliessen)\b/,
  },
  {
    kod: "gurultu-montaj", ab: "j", tr: "j", baslik: "Gürültü ve titreşimi azaltacak kurulum",
    istenecek: "Titreşim takozu, zemin ya da yerleşim gibi gürültüyü azaltan kurulum bilgisi.",
    kosul: "Kurulum gürültüyü ya da titreşimi etkiliyorsa",
    guclu: /\b(?:(?:reduc|minimi[sz]|damp|absorb|isolat|prevent)\w*.{0,50}\b(?:noise|vibration)s?|(?:vibration|noise)[- ](?:pad|mount|isolat|damp|absorb|reduc)\w*|titresim\w* (?:takoz|sonum|onle|azalt|emici)\w*|gurultu\w*.{0,30}azalt\w*|schwingungsdampf\w*|rubber (?:feet|seat|mount)\w*|(?:vibration|gerausch|larm)\w*.{0,40}(?:minder|reduzier|vermeid|dampf)\w*)/,
    zayif: /\b(?:excessive (?:noise|vibration)|vibrat\w*|titresim\w*|schwingung\w*)\b/,
    zayifNot: "Titreşimden söz ediliyor, ama kurulumla nasıl azaltılacağı anlatılmıyor olabilir.",
  },
  {
    kod: "kullanim", ab: "k", tr: "k", baslik: "Devreye alma ve kullanım (gerekirse operatör eğitimi)",
    istenecek: "İlk çalıştırma, normal çalışma ve durdurma adımları; eğitim gerekiyorsa içeriği.",
    guclu: /\b(?:start-?up|initial (?:start|operation)|before (?:first|initial) (?:use|start)|commissioning|operating (?:instruction|procedure)s?|operation (?:instruction|procedure)s?|how to (?:operate|use)|to (?:start|operate) the (?:machine|unit|compressor|saw|printer|slicer|tiller|grinder)|first print|devreye al\w*|ilk calistirma\w*|calistirma\w*|kullanim (?:talimat|sekl|adim)\w*|inbetriebnahme|bedienung\w*)/,
    zayif: /\b(?:operation|operating|calistir\w*|betrieb)\b/,
    zayifNot: "Çalıştırmadan söz ediliyor; adım adım anlatılmış mı bakılmalı.",
  },
  {
    kod: "artik-risk", ab: "l", tr: "l", baslik: "Alınan önlemlere rağmen kalan riskler",
    istenecek: "Risk değerlendirmesinden çıkan artık riskler. Bunu yalnız üretici bilir.",
    guclu: /\b(?:residual (?:risk|hazard)s?|remaining risks?|(?:artik|kalan|kalinti) risk\w*|restrisik\w*|restgefahr\w*)/,
    zayif: /\b(?:warning|danger|caution|hazards?|uyari\w*|tehlike\w*|dikkat|warnung|gefahr\w*|vorsicht)\b/,
    zayifNot: "Uyarılar var, ama önlemlere rağmen kalan riskler ayrıca yazılmamış.",
  },
  {
    kod: "koruyucu", ab: "m", tr: "m", baslik: "Kullanıcının alacağı önlemler ve kişisel koruyucu donanım",
    istenecek: "Gözlük, eldiven, kulaklık gibi donanım ve ne zaman takılacağı.",
    guclu: /\b(?:personal protect\w*|protective equipment|ppe\b|(?<!not )(?<!never )(?:wear|wearing|use)\b.{0,70}\b(?:glasses|goggles|gloves|ear ?plugs?|hearing|respirat\w*|face ?(?:mask|shield)|dust mask|safety shoes|footwear|eye protection|ear protection)|(?:safety|protective) (?:glasses|goggles|gloves|shoes)|kisisel koruyucu\w*|koruyucu (?:gozluk|eldiven|donanim|kulaklik|ayakkabi|maske)\w*|(?:eldiven|gozluk|kulaklik|maske)\w* (?:tak|kullan|giy)\w*|schutz(?:brille|handschuh|ausrustung|schuhe|kleidung)\w*|gehorschutz)/,
    zayif: /\b(?:(?:loose|long)\b.{0,20}\b(?:clothing|clothes|garments|hair)|bol (?:giysi|elbise)\w*|uzun sac\w*|weite kleidung|gloves|goggles|eldiven\w*|handschuhe?)\b/,
    zayifNot: "Giysi ya da eldivene değiniliyor; hangi donanımın ne zaman gerektiği açık olmayabilir.",
  },
  {
    kod: "takim", ab: "n", tr: "n", baslik: "Takılabilecek takım ve uçların özellikleri",
    istenecek: "Uygun bıçak, uç, disk ya da kalıbın ölçüsü, devri ve malzemesi.",
    kosul: "Makineye değiştirilebilir takım takılıyorsa",
    guclu: /\b(?:blades?|bits?|dis[ck]s?|wheels?|needles?|nozzles?|cutters?|dies?|knives|bicak\w*|testere\w*|disk\w*|igne\w*|nozul\w*|kalip\w*|messer|sageblatt\w*|nadel\w*|duse\w*)\b.{0,70}(?:\d+(?:[.,/]\d+)? ?(?:mm|cm|inch(?:es)?|in\.|"|”|rpm|d\/dak|u\/min)|#\d+|\bnm ?\d+|\bdiameter\b)/,
    zayif: /\b(?:accessor(?:y|ies)|attachments?|aksesuar\w*|zubehor)\b/,
    zayifNot: "Aksesuardan söz ediliyor; ölçü ve sınırları yazılı mı bakılmalı.",
  },
  {
    kod: "denge", ab: "o", tr: "o", baslik: "Devrilmeden durma koşulları",
    istenecek: "Zemin, eğim, sabitleme ve taşırken devrilmeye karşı koşullar.",
    guclu: /\b(?:stability|(?:machine|saw|unit|compressor|printer|tiller|equipment|stand) .{0,30}\b(?:un)?stable|(?:tip|tipping|tilt|tilting)[- ]?over|tipping (?:hazard|the)|overturn\w*|anchor(?:ed|ing| bolts?)?|bolt(?:ed)? (?:down|to the floor)|(?:level|flat|stable|firm|even|solid) (?:and \w+ )?(?:surface|floor|ground|foundation)|devril\w*|denge(?:li|siz|de|sini)\b|(?:duz|saglam|sabit) (?:bir )?zemin\w*|(?:zemine|yere) (?:sabitle|civatala|ankraj)\w*|standsicher\w*|(?:um)?kipp(?:en|gefahr|t)\b|(?:eben|stabil|fest)\w* (?:untergrund|boden|flache))/,
    zayif: /\b(?:level(?:ing|ling|ed|led)?|terazi\w*|sabitle\w*|waagerecht)\b/,
    zayifNot: "Seviye ya da sabitlemeye değiniliyor; devrilme koşulları açık değil.",
  },
  {
    kod: "tasima", ab: "p", tr: "p", baslik: "Taşıma, kaldırma, depolama ve ağırlık",
    istenecek: "Makinenin ve ayrı taşınan parçalarının ağırlığı; kaldırma noktaları; depolama koşulları.",
    guclu: /(?!)/, // taşıma + ağırlık birlikte aranır (tasimaAra)
    zayif: /(?!)/,
  },
  {
    kod: "ariza", ab: "q", tr: "r", baslik: "Kaza, arıza ve sıkışmada yapılacaklar",
    istenecek: "Acil durumda ne yapılacağı ve sıkışan işin güvenle nasıl çıkarılacağı.",
    guclu: /\b(?:in (?:case|the event) of (?:an? )?(?:emergency|accident|fire|injury|jam|breakdown|malfunction)|emergency (?:stop|procedure|shut)\w*|(?:clear|remov|free|unblock|unclog)\w*.{0,40}\b(?:jam|jammed|blockage|clog|stuck)\w*|(?:jam|clog|stuck)\w*.{0,60}\b(?:turn off|switch off|unplug|disconnect|remove)|acil (?:durum|stop|durdur)\w*|(?:sikis|tikan)\w*.{0,60}(?:kapat|cikar|temizle|kes|durdur)\w*|(?:kaza|yangin|ariza) (?:durumunda|halinde|aninda)|not-?(?:aus|halt|fall)\w*|(?:verstopf|blockier|klemm)\w*.{0,60}(?:entfern|ausschalt|losen)\w*)/,
    zayif: /\b(?:trouble-?shooting|malfunctions?|ariza\w*|sorun giderme|storung\w*|fehlerbehebung|fehlersuche)\b/,
    zayifNot: "Arıza giderme var; kaza ya da sıkışmada güvenli yöntem ayrıca yazılmamış olabilir.",
  },
  {
    kod: "bakim", ab: "r", tr: "s", baslik: "Kullanıcının yapacağı ayar ve bakım, aralıklarıyla",
    istenecek: "Hangi bakım, ne sıklıkta, kim tarafından.",
    guclu: /\b(?:maintenance (?:schedule|interval|chart|table)s?|preventive maintenance|(?:every|each|after) (?:(?!each|every)\w+ ){0,3}(?:\d[\d,.]*|day|week|month|year|shift|use)s?(?: (?:operating |running )?(?:hours?|days?|weeks?|months?))?.{0,80}\b(?:check|clean|change|replace|inspect|lubricat|grease|drain|oil)\w*|(?:check|clean|change|replace|inspect|lubricat|grease|drain|oil)\w*.{0,80}\b(?:daily|weekly|monthly|yearly|annually|(?:every|each) (?:\d[\d,.]*|day|week|month|year|time|use))|bakim (?:cizelge|tablo|takvim|plan|aralik|periyot)\w*|periyodik bakim\w*|(?:gunluk|haftalik|aylik|yillik) (?:bakim|kontrol|temizlik)\w*|(?:her (?:gun|hafta|ay|kullanim|\d)|(?:gunde|haftada|ayda|yilda) |gunluk olarak|\d+ (?:saat|gun|ay)(?:te|de|da) bir).{0,140}(?:temizle|kontrol|yagla|degistir|sil)\w*|wartungs(?:plan|intervall|tabelle)\w*|(?:taglich|wochentlich|monatlich|jahrlich)\b)/,
    zayif: /\b(?:maintenance|lubricat\w*|bakim\w*|yagla\w*|wartung\w*|schmier\w*)\b/,
    zayifNot: "Bakım var, ama aralığı (gün, saat) seçilemedi.",
  },
  {
    kod: "guvenli-bakim", ab: "s", tr: "ş", baslik: "Ayar ve bakımı güvenle yapma",
    istenecek: "Bakımdan önce enerjiyi kesme, kilitleme, basınç boşaltma gibi adımlar.",
    guclu: /(?!)/, // enerji kesme + iş aynı cümlede (guvenliBakim)
    zayif: /\b(?:disconnect\w*|unplug\w*|lock-?out|loto|turn(?:ed|ing)? off|switch(?:ed|ing)? off|shut(?:ting)? (?:off|down)|fis\w* (?:\w+ )?(?:cek|cikar)\w*|enerjiyi kes\w*|(?:gucu|elektrigi) (?:kapat|kes)\w*|netzstecker|ausschalten|spannungsfrei)\b/,
    zayifNot: "Gücü kapatma geçiyor, ama bakım ya da ayarla bağı açık değil.",
  },
  {
    kod: "yedek", ab: "t", tr: "t", baslik: "Güvenliği etkileyen yedek parçaların özellikleri",
    istenecek: "Yalnız hangi parçanın kullanılabileceği; parça numarası ya da ölçüsü.",
    kosul: "Yanlış yedek parça tehlike yaratıyorsa",
    guclu: /\b(?:(?:genuine|original|identical|authentic|oem)\b (?:\w+ ){0,2}(?:parts|(?:replacement|spare) part|replacements?|accessories)|(?:only|must)\b.{0,60}\b(?:recommended|approved)\b.{0,30}\b(?:parts?|accessories|attachments?)|(?:replace|same|equal)\w* .{0,60}\b(?:same|identical|equal)\b.{0,20}\b(?:capacity|rating|type|grade|size)|\bgrade \d .{0,20}\bonly|only .{0,40}\b(?:replacement|spare) parts?|(?:orijinal|onayli)\w* (?:yedek )?parca\w*|original-?(?:ersatz)?teile?\w*|nur .{0,40}ersatzteile?\w*)/,
    zayif: /\b(?:(?:replacement|spare|service) parts?|parts (?:list|diagram)|yedek parca\w*|parca listesi\w*|genuine|approved parts?|ersatzteil\w*)\b/,
    zayifNot: "Parça listesi var; güvenliği etkileyen parçaların şartı ayrıca yazılmamış olabilir.",
  },
  {
    kod: "gurultu", ab: "u", tr: "u", baslik: "Gürültü değerleri",
    istenecek: "Ölçülen ses basıncı düzeyi. 70 dB(A) altındaysa da bu yazılır. Belirsizlik ve ölçüm koşulu eklenir.",
    guclu: /^(?!.*\b(?:if|when|where|falls|wenn|sofern)\b.{0,60}\d ?db)(?!.*\b(?:asarsa|uzerindeyse|ustundeyse))(?!.*(?<!not )\b(?:over|above|exceed\w*|uber)\b.{0,15}\d ?db).*(?:\d ?db\b(?! ?gain)|\bdb ?\(a\))/,
    zayif: /\b(?:noise (?:level|emission)s?|sound (?:level|pressure|power)|gurultu (?:seviye|duzey|emisyon)\w*|ses (?:basinc|gucu|seviye)\w*|gerausch\w*|schall\w*|larmpegel)\b/,
    zayifNot: "Gürültüden söz ediliyor, ama dB değeri yok.",
  },
  {
    kod: "kurtarma", ab: "v", tr: "v", baslik: "Kişilerin hemen ve zarar görmeden kurtarılması",
    istenecek: "Makineye kapılan ya da sıkışan kişinin nasıl kurtarılacağı.",
    kosul: "Makine bir kişiyi sıkıştırabiliyor ya da kapabiliyorsa",
    guclu: /\b(?:rescu(?:e|ing) .{0,40}(?:person|people|operator|worker)\w*|(?:free|release|extricat)\w* (?:a |the |any )?(?:trapped|entangled|caught) (?:person|people|operator|worker)\w*|(?:kisi|personel|operator|insan)\w*.{0,30}kurtar\w*|(?:befreiung|rettung) .{0,30}person\w*)/,
  },
  {
    kod: "isinim", ab: "w", tr: "y", baslik: "İyonlaştırıcı olmayan ışınım (lazer, manyetik alan)",
    istenecek: "Yayılan ışınımın türü; kalp pili gibi tıbbi cihaz taşıyanlar için uyarı.",
    kosul: "Makine lazer, güçlü manyetik alan ya da benzeri ışınım yayıyorsa",
    guclu: /\b(?:pacemakers?|medical implants?|laser (?:radiation|beam|class|product)|(?:electro)?magnetic (?:field|radiation)s?|non-?ioni[sz]ing|kalp pili\w*|(?:elektro)?manyetik alan\w*|lazer (?:isin|sinif)\w*|herzschrittmacher\w*|laserstrahl\w*|elektromagnetische felder)/,
  },
  {
    kod: "zararli-madde", ab: "x", tr: "z", baslik: "Toz, duman ve zararlı madde yayımı",
    istenecek: "Emiş ya da filtre makineyle verilmiyorsa özellikleri ve debi, derişim ya da etkinlik bilgisi.",
    kosul: "Makine toz, duman, buhar ya da kimyasal yayıyorsa",
    guclu: /\b(?:dust (?:collect|extract)\w*|(?:fume|smoke|vapou?r) (?:extract|exhaust)\w*|vacuum system|toz (?:emis|toplama|emme)\w*|(?:duman|buhar) (?:emis|tahliye)\w*|(?:staub)?absaug\w*)/,
    zayif: /\b(?:dust|fumes?|vapou?rs?|toxic|carbon monoxide|toz\w*|duman\w*|buhar\w*|staub|dampfe|giftig\w*)\b/,
    zayifNot: "Toz, duman ya da buhardan söz ediliyor; emiş ve debi bilgisi yok gibi.",
  },
];

/** İçindekiler/dizin satırı: "Bakım ........ 12", "Safety . . . . 3". */
const DIZIN_SATIRI = /(?:\.\s?){4,}\s*\d{0,3}\s*$|…{2,}\s*\d{0,3}\s*$/;
const DIZIN_BASLIGI = /^\s*(?:table of contents|contents|index|icindekiler|inhalt(?:sverzeichnis)?)\s*$/;

function sayfaSatirlari(metin: string): string[] {
  // Özel kullanım alanı: okuyucunun başlık işareti (isle.ts BASLIK_ISARETI) ve yazı tipi simgeleri.
  const satirlar = metin.split("\n").map((s) => s.replace(/[\uE000-\uF8FF]/g, " ").trim()).filter(Boolean);
  const dizin = satirlar.filter((s) => DIZIN_SATIRI.test(s)).length;
  if (dizin >= 5 || (satirlar.slice(0, 6).some((s) => DIZIN_BASLIGI.test(normalize(s))) && satirlar.filter((s) => /\d{1,3}$/.test(s)).length >= 5)) return [];
  return satirlar.filter((s) => !DIZIN_SATIRI.test(s));
}

/** Satırlar birleşir (cümle satır sonunda bölünür), sonra cümle sonu, madde imi ve etiketten bölünür. */
function cumlele(sayfa: number, satirlar: string[]): Cumle[] {
  const paragraflar: string[] = [];
  for (const s of satirlar) {
    const son = paragraflar.at(-1);
    // Önceki satır bitmediyse ve bu satır küçük harfle sürüyorsa aynı cümledir.
    if (son && /\p{Ll}-$/u.test(son) && /^\p{Ll}/u.test(s)) paragraflar[paragraflar.length - 1] = son.slice(0, -1) + s;
    else if (son && !/[.!?:;]$/.test(son) && /^[\p{Ll}(]/u.test(s)) paragraflar[paragraflar.length - 1] = `${son} ${s}`;
    else paragraflar.push(s);
  }
  return paragraflar
    .flatMap((p) => p.split(/(?<=[.!?])\s+(?=[\p{Lu}•\-"“])|\s*[•●▪]\s*/u))
    .map((ham) => ham.replace(/\s+/g, " ").trim())
    .filter((ham) => (ham.match(/[\p{L}\d]/gu) ?? []).length >= 3)
    .map((ham) => ({ sayfa, ham, sade: normalize(ham) }));
}

const ALINTI = 200;
/** Eşleşmenin çevresinden, sözcük sınırında kesilmiş alıntı. */
function alintiYap(c: Cumle, konum: number): string {
  if (c.ham.length <= ALINTI) return c.ham;
  let bas = Math.max(0, Math.min(konum - 60, c.ham.length - ALINTI));
  if (bas > 0) bas = c.ham.indexOf(" ", bas) + 1;
  const kesik = c.ham.slice(bas, bas + ALINTI);
  const son = bas + ALINTI < c.ham.length ? kesik.slice(0, kesik.lastIndexOf(" ")) : kesik;
  return `${bas > 0 ? "… " : ""}${son}${bas + ALINTI < c.ham.length ? " …" : ""}`;
}

const KANIT_SAYISI = 3;
/** Her sayfadan en çok bir kanıt; en çok üç sayfa. */
function ara(cumleler: Cumle[], kalip: RegExp): KarneKaniti[] {
  const kanit: KarneKaniti[] = [];
  for (const c of cumleler) {
    if (kanit.length === KANIT_SAYISI) break;
    if (kanit.some((k) => k.sayfa === c.sayfa)) continue;
    const e = kalip.exec(c.sade);
    if (e) kanit.push({ sayfa: c.sayfa, alinti: alintiYap(c, e.index) });
  }
  return kanit;
}

/** Sokak adresi: kapı numarası ile cadde/sokak yan yana, ya da mahalle, OSB ve posta kutusu. */
const SOKAK =
  /\b\d{1,5}[a-z]? (?:[\w.'-]+ ){0,4}(?:street|st\.?|road|rd\.?|avenue|ave\.?|drive|dr\.?|blvd\.?|boulevard|lane|parkway|pkwy|highway|hwy|way|rue|via)\b|\b(?:3m center|\w*(?:strasse|str\.|allee|weg)\s?\d|\w+(?:laan|straat) \d|\d-chome|(?:cad(?:desi|\.|de)?|sok(?:ak|agi|\.)?|bulvari|blv\.?)(?: |,|:)|mah(?:allesi|\.)|organize sanayi|osb\b|p\.? ?o\.? box \d)/;
const POSTA_KODU = /\b(?:[a-z]{2}[ ,.]+\d{5}(?:-\d{4})?|\d{5}|\d{3}-\d{4}|\d{3} \d{2}|[a-z]{1,2}\d{1,2}[a-z]? \d[a-z]{2})\b/;

/** "Üretici: X Ltd. …, 34000 …": üretici sözcüğü, şirket türü ve posta kodu aynı cümlede. */
const URETICI_SATIRI = new RegExp(`\\b(?:manufactur\\w*|uretici\\w*|imalatci\\w*|hersteller)\\b.{0,80}\\b(?:a\\.? ?s\\.?|ltd|gmbh|inc|corp|co|llc|s\\.?p\\.?a|srl|s\\.?r\\.?o|san|tic)\\b.{0,120}${POSTA_KODU.source}`);

/** Adres: sokak sözcüğü ile posta kodu birbirine yakın (aynı satır ya da komşu iki satır). */
function adresAra(sayfalar: string[][]): KarneKaniti[] {
  const kanit: KarneKaniti[] = [];
  sayfalar.forEach((satirlar, i) => {
    for (let k = 0; k < satirlar.length && kanit.length < KANIT_SAYISI; k++) {
      const pencere = satirlar.slice(k, k + 3).join(", ");
      const sade = normalize(pencere);
      const s = SOKAK.exec(sade);
      const p = POSTA_KODU.exec(sade);
      if (!s || !p || Math.abs(s.index - p.index) > 90) continue;
      kanit.push({ sayfa: i + 1, alinti: alintiYap({ sayfa: i + 1, ham: pencere, sade }, Math.min(s.index, p.index)) });
      break;
    }
  });
  return kanit;
}

const AGIRLIK = /\b(?:(?:net |gross |machine |total |shipping |approx\.? )*(?:weights?|weighs|mass)|(?:net |brut )?agirli\w*|kutle\w*|(?:netto|brutto)?gewicht|wiegt)\b[^.]{0,60}?\d[\d.,]* ?(?:kg|kilo\w*|lbs?|pounds?|ton\w*)\b|\b(?:weight|agirlik|gewicht|mass)[ .:]*[([] ?(?:kg|lbs?)\b/;
const TASIMA = /\b(?:transport(?:ing|ation|ieren)?|lift(?:ing)? (?:the )?(?:machine|unit|equipment|compressor|printer|point|eye|device)\w*|fork ?(?:lift|truck)s?|hoist\w*|crane|unpack\w*|moving the (?:machine|unit|equipment)|storage of|stor(?:e|ing) the (?:machine|unit|equipment|tiller|saw)|long[- ]term storage|tasima\w*|tasin\w*|nakliy\w*|kaldirma\w*|forklift\w*|depola(?:ma|n)\w*|heben|gabelstapler|lagerung|einlager\w*)\b/;

const ENERJI_KES =
  /\b(?:disconnect\w*|unplug\w*|(?:remove|pull(?: out)?) the (?:power )?plug|lock-?(?:ed )?out|loto|(?:turn|switch|shut)(?:ed|ing)?\b.{0,40}\boff|off\b.{0,20}\bpower switch|power (?:is )?off|(?<!temperature )shut(?:ting)? down (?:the|and|before)|de-?energi[sz]\w*|(?:reliev|releas|bleed)\w* .{0,30}pressure|fis\w* (?:\w+ )?(?:cek|cikar)\w*|enerji\w* kes\w*|(?:gucu|elektrig\w*|salter\w*) .{0,20}(?:kapat|kes)\w*|basinc\w* .{0,20}(?:bosalt|tahliye)\w*|netzstecker|netzschalter|(?:aus|ab)(?:zu|ge)?schalt\w*|vom netz|spannungsfrei|stromlos)\b/;
const BAKIM_ISI =
  /\b(?:maint\w*|servic(?:e|ing)|clean\w*|adjust\w*|repair\w*|inspect\w*|lubricat\w*|(?:chang|replac|install|remov|mak)(?:e|ing) (?:any |the )?(?:adjust\w*|repair\w*|blade|part|filter|belt|accessor|oil|needle)\w*|opening the|bakim\w*|temizl\w*|ayar\w*|onar\w*|tamir\w*|degistir\w*|yagla\w*|wartung\w*|reinig\w*|einstell\w*|reparatur\w*|instandhalt\w*|wechsel\w*|(?:folgende|following|asagidaki) (?:arbeit|work|islem)\w*)\b/;

const BIRIMLI = /\d ?(mm|cm|m|in|kg|lbs?|v|vac|volts?|hz|kw|w|watts?|hp|bg|rpm|d\/dak|u\/min|a|amps?|psig?|bar|cfm|scfm|l|lt|litre|°c)\b/g;
/** Teknik değer sayfası: en az beş farklı satırda, en az dört farklı birimle değer yazan sayfa. */
function degerSayfasi(sayfalar: string[][]): KarneKaniti[] {
  return sayfalar
    .flatMap((satirlar, i) => {
      const degerli = satirlar.filter((s) => s.length <= 120).map((s) => ({ s, b: [...normalize(s).matchAll(BIRIMLI)].map((x) => x[1]) })).filter((x) => x.b.length > 0);
      const birim = new Set(degerli.flatMap((x) => x.b));
      return degerli.length >= 5 && birim.size >= 4 ? [{ sayfa: i + 1, alinti: degerli.slice(0, 3).map((x) => x.s).join(" · ").slice(0, ALINTI) }] : [];
    })
    .slice(0, KANIT_SAYISI);
}

const TARIF: Record<KarneDurumu, string> = {
  bulundu: "Konuyu anlatan metin var. İçeriğin yeterliliğine insan bakmalı.",
  kontrol: "",
  yok: "Metinde bulunamadı. Yalnız resimde anlatılmış olabilir.",
  gecerliyse: "Metinde bulunamadı.",
};

/**
 * `sayfalar`: PDF'in sayfa metinleri (pdf-oku.ts), 0. eleman 1. sayfa. `model`: makinenin etiketindeki ad (isteğe bağlı);
 * verilirse kılavuzda birebir aranır.
 */
export function karneCikar(sayfalar: string[], { model }: { model?: string } = {}): KarneSonucu {
  const metinsizSayfalar = sayfalar.flatMap((m, i) => ((m.match(/\p{L}/gu) ?? []).length < METINSIZ_HARF ? [i + 1] : []));
  const satirli = sayfalar.map(sayfaSatirlari);
  const cumleler = satirli.flatMap((s, i) => cumlele(i + 1, s));

  const bul = (t: Tanim): { durum: KarneDurumu; kanit: KarneKaniti[]; not?: string } => {
    if (t.kod === "imalatci") {
      const adres = adresAra(satirli);
      if (adres.length === 0) adres.push(...ara(cumleler, URETICI_SATIRI));
      if (adres.length > 0) return { durum: "bulundu", kanit: adres };
    }
    if (t.kod === "model" && model?.trim()) {
      const aranan = normalize(model).replace(/[^a-z0-9]+/g, "");
      const kanit: KarneKaniti[] = [];
      for (const c of cumleler) {
        if (kanit.length === KANIT_SAYISI) break;
        if (aranan && c.sade.replace(/[^a-z0-9]+/g, "").includes(aranan) && !kanit.some((k) => k.sayfa === c.sayfa)) kanit.push({ sayfa: c.sayfa, alinti: alintiYap(c, 0) });
      }
      if (kanit.length > 0) return { durum: "bulundu", kanit };
      return { durum: "yok", kanit: [], not: `“${model.trim()}” kılavuzda geçmiyor. Kılavuz hangi modele ait olduğunu açıkça söylemeli.` };
    }
    if (t.kod === "model" && !model?.trim()) {
      const aday = ara(cumleler, t.zayif!);
      return { durum: "kontrol", kanit: aday, not: "Makinenin etiketindeki model girilmedi; kılavuzdaki adla aynı mı elle bakılmalı." };
    }
    if (t.kod === "tasima") {
      const agirlik = ara(cumleler, AGIRLIK).slice(0, 1);
      const tasima = ara(cumleler, TASIMA).slice(0, 2);
      if (agirlik.length > 0 && tasima.length > 0) return { durum: "bulundu", kanit: [...agirlik, ...tasima] };
      if (tasima.length > 0) return { durum: "kontrol", kanit: tasima, not: "Taşıma ya da depolama anlatılıyor, ama makinenin ağırlığı bulunamadı." };
      if (agirlik.length > 0) return { durum: "kontrol", kanit: agirlik, not: "Ağırlık var, ama taşıma ve kaldırma anlatılmıyor." };
      return { durum: "yok", kanit: [] };
    }
    if (t.kod === "tanim") {
      const baslik = ara(cumleler, t.guclu);
      const tablo = degerSayfasi(satirli);
      if (tablo.length > 0) return { durum: "bulundu", kanit: [...baslik, ...tablo.filter((x) => !baslik.some((b) => b.sayfa === x.sayfa))].slice(0, KANIT_SAYISI) };
    }
    if (t.kod === "guvenli-bakim") {
      const isli = (c?: Cumle, sayfa?: number) => c !== undefined && c.sayfa === sayfa && BAKIM_ISI.test(c.sade);
      const kanit = ara(cumleler.filter((c, i) => isli(c, c.sayfa) || isli(cumleler[i - 1], c.sayfa) || isli(cumleler[i + 1], c.sayfa)), ENERJI_KES);
      if (kanit.length > 0) return { durum: "bulundu", kanit };
    }
    const guclu = ara(cumleler, t.guclu);
    if (guclu.length > 0) return { durum: "bulundu", kanit: guclu };
    const zayif = t.zayif ? ara(cumleler, t.zayif) : [];
    if (zayif.length > 0) return { durum: "kontrol", kanit: zayif, not: t.zayifNot };
    return { durum: t.kosul ? "gecerliyse" : "yok", kanit: [] };
  };

  const maddeler = TANIMLAR.map((t): KarneMaddesi => {
    const b = bul(t);
    const aciklama = `${b.not ?? TARIF[b.durum]}${b.durum !== "bulundu" && t.kosul ? ` ${t.kosul} gerekir.` : ""}`.trim();
    return { kod: t.kod, ab: t.ab, tr: t.tr, baslik: t.baslik, durum: b.durum, aciklama, istenecek: t.istenecek, kanit: b.kanit };
  });
  const sayim: Record<KarneDurumu, number> = { bulundu: 0, kontrol: 0, yok: 0, gecerliyse: 0 };
  for (const m of maddeler) sayim[m.durum]++;
  return { maddeler, sayim, sayfaSayisi: sayfalar.length, metinsizSayfalar };
}

export const KARNE_NOTU =
  "Bu karne kılavuzun metnini otomatik tarar; hukuki görüş ya da uygunluk belgesi değildir. “Bulundu”, konuyu anlatan bir metin olduğu anlamına gelir; içeriğin yeterli olduğunu göstermez. Uygunluk değerlendirmesi üreticinin sorumluluğundadır.";

/** Bent etiketi: harfler aynıysa bir kez, değilse ikisi de. */
export const bentYaz = (m: Pick<KarneMaddesi, "ab" | "tr">) => (m.ab === m.tr ? `(${m.ab})` : `(${m.tr}), AB metninde (${m.ab})`);

export function karneMarkdown(baslik: string, k: KarneSonucu): string {
  const s = [
    `# Kılavuz karnesi: ${baslik}`,
    "",
    `${k.maddeler.length} madde: ${k.sayim.bulundu} bulundu, ${k.sayim.kontrol} kontrol edilmeli, ${k.sayim.yok} bulunamadı, ${k.sayim.gecerliyse} geçerliyse eklenmeli. ${k.sayfaSayisi} sayfa tarandı.`,
    "",
    "Dayanak: 2023/1230 EK III, 1.7.4.2.",
    "",
  ];
  if (k.metinsizSayfalar.length > 0) s.push(`Metni okunamayan sayfalar: ${k.metinsizSayfalar.join(", ")}. Bu sayfalara elle bakılmalı.`, "");
  for (const m of k.maddeler) {
    s.push(`## ${KARNE_ETIKETI[m.durum]}: ${m.baslik} ${bentYaz(m)}`, "", m.aciklama);
    for (const x of m.kanit) s.push(`- Sayfa ${x.sayfa}: “${x.alinti}”`);
    if (m.durum !== "bulundu") s.push("", `İstenecek: ${m.istenecek}`);
    s.push("");
  }
  s.push(KARNE_NOTU, "");
  return s.join("\n");
}
