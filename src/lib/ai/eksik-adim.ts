// Sahip: A. LLM numaralı yordamın ortasındaki adımı atlarsa kılavuzun kendi adımı yerine eklenir (canlı sınav v0.1.106: RIDGID
// ayırıcı bıçağı kilit pimlerinden ayıran adım, ABI kavramada yay gerginliğini boşaltma, JUKI iğne mili vidasını yeniden sıkma
// düşmüştü; kalan adımlar tek başına yanlış iş yaptırır). Yalnız aynı dilde, kabul edilmiş cevapta ve yalnızca ekler.
import { karsitDegisim, type CevapParcasi, type DayanakSonucu } from "./dayanak";
import type { ChunkRecord } from "./store";
import { normalize, stem } from "./text";

/** Cevap yordamın en az bu kadar adımını anlatıyor olmalı; yoksa kullanıcı yalnızca bir bilgiyi soruyordur. */
const EN_AZ_ADIM = 3;
/** Anlatılan aralığın en az bu kadarı alıntılı olmalı. */
const YORDAM_PAYI = 0.6;
/** Bundan çok adım eksikse cevap bilerek özettir: araya kılavuz metni doldurulmaz. */
const EN_COK_EKSIK = 3;
const ADIM_SINIR = 480;

const duz = (t: string) => ` ${normalize(t).replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
const kokler = (t: string) => (normalize(t).match(/\p{L}{4,}/gu) ?? []).map(stem);

export interface Adim {
  no: number;
  metin: string;
}

/** Satır başında 1'den kesintisiz artan numaralı listeler. */
export function adimListeleri(icerik: string): Adim[][] {
  const isaretler = [...icerik.matchAll(/(?:^|\n)[^\S\n]*(\d{1,2})[.)](?=\s)/g)].map((m) => ({ no: Number(m[1]), bas: m.index, son: m.index + m[0].length }));
  const listeler: Adim[][] = [];
  let l: Adim[] = [];
  for (const [i, m] of isaretler.entries()) {
    if (m.no === 1) listeler.push((l = []));
    else if (l.length === 0 || m.no !== l[l.length - 1].no + 1) {
      l = [];
      continue;
    }
    l.push({ no: m.no, metin: icerik.slice(m.son, isaretler[i + 1]?.bas ?? icerik.length).trim() });
  }
  return listeler.filter((x) => x.length >= EN_AZ_ADIM);
}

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

/** Kesilen kaynağın adı: "elektriği kapatın" cümlesi "havayı kapatın" adımını anlatmaz. */
const ENERJI_ADI = /\b(?:air|electric|power|oil|water|gas|hydraulic|pressure|steam)/g;

/** Gevşetilen bağlantı ve onu geri sıkan adım. */
const GEVSET = /\b(?:loosen\w*|unscrew\w*|losen|gelost|lockern|gevset\w*)\b/;
const SIK = /\b(?:re-?)?tighten\w*\b|\b(?:fest)?(?:anziehen|festziehen)\b|\b(?:sikin\w*|sikistir\w*)\b/;

/** Söküp açan iş: yarıda kalan böyle bir yordam yanlış iş yaptırır (neden ya da seçenek listesi değil). */
const SOKME = /\b(?:loosen\w*|unscrew\w*|unlock\w*|release|remove|losen|abnehmen|entfernen|gevset\w*|cikarin\w*|sokun\w*)\b/;
/** Adımın sıkan yan cümlesi ("then tighten screw 1"). */
const sikanYan = (t: string) => t.split(/[,.;]\s+/).find((x) => SIK.test(duz(x)));
const numaralar = (t: string): string[] => normalize(t).match(/(?<![\d.,])\d{1,2}(?![\d.,]*\d)/g) ?? [];

export interface AdimliCevap {
  parcalar: CevapParcasi[];
  d: DayanakSonucu;
  eklenen: string[];
  /** Atlanan adımı güvenle yazılamayan parçalar: cevap tam yordamın sayfasını söyler. */
  yazilamayan: ChunkRecord[];
}

export function eksikAdimlariEkle(parcalar: CevapParcasi[], d: DayanakSonucu, birlestir: (metinler: string[], sirala: boolean) => string, soru = ""): AdimliCevap {
  const ayni: AdimliCevap = { parcalar, d, eklenen: [], yazilamayan: [] };
  if (d.red || parcalar.length !== d.parcalar.length) return ayni;
  const p = [...parcalar];
  const s = [...d.parcalar];
  const eklenen: string[] = [];
  const yazilamayan: ChunkRecord[] = [];
  const kaynaklar = [...new Set(s.flatMap((x) => (x.tutuldu && !x.giris && x.kaynak && x.alinti ? [x.kaynak] : [])))];
  for (const c of kaynaklar)
    for (const liste of adimListeleri(c.content)) {
      const anlatan = (a: Adim): number => {
        const ad = duz(a.metin);
        return s.findIndex((x) => x.tutuldu && x.kaynak === c && !!x.alinti && ad.includes(duz(x.alinti.replace(/^\s*\d{1,2}[.)]\s+/, ""))));
      };
      const yerler = liste.map(anlatan);
      const olan = yerler.flatMap((y, i) => (y >= 0 ? [i] : []));
      const bildir = () => {
        if (!yazilamayan.includes(c)) yazilamayan.push(c);
      };
      // Cevap bir vidayı gevşettirip aynı yordamın onu sıkan sonraki adımını atlıyorsa, kaç adım anlattığına bakılmaz: cevap eksik
      // olduğunu söyler (canlı v0.1.109, JUKI iğne mili: "Feststellschraube 1 lösen", sıkma adımı yok).
      const gevseten = olan.find((i) => GEVSET.test(duz(liste[i].metin)) && s.some((x) => x.tutuldu && x.kaynak === c && GEVSET.test(duz(x.metin))));
      if (gevseten !== undefined && olan.length > 1)
        for (const a of liste.slice(gevseten + 1).filter((a) => anlatan(a) < 0)) {
          const yan = sikanYan(a.metin);
          // Aynı bağlantı: numarası (yoksa adı) gevşetilen adımda geçer.
          const ayniBag = yan && (numaralar(yan).length ? numaralar(yan).some((n) => numaralar(liste[gevseten].metin).includes(n)) : kokler(yan).some((w) => !SIK.test(w) && kokler(liste[gevseten].metin).includes(w)));
          if (yan && ayniBag && !s.some((x) => x.tutuldu && SIK.test(duz(x.metin)) && (numaralar(yan).length ? numaralar(yan).every((n) => numaralar(x.metin).includes(n)) : kokler(yan).some((w) => !SIK.test(w) && kokler(x.metin).includes(w))))) bildir();
        }
      if (olan.length < EN_AZ_ADIM) continue;
      // Yordamın azını anlatan cevap belli bir ayarı söylüyordur: araya konan "yay gerginliğini tamamen boşaltın" işi bozar.
      // Söküp açan yordamda cevap, ekleme yapılmasa da tamamı olmadığını söyler (RIDGID ayırıcı bıçak: 7 adımın 4'ü).
      if (olan.length < (olan[olan.length - 1] - olan[0] + 1) * YORDAM_PAYI) {
        const sirali = olan.every((k, n) => n === 0 || yerler[k] >= yerler[olan[n - 1]]);
        if (sirali && olan.some((k) => SOKME.test(duz(liste[k].metin)))) bildir();
        continue;
      }
      // Cevap adımları kılavuz sırasıyla anlatmıyorsa (nedenler, seçenekler) araya adım konmaz.
      if (olan.some((k, n) => n > 0 && yerler[k] < yerler[olan[n - 1]])) continue;
      const [ilk, son] = [olan[0], olan[olan.length - 1]];
      const cevapKok = new Set(s.filter((x) => x.tutuldu).flatMap((x) => kokler(x.metin)));
      const anlatilmadi = (a: Adim): boolean => {
        const yer = liste.indexOf(a);
        if (yerler[yer] >= 0) return false;
        const k = kokler(a.metin);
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
        if (s.some((x, j) => x.tutuldu && k.length > 0 && !karsitDegisim(x.metin, a.metin) && k.filter((w) => kokler(x.metin).includes(w)).length >= k.length * (k.length <= 2 && baskaAdim(j) ? 1 : 0.5))) return false;
        // Birleşik ölçüm karşıt işin sözcükleriyle dolmuş olabilir.
        if (s.some((x) => x.tutuldu && karsitDegisim(x.metin, a.metin) && k.some((w) => kokler(x.metin).includes(w)))) return true;
        return k.length === 0 || k.filter((w) => cevapKok.has(w)).length < k.length * 0.85;
      };
      const eksik = liste.slice(ilk, son + 1).filter(anlatilmadi);
      // Baştaki ya da sondaki adım düşmüşse eklenmez (kullanıcı yalnız sökmeyi soruyor olabilir) ama cevap tam olmadığını söyler:
      // RIDGID bıçak değiştirme cevabı "yeni bıçağı mile yerleştirin"de bitiyor, somunu sıkma adımı yoktu (denetim v0.1.107).
      if ([...liste.slice(0, ilk), ...liste.slice(son + 1)].some(anlatilmadi) && !yazilamayan.includes(c)) yazilamayan.push(c);
      if (eksik.length === 0) continue;
      const metinler = eksik.map((a) => adimMetni(a.metin));
      const anlatim = [soru, ...s.filter((x) => x.tutuldu && (x.kaynak === c || x.giris)).map((x) => x.metin)].join(" ");
      if (eksik.length > EN_COK_EKSIK || eksik.length > olan.length || metinler.some((m) => m === null) || eksik.some((a) => yonCelisir(a.metin, anlatim))) {
        if (!yazilamayan.includes(c)) yazilamayan.push(c);
        continue;
      }
      for (const [n, a] of eksik.entries()) {
        const onceki = liste.slice(0, liste.indexOf(a)).map(anlatan).filter((y) => y >= 0);
        // Önceki adımın son cümlesinin ardına.
        let yer = Math.max(...onceki) + 1;
        const oncekiAdim = duz(liste[liste.indexOf(a) - 1].metin);
        while (yer < s.length && s[yer].kaynak === c && s[yer].alinti && oncekiAdim.includes(duz(s[yer].alinti!))) yer++;
        const metin = metinler[n]!;
        const kontrol = p[yer - 1]?.kontrol;
        p.splice(yer, 0, { metin, alinti: a.metin, id: c.id, ...(kontrol !== undefined ? { kontrol } : {}) });
        s.splice(yer, 0, { metin, tutuldu: true, giris: false, kaynak: c as ChunkRecord, alinti: a.metin, cumle: true });
        eklenen.push(metin);
      }
    }
  // Yeniden numaralanan cevapta "repeat step 3" başka adımı gösterir.
  const numaraAtfi = eklenen.length > 0 && s.some((x) => x.tutuldu && /\b(?:steps?|schritte?n?)\s+\d|\d\.?\s*ad[ıi]m/i.test(x.metin) && /^\s*\d{1,2}[.)]\s/.test(x.metin));
  if (numaraAtfi) return { ...ayni, yazilamayan: kaynaklar.slice(0, 1) };
  if (eklenen.length === 0) return { ...ayni, yazilamayan };
  const bas = /^\s*(\d{1,2})[.)]\s/;
  const nolar = s.filter((x) => x.tutuldu && bas.test(x.metin)).map((x) => Number(bas.exec(x.metin)![1]));
  const numarali = nolar.length > 1 && nolar.every((x, i) => x === i + 1);
  const metinler = s.filter((x) => x.tutuldu && x.metin).map((x) => (numarali && !bas.test(x.metin) && eklenen.includes(x.metin) ? `0. ${x.metin}` : x.metin));
  return { parcalar: p, d: { ...d, metin: birlestir(metinler, numarali), parcalar: s }, eklenen, yazilamayan };
}
