// Sahip: A. LLM numaralı yordamın ortasındaki adımı atlarsa kılavuzun kendi adımı yerine eklenir (canlı sınav v0.1.106: RIDGID
// ayırıcı bıçağı kilit pimlerinden ayıran adım, ABI kavramada yay gerginliğini boşaltma, JUKI iğne mili vidasını yeniden sıkma
// düşmüştü; kalan adımlar tek başına yanlış iş yaptırır). Yalnız aynı dilde, kabul edilmiş cevapta ve yalnızca ekler.
import { karsitDegisim, olumsuz, yasakGiris, type CevapParcasi, type DayanakSonucu } from "./dayanak";
import type { ChunkRecord } from "./store";
import { normalize, stem } from "./text";
import { devamMi } from "./yordam-devami";
import { type Adim, adimListeleri, EN_AZ_ADIM } from "./adim-listesi";

export { type Adim, adimListeleri } from "./adim-listesi";

/** Anlatılan aralığın en az bu kadarı alıntılı olmalı. */
const YORDAM_PAYI = 0.6;
/** Bundan çok adım eksikse cevap bilerek özettir: araya kılavuz metni doldurulmaz. */
const EN_COK_EKSIK = 3;
const ADIM_SINIR = 480;

const duz = (t: string) => ` ${normalize(t).replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
const kokler = (t: string) => (normalize(t).match(/\p{L}{4,}/gu) ?? []).map(stem);

/** Adımın tek başına okunur metni; şekil artığı, tablo ya da bozuk karakter taşıyorsa null. */
export function adimMetni(metin: string): string | null {
  // Uyarı satırı taşıyan adım kırpılıp yazılmaz: kullanıcı sayfasına yönlendirilir.
  const t = metin
    .replace(/\s+/g, " ")
    .trim();
  if (!t || t.length > ADIM_SINIR || /[|\uFFFD⚠•]|[.!?]\s+\d{1,2}$/.test(t) || !/^[("“]?\p{Lu}/u.test(t)) return null;
  // Noktasız kısa adım ("Reassemble clutch") kabul; uzun ve noktasız metnin sonu belirsizdir.
  if (!/[.!:)]$/.test(t)) return t.length <= 90 && !/(?:\s[\p{L}\d]){3,}$/u.test(t) ? `${t}.` : null;
  return t;
}

/**
 * Yön bildiren sözcükler. Kılavuz iki yönü tek yordamda anlatıp yalnız birini yazmış olabilir ("TO RAISE OR LOWER … 5. Lift the
 * knife upward"): cevap öbür yönü anlatıyorsa adım eklenmez, tam yordamın sayfası söylenir.
 */
const YUKARI = /\b(?:up|upwards?|lift\w*|rais\w*|yukari\w*|kaldir\w*|hoch\w*|anheb\w*|oben)\b/;
const ASAGI = /\b(?:down|downwards?|lower\w*|asagi\w*|indir\w*|absenk\w*|unten)\b/;
const yonCelisir = (adim: string, baska: string) => {
  const [a, b] = [normalize(adim), normalize(baska)];
  return (YUKARI.test(a) && !ASAGI.test(a) && ASAGI.test(b)) || (ASAGI.test(a) && !YUKARI.test(a) && YUKARI.test(b));
};

/**
 * Yordamın ortasında enerjiyi/havayı kesen adım. Yalnız o yerdeki bir kesme cümlesi anlatmış sayılır: "Turn air and electrical
 * supply on" ya da baştaki genel "turn off …" uyarısı, sonradan açılan havayı kestirmez (canlı v0.1.107, 3M kayış).
 */
const KESME = /\b(?:shut|turn|switch)(?:ed|ing)? (?:\w+ ){0,5}off\b|\b(?:disconnect|unplug|depressuri[sz]e|bleed)\w*\b|\brelease (?:\w+ ){0,3}pressure\b/;

/** Makineyi yeniden enerjileyen ya da çalıştıran iş. */
const ACMA_GUC = /\bplug (?:\w+ ){0,4}in\b|\b(?:turn|switch|power) (?:\w+ ){0,4}on\b|\b(?:restart|start|run|energi[sz]e|reconnect)\b|\b(?:einschalt\w*|starten|einstecken|calistir\w*|fisi tak\w*)\b/;

/** Makineyi prizden ayıran iş (kablo, konnektör ya da sensör fişi değil). */
const FIS_CEKME = /\bunplug\w* (?:the |your )?(?:\w+ ){0,2}(?:machine|saw|printer|unit|appliance|tool|power|cord|equipment|compressor)\b|\bunplug it\b|\b(?:disconnect|remove|draw out|pull|pull out|take out|detach)\w* (?:the )?(?:power|mains|electrical|electric) (?:\w+ )?(?:cord|plug|cable|supply)\b|\bnetz(?:stecker|kabel)\w*\b[^.]{0,60}\b\w*(?:zieh|zog|trenn)\w*\b|\b(?:ziehen|trennen) sie\b[^.]{0,40}\bnetz(?:stecker|kabel)\w*\b|\bdisconnect\w* (?:the )?(?:\w+ )?(?:machine|saw|printer|unit|appliance|equipment|compressor) from (?:the )?(?:power|mains|electric\w*|outlet|socket)\b|\bfis\w*\b[^.]{0,30}\b(?:cek|cikar)\w*\b/;
/** Söz fişi çektiriyor mu ("Do not unplug …" değil; "Unplug the machine. Never pull by the cord." evet: yan cümle yan cümle bakılır). */
const FIS_OLUMSUZ = /\b(?:do not|don't|never|must not|nicht|niemals|cekmeyin\w*|cikarmayin\w*)\b/;
export const fisCeker = (t: string): boolean =>
  normalize(t)
    .replace(/[’]/g, "'")
    .split(/[.,;:!?]\s+/)
    .some((x) => FIS_CEKME.test(x) && !FIS_OLUMSUZ.test(x));

/** Kesilen kaynağın adı: "elektriği kapatın" cümlesi "havayı kapatın" adımını anlatmaz. */
const ENERJI_ADI = /\b(?:air|electric|power|oil|water|gas|hydraulic|pressure|steam)/g;

/** Gevşetilen bağlantı ve onu geri sıkan adım. */
const GEVSET = /\b(?:loosen\w*|unscrew\w*|losen|gelost|lockern|gevset\w*)\b/;
export const SIK = /\b(?:re-?)?tighten\w*\b|\b(?:fest)?(?:anziehen|festziehen)\b|\b(?:sikin\w*|sikistir\w*)\b/;

/** Söküp açan iş: yarıda kalan böyle bir yordam yanlış iş yaptırır (neden ya da seçenek listesi değil). */
export const SOKME = /\b(?:loosen\w*|unscrew\w*|unlock\w*|release|remove|losen|abnehmen|entfernen|gevset\w*|cikarin\w*|sokun\w*)\b/;
/** Adımın sıkan yan cümlesi ("then tighten screw 1"). */
const sikanYan = (t: string) => t.split(/[,.;]\s+/).find((x) => SIK.test(duz(x)));
const numaralar = (t: string): string[] => normalize(t).match(/(?<![\d.,])\d{1,2}(?![\d.,]*\d)/g) ?? [];

/** Amaç söyleyen adım ("To advance the timing, …"). Listenin sonu yalnız bunlardan oluşuyorsa seçenektir, yordamın devamı değil. */
const AMAC = /^(?:to|for|depending|um|zum|zur|je nach)\b|^[^.,;:]{0,80}m[ae]k icin\b/;
/** Koşula bağlı söz herkes için geçerli değildir: eklenmez. */
const KOSUL = /^(?:if|when|whenever|once|in case|should|unless|falls|wenn|sobald|bei|sofern|eger)\b|^[^.,;:]{0,80}\b(?:ise|olursa|varsa|yoksa)\b/;
/** Listeyi kapatan denetim/sınır: "… be sure that the needle bar does not hit the presser foot". */
const SON_DENETIM = /\b(?:be sure|make sure|ensure|must not|(?:darauf|sicher)\w* (?:achten|stellen)|achten sie|emin olun\w*|dikkat edin\w*)\b/;
/** Son adıma yapışmış sonraki başlık: "Shut off air supply To release and lower the upper frame:". */
const YAPISIK_BASLIK = /\s+(?:To|For|Um|Zum|Zur)\s[^.:]{3,90}:\s*$/;
/** Yalnız şekil/sayfa atfı ("See Figure 9.") ya da şekil harfi dizisi: adımın sözü değil. */
const ATIF = /^\(?(?:(?:see|refer to|siehe|bkz\.?)\s+)?(?:fig|figure|abb|abbildung|sekil|page|seite|sayfa)\.?\s*[\d-]+(?:\.\d+)?\s?[a-z]?(?:\s*(?:,|and|und|ve|&)\s*[\d-]+\s?[a-z]?)*\s*\.?\)?$/;
/** Yordamı bitiren amaç sözü ("To finish, install the guard") seçenek değildir. */
const BITIRME = /\b(?:finish\w*|complete\w*|end|restart\w*|resume\w*|abschlie\w*|abschluss|schluss|beenden|bitirmek|tamamlamak)\b/;
/** Parça numarası ve tek harfli etiket: "screw 2" ile "screw 1", "switch A" ile "switch B" aynı şey değildir. */
const etiketler = (t: string): string[] => [...numaralar(t), ...(t.match(/(?<!\p{L})\p{Lu}(?!\p{L})/gu) ?? []).filter((x, i) => !(x === "A" && i === 0 && /^\s*A\s/.test(t)))];
const SEKIL_HARFI = /(?:^|\s)\p{Lu}(?:\s\p{Lu}){2,}(?=\s|$)/u;
/** "The knob locks …" makinenin yaptığını söyler; kullanıcıya iş yaptırmaz. */
const BILDIRIM = /^(?:the|this|these|it|der|die|das|bu)\s/;
/** "Open End Wrench will fit on the Arbor Shaft": "open" emir değil, parçanın adıdır. */
const NITELIK = /^(?:[\w-]+\s){2,4}will\s/;
/** Önlem ya da sınır taşıyan söz sessizce atılamaz. */
const ONLEM = /⚠|\b(?:warning|caution|danger|note|not|never|only|must|wait|minutes?|seconds?|nicht|nie|kein\w*|nur|warnung|vorsicht|achtung|warten|minuten|sekunden|uyari|dikkat|asla|yalniz\w*|bekleyin\w*|dakika|saniye)\b|\w+m[ae]yin\w*\b/;
/** Seçenek listesi girişi. */
const SECENEK_GIRIS = /\b(?:one of|either|choose|select from|options?|any of|alternativ\w*|wahlen sie|eine der|secenek\w*|birini|biri)\b/;
const UYARI_BOLUMU = /\b(?:warnings?|cautions?|sicherheitshinweise|warnhinweise|uyarilar\w*)\b/;
/** "Before removing the cover, …" ve "… before removing the cover" yan cümlesi. */
const ONCE_YAN_CUMLE = /\b(?:before|bevor)\s[^,.;:]{3,80}/giu;
const cumlele = (t: string) => t.replace(/\s+/g, " ").trim().split(/(?<=(?<!\b(?:Fig|Abb|approx|max|min|ca))[.!])\s+(?=[\p{Lu}(⚠])/u);

/** Yordamın anlatılmayan sonu: yazılabilen metinler, ya da yalnız not. */
interface Kuyruk {
  yaz: { metin: string; alinti: string }[];
  not: boolean;
}

/** Söz cevapta var mı: "belirsiz" ise ne eklenir ne de susulur, cevap sonunun eksik olduğunu söyler. */
type Durum = "var" | "belirsiz" | "yok";

/**
 * Cevap yordamı baştan anlatıp sonuna varmadan bitmiş mi. Canlı v0.1.110: 3M üst kafa kilidi "A'yı basılı tut, B'yi basılı tut"ta
 * bitiyordu; bırakma ve havayı kesme adımları yoktu. RIDGID bıçak değişiminde somunu sıkma yoktu. En çok `EN_COK_EKSIK` adım,
 * kılavuzun kendi metniyle ve sırasıyla eklenir. Hepsi ya da hiçbiri: koruyucuyu takma adımının yeri belirsizken "fişi takın"
 * eklenemez (güvenlik denetçisi 2026-12-29, K1).
 */
function kuyruk(liste: Adim[], olan: number[], sonAlintilar: string[], durum: (t: string) => Durum, anlatim: string, sonuAnlatildi: (cumle: string) => boolean): Kuyruk {
  const NOT: Kuyruk = { yaz: [], not: true };
  const son = olan[olan.length - 1];
  const kalan: { metin: string; alinti: string }[] = [];
  const atilir = (x: string) => ATIF.test(normalize(x)) || SEKIL_HARFI.test(x);
  // Son anlatılan adımın söylenmeyen cümleleri ("Place the outer washer … secure with nut"). Listenin son adımına sonraki bölümün
  // metni yapışmış olabilir: ondan alınmaz.
  const cumleler = son < liste.length - 1 ? cumlele(liste[son].metin) : [];
  const sonCumle = Math.max(-1, ...cumleler.flatMap((x, i) => (sonAlintilar.some((q) => duz(x).includes(q) || q.includes(duz(x))) ? [i] : [])));
  if (sonCumle >= 0)
    for (const x of cumleler.slice(sonCumle + 1)) {
      if (atilir(x)) continue;
      const v = durum(x);
      if (v === "var") continue;
      // "Schrauben 2 und 3 lösen, Schraube 2 … anziehen. Dann Schraube 3 anziehen.": önündeki iş anlatılmadan sıkma yazılmaz.
      const onceki = cumleler[cumleler.indexOf(x) - 1];
      if (SIK.test(duz(x)) && kalan.at(-1)?.metin !== onceki && !sonuAnlatildi(onceki)) return NOT;
      if (v === "belirsiz" || KOSUL.test(normalize(x)) || adimMetni(x) === null) return NOT;
      kalan.push({ metin: x, alinti: x });
    }
  const sonrasi = liste.slice(son + 1);
  for (const [i, a] of sonrasi.entries()) {
    const ham = normalize(a.metin.trim());
    if (AMAC.test(ham)) {
      const secenek = sonrasi.slice(i);
      if (secenek.length >= 2 && secenek.every((x) => AMAC.test(normalize(x.metin.trim())) && !KESME.test(duz(x.metin)) && !SIK.test(duz(x.metin)) && !BITIRME.test(normalize(x.metin)))) break;
      return NOT;
    }
    const sonAdim = i === sonrasi.length - 1;
    const tam = a.metin.replace(YAPISIK_BASLIK, "").trim();
    const [ilk, ...ek] = cumlele(tam);
    const v = durum(ilk);
    if (v === "belirsiz" || KOSUL.test(ham)) return NOT;
    // Son adımda ilk cümleden sonrası başka bölümün metni olabilir: eklenmez, önlem taşıyorsa söylenir. Noktasız ve ortasında
    // büyük harfle yeni söz başlayan son adıma başlık yapışmıştır.
    if (sonAdim && (ek.some((x) => ONLEM.test(normalize(x)) || (!NITELIK.test(normalize(x)) && !atilir(x) && durum(x) !== "var")) || (!/[.!:)"”]$/.test(ilk) && /\p{Ll}\s+\p{Lu}\p{Ll}/u.test(ilk)))) return NOT;
    const secili = v === "var" ? [] : [ilk];
    for (const x of sonAdim ? [] : ek) {
      if (atilir(x)) continue;
      const w = durum(x);
      if (w === "belirsiz" || (w === "yok" && KOSUL.test(normalize(x)))) return NOT;
      if (w === "yok") secili.push(x);
    }
    // İlk cümlesi söylenmiş adımın yalnız devamı ("Do not overtighten it.") neyi anlattığı belli olmadan yazılmaz.
    if (v === "var" && secili.length > 0) return NOT;
    if (secili.length > 0) kalan.push({ metin: secili.join(" ").replace(/ \./g, "."), alinti: tam });
  }
  if (kalan.length === 0) return { yaz: [], not: false };
  const yaz = kalan.map((x) => ({ metin: adimMetni(x.metin), alinti: x.alinti }));
  if (kalan.length > EN_COK_EKSIK || kalan.length > olan.length + 1 || yaz.some((x) => x.metin === null) || kalan.some((x) => yonCelisir(x.metin, anlatim))) return NOT;
  return { yaz: yaz as { metin: string; alinti: string }[], not: false };
}

/** Liste baştan sona yapılacak bir iş mi: yasak, uyarı ya da seçenek listesi değil. */
export function yordamMi(c: ChunkRecord, liste: Adim[]): boolean {
  const satirlar = c.content.split("\n").filter((x) => x.trim());
  const ilkSoz = liste[0].metin.split("\n")[0];
  const bas = satirlar.findIndex((x) => /^\s*1[.)]\s/.test(x) && x.includes(ilkSoz));
  if (bas < 0 || UYARI_BOLUMU.test(normalize(c.sectionTitle)) || yasakGiris(c, satirlar, bas)) return false;
  return !SECENEK_GIRIS.test(normalize(satirlar.slice(Math.max(0, bas - 1), bas).join(" ").split(/[.!?]\s+/).at(-1) ?? ""));
}

export interface AdimliCevap {
  parcalar: CevapParcasi[];
  d: DayanakSonucu;
  eklenen: string[];
  /** Atlanan adımı güvenle yazılamayan parçalar: cevap tam yordamın sayfasını söyler. */
  yazilamayan: ChunkRecord[];
  /** Eksik yalnız yordamın sonunda: not "aradaki adımlar" demez. */
  yalnizSon: boolean;
}

export function eksikAdimlariEkle(parcalar: CevapParcasi[], d: DayanakSonucu, birlestir: (metinler: string[], sirala: boolean) => string, soru = "", tur?: "steps" | "checks" | "info", hepsi: ChunkRecord[] = []): AdimliCevap {
  const ayni: AdimliCevap = { parcalar, d, eklenen: [], yazilamayan: [], yalnizSon: false };
  if (d.red || parcalar.length !== d.parcalar.length) return ayni;
  const p = [...parcalar];
  const s = [...d.parcalar];
  const eklenen: string[] = [];
  const yazilamayan: ChunkRecord[] = [];
  let ortadaEksik = false;
  const kaynaklar = [...new Set(s.flatMap((x) => (x.tutuldu && !x.giris && x.kaynak && x.alinti ? [x.kaynak] : [])))];
  for (const c of kaynaklar)
    for (const liste of adimListeleri(c.content)) {
      const anlatan = (a: Adim): number => {
        const ad = duz(a.metin);
        return s.findIndex((x) => x.tutuldu && x.kaynak === c && !!x.alinti && ad.includes(duz(x.alinti.replace(/^\s*\d{1,2}[.)]\s+/, ""))));
      };
      const yerler = liste.map(anlatan);
      const olan = yerler.flatMap((y, i) => (y >= 0 ? [i] : []));
      const bildir = (sonda = false) => {
        if (!sonda) ortadaEksik = true;
        if (!yazilamayan.includes(c)) yazilamayan.push(c);
      };
      // Cevap bir vidayı gevşettirip aynı yordamın onu sıkan sonraki adımını atlıyorsa, kaç adım anlattığına bakılmaz: cevap eksik
      // olduğunu söyler (canlı v0.1.109, JUKI iğne mili: "Feststellschraube 1 lösen", sıkma adımı yok).
      // Alıntı cümlenin tamamı olup söz yalnız başını ("lösen") anlatmış olabilir: cümlenin son işi de söylenmiş olmalı.
      const sonuAnlatildi = (adim: Adim, cumle: string): boolean => {
        const sonIs = kokler(cumle.split(/[,;]\s+|\s(?:and|then|und|dann|ve|sonra)\s/i).at(-1)!);
        const adimSozu = kokler(s.filter((y) => y.tutuldu && y.kaynak === c && !!y.alinti && duz(adim.metin).includes(duz(y.alinti))).map((y) => y.metin).join(" "));
        return sonIs.length > 0 && sonIs.every((w) => adimSozu.includes(w));
      };
      const sikildi = (yan: string) => s.some((x) => x.tutuldu && SIK.test(duz(x.metin)) && (numaralar(yan).length ? numaralar(yan).every((n) => numaralar(x.metin).includes(n)) : kokler(yan).some((w) => !SIK.test(w) && kokler(x.metin).includes(w))));
      const gevseten = olan.find((i) => GEVSET.test(duz(liste[i].metin)) && s.some((x) => x.tutuldu && x.kaynak === c && GEVSET.test(duz(x.metin))));
      if (gevseten !== undefined && olan.length > 1)
        for (const a of liste.slice(gevseten + 1).filter((a) => anlatan(a) < 0)) {
          const yan = sikanYan(a.metin);
          // Aynı bağlantı: numarası (yoksa adı) gevşetilen adımda geçer.
          const ayniBag = yan && (numaralar(yan).length ? numaralar(yan).some((n) => numaralar(liste[gevseten].metin).includes(n)) : kokler(yan).some((w) => !SIK.test(w) && kokler(liste[gevseten].metin).includes(w)));
          if (yan && ayniBag && !sikildi(yan)) bildir();
        }
      // Gevşeten adımın kendi son cümlesi de ("… Schraube 2 … fest anziehen. Dann Schraube 3 anziehen.", canlı v0.1.114, JUKI 8700L):
      // önündeki cümle sonuna kadar anlatıldıysa kılavuzdan yazılır, yoksa cevap eksik olduğunu söyler.
      if (gevseten !== undefined && yordamMi(c, liste)) {
        const cs = cumlele(liste[gevseten].metin);
        for (const [n, x] of cs.entries()) {
          if (n === 0 || !SIK.test(duz(x)) || olumsuz(x) || sikildi(x)) continue;
          const nolar = numaralar(x);
          if (!(nolar.length ? nolar.some((y) => numaralar(cs.slice(0, n).join(" ")).includes(y)) : kokler(x).some((w) => !SIK.test(w) && kokler(cs.slice(0, n).join(" ")).includes(w)))) continue;
          const onceki = s.findLastIndex((y) => y.tutuldu && y.kaynak === c && !!y.alinti && duz(cs[n - 1]).endsWith(duz(y.alinti)));
          const m = onceki < 0 || !sonuAnlatildi(liste[gevseten], cs[n - 1]) || gevseten === liste.length - 1 || KOSUL.test(normalize(x)) ? null : adimMetni(x);
          if (!m) {
            bildir();
            break;
          }
          const kontrol = p[onceki].kontrol;
          p.splice(onceki + 1, 0, { metin: m, alinti: x, id: c.id, ...(kontrol !== undefined ? { kontrol } : {}) });
          s.splice(onceki + 1, 0, { metin: m, tutuldu: true, giris: false, kaynak: c, alinti: x, cumle: true });
          eklenen.push(m);
          for (const [k, y] of yerler.entries()) if (y > onceki) yerler[k] = y + 1;
        }
      }
      const sirali = olan.every((k, n) => n === 0 || yerler[k] >= yerler[olan[n - 1]]);
      // Yarıda biten yordam: baştan (ilk iki adımdan biriyle) başlayıp sırayla ve sık anlatan cevap.
      // Aynı parçada ortak adımları olan başka yordam (başka model ya da iş) tamamlanmaz: listenin alıntılarından en az biri
      // öteki listede bulunmamalı (güvenlik denetçisi 2026-12-29, K2). Yasak, uyarı ve seçenek listesi yordam değildir (Ö4).
      const iceren = (l: Adim[]) => new Set(s.flatMap((x, n) => (x.tutuldu && x.alinti && l.some((a) => duz(a.metin).includes(duz(x.alinti!.replace(/^\s*\d{1,2}[.)]\s+/, "")))) ? [n] : [])));
      const ayniListe = (l: Adim[]) => l.length === liste.length && l.every((a, n) => a.metin === liste[n].metin);
      // Eşit alıntıda, cevabın baştan ve atlamadan izlediği liste anlatılan yordamdır (3M s.21 ile s.24 aynı düğmeleri kullanır).
      const bosluk = (l: Adim[]) => {
        const yer = l.flatMap((a, i) => (s.some((x) => x.tutuldu && !!x.alinti && duz(a.metin).includes(duz(x.alinti.replace(/^\s*\d{1,2}[.)]\s+/, "")))) ? [i] : []));
        return yer.length === 0 ? l.length : yer[yer.length - 1] + 1 - yer.length;
      };
      const buListe = [...iceren(liste)];
      const rakip = kaynaklar.flatMap((k) => adimListeleri(k.content)).some((l) => !ayniListe(l) && (iceren(l).size > buListe.length || buListe.every((n) => iceren(l).has(n)) || (iceren(l).size === buListe.length && buListe.some((n) => iceren(l).has(n)) && bosluk(l) <= bosluk(liste))));
      const baslar = olan.length >= 2 && olan[0] <= 1 && sirali && olan.length >= (olan[olan.length - 1] - olan[0] + 1) * YORDAM_PAYI;
      // Kısa cevap da olsa aradaki fişi çekme adımı düştüyse cevap eksik olduğunu söyler (canlı v0.1.110, JUKI: "gücü kapatın, sigortayı değiştirin").
      if (sirali && olan.length >= 2 && !s.some((x) => x.tutuldu && fisCeker(x.metin))) {
        const i = liste.findIndex((a, n) => n > olan[0] && n < olan[olan.length - 1] && anlatan(a) < 0 && fisCeker(a.metin));
        if (i >= 0) {
          // Yalnız not yetmez: sigortayı çıkartan cevapta "fişi çekin" hiç geçmiyordu (canlı v0.1.114, JUKI). Cümle, sonraki anlatılan
          // adımın önüne kılavuzdan yazılır; öbür eksikler için not yine çıkar.
          const x = cumlele(liste[i].metin).find((y) => fisCeker(y))!;
          const sonraki = olan.find((k) => k > i)!;
          // Aradaki atlanan adım makineyi yeniden çalıştırıyorsa fişi çekme sonraki işten önceye yazılamaz.
          const yenidenAcar = liste.slice(i, sonraki).some((a, n) => ACMA_GUC.test(duz(n === 0 ? a.metin.replace(/\s+/g, " ").split(x)[1] ?? a.metin : a.metin)));
          const m = KOSUL.test(normalize(x)) || yenidenAcar || !yordamMi(c, liste) ? null : adimMetni(x);
          const yer = yerler[sonraki];
          if (m) {
            const kontrol = p[yer].kontrol;
            p.splice(yer, 0, { metin: m, alinti: x, id: c.id, ...(kontrol !== undefined ? { kontrol } : {}) });
            s.splice(yer, 0, { metin: m, tutuldu: true, giris: false, kaynak: c, alinti: x, cumle: true });
            eklenen.push(m);
            for (const [n, y] of yerler.entries()) if (y >= yer) yerler[n] = y + 1;
            yerler[i] = yer;
          }
          bildir();
        }
      }
      // Anlatılan adımın fişi çektiren cümlesi düşmüş, cevap sonraki adımla sürüyorsa cümle kendi adımının ardına eklenir (canlı
      // v0.1.111, JUKI: "Check that the power switch is OFF." yazılmış, aynı adımın "Remove the power cord …" cümlesi yazılmamış).
      if (sirali && olan.length >= 2 && !s.some((x) => x.tutuldu && fisCeker(x.metin)))
        for (const i of olan) {
          const x = cumlele(liste[i].metin).find((y) => fisCeker(y));
          if (!x) continue;
          const ad = duz(liste[i].metin);
          const buAdim = s.flatMap((y, j) => (y.tutuldu && y.kaynak === c && y.alinti && ad.includes(duz(y.alinti)) ? [j] : []));
          // Adımda fişten sonra gelen iş anlatılmışsa fiş onun önüne yazılır ("Unplug the machine. Open the cover …").
          const sonraki = buAdim.find((j) => ad.indexOf(duz(s[j].alinti!)) + duz(s[j].alinti!).length > ad.indexOf(duz(x)) + 1);
          const m = KOSUL.test(normalize(x)) || !yordamMi(c, liste) || (sonraki === undefined && i === olan[olan.length - 1]) ? null : adimMetni(x);
          if (!m) {
            bildir();
            break;
          }
          const yer = sonraki ?? Math.max(...buAdim) + 1;
          const kontrol = p[sonraki ?? yer - 1]?.kontrol;
          p.splice(yer, 0, { metin: m, alinti: x, id: c.id, ...(kontrol !== undefined ? { kontrol } : {}) });
          s.splice(yer, 0, { metin: m, tutuldu: true, giris: false, kaynak: c, alinti: x, cumle: true });
          eklenen.push(m);
          for (const [n, y] of yerler.entries()) if (y >= yer) yerler[n] = y + 1;
          break;
        }
      const bastan = tur === "steps" && baslar && !rakip && yordamMi(c, liste);
      if (olan.length < EN_AZ_ADIM && !bastan && !(tur === "info" && olan.length === liste.length - 1)) continue;
      // Yordamın azını anlatan cevap belli bir ayarı söylüyordur: araya konan "yay gerginliğini tamamen boşaltın" işi bozar.
      // Söküp açan yordamda cevap, ekleme yapılmasa da tamamı olmadığını söyler (RIDGID ayırıcı bıçak: 7 adımın 4'ü).
      if (olan.length < (olan[olan.length - 1] - olan[0] + 1) * YORDAM_PAYI) {
        if (sirali && olan.some((k) => SOKME.test(duz(liste[k].metin)))) bildir();
        continue;
      }
      // Cevap adımları kılavuz sırasıyla anlatmıyorsa (nedenler, seçenekler) araya adım konmaz.
      if (!sirali) continue;
      const [ilk, son] = [olan[0], olan[olan.length - 1]];
      const cevapKok = new Set(s.filter((x) => x.tutuldu).flatMap((x) => kokler(x.metin)));
      const anlatilmadi = (a: Adim): boolean => {
        const yer = liste.indexOf(a);
        if (yerler[yer] >= 0) return false;
        const k = kokler(a.metin);
        // Sıkan adım, sıkmayı hiç söylemeyen cevapta anlatılmamıştır (öteki sözcükleri somunu sökerken geçmiş olabilir).
        if (SIK.test(duz(cumlele(a.metin)[0])) && !s.some((x) => x.tutuldu && SIK.test(duz(x.metin)))) return true;
        if (KESME.test(duz(a.metin))) {
          const once = Math.max(...yerler.slice(0, yer));
          const sonraki = yerler.slice(yer + 1).find((y) => y >= 0) ?? Infinity;
          const enerji: string[] = normalize(a.metin).match(ENERJI_ADI) ?? [];
          return !s.some((x, j) => j > once && j < sonraki && x.tutuldu && enerji.every((e) => ((normalize(x.metin).match(ENERJI_ADI) ?? []) as string[]).includes(e)) && KESME.test(duz(x.metin)) && k.filter((w) => kokler(x.metin).includes(w)).length >= k.length * 0.5);
        }
        // Başka alıntıyla zaten anlatılmış adım: tek cümlede çoğu ("5 dakika bekleyin, sonra arka kapağı çıkarın" ~ "Open the cover
        // referring to removing the rear cover"; ikinci kez ve beklemeden önce yazılmaz) ya da cevabın bütününde neredeyse hepsi.
        // Karşıt iş ("Loosen …" ~ "Tighten …") adımı anlatmaz.
        // Bir-iki köklü adımda ("Replace cover", "Release switch A") tek ortak sözcük, bu listenin başka adımını anlatan cümlede
        // kanıt değildir: hepsi aranır. Başka yerden alıntılı cümle ("Put the cover back.") eskisi gibi yeter (iki kez yazılmaz).
        const baskaAdim = (j: number) => yerler.includes(j);
        // "The E-Stop switch must not be used" cümlesi "Release switch A" adımını anlatmaz (canlı v0.1.110).
        // "Before removing the cover, turn off the power" kapağı açtırmaz: yan cümledeki iş yapılmış sayılmaz (canlı v0.1.111).
        const soz = (t: string) => (k.length > 2 ? t : cumlele(t).filter((x) => !BILDIRIM.test(normalize(x))).join(" ")).replace(ONCE_YAN_CUMLE, " ");
        if (s.some((x, j) => x.tutuldu && k.length > 0 && !karsitDegisim(x.metin, a.metin) && k.filter((w) => kokler(soz(x.metin)).includes(w)).length >= k.length * (k.length <= 2 && baskaAdim(j) ? 1 : 0.5))) return false;
        // Birleşik ölçüm karşıt işin sözcükleriyle dolmuş olabilir.
        if (s.some((x) => x.tutuldu && karsitDegisim(x.metin, a.metin) && k.some((w) => kokler(x.metin).includes(w)))) return true;
        return k.length === 0 || k.filter((w) => cevapKok.has(w)).length < k.length * 0.85;
      };
      const anlatim = [soru, ...s.filter((x) => x.tutuldu && (x.kaynak === c || x.giris)).map((x) => x.metin)].join(" ");
      const ekle = (yer: number, metin: string, alinti: string) => {
        const kontrol = p[yer - 1]?.kontrol;
        p.splice(yer, 0, { metin, alinti, id: c.id, ...(kontrol !== undefined ? { kontrol } : {}) });
        s.splice(yer, 0, { metin, tutuldu: true, giris: false, kaynak: c as ChunkRecord, alinti, cumle: true });
        eklenen.push(metin);
      };
      /** Adımın son cümlesinin ardı. */
      const ardi = (yer: number, adim: string): number => {
        while (yer < s.length && s[yer].kaynak === c && s[yer].alinti && duz(adim).includes(duz(s[yer].alinti!))) yer++;
        return yer;
      };
      if (tur === "info" && olan.length < EN_AZ_ADIM) {
        // Bilgi sorusunda yalnız listeyi kapatan sınır eklenir (JUKI diz kaldırıcı: 10 mm üstünde iğne mili baskı ayağına çarpmamalı).
        const a = liste[liste.length - 1];
        const m = son === liste.length - 2 && SON_DENETIM.test(normalize(a.metin)) && anlatilmadi(a) ? adimMetni(a.metin) : null;
        if (m) ekle(ardi(yerler[son] + 1, liste[son].metin), m, a.metin);
        continue;
      }
      if (bastan) {
        const sonAlintilar = s.filter((x) => x.tutuldu && x.kaynak === c && x.alinti && duz(liste[son].metin).includes(duz(x.alinti))).map((x) => duz(x.alinti!));
        const basEksik = liste.slice(0, ilk).some(anlatilmadi);
        const durum = (t: string): Durum => {
          const w = kokler(t);
          if (w.length === 0) return "belirsiz";
          if (SIK.test(duz(t)) && !s.some((x) => x.tutuldu && SIK.test(duz(x.metin)))) return "yok";
          const [et, enerji] = [etiketler(t), (normalize(t).match(ENERJI_ADI) ?? []) as string[]];
          let v: Durum = "yok";
          for (const [j, x] of s.entries()) {
            if (!x.tutuldu || karsitDegisim(x.metin, t) || olumsuz(x.metin) !== olumsuz(t)) continue;
            // "Shut off the electrical supply" havayı kestirmez (güvenlik denetçisi 2026-12-29, K4).
            if (KESME.test(duz(t)) && !(KESME.test(duz(x.metin)) && enerji.every((e) => ((normalize(x.metin).match(ENERJI_ADI) ?? []) as string[]).includes(e)))) continue;
            // Yordamın başka adımını anlatan cümle ("Remove the blade guard") bu adımı ("Install the blade guard") anlatmaz.
            const bagli = yerler.includes(j);
            const soz = cumlele(x.metin).filter((y) => !BILDIRIM.test(normalize(y))).join(" ");
            const pay = w.filter((y) => kokler(soz).includes(y)).length / w.length;
            const ayniEtiket = et.every((e) => etiketler(x.metin).includes(e));
            const tam = pay >= 0.85 && kokler(soz).includes(w[0]) && ayniEtiket;
            // Baştaki "gücü kapatın" önlemi, makineyi yeniden çalıştırdıktan sonraki kapatma adımını anlatmaz (K6).
            if (tam && !bagli && j > yerler[son]) return "var";
            // Tek cümlede iki adım ("Release switch A and knob B") olabilir; aynı iş iki kez de yapılabilir: tahmin edilmez.
            if (tam || (pay >= 0.5 && !bagli)) v = "belirsiz";
          }
          return v;
        };
        // İlk adımı (çoğu kez enerji kesme) atlayan kısa cevap tamamlanıp tam yordam gibi gösterilmez (Ö1).
        const k: Kuyruk = basEksik && olan.length < EN_AZ_ADIM ? { yaz: [], not: false } : kuyruk(liste, olan, sonAlintilar, durum, anlatim, (x) => sonuAnlatildi(liste[son], x));
        let yer = ardi(yerler[son] + 1, liste[son].metin);
        for (const x of k.yaz) ekle(yer++, x.metin, x.alinti);
        // Yordam sonraki sayfada sürüyorsa cevabın sonu orada kalmıştır.
        const sonraki = hepsi[hepsi.findIndex((x) => x.id === c.id) + 1];
        const sonListe = adimListeleri(c.content).at(-1);
        const surer = sonListe?.length === liste.length && sonListe[0].metin === liste[0].metin && sonraki && devamMi(c, sonraki) && !kaynaklar.some((x) => x.id === sonraki.id);
        if (k.not) bildir(true);
        else if (surer && !yazilamayan.includes(sonraki)) yazilamayan.push(c, sonraki);
        if (olan.length >= EN_AZ_ADIM && basEksik) bildir();
      } else if ([...liste.slice(0, ilk), ...liste.slice(son + 1)].some(anlatilmadi)) bildir();
      const eksik = liste.slice(ilk, son + 1).filter(anlatilmadi);
      if (eksik.length === 0) continue;
      const metinler = eksik.map((a) => adimMetni(a.metin));
      if (eksik.length > EN_COK_EKSIK || eksik.length > olan.length || metinler.some((m) => m === null) || eksik.some((a) => yonCelisir(a.metin, anlatim))) {
        bildir();
        continue;
      }
      for (const [n, a] of eksik.entries()) {
        const onceki = liste.slice(0, liste.indexOf(a)).map(anlatan).filter((y) => y >= 0);
        // Önceki adımın son cümlesinin ardına.
        ekle(ardi(Math.max(...onceki) + 1, liste[liste.indexOf(a) - 1].metin), metinler[n]!, a.metin);
      }
    }
  // Yeniden numaralanan cevapta "repeat step 3" başka adımı gösterir.
  const numaraAtfi = eklenen.length > 0 && s.some((x) => x.tutuldu && /\b(?:steps?|schritte?n?)\s+\d|\d\.?\s*ad[ıi]m/i.test(x.metin) && /^\s*\d{1,2}[.)]\s/.test(x.metin));
  if (numaraAtfi) return { ...ayni, yazilamayan: kaynaklar.slice(0, 1) };
  const yalnizSon = !ortadaEksik && yazilamayan.length > 0;
  if (eklenen.length === 0) return { ...ayni, yazilamayan, yalnizSon };
  const bas = /^\s*(\d{1,2})[.)]\s/;
  const nolar = s.filter((x) => x.tutuldu && bas.test(x.metin)).map((x) => Number(bas.exec(x.metin)![1]));
  const numarali = nolar.length > 1 && nolar.every((x, i) => x === i + 1);
  const metinler = s.filter((x) => x.tutuldu && x.metin).map((x) => (numarali && !bas.test(x.metin) && eklenen.includes(x.metin) ? `0. ${x.metin}` : x.metin));
  return { parcalar: p, d: { ...d, metin: birlestir(metinler, numarali), parcalar: s }, eklenen, yazilamayan, yalnizSon };
}
