// Sahip: A. Cümleleri tek tek doğru ama bütünü yanlış ya da yarım kalan işi düzeltir (canlı sınav v0.1.110): fişi kapaktan sonra
// çektiren sıra (JUKI sigorta), numarası düşen gösterge ("LED 3" yerine "the LED"), onarımdan sonra düşen doğrulama (Prusa eksen),
// parça değişince sıfırlanması istenen bakım sayacı (EMAX). Yalnız aynı dilde ve kabul edilmiş cevapta; yazılan her söz kılavuzundur.
import { olumsuz, type CevapParcasi, type DayanakSonucu, type ParcaSonucu } from "./dayanak";
import { adimListeleri, adimMetni, fisCeker, SIK, SOKME, yordamMi } from "./eksik-adim";
import type { ChunkRecord } from "./store";
import { normalize, stem } from "./text";

const duz = (t: string) => ` ${normalize(t).replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
const kokler = (t: string) => (normalize(t).match(/\p{L}{4,}/gu) ?? []).map(stem);
const maddesiz = (t: string) => t.replace(/^\s*(?:\d{1,2}[.)]|[-*•–])\s+/, "");
const cumlele = (t: string) => t.replace(/\s+/g, " ").trim().split(/(?<=(?<!\b(?:Fig|Abb|approx|max|min|ca))[.!])\s+(?=[\p{Lu}(⚠])/u);

type Birlestir = (metinler: string[], sirala: boolean) => string;

const MADDE = /^\s*(\d{1,2})[.)]\s/;
const metniKur = (s: ParcaSonucu[], birlestir: Birlestir): string => {
  const m = s.filter((x) => x.tutuldu && x.metin).map((x) => x.metin);
  return birlestir(m, m.filter((x) => MADDE.test(x)).length > 1);
};

/** Kullanıcının elini içeri sokan iş: kapak, kapı, pano, muhafaza açma/sökme. */
const ACMA = /\b(?:open\w*|remov\w*|detach\w*|lift\w*|take off|offn\w*|abnehm\w*|entfern\w*|demontier\w*|acin\w*|cikarin\w*|sokun\w*)\b/;
const KAPAK = /\b(?:cover|panel|door|lid|enclosure|housing|abdeckung\w*|deckel\w*|gehause\w*|tur|klappe\w*|kapa[gk]\w*|muhafaza\w*|pano\w*)\b/g;
/** Kendi yerine bağlı söz ("Then …", "After …"): öne alınırsa anlamı değişir. */
const BAGLI = /^(?:then|next|after|once|when|if|now|finally|also|danach|dann|nachdem|sobald|wenn|falls|anschlie\w*|sonra|ardindan|ayrica|simdi)\b/;
const acilan = (t: string): string[] => (ACMA.test(normalize(t)) ? (normalize(t).match(KAPAK) ?? []) : []);

export interface SiraSonucu {
  parcalar: CevapParcasi[];
  d: DayanakSonucu;
  tasinan: string[];
  /** Sırası düzeltilemeyen cevabın yordamı: cevap kılavuz sırasının sayfasını söyler. */
  duzeltilemeyen: ChunkRecord[];
}

/**
 * Kılavuzun numaralı yordamı önce fişi çektirip sonra kapağı açtırıyorsa, cevap da öyle anlatır. LLM kapağı başka bölümün uyarısından
 * ("wait five minutes, then remove the cover") alıp fiş adımının önüne yazmıştı. Fişi çekme cümlesi yalnız öne alınır; metni değişmez.
 */
export function kesmeyiOneAl(parcalar: CevapParcasi[], d: DayanakSonucu, birlestir: Birlestir): SiraSonucu {
  const p = [...parcalar];
  const s = [...d.parcalar];
  const tasinan: string[] = [];
  const duzeltilemeyen: ChunkRecord[] = [];
  if (d.red || p.length !== s.length) return { parcalar, d, tasinan, duzeltilemeyen };
  for (const c of new Set(s.flatMap((x) => (x.tutuldu && x.kaynak && x.alinti ? [x.kaynak] : []))))
    for (const liste of adimListeleri(c.content)) {
      const adimi = (x: ParcaSonucu) => (x.tutuldu && x.kaynak === c && x.alinti ? liste.findIndex((a) => duz(a.metin).includes(duz(maddesiz(x.alinti!)))) : -1);
      const fis = s.findIndex((x) => adimi(x) >= 0 && fisCeker(x.metin));
      if (fis < 0) continue;
      const k = adimi(s[fis]);
      if (!fisCeker(liste[k].metin)) continue;
      const sonraAcilan = new Set(liste.slice(k + 1).flatMap((a) => acilan(a.metin)));
      // Yordamın fişten önce açtırdığı kapak yanlış sıra değildir.
      for (const a of liste.slice(0, k + 1)) for (const x of acilan(a.metin)) sonraAcilan.delete(x);
      const once = s.findIndex((x, i) => i < fis && x.tutuldu && !(adimi(x) >= 0 && adimi(x) <= k) && acilan(x.metin).some((y) => sonraAcilan.has(y)));
      // Kapaktan önce zaten fiş çektiren cevapta bu cümle işin sonundadır (Ö2).
      if (once < 0 || s.slice(0, once).some((x) => x.tutuldu && fisCeker(x.metin))) continue;
      // Fişten önceki adımlar ("gücü kapatın") kapağın ardında kalmışsa birlikte, sırasıyla öne alınır (Ö1).
      const tasinacak = s.flatMap((x, i) => (i > once && i <= fis && adimi(x) >= 0 && adimi(x) <= k ? [i] : []));
      const kontrollu = p.some((x) => (x.kontrol ?? 0) > 0);
      if (kontrollu || tasinacak.some((i, n) => BAGLI.test(normalize(maddesiz(s[i].metin)).trim()) || acilan(s[i].metin).length > 0 || (n > 0 && adimi(s[i]) < adimi(s[tasinacak[n - 1]]))) || s.some((x) => x.tutuldu && /\b(?:steps?|schritte?n?)\s+\d|\d\.?\s*ad[ıi]m/i.test(x.metin))) {
        if (!duzeltilemeyen.includes(c)) duzeltilemeyen.push(c);
        continue;
      }
      for (const [n, i] of tasinacak.entries()) {
        p.splice(once + n, 0, ...p.splice(i, 1));
        s.splice(once + n, 0, ...s.splice(i, 1));
        tasinan.push(s[once + n].metin);
      }
    }
  if (tasinan.length === 0) return { parcalar, d, tasinan, duzeltilemeyen };
  return { parcalar: p, d: { ...d, parcalar: s, metin: metniKur(s, birlestir) }, tasinan, duzeltilemeyen };
}

/** Numarası düşünce başka parçayı gösterebilen ad: panelde de LED vardır, sönmesi beklenen "LED 3"tür. */
const ETIKETLI = /(?<![\p{L}\d])(LED|lamp|fuse|switch|knob|screw|connector|valve|Lampe|Sicherung|Schalter|Schraube|Stecker|Ventil|lamba|sigorta|anahtar|vida|vana)\s+(\d{1,2}|\p{Lu})(?![\p{L}\d]|[.,]\d|\s*[°%]|\s*(?:(?:full |half |quarter )?(?:turns?|revolutions?|times|seconds?|sec|minutes?|min|degrees?|clicks?|Umdrehung\w*|Mal|Sekunden?|Minuten?|Grad|tur|kez|kere|saniye|dakika|derece)|quarter|half|few|little|full|and|und|ve|or|oder|veya|to|bis|,|\/|-|–|V|A|mm|cm|W|Nm|bar|psi)(?![\p{L}\d]))/gu;

const GOSTERGE = /(?<![\p{L}\d])(?:LED|lamp|Lampe|lamba)(?![\p{L}\d])/iu;
/** Cümle, alıntısındaki tek etiketli parçayı etiketsiz anıyorsa etiketi geri yazılır. */
export function etiketleriKoru(d: DayanakSonucu): DayanakSonucu {
  if (d.red) return d;
  let metin = d.metin;
  const parcalar = d.parcalar.map((x) => {
    if (!x.tutuldu || !x.alinti || !x.metin) return x;
    let m = x.metin;
    const etiket = new Map<string, Set<string>>();
    // Gösterge lambası alıntının dışında kalmış olabilir: bölümde tekse oradan alınır (canlı v0.1.110, JUKI "only after the LED has gone out").
    // Yeri söylenen lamba ("the LED on the operation panel") başkası olabilir (Ö6).
    const gosterge = !GOSTERGE.test(x.alinti) && GOSTERGE.test(m) && /(?:^|\b(?:the|a|die|der|das|bu|until|once|when|sobald|wenn|bis)\s)(?:led|lamp|lampe|lamba)\b/.test(normalize(m)) && !/\b(?:panel\w*|bedienfeld\w*|bedientafel\w*|display|ekran\w*)\b|\b(?:led|lamp|lampe|lamba) (?:on|of|in|at|auf|am|an|im|der|des)\b/.test(normalize(m)) && x.kaynak ? x.kaynak.content : "";
    const metinde = gosterge || x.alinti;
    for (const [, ad, no] of metinde.matchAll(ETIKETLI)) if (!gosterge || GOSTERGE.test(ad)) etiket.set(ad.toLowerCase(), (etiket.get(ad.toLowerCase()) ?? new Set()).add(no));
    for (const [ad, nolar] of etiket) {
      const gecen = [...m.matchAll(new RegExp(`(?<![\\p{L}\\d])${ad}(?![\\p{L}\\d])`, "giu"))];
      // Alıntıda aynı ad etiketsiz ya da başka numarayla da geçiyorsa hangisi olduğu bilinmez.
      const alintida = [...metinde.matchAll(new RegExp(`(?<![\\p{L}\\d])${ad}(?![\\p{L}\\d])`, "giu"))].length;
      if (nolar.size !== 1 || alintida !== 1 || gecen.length !== 1) continue;
      const [no, son] = [[...nolar][0], gecen[0].index + gecen[0][0].length];
      if (/^\s*["“(]?(?:\d|\p{Lu}(?![\p{L}\d]))/u.test(m.slice(son)) || new RegExp(`(?<![\\p{L}\\d])${no}(?![\\p{L}\\d])`, "u").test(m)) continue;
      m = `${m.slice(0, son)} ${no}${m.slice(son)}`;
    }
    if (m === x.metin || metin.split(x.metin).length !== 2) return x;
    metin = metin.replace(x.metin, () => m);
    return { ...x, metin: m };
  });
  return metin === d.metin ? d : { ...d, metin, parcalar };
}

/** "Once the printer is reassembled, …": iş bittikten sonra yapılacak. */
const TOPLANINCA = /^(?:once|after|when)\b[^,]{0,80}\b(?:re-?assembled|re-?assembly|re-?assembling|re-?installed|re-?fitted|re-?attached)\b|^(?:nachdem|sobald|nach)\b[^,]{0,80}\b(?:zusammengebaut|zusammenbau|wieder montiert|wieder eingebaut)\b|^[^,]{0,80}\b(?:monte ettikten|taktiktan|topladiktan|birlestirdikten) sonra\b/;
const CALISTIRMA = /\bplug (?:\w+ ){0,4}in\b|\b(?:turn|switch|power) (?:\w+ ){0,4}on\b|\b(?:restart|start|run|operate|energi[sz]e|reconnect)\b|\b(?:einschalt\w*|starten|einstecken|anschliessen|calistir\w*|fisi tak\w*)\b/;
const DEVAMI = /^(?:then|next|dann|danach|anschliessend|sonra|ardindan)\b/;
const DOGRULAMA = /\b(?:check|observe|verify|make sure|ensure|test|prufen|kontrollieren|beobachten|achten|kontrol edin\w*|gozleyin\w*|emin olun\w*)\b/;

/**
 * Söküp takan onarımın kılavuzdaki doğrulaması cevapta yoksa son anlatılan adımın ardına kılavuz metniyle eklenir. Doğrulama anlatılan
 * cümleyi hemen (araya en çok bir cümle girerek) izlemeli; bir cümlesi bile yazılamıyorsa hiçbiri eklenmez.
 */
export function dogrulamaEkle(parcalar: CevapParcasi[], d: DayanakSonucu, birlestir: Birlestir): { parcalar: CevapParcasi[]; d: DayanakSonucu; eklenen: string[] } {
  const ayni = { parcalar, d, eklenen: [] as string[] };
  if (d.red || parcalar.length !== d.parcalar.length) return ayni;
  for (const c of new Set(d.parcalar.flatMap((x) => (x.tutuldu && x.kaynak && x.alinti ? [x.kaynak] : [])))) {
    const cumleler = c.content.split("\n").flatMap((x) => (x.trim() ? cumlele(x) : []));
    const bas = cumleler.findIndex((x) => TOPLANINCA.test(normalize(x)));
    if (bas < 1) continue;
    let son = bas;
    while (son < bas + 2 && !DOGRULAMA.test(normalize(cumleler[son])) && DEVAMI.test(normalize(cumleler[son + 1] ?? ""))) son++;
    const ek = cumleler.slice(bas, son + 1);
    const metinler = ek.map(adimMetni);
    // Makineyi yeniden çalıştıran doğrulama, koruyucuyu takma adımı düşmüş cevaba eklenmez.
    if (ek.some((x) => CALISTIRMA.test(normalize(x)))) continue;
    if (!DOGRULAMA.test(normalize(cumleler[son])) || metinler.some((x) => x === null)) continue;
    const anlatan = (x: string) => d.parcalar.findLastIndex((y) => y.tutuldu && y.kaynak === c && !!y.alinti && (duz(x).includes(duz(maddesiz(y.alinti))) || duz(maddesiz(y.alinti)).includes(duz(x))));
    const yer = Math.max(anlatan(cumleler[bas - 1]), bas > 1 ? anlatan(cumleler[bas - 2]) : -1);
    if (yer < 0) continue;
    const cevapKok = new Set(d.parcalar.filter((x) => x.tutuldu).flatMap((x) => kokler(x.metin)));
    const k = kokler(ek.join(" "));
    if (ek.some((x) => anlatan(x) >= 0) || k.filter((w) => cevapKok.has(w)).length >= k.length * 0.7) continue;
    const [p, s] = [[...parcalar], [...d.parcalar]];
    const kontrol = p[yer].kontrol;
    p.splice(yer + 1, 0, ...ek.map((x, i) => ({ metin: metinler[i]!, alinti: x, id: c.id, ...(kontrol !== undefined ? { kontrol } : {}) })));
    s.splice(yer + 1, 0, ...ek.map((x, i) => ({ metin: metinler[i]!, tutuldu: true, giris: false, kaynak: c, alinti: x, cumle: true as const })));
    return { parcalar: p, d: { ...d, parcalar: s, metin: metniKur(s, birlestir) }, eklenen: metinler as string[] };
  }
  return ayni;
}

const SAYAC = /\b(?:reset|clear)\b[^.]{0,60}\b(?:timer|counter|interval|hours)\b[^.]{0,30}\b(?:when|after)\b[^.]{0,60}\b(?:replaced|replacements?|changed)\b|\b(?:zahler|intervall|wartungstimer)\w*\b[^.]{0,80}\bzuruck\w*setzen\b|\bsayac\w*\b[^.]{0,40}\bsifirlayin\w*\b/;
/** Parça adında "air", "oil" gibi kısa sözcükler de ayırt eder. */
const adKokleri = (t: string) => (normalize(t).match(/\p{L}{3,}/gu) ?? []).filter((w) => !/^(?:the|and|for|new|der|die|das|und|ile|old)$/.test(w)).map(stem);
const SAYAC_SOZU = /\b(?:reset\w*|zuruck\w*setz\w*|zuruckzusetzen|sifirla\w*)\b/;
const DEGISTIRME = /^(?:replace|change|install (?:the |a )?new)\b|\b(?:ersetzen|austauschen|wechseln)\b|\bdegistirin\w*\b/;

/**
 * Cevap bir parçayı değiştirtiyor, kılavuzun o parçayı anlatan bölümü "değişince bakım sayacını sıfırlayın" diyorsa kılavuzun sözü ve
 * sayfası not olarak döner. Bölüm, değiştirilen parçanın adıyla açılmalıdır (hava filtresinin sözü ayırıcı filtreye taşınmaz).
 */
export function sayacNotu(d: DayanakSonucu, hepsi: ChunkRecord[]): { soz: string; kaynak: ChunkRecord } | null {
  if (d.red || SAYAC_SOZU.test(normalize(d.metin))) return null;
  for (const x of d.parcalar) {
    if (!x.tutuldu || !x.kaynak || !DEGISTIRME.test(normalize(maddesiz(x.metin)).trim())) continue;
    const soylenen = new Set(adKokleri(x.metin));
    for (const c of hepsi) {
      const ad = [...new Set(adKokleri(c.sectionTitle.replace(/\((?:part \d+|continued)\)/gi, "")))];
      // Bölüm adının bütün sözcükleri cümlede geçmeli; tek sözcüklü ad ("Maintenance", "Filter") yetmez.
      if (ad.length < 2 || !ad.every((w) => soylenen.has(w))) continue;
      const soz = cumlele(c.content).find((y) => SAYAC.test(normalize(y)));
      const metin = soz ? adimMetni(soz) : null;
      if (metin) return { soz: metin, kaynak: c };
    }
  }
  return null;
}

/** "(part 3)" ekli bölümde satır içinde süren adım numaraları ("… 14 Using Enter … 15 Press Down Arrow …"). */
const PARCA_EKI = /\s*\((?:part (\d+)|continued)\)\s*$/i;
const icNumaralar = (t: string): number[] => [...t.matchAll(/(?:^|\s)(\d{1,2})[.)]?\s+(?=\p{Lu}\p{L})/gu)].map((m) => Number(m[1]));
/** Metindeki en uzun kesintisiz artan numara dizisi. */
function numaraDizisi(t: string): number[] {
  let [en, dizi]: [number[], number[]] = [[], []];
  for (const n of icNumaralar(t)) {
    dizi = dizi.length && n === dizi[dizi.length - 1] + 1 ? [...dizi, n] : [n];
    if (dizi.length > en.length) en = dizi;
  }
  return en;
}

/**
 * Sayfalara bölünmüş tek yordamın ortasından anlatan cevap (EMAX sayaç sıfırlama: menüye giriş ve şifre önceki iki sayfada).
 * Yordamın baştan bu bölüme kadarki parçaları döner; cevap başını da anlatıyorsa boş.
 */
export function ortadanBaslayan(d: DayanakSonucu, hepsi: ChunkRecord[]): ChunkRecord[] {
  if (d.red) return [];
  const kaynaklar = new Set(d.parcalar.flatMap((x) => (x.tutuldu && !x.giris && x.kaynak ? [x.kaynak.id] : [])));
  for (const c of hepsi) {
    if (!kaynaklar.has(c.id) || !PARCA_EKI.test(c.sectionTitle)) continue;
    const ad = c.sectionTitle.replace(PARCA_EKI, "");
    const son = hepsi.findIndex((x) => x.id === c.id);
    let bas = son;
    while (bas > 0 && hepsi[bas - 1].sectionTitle.replace(PARCA_EKI, "") === ad) {
      const bu = numaraDizisi(hepsi[bas].content);
      // Parça sınırında bir-iki numara başlıkla birlikte düşmüş olabilir.
      if (bu.length < 2 || !icNumaralar(hepsi[bas - 1].content).some((n) => bu[0] - n >= 1 && bu[0] - n <= 3)) break;
      bas--;
    }
    const yordam = hepsi.slice(bas, son + 1);
    if (yordam.length > 1 && !yordam.slice(0, -1).some((x) => kaynaklar.has(x.id))) return yordam;
  }
  return [];
}

/** Cümlenin başındaki koşul yan cümlesi ("If the clutch slips too much or needs adjusting: …"). */
const BAS_KOSUL = /^(\s*(?:\d{1,2}[.)]\s+)?)((?:If|When|Whenever|In case|Falls|Wenn|Sofern)\s[^.:,;!?]{3,140}|[^.:,;!?]{3,140}(?:yorsa|\sise)|Eğer\s[^.:,;!?]{3,140})\s*[:,]\s+/u;
const KOSUL_IZI = /\b(?:if|when|whenever|unless|in case|should|falls|wenn|sofern|sobald|eger|ise)\b|\p{L}{3,}(?:rsa|rse|yorsa|diysa|diyse)\b/u;
/** Yalnız belirti ya da gerek duyma söyleyen koşul silinir ("slips too much or needs adjusting"). */
const BELIRTI_KOSULU = /\b(?:too|need\w*|necessary|required|keeps?|continues?|zu (?:viel|stark|locker|lose|fest|stramm|weit)|notig|erforderlich|weiterhin|cok|fazla|hala|gerek\w*)\b/;
/** Önkoşul, önlem ya da yapılmış iş söyleyen koşul hiç silinmez ("when the engine has cooled down", "when the seal is installed"). */
const ONKOSUL_SOZU =
  /\b(?:off|unplug\w*|disconnect\w*|power\w*|stop\w*|cool\w*|hot|warm|pressure|depressuri\w*|only|not|never|after|before|until|remov\w*|install\w*|replac\w*|fitted|reassembl\w*|clos\w*|open\w*|lock\w*|block\w*|guard\w*|cover\w*|clean\w*|dry|safe\w*|aus\w*|strom\w*|netz\w*|druck\w*|kalt|heiss|abgekuhlt|stillst\w*|nicht|nur|nach|vor|montiert|eingebaut|geschlossen|kapali|kapat\w*|fis\w*|sicak|sogu\w*|basinc\w*|dur\w*|yalniz\w*|once|sonra|degil|takili|degistir\w*)\b/;
/** Söküleni yerine getiren iş. */
const GERI_GETIR = /\b(?:re-?assembl\w*|re-?install\w*|re-?attach\w*|re-?connect\w*|put back|wieder (?:\w+ )?(?:einbau\w*|montier\w*|anbring\w*)|geri tak\w*|yerine tak\w*)\b/;

/**
 * Kılavuzun koşulsuz sıraladığı "geri sıkın / yeniden takın" adımına LLM kendi koşulunu eklemiş: yayı gevşeten adımlardan sonra gelen
 * "yayı sıkın" adımı "çok kayıyorsa" yapılacak iş gibi görünüyordu (canlı v0.1.114, ABI kavrama). Aynı yordamın söken adımı cevapta
 * anlatıldıysa ve kılavuz bölümünde böyle bir koşul yoksa koşul silinir, adım olduğu gibi kalır.
 */
export function uydurmaKosuluSil(parcalar: CevapParcasi[], d: DayanakSonucu): { parcalar: CevapParcasi[]; d: DayanakSonucu; silinen: string[] } {
  const silinen: string[] = [];
  if (d.red || parcalar.length !== d.parcalar.length) return { parcalar, d, silinen };
  const [p, s] = [[...parcalar], [...d.parcalar]];
  let metin = d.metin;
  for (const [i, x] of s.entries()) {
    const c = x.kaynak;
    const kosul = x.tutuldu && !x.giris && c && x.alinti ? BAS_KOSUL.exec(x.metin) : null;
    if (!kosul || !c || KOSUL_IZI.test(normalize(x.alinti!))) continue;
    if (!BELIRTI_KOSULU.test(normalize(kosul[2])) || ONKOSUL_SOZU.test(normalize(kosul[2]))) continue;
    const alinti = duz(maddesiz(x.alinti!));
    const uyan = adimListeleri(c.content).flatMap((l) => l.flatMap((a, n) => (duz(a.metin).includes(alinti) ? [{ l, n }] : [])));
    if (uyan.length !== 1) continue;
    const { l, n } = uyan[0];
    if (!(SIK.test(alinti) || GERI_GETIR.test(alinti)) || !yordamMi(c, l)) continue;
    const adim = duz(l[n].metin);
    // Adım kendi içinde ya da üstündeki ara başlıkla koşula bağlıysa dokunulmaz.
    if (KOSUL_IZI.test(adim.slice(0, adim.indexOf(alinti)))) continue;
    // Alıntının dışında kalan sınır ("… only after a leak test") koşulu taşıyor olabilir.
    const [tek, soz] = [l[n].metin, maddesiz(x.alinti!).replace(/[.!]\s*$/, "")].map((y) => normalize(y).replace(/\s+/g, " ").trim());
    const konum = tek.indexOf(soz);
    if (konum < 0) continue;
    const ardi = tek.slice(konum + soz.length).split(/[.!?]/)[0];
    if (KOSUL_IZI.test(ardi) || /\b(?:only|after|before|until|provided|nur|erst|nachdem|bevor|bis|yalniz\w*|once|sonra|sadece)\b/.test(ardi)) continue;
    if (n > 0 && l[n - 1].metin.split("\n").slice(1).some((y) => /:\s*$/.test(y) || KOSUL_IZI.test(normalize(y)))) continue;
    const soken = s.some((y, j) => j < i && y.tutuldu && y.kaynak === c && !!y.alinti && SOKME.test(duz(y.metin)) && l.slice(0, n).some((a) => duz(a.metin).includes(duz(maddesiz(y.alinti!)))));
    if (!soken) continue;
    // Koşul kılavuzun bölümünde geçiyorsa LLM uydurmamıştır.
    const k = kokler(kosul[2]);
    // Aynı işi başka sözle koşula bağlayan cümle ("When the joint is loose, tighten the fitting") ya da koşullu bölüm adı da yeter.
    const alintiKok = kokler(x.alinti!).filter((w) => !SIK.test(w) && !GERI_GETIR.test(w));
    const kilavuzda =
      KOSUL_IZI.test(normalize(c.sectionTitle)) ||
      c.content.split(/\n+|(?<=[.!?])\s+/).some((y) => {
        const yk = kokler(y);
        if (!KOSUL_IZI.test(normalize(y))) return false;
        if ((SIK.test(duz(y)) || GERI_GETIR.test(duz(y))) && alintiKok.some((w) => yk.includes(w))) return true;
        return olumsuz(y) === olumsuz(kosul[2]) && k.length > 0 && k.filter((w) => yk.includes(w)).length >= k.length * 0.6;
      });
    if (kilavuzda) continue;
    // Kalan söz, alıntının işiyle başlamalı; değilse koşulun nerede bittiği bilinmez.
    const kalan = x.metin.slice(kosul[0].length);
    if (!kalan || kokler(kalan)[0] !== kokler(maddesiz(x.alinti!))[0] || metin.split(x.metin).length !== 2) continue;
    const yeni = `${kosul[1]}${kalan[0].toLocaleUpperCase("en")}${kalan.slice(1)}`;
    metin = metin.replace(x.metin, () => yeni);
    s[i] = { ...x, metin: yeni };
    p[i] = { ...p[i], metin: yeni };
    silinen.push(kosul[2]);
  }
  return silinen.length === 0 ? { parcalar, d, silinen } : { parcalar: p, d: { ...d, metin, parcalar: s }, silinen };
}
