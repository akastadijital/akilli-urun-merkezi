// Sorulan işe bağlanan emniyet cümleleri (ikinci katman; emniyet-cumlesi.ts tanır, burada işe göre seçilir).
// Cümle şeride yalnız şu yollardan biriyle girer:
//  1. Cevap o cümlenin kendisini söylüyor ("Never rip a workpiece shorter than 10 inches"): gövdede yazan yasak şeritte de görünür.
//  2. Cümle, sorunun ya da cevabın anlattığı DURUMLA aynı durumu anlatıyor (sıkışan işi çıkarma, kaldırılan makinenin altı, hasarlı
//     parça, temizlik, çocuk, elle besleme). Durum sözcükleri dilden dile ve kişiden kişiye değişir; eşleşme durum adıyla yapılır.
//  3. Cümle, sorulan parçayı adlandırıyor: kılavuzda seyrek geçen bir sözcüğü soruyla paylaşıyor.
// Genel öğüt ("use common sense") hiçbir yola girmez ve gösterilmez.
import { butunUyarilar, KAYNAKTAN_AYIR, tehlikeTuru, type TehlikeTuru } from "./emniyet-cumlesi";
import { degerSorusu } from "./deger-sorusu";
import { isTurleri, uyariNesnesi, type KilavuzUyarisi } from "./kilavuz-uyarisi";
import type { ChunkRecord } from "./store";
import { normalize, stem, tokenize } from "./text";

/** Durum: soruda ya da cevapta `is`, kılavuz cümlesinde `uyari` aranır (normalize metin; tr/en/de). */
const DURUMLAR: { ad: string; is: RegExp; uyari: RegExp; yalnizSoru?: true; heryerde?: true }[] = [
  {
    ad: "sikisma",
    is: /\b(?:jam\w*|stuck|clog\w*|plugg?ed up|wrapped|tangled|wound around|caught|pinch\w*|bind(?:s|ing)?|stop(?:s|ing|ping)? when|sikis\w*|dolan\w*|tikan\w*|takil(?:di|iyor|mis)\w*|(?:ver|ein)?klemm\w*|(?:ver)?stopf\w*|gewickelt)\b/,
    uyari: /\b(?:remov\w*|clear\w*|reach\w*|scrape|(?:keep|hands?|fingers?)\b[^.;]{0,40}\b(?:away|clear)|disassembl\w*|entfern\w*|greif\w*|cikar\w*|uzan\w*|sok\w*)\b/,
  },
  {
    ad: "kaldirma",
    // "Altına girmeyin" kuralı kılavuzda bir kez, genel bölümde yazar.
    heryerde: true,
    is: /\b(?:rais(?:e|ed|ing)|lift(?:ed|ing)?|support\w*|jack\w*|underneath|block(?:s|ing)\b|kaldir\w*|takoz\w*|destekle\w*|altina gir\w*|anheb\w*|angehoben|abstutz\w*)\b/,
    uyari: /\b(?:under(?! no circumstances)|beneath|unter|altin\w*)\b/,
  },
  {
    // Kendiliğinden inen, düşen ya da kalkan üst kafa: "elinizi altına koymayın" kuralı genel bölümde yazar.
    ad: "inen-parca",
    heryerde: true,
    yalnizSoru: true,
    is: /\b(?:crash\w*|slam\w*|com(?:es|ing) down|falls? down|goes up|barely lifts|sert iniyo\w*|kendiliginden iniyo\w*|dusuyo\w*|kalkmiyo\w*|senkt sich|fallt (?:herunter|runter))\b/,
    uyari: /\b(?:under(?! no circumstances| pressure)|beneath|(?:controlled|sudden) movement|altin\w*|unter(?! druck))\b/,
  },
  {
    ad: "temizlik",
    is: /\b(?:clean\w*|wash\w*|rins\w*|hos(?:e|ing)|dishwash\w*|wipe\w*|rust\w*|temizl\w*|yika\w*|bulasik\w*|pas(?:lan\w*|li)?|reinig\w*|spul\w*|abspul\w*|wasch\w*|rost\w*)\b/,
    uyari: /\b(?:clean\w*|wash\w*|submerg\w*|immers\w*|temizl\w*|yika\w*|su ile|reinig\w*|wasser\w*)\b/,
  },
  {
    ad: "cocuk",
    yalnizSoru: true,
    is: /\b(?:son|daughter|kids?|child(?:ren)?|boy|girl|nephew|teen\w*|oglum|kizim|cocu[gk]\w*|yegen\w*|sohn|tochter|kinder|(?:mein|dem|das|ein) kind)\b/,
    uyari: /\b(?:child(?:ren)?|minors?|cocuk\w*|kinder\w*)\b/,
  },
  {
    ad: "hasar",
    yalnizSoru: true,
    is: /\b(?:damaged|crack\w*|frayed|torn|chipped|dull|bent|warped|wobbl\w*|hasarli|catla\w*|yipran\w*|yirtil\w*|korel\w*|egril\w*|beschadigt\w*|gerissen|riss\w*|stumpf\w*|verbogen)\b/,
    uyari: /\b(?:damaged|dull|cracked|broken|warped|worn|hasarli\w*|catlak\w*|kor\b|beschadigt\w*|stumpf\w*|rissig\w*|defekt\w*)\b/,
  },
  {
    ad: "ariza",
    yalnizSoru: true,
    is: /\b(?:won'?t (?:start|run|turn on|power on|work|go)|doesn'?t (?:start|run|turn|work|go)|not (?:starting|working|running|turning)|fix it|calismiyo\w*|calismaz|acilmiyo\w*|donmuyo\w*|lauft nicht|startet nicht|springt nicht an|geht nicht)\b/,
    uyari: /\b(?:servic\w*|repair\w*|adjust\w*|maintenance|troubleshoot\w*|bakim\w*|onarim\w*|ariza\w*|wartung\w*|reparatur\w*|storung\w*)\b[^]*\b(?:disconnect\w*|unplug\w*|power off|turn(?:ed)? off|fis\w*|enerji\w*|salter\w*|netz\w*)\b|\b(?:disconnect\w*|unplug\w*|turn\w* (?:\w+ )?off|fis\w*|enerji\w*|salter\w*|netz\w*)\b[^]*\b(?:servic\w*|repair\w*|adjust\w*|maintenance|bakim\w*|onarim\w*|ariza\w*|wartung\w*|reparatur\w*)\b/,
  },
  {
    ad: "degisiklik",
    yalnizSoru: true,
    is: /\b(?:rewir\w*|convert\w*|modif\w*|cut off the plug|umbau\w*|umrust\w*|donustur\w*|modifiye\w*)\b/,
    uyari: /\b(?:modif\w*|alter\w*|verander\w*|umbau\w*|degisiklik\w*|degistirmeyin\w*)\b/,
  },
  {
    ad: "elle-besleme",
    is: /\b(?:by hand|with my (?:hands?|fingers?)|feed(?:ing)? (?:the |it|them|box\w*|meat|wood|in)|push\w* (?:it|the|meat|box\w*|stick)|stuff(?:ing|ed)?|pack\w* the|elle|elimle|besle\w*|von hand|mit der hand|zufuhr\w*)\b/,
    uyari: /\b(?:by hand|hands?|fingers?|reach\w*|el(?:le|iniz\w*|leriniz\w*)|parmak\w*|hande?n?|finger\w*)\b/,
  },
];

/** İşi, parçayı ya da makineyi ayırt etmeyen sözcükler. */
const GENEL = new Set(
  (
    "note machine unit equipment part work use make sure using manual power turn off time need want first new personal attempt never always while running operate operating operation " +
    "injury serious severe death risk result cause avoid prevent safety operator user person instruction follow keep must only any all when with from into not your any other have may can " +
    "before after until proper properly correct correctly tool place product device service replace remove change check set adjust clean hand finger body inch way side set run start stop long much many size number " +
    "maschine gerat teil arbeit nicht niemals immer makine makina parca cihaz urun once sonra mutlaka asla kesinlikle dikkat kullan yap et"
  )
    .split(" ")
    .map(stem),
);
const kokle = (t: string) => stem(t).replace(/(?<=\p{L}{3}[^s])s$/u, "");
const koklar = (t: string) => new Set(tokenize(t).filter((x) => x.length >= 3 && !/^\d/.test(x)).map(kokle).filter((k) => !GENEL.has(k)));

const siklik = new WeakMap<ChunkRecord[], Map<string, number>>();
function parcaSikligi(tum: ChunkRecord[]): Map<string, number> {
  let df = siklik.get(tum);
  if (!df) {
    df = new Map();
    for (const c of tum) for (const k of koklar(`${c.sectionTitle} ${c.content}`)) df.set(k, (df.get(k) ?? 0) + 1);
    siklik.set(tum, df);
  }
  return df;
}

type Cumle = { c: ChunkRecord; metin: string; n: string; d: string; tur: TehlikeTuru; ozel: string[] };
const cumleOnbellek = new WeakMap<ChunkRecord[], Cumle[]>();
/** Kılavuzun insana tehlike söyleyen bütün cümleleri; parça dizisi değişmedikçe bir kez hesaplanır. */
function kilavuzCumleleri(tum: ChunkRecord[]): Cumle[] {
  let liste = cumleOnbellek.get(tum);
  if (!liste) {
    const df = parcaSikligi(tum);
    const seyrek = Math.max(2, tum.length * 0.12);
    liste = tum.flatMap((c) =>
      butunUyarilar(c.content).flatMap((metin) => {
        const tur = tehlikeTuru(metin);
        return tur ? [{ c, metin, n: ` ${normalize(metin)} `, d: duz(metin), tur, ozel: [...koklar(metin)].filter((k) => (df.get(k) ?? 0) <= seyrek) }] : [];
      }),
    );
    cumleOnbellek.set(tum, liste);
  }
  return liste;
}

const duz = (t: string) => normalize(t).replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Aynı ilgide hangi cümle önce: eli ya da çalışan makineyi söyleyen, genel öğütten önce gelir. */
const AGIRLIK: Record<TehlikeTuru, number> = { calisirken: 3, el: 2, alti: 2, enerji: 2, kisi: 1, hasarli: 1, diger: 0, yasak: 0 };

/** Parça siparişi: kullanıcı numara soruyor, işi yapmıyor. */
const PARCA_SIPARISI = /\b(?:part (?:no|number)|order(?:ing)?|parca (?:no|numara\w*|kodu)|siparis\w*|teilenummer|artikelnummer|bestell\w*)\b/;

/** Cevap parça söktürüyor ya da gevşettiriyor (menü adımı değil). */
const SOKME =
  /\b(?:loosen\w*|unscrew\w*|disassembl\w*|dismantl\w*|take (?:off|apart)|(?:remove|replace|swap)(?! the (?:filament|print|box|product|paper|debris))|sok(?:un|up|erek|meden|tukten)\w*|gevset\w*|degistir\w*|los(?:en|e)\b|abschraub\w*|ausbau\w*|abnehm\w*|auswechs\w*|austausch\w*)\b/;
/** "Unplug the machine" gibi kısa adım da enerjiyi keser. */
const FIS_CEK = /\b(?:unplug\w*|disconnect\w* (?:the )?(?:electric\w*|power)\w*|fis\w* (?:prizden )?(?:cek\w*|cikar\w*)|netzstecker (?:zieh\w*|gezogen)|ziehen sie den (?:netz)?stecker)\b/;
/** Her bakımdan önce geçerli kural; tek işe yazılmış ("before changing the fuse") uyarı değil. */
const BAKIMDAN_ONCE =
  /\b(?:before|prior to|while|when)\b[^.]{0,40}\b(?:any|servic\w*|maintenance|repair\w*|disassembl\w*|adjust\w*)\b|\b(?:bakim|onarim|temizlik|sokm?e|tamir|ayar)\w*\b[^.]{0,40}\b(?:once|evvel|sirasinda|esnasinda)\b|\b(?:vor|bei)\b[^.]{0,40}\b(?:wartung\w*|reparatur\w*|arbeiten|reinigung\w*|einstell\w*)\b/;

export interface EmniyetAdayi {
  uyari: KilavuzUyarisi;
  puan: number;
  tur: TehlikeTuru;
  /** Hangi yolla bağlandı (ölçüm ve tanı için). */
  yol: string;
}

/**
 * Sorulan işe bağlanan emniyet cümleleri, en ilgili önce. `alinti`: cevabın dayandığı kılavuz cümleleri (kılavuz dilinde).
 * `isVar`: soru ya da cevap elle iş anlatıyor; parça adı yolu yalnız o zaman açılır.
 */
export function isinEmniyetCumleleri(o: { soru: string; cevap: string; talimatlar: string[]; alinti: string[]; used: ChunkRecord[]; tum: ChunkRecord[]; isVar: boolean; gosterilen?: string[] }): EmniyetAdayi[] {
  // "How fast can i run it before it jams": sıkışma olmuş değil, sınır soruluyor.
  const soruN = ` ${normalize(o.soru).replace(/\bbefore (?:it|they) \w+/g, " ")} `;
  const adimN = ` ${normalize(o.talimatlar.join(" "))} `;
  // Yalnız değer soran ve adım yaptırmayan cevapta durum aranmaz ("how fast can i run it before it jams").
  const yalnizDeger = o.talimatlar.length === 0 && (degerSorusu(o.soru) || PARCA_SIPARISI.test(soruN));
  const durumlar = yalnizDeger ? [] : DURUMLAR.filter((d) => d.is.test(soruN) || (!d.yalnizSoru && d.is.test(adimN)));
  const isler = isTurleri(o.talimatlar);
  const sokuyor = SOKME.test(adimN);
  const durdu = /\b(?:jam\w*|stuck|clog\w*|stop(?:s|p?ed|p?ing)|sikis\w*|tikan\w*|durdu\w*|duruyo\w*|klemm\w*|stopf\w*|blockier\w*)\b/.test(soruN);
  // Yalnız cevap ve şerit: "fişi çekmeden değiştirsem" diyen soru önlemi almış sayılmaz.
  const enerjiVar = [o.cevap, ...(o.gosterilen ?? [])].some((x) => KAYNAKTAN_AYIR.test(` ${normalize(x)} `) || FIS_CEK.test(normalize(x)));
  const alintilar = o.alinti.map(duz).filter((x) => x.split(" ").length >= 5);
  const soruKok = koklar(o.soru);
  const cevapKok = koklar(`${o.cevap} ${o.alinti.join(" ")}`);
  const kullanilan = new Set(o.used.map((c) => c.id));
  const sonuc: EmniyetAdayi[] = [];
  for (const { c, metin, n, d, tur, ozel } of kilavuzCumleleri(o.tum)) {
    const burada = kullanilan.has(c.id);
    if (burada && alintilar.some((a) => d.includes(a) || a.includes(d))) {
      sonuc.push({ uyari: uyariNesnesi(c, metin), puan: 10, tur, yol: "alinti" });
      continue;
    }
    if (tur === "yasak") continue;
    const soruda = ozel.filter((k) => soruKok.has(k)).length;
    const cevapta = ozel.filter((k) => cevapKok.has(k)).length;
    const durum = durumlar.find((x) => x.uyari.test(n));
    // Durum yalnız cevabın adımından geliyorsa cümle o bölümden olmalı ya da soruyla ortak bir parça adı taşımalı.
    if (durum && (durum.heryerde || durum.is.test(soruN) || burada || soruda > 0)) {
      sonuc.push({ uyari: uyariNesnesi(c, metin), puan: 5 + soruda * 2 + cevapta + (burada ? 1 : 0) + AGIRLIK[tur] + (tur === "kisi" ? 4 : 0), tur, yol: durum.ad });
      continue;
    }
    // Makinenin bütünü için yazılmış "çalışırken … yapmayın" yasağı, yaptırılan iş aynı türdense her bölümde geçerlidir.
    if (tur === "calisirken" && isler.size > 0 && [...isTurleri([metin])].some((x) => isler.has(x)) && !/\b(?:if|unless|wenn|eger)\b/.test(n)) {
      sonuc.push({ uyari: uyariNesnesi(c, metin), puan: 4 + soruda * 2 + cevapta + AGIRLIK[tur], tur, yol: "is-turu" });
      continue;
    }
    // Parça söktüren ya da sıkışma/duruş sorulan cevapta enerji kesme hiç yazmıyorsa kılavuzun genel "bakımdan önce fişi çekin" kuralı.
    if (tur === "enerji" && !enerjiVar && (sokuyor || (durdu && durumlar.length > 0)) && BAKIMDAN_ONCE.test(n)) {
      sonuc.push({ uyari: uyariNesnesi(c, metin), puan: 7 + soruda + (burada ? 1 : 0), tur, yol: "bakim" });
      continue;
    }
    // Cevabın dayandığı bölümün, eli ya da altına girmeyi söyleyen uyarısı o bölümün adımları anlatılırken geçerlidir.
    if (burada && !yalnizDeger && o.talimatlar.length > 0 && soruda + cevapta > 0 && (tur === "el" || tur === "alti") && !/\b(?:if|unless|wenn|falls|eger)\b/.test(n)) {
      sonuc.push({ uyari: uyariNesnesi(c, metin), puan: 4 + soruda * 2 + cevapta + AGIRLIK[tur], tur, yol: "bolum" });
      continue;
    }
    if (!o.isVar || yalnizDeger || tur === "kisi") continue;
    if (soruda >= 2 || (burada && soruda >= 1 && cevapta >= 2)) sonuc.push({ uyari: uyariNesnesi(c, metin), puan: soruda * 2 + cevapta + (burada ? 2 : 0) + AGIRLIK[tur], tur, yol: "parca" });
  }
  return sonuc.sort((a, b) => b.puan - a.puan);
}
