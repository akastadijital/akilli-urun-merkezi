// Sorulan İŞİN ağır yaralanma uyarısı (bağımsız denetim 2026-12-31, EMAX). Uyarı kararı cevabın yaptırdığı adıma bakıyordu:
// "yağ değişimi yapıyorum, kaç litre koyayım" sorusunun cevabı yalnız "6 litre"dir, adım yoktur; bu yüzden kılavuzun o iş için
// yazdığı "basınçlı tank, ciddi yaralanmayı önlemek için önce basıncı boşaltın" uyarısı gösterilmiyordu. Oysa kullanıcı işi
// yapıyor. Kural: soru ya da cevap elle bir iş anlatıyorsa, kılavuzun O İŞ için yazdığı ağır uyarı gösterilir.
// "O iş": (1) cevabın dayandığı bölümdeki ağır uyarı soruyla ya da cevapla seyrek bir sözcük paylaşıyor ("pipe"), ya da
// (2) bölümün başlığı işin adı ("Changing Oil" ↔ "doing an oil change"), cevap başka sayfadan gelse bile.
// Saf bilgi sorusu ("emniyet valfi kaç psi'de açar") iş anlatmaz: uyarı eklenmez. Yalnız ekler, hiçbir uyarıyı kaldırmaz.
import { ekUyariVar } from "./ek-uyari-isareti";
import { IS } from "./deger-sorusu";
import { baglamliGosterim, cumleler, isTurleri, KENDI_ONLEMI, ONCEKINE_BAGLI, SONUC, talimatMi, uyariCumleleri, uyariNesnesi, type KilavuzUyarisi } from "./kilavuz-uyarisi";
import type { ChunkRecord } from "./store";
import { normalize, stem, tokenize } from "./text";

/** Kullanıcı kendi işini anlatıyor: "can i use", "we are running", "döşeyeceğim", "ich will … anschließen". */
const KENDI_ISI =
  /\b(?:(?:can|could|should|shall|may|must|do|did|am|are|have) (?:i|we)|(?:i|we) \p{L}+|i'?m|i'?ll|i'?ve|we'?re|we'?ll|gonna|wanna|going to|trying to)\b|\b(?:kann|soll|muss|darf|will|mochte|mache|brauche) ich\b|\b(?:wir|ich) (?:kann|konnen|sollen|mussen|wollen|haben|machen|brauchen|soll|muss|darf|will|mochte|mache|brauche|hab)\b|\p{L}{2,}(?:acag[ıi]m|ecegim|acam|ecem|cam|cem|iyorum|uyorum|iyoruz|uyoruz|acag[ıi]z|eceg[ıi]z|al[ıi]m|elim|iyom|uyom|ayim|eyim|abilir miyim|ebilir miyim|mam|mem|malıy[ıi]m|maliyim|meliyim)\b/u;

/** Makinenin kendi davranışı soruluyor ("at what psi does the valve open", "wann öffnet das Ventil"): o yan cümledeki fiil kullanıcının işi değil. */
const MAKINENIN_ISI =
  /\b(?:does|do|did|will|is|are) (?:the|it|this|these|its)\b(?!\s+(?:\w+ )?(?:ok|okay|safe|alright|fine|hurt|bad|allowed|possible|dangerous)\b)[^,.;?!]*|\b(?:offnet|schliesst|schaltet) (?:das|die|der|es|sich)\b[^,.;?!]*|[^,.;?!]*\b\p{L}+(?:iliyor|uluyor|ilir|ulur|iyor|uyor) mu\b/gu;
/** `IS` listesinde olmayan iş biçimleri: Almanca birleşik adlar (Ölwechsel), kaldırma, taşıma, bağlama, bakım. */
const EK_IS =
  /\b(?:lift(?:ing|ed)?|mov(?:e|ing)|hook\w* up|attach\w*|connect\w*|tension\w*|sharpen\w*|servic\w*|maintenance|top (?:it |up)\w*|unjam\w*)\b|\b\p{L}*(?:wechsel|tausch|einbau|ausbau|montage|reinigung|wartung)\b|\b(?:tasi\w+|kaldir\w+|bakim\w*|bagla\w+|gerdir\w+|bile(?:mek|yecegim|yim))\b/u;

/** Soruda elle yapılan bir iş fiili var (makinenin kendi davranışı dışında). */
function isFiiliVar(soru: string): boolean {
  const kalan = ` ${normalize(soru)} `.replace(MAKINENIN_ISI, " ");
  return EK_IS.test(kalan) || IS.some((re) => re.test(kalan));
}

/** Tek konuşma turu iş anlatıyor mu. */
export function isAnlatiyor(soru: string): boolean {
  return KENDI_ISI.test(` ${normalize(soru)} `) || isFiiliVar(soru);
}

/** Yalnız sonucu söyleyen cümle ("Serious injury or death could result."): neyin yasak olduğu önceki cümlededir. */
const YALNIZ_SONUC = /^\W*(?:(?:severe|serious|fatal|personal|bodily)\s+)*(?:injury|injuries|death|burns?|electrocution|shock)\b[^,;]{0,60}\b(?:result|occur|happen)\w*\W*$/;
/**
 * İşi makine çalışırken, basınç ya da gerilim altındayken yapma yasağı ("NEVER ATTEMPT TO ADJUST THE ROTARY TILLER WHILE THE
 * TRACTOR IS RUNNING"): sonucu söylemese de ağırdır; kılavuz onu "NOTE:" diye yazmış olabilir.
 */
const CALISIRKEN_YASAK =
  /\b(?:never|do not|don'?t|must not)\b[^.;]{3,120}\b(?:while|when|with|during)\b[^.;]{0,60}\b(?:running|in operation|in motion|moving|operating|under pressure|pressurized|energized|plugged in|turning)\b|\b(?:nie|niemals|nicht)\b[^.;]{3,120}\b(?:lauf(?:t|end\w*)|in betrieb|unter (?:druck|spannung))\b|\b(?:laufend\w*|wahrend [^.;]{0,60}(?:lauft|in betrieb))\b[^.;]{0,120}\b(?:nie|niemals|nicht)\b|\b(?:calisirken|calisir (?:halde|durumda)\w*|basinc altinda\w*|enerji altinda\w*)\b[^.;]{0,120}\w(?:mayin|meyin)(?:iz)?\b/;
/** Ne yapılacağını söylemeden sonucu bildiren cümle ("Touching the damaged area could cause electrical shock …"): önlem önceki cümlededir. */
const SONUCA_BAGLI = /\b(?:could|can|may|might|will) (?:cause|result|lead)\b|\b(?:kann|konnen)\b[^.;]*\b(?:verursachen|fuhren)\b|\b(?:neden|yol|sebep) (?:olabilir|acabilir)\b/;
/** Cümlenin sonuna sonraki maddenin harfi yapışmış ("… serious injury. k.") ya da cümle yeni maddeyle başlıyor. */
const MADDE_SONU = /[.!?]\s+[a-z\d]{1,2}[.)]$/iu;
const MADDE_BASI = /^(?:[a-z\d]{1,2}[.)]|[•●▪■])\s/iu;
/** Tehlikenin kendisini söyleyen cümle ("… is a pressurized component"): ardındaki önlemle birlikte anlaşılır. */
const TEHLIKELI_PARCA = /\b(?:is|are|ist|sind)\b[^.;]{0,40}\b(?:pressurized|pressure|hot|sharp|live|heavy|druck\w*|heiss|scharf)\b|\bweigh/;
/** Kendi etiketiyle başlayan cümle ayrı bir uyarıdır, öncekiyle birleştirilmez. */
const ETIKETLI = /^\W*(?:warning|caution|danger|uyari|dikkat|tehlike|warnung|vorsicht|gefahr|achtung)\b/;
/** Bitişik uyarı cümleleri tek uyarı olarak en çok bu uzunlukta birleşir. */
const BLOK_SINIRI = 330;

type AgirUyari = { uyari: KilavuzUyarisi; kok: Set<string> };
const onbellek = new WeakMap<ChunkRecord, AgirUyari[]>();

/** Parçanın ağır (yaralanma/ölüm/yanık/çarpılma söyleyen) uyarıları; hemen ardındaki uyarı cümleleriyle birlikte. */
export function agirUyarilar(c: ChunkRecord): AgirUyari[] {
  const hazir = onbellek.get(c);
  if (hazir) return hazir;
  const duz = c.content.replace(/\s+/g, " ");
  const sirali = cumleler(c.content).map((x) => x.replace(/\s+/g, " ").trim());
  const uyarilar = uyariCumleleri(c.content);
  for (const x of sirali) if (x.length <= 300 && !x.includes("|") && CALISIRKEN_YASAK.test(normalize(x)) && !uyarilar.some((u) => x.endsWith(u) || u.includes(x))) uyarilar.push(x);
  /** "Serious injury could result. WARNING": sondaki etiket sonraki uyarınındır. */
  const etiketsiz = (x: string) => x.replace(/(?<=[.!])\s+(?:WARNING|CAUTION|DANGER|NOTICE|UYARI|D[İI]KKAT|WARNUNG|VORSICHT|GEFAHR)\W*$/u, "");
  const uyariMi = (x: string | undefined) => !!x && uyarilar.some((u) => u === x || x.endsWith(u));
  const sonuc: AgirUyari[] = [];
  const alinan = new Set<string>();
  for (const metin of uyarilar) {
    if ((!SONUC.test(normalize(metin)) && !CALISIRKEN_YASAK.test(normalize(metin))) || alinan.has(metin)) continue;
    const i = sirali.findIndex((x) => x === metin || x.endsWith(metin));
    const temel = uyariNesnesi(c, metin);
    // "(caution) this work poses a risk of electric shock." ardındaki önlemle birlikte ("… after LED 3 has gone out").
    let blok = baglamliGosterim(metin, sirali, c.content).gosterim ?? etiketsiz(metin);
    const yalniz = YALNIZ_SONUC.test(normalize(etiketsiz(metin)));
    // Sonradan eklenmiş uyarı satırı kılavuzun kendi cümlesiyle tek alıntıda birleşmez.
    const bitisik = (x: string) => (!ekUyariVar(x) && x.length <= BLOK_SINIRI && duz.includes(x) ? x : null);
    if (i > 0) {
      // Tehlikenin kendisi önceki cümlede: yasak ("Never use plastic pipe …") ya da basınçlı parça.
      // Önceki cümlenin başına yapışmış adım ("2. Push and release switch A WARNING – Do not put hands …") alınmaz.
      const onceki = uyarilar.find((u) => sirali[i - 1].endsWith(u)) ?? sirali[i - 1];
      if (yalniz) {
        // Önlem birkaç cümle geride kalmış olabilir ("disconnect, lock out … This is especially important … Serious injury …").
        for (let k = i - 1; k >= Math.max(0, i - 3) && !MADDE_BASI.test(sirali[k]); k--) {
          const uzun = uyarilar.find((u) => sirali[k].endsWith(u)) ?? sirali[k];
          const aday = [uzun, ...sirali.slice(k + 1, i), etiketsiz(metin)].join(" ");
          if (aday.length > 420 || ekUyariVar(aday) || !duz.includes(aday)) break;
          if (KENDI_ONLEMI.test(normalize(uzun))) {
            blok = aday;
            break;
          }
        }
      } else if ((!KENDI_ONLEMI.test(normalize(metin)) && SONUCA_BAGLI.test(normalize(metin)) && !MADDE_BASI.test(metin) && (KENDI_ONLEMI.test(normalize(onceki)) || IS.some((re) => re.test(normalize(onceki))))) || ONCEKINE_BAGLI.test(metin) || (uyariMi(onceki) && TEHLIKELI_PARCA.test(normalize(onceki)))) blok = bitisik(`${onceki} ${metin}`) ?? blok;
    }
    // Neyin tehlikeli olduğunu söylemeyen tek başına sonuç cümlesi uyarı olarak gösterilmez.
    if (yalniz && blok === etiketsiz(metin)) continue;
    for (let j = i + 1; i >= 0 && j < sirali.length && uyariMi(sirali[j]) && !MADDE_BASI.test(sirali[j]) && !ETIKETLI.test(normalize(sirali[j])) && !MADDE_SONU.test(blok); j++) {
      const uzun = bitisik(`${blok} ${sirali[j]}`);
      if (!uzun) break;
      blok = uzun;
      alinan.add(sirali[j]);
    }
    sonuc.push({ uyari: blok === metin ? temel : { ...temel, gosterim: blok }, kok: koklar(blok) });
  }
  onbellek.set(c, sonuc);
  return sonuc;
}

/** Bölümün bütün işini kapsayan önlem: "before the following work", "die folgende Arbeit erst", "aşağıdaki işlemden önce". */
const BU_BOLUMUN_ISI = /\b(?:the )?following (?:work|procedures?|operations?|steps?|tasks?)\b|\bfolgende[nr]? (?:arbeit\w*|schritt\w*)\b|\basagidaki (?:is|islem|adim)\w*/;
/** Makinenin kendisi ve işi ayırt etmeyen sözcükler. */
const GENEL = new Set(
  "note machine unit equipment part work use make sure using manual power turn off time need want first new personal attempt never while running operating injury serious severe death risk result cause avoid prevent safety operator user person instruction follow maschine gerat teil arbeit makine parca cihaz"
    .split(" ")
    .map(stem),
);
/** Kök, İngilizce çoğul eki olmadan: "belt" ile "belts" aynı parçadır. */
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

/**
 * Bölüm başlığı sorulan işin adı mı: başlığın anlamlı sözcüklerinin en az ikisi ve en az üçte ikisi soruda; ya da başlığın nesnesi
 * soruda ve iş türü aynı ("Changing Oil" ↔ "how much oil do i put in", "Belts" ↔ "i'm tensioning the belts").
 */
function baslikIsi(baslik: string, soruKok: Set<string>, soruTum: Set<string>, turler: Set<string>, fiilli: boolean): boolean {
  const ad = baslik.replace(/\((?:part|teil|bölüm|continued)[^)]*\)/gi, "");
  const k = [...koklar(ad)];
  const ortak = k.filter((x) => soruKok.has(x)).length;
  if (ortak >= 2 && ortak * 3 >= k.length * 2) return true;
  const fiil = new Set(tokenize(ad).filter((t) => isTurleri([t]).size > 0 || IS.some((re) => re.test(` ${normalize(t)} `))).map(kokle));
  const nesne = k.filter((x) => !fiil.has(x));
  // Atılan genel sözcük başlıkta parçayı niteliyorsa soruda da aranır: "Safety Valve" başka vananın ("inlet valve") bölümü değildir.
  const niteleyen = tokenize(ad).filter((t) => t.length >= 3 && !/^(?:the|and|for|your|der|die|das|und|ile)$/.test(t)).map(kokle).filter((x) => !k.includes(x) && !fiil.has(x));
  if (!niteleyen.every((x) => soruTum.has(x))) return false;
  if (!fiilli || nesne.length === 0 || nesne.length > 2 || !nesne.every((x) => soruKok.has(x))) return false;
  const bolumTuru = isTurleri([ad]);
  return bolumTuru.size === 0 || turler.size === 0 || [...bolumTuru].some((t) => turler.has(t));
}

/**
 * Sorulan işe ait ağır uyarılar (en ilgili önce). `cevap`: gösterilen metin + LLM'in kılavuz dilindeki alıntıları.
 * Boş dizi: soru da cevap da iş anlatmıyor ya da kılavuz bu iş için ağır uyarı yazmamış.
 */
export function isUyarilari(o: { soru: string | string[]; cevap: string; used: ChunkRecord[]; tum: ChunkRecord[]; dil: "tr" | "en" | "de" }): KilavuzUyarisi[] {
  const talimatlar = cumleler(o.cevap).filter((c) => talimatMi(c, o.dil));
  // Turlar ayrı değerlendirilir: önceki turun bilgi sorusu yeni işi bastırmaz.
  const isTurlari = [o.soru].flat().filter(isAnlatiyor);
  if (talimatlar.length === 0 && isTurlari.length === 0) return [];
  const turler = isTurleri([...talimatlar, ...isTurlari]);
  // "i'm setting the skids": menü ya da değer girişi değilse elle ayardır.
  if (isTurlari.some((t) => /\b(?:set|setting) (?:the|my|our|up|both|these|those)\b/.test(normalize(t)) && !/\b(?:menu|display|screen|password|parameter|clock|language|temp\w*)\b/.test(normalize(t)))) turler.add("ayar");
  const df = parcaSikligi(o.tum);
  const seyrek = Math.max(2, o.tum.length * 0.15);
  const soruKok = koklar([o.soru].flat().join(" "));
  const soruTum = new Set(tokenize([o.soru].flat().join(" ")).map(kokle));
  const cevapKok = koklar(o.cevap);
  const fiilli = isTurlari.some(isFiiliVar);
  const adaylar: { u: KilavuzUyarisi; puan: number }[] = [];
  const kullanilan = new Set(o.used.map((c) => c.id));
  for (const c of o.tum) {
    const isBolumu = baslikIsi(c.sectionTitle, soruKok, soruTum, turler, fiilli);
    for (const { uyari, kok } of agirUyarilar(c)) {
      const ozel = [...kok].filter((k) => !GENEL.has(k) && (df.get(k) ?? 0) <= seyrek);
      if (!isBolumu && !kullanilan.has(c.id)) {
        // Başka bölümde ama makinenin bütünü için yazılmış yasak: "never attempt to adjust the tiller while the tractor is
        // running" her ayar işine uyar. Belirli bir parçayı anıyorsa (seyrek sözcük) yalnız kendi bölümünde geçerlidir.
        const yasakTuru = CALISIRKEN_YASAK.test(normalize(uyari.metin)) ? isTurleri([uyari.metin]) : null;
        const isFiili = new Set(tokenize(uyari.metin).filter((t) => isTurleri([t]).size > 0).map(kokle));
        if (yasakTuru && [...yasakTuru].some((t) => turler.has(t)) && ozel.every((k) => isFiili.has(k))) adaylar.push({ u: uyari, puan: 1 });
        continue;
      }
      const soruda = ozel.filter((k) => soruKok.has(k)).length;
      const cevapta = ozel.filter((k) => cevapKok.has(k)).length;
      if (!isBolumu && soruda === 0 && cevapta < 2 && !(BU_BOLUMUN_ISI.test(normalize(uyari.metin)) && c.id === o.used[0]?.id)) continue;
      adaylar.push({ u: uyari, puan: (isBolumu ? 4 : 0) + (kullanilan.has(c.id) ? 2 : 0) + soruda * 2 + cevapta });
    }
  }
  return adaylar.sort((a, b) => b.puan - a.puan).map((x) => x.u);
}
