// Sahip: A. Tehlikeyi önleyen söz cevaptan düştüyse kılavuzun kendi cümlesi eklenir (bağımsız denetim 2026-12-31):
//  1. Hareket sonucu: "E-Stop kaldırılınca üst kafa en alt konuma iner" (3M): sıkışan kutuyu çıkaran cevap bunu söylemiyordu.
//  2. Geri takma: cevap boğaz plakasını söktürüyor, kılavuz "boğaz plakası her zaman yerinde olmalı" diyor, cevap demiyor (RIDGID).
//  3. Sıra: "sigortayı yenisiyle değiştirin" cümlesi fişi çektiren cümleden önce yazılmış (JUKI): iş, fişin ardına alınır.
// Yalnız aynı dilde ve kabul edilmiş cevapta; yazılan her söz kılavuzundur. Sıra güvenle düzeltilemiyorsa cevap reddedilir.
import { olumsuz, type CevapParcasi, type DayanakSonucu, type ParcaSonucu } from "./dayanak";
import { adimMetni, fisCeker } from "./eksik-adim";
import { cumleler } from "./kilavuz-uyarisi";
import type { ChunkRecord } from "./store";
import { normalize, stem } from "./text";

const duz = (t: string) => ` ${normalize(t).replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
const kokler = (t: string) => (normalize(t).match(/\p{L}{4,}/gu) ?? []).map(stem);
const maddesiz = (t: string) => t.replace(/^\s*(?:\d{1,2}[.)]|[-*•–])\s+/, "");
type Birlestir = (metinler: string[], sirala: boolean) => string;

const MADDE = /^\s*\d{1,2}[.)]\s/;
const kur = (s: ParcaSonucu[], birlestir: Birlestir) => {
  const m = s.filter((x) => x.tutuldu && x.metin).map((x) => x.metin);
  return birlestir(m, m.filter((x) => MADDE.test(x)).length > 1);
};

/** "When the door is closed, the head will lower": yapılan bir işin ardından makine kendiliğinden hareket eder. */
const HAREKET_SONUCU =
  /^(?:when|once|as soon as|after)\b[^.;]{5,120}\b(?:will|shall)\b[^.;]{0,30}\b(?:lower|drop|fall|descend|move|start|restart|close|rotate|turn on|swing|extend|retract|come down)\b|^(?:wenn|sobald|nachdem)\b[^.;]{5,140}\b(?:senkt|fahrt|bewegt|startet|lauft|schliesst sich|dreht|fallt)\b|^[^.;]{5,100}\b\p{L}+(?:inca|ince|unca|digi?nda|diginde|dugunda|dugunde|duktan sonra|diktan sonra|dikten sonra)\b[^.;]{3,80}\b(?:iner|alcalir|duser|kapanir|hareket eder|calisir|baslar|doner)\b/u;
/** Koşul yan cümlesi: hareketi neyin başlattığı. */
const yanCumle = (t: string) => {
  const n = normalize(t);
  return n.split(/,|\b(?:will|shall|senkt|fahrt|bewegt|startet)\b/)[0];
};

/** "The throat plate must be in place at all times", "Schutzhaube muss montiert sein", "kapak takılı olmalıdır". */
const YERINDE =
  /^(?:the |a |all )?([\p{L} -]{3,60}?) (?:must|shall|should|has to|have to) (?:always )?be (?:in place|installed|fitted|closed|secured|attached|mounted)\b|^(?:die |der |das |alle )?([\p{L} -]{3,60}?) (?:muss|mussen)\b[^.;]{0,60}\b(?:montiert|angebracht|eingebaut|eingesetzt|geschlossen|installiert) sein\b|^([\p{L} -]{3,60}?) (?:her zaman |mutlaka |daima )?(?:yerinde|takili|kapali|monte edilmis) olmali/u;
const SOKEN = /\b(?:remov\w*|detach\w*|take off|entfern\w*|abnehm\w*|demontier\w*|ausbau\w*|cikar\w*|sokun\w*|sokup)\b/;
const TAKAN = /\b(?:re-?install\w*|re-?fit\w*|re-?plac\w*|install\w*|put (?:\w+ ){0,4}back|re-?attach\w*|in place|montier\w*|einbau\w*|einsetz\w*|anbring\w*|tak(?:in|iniz|ili)\w*|yerine\w*|yerinde)\b/;
const NITELIK = new Set(["proper", "correct", "appropriate", "right", "machine", "richtig", "passend", "dogru", "uygun"].map(stem));

/** İçeride elle yapılan iş: değiştirme, çıkarma. */
const EL_ISI = /\b(?:replac\w*|remov\w*|install\w*|insert\w*|ersetz\w*|austausch\w*|entfern\w*|wechseln|einsetzen|degistir\w*|cikar\w*|sokun\w*)\b/;
/** Taşınmayan ama elle yapılan öteki işler: böyle bir cümle de fişten önce kalıyorsa sıra taşıyarak düzelmez. */
const OTEKI_IS = /\b(?:take (?:off|out|apart)|lift (?:off|out)|loosen\w*|unscrew\w*|open|pull|clean|detach|adjust|disassembl\w*|abnehm\w*|losen|offnen|reinigen|herausziehen|demontier\w*|gevset\w*|acin\w*|temizle\w*|cekin\w*|ayarla\w*)\b/;
/** Makineyi yeniden enerjileyen ya da çalıştıran cümle. */
const CALISTIRAN = /\bplug (?:\p{L}+ ){0,4}in\b|\b(?:turn|switch|power) (?:\p{L}+ ){0,4}on\b|\b(?:restart|start|run|operate|reconnect)\b|\b(?:einschalt\w*|starten|einstecken|calistir\w*|fisi tak\w*)\b/u;
const BAGLI = /^(?:then|next|after|once|when|if|now|finally|also|danach|dann|nachdem|sobald|wenn|falls|anschlie\w*|sonra|ardindan|ayrica|simdi)\b/;
/** "Before replacing, turn off …", "Use a fuse …": işi yaptırmaz, önlem ya da seçim söyler. */
const ONCE = /\b(?:before|prior to|bevor|\p{L}+meden once|\p{L}+madan once)\b/u;

export interface EmniyetAdimiSonucu {
  parcalar: CevapParcasi[];
  d: DayanakSonucu;
  eklenen: string[];
  tasinan: string[];
  /** İş, enerji kesme cümlesinden önce yazılı ve yeri güvenle değiştirilemiyor: cevap bu hâliyle gösterilmez. */
  siraHatasi: string | null;
}

export function emniyetAdimlariniKoru(parcalar: CevapParcasi[], d: DayanakSonucu, hepsi: ChunkRecord[], birlestir: Birlestir): EmniyetAdimiSonucu {
  const ayni: EmniyetAdimiSonucu = { parcalar, d, eklenen: [], tasinan: [], siraHatasi: null };
  if (d.red || parcalar.length !== d.parcalar.length) return ayni;
  const [p, s] = [[...parcalar], [...d.parcalar]];
  const eklenen: string[] = [];
  const tasinan: string[] = [];
  const kontrollu = p.some((x) => (x.kontrol ?? 0) > 0);

  // 3. Fişi çekmeden önce yazılmış el işi, fişin ardına.
  const fis = s.findIndex((x) => x.tutuldu && !x.giris && fisCeker(x.metin) && !ONCE.test(normalize(x.metin)));
  const isMi = (x: ParcaSonucu) => {
    const n = normalize(maddesiz(x.metin)).trim();
    return x.tutuldu && !x.giris && !!x.kaynak && EL_ISI.test(n) && !fisCeker(x.metin) && !olumsuz(x.metin) && !ONCE.test(n);
  };
  if (fis > 0 && !s.slice(0, fis).some((x) => x.tutuldu && fisCeker(x.metin))) {
    const c = s[fis].kaynak;
    const yeri = (x: ParcaSonucu) => (x.kaynak === c && x.alinti && c ? duz(c.content).indexOf(duz(maddesiz(x.alinti)).trim()) : -1);
    const fisYeri = yeri(s[fis]);
    // Kılavuzun kendisi bu işi fişten önce sıralıyorsa sıra doğrudur.
    const yanlis = s.flatMap((x, i) => (i < fis && isMi(x) && !(yeri(x) >= 0 && fisYeri >= 0 && yeri(x) < fisYeri) ? [i] : []));
    if (yanlis.length > 0) {
      const sonraki = s[yanlis[yanlis.length - 1] + 1];
      const kalanIs = s.some((x, i) => {
        const n = normalize(maddesiz(x.metin)).trim();
        return i < fis && !yanlis.includes(i) && x.tutuldu && !x.giris && !olumsuz(x.metin) && !ONCE.test(n) && ((OTEKI_IS.test(n) && !(yeri(x) >= 0 && fisYeri >= 0 && yeri(x) < fisYeri)) || (i > yanlis[0] && CALISTIRAN.test(n)));
      });
      if (kalanIs || kontrollu || yanlis.length > 2 || yanlis.some((i) => BAGLI.test(normalize(maddesiz(s[i].metin)).trim())) || (sonraki && sonraki !== s[fis] && BAGLI.test(normalize(maddesiz(sonraki.metin)).trim())))
        return { ...ayni, siraHatasi: s[yanlis[0]].metin };
      const [tp, ts] = [yanlis.map((i) => p[i]), yanlis.map((i) => s[i])];
      for (const i of [...yanlis].reverse()) {
        p.splice(i, 1);
        s.splice(i, 1);
      }
      p.splice(fis - yanlis.length + 1, 0, ...tp);
      s.splice(fis - yanlis.length + 1, 0, ...ts);
      tasinan.push(...ts.map((x) => x.metin));
    }
  }

  const ekle = (yer: number, c: ChunkRecord, cumle: string, metin: string) => {
    const kontrol = p[yer - 1]?.kontrol;
    p.splice(yer, 0, { metin, alinti: cumle, id: c.id, ...(kontrol !== undefined ? { kontrol } : {}) });
    s.splice(yer, 0, { metin, tutuldu: true, giris: false, kaynak: c, alinti: cumle, cumle: true });
    eklenen.push(metin);
  };
  const anlatildi = (cumle: string) => {
    const k = kokler(cumle);
    return s.some((x) => x.tutuldu && k.filter((w) => kokler(x.metin).includes(w)).length >= k.length * 0.7);
  };

  // 1. Anlatılan adımların hemen ardından makinenin kendiliğinden hareket edeceğini söyleyen cümle.
  for (const c of new Set(s.flatMap((x) => (x.tutuldu && !x.giris && x.kaynak && x.alinti ? [x.kaynak] : []))))
    for (const satir of c.content.split("\n")) {
      const cs = cumleler(satir).map((x) => x.replace(/\s+/g, " ").trim());
      for (const [i, x] of cs.entries()) {
        if (!HAREKET_SONUCU.test(normalize(x)) || anlatildi(x)) continue;
        const once = cs.slice(Math.max(0, i - 4), i).map(duz);
        const son = s.findLastIndex((y) => y.tutuldu && y.kaynak === c && !!y.alinti && once.some((o) => o.includes(duz(maddesiz(y.alinti!)).trim()) || duz(y.alinti!).includes(o.trim())));
        const soylenen = new Set(s.filter((y) => y.tutuldu).flatMap((y) => kokler(y.metin)));
        const metin = son < 0 || !kokler(yanCumle(x)).some((w) => soylenen.has(w)) ? null : adimMetni(x);
        if (metin) ekle(son + 1, c, x, metin);
      }
    }

  // 2. Söktürülen, "her zaman yerinde olmalı" denen parça.
  // Yalnız sökülen parçalar sayılır: "Remove the guard and pawls, raise the riving knife" yarma bıçağını söktürmez.
  const soken = s
    .filter((x) => x.tutuldu && !x.giris && !olumsuz(x.metin) && !ONCE.test(normalize(x.metin)))
    .flatMap((x) => normalize(x.metin).split(/[.;]\s|\b(?:then|raise|lower|adjust|re-?install|install|re-?place|put|lift|loosen|dann|sonra)\b/).filter((y) => SOKEN.test(y)));
  if (soken.length > 0) {
    const kullanilan = [...new Set(s.flatMap((x) => (x.tutuldu && x.kaynak ? [x.kaynak] : [])))];
    let kalan = 2;
    for (const c of [...kullanilan, ...hepsi.filter((x) => !kullanilan.includes(x))]) {
      if (kalan === 0) break;
      for (const ham of cumleler(c.content)) {
        const x = maddesiz(ham.replace(/\s+/g, " ").trim());
        const g = YERINDE.exec(normalize(x));
        const ad = kokler(g?.[1] ?? g?.[2] ?? g?.[3] ?? "").filter((w) => !NITELIK.has(w));
        if (ad.length < 2 || ad.length > 4) continue;
        const sokulen = soken.some((y) => ad.every((w) => kokler(y).includes(w)));
        const takilan = s.some((y) => y.tutuldu && TAKAN.test(normalize(y.metin)) && !SOKEN.test(normalize(y.metin)) && ad.every((w) => kokler(y.metin).includes(w)));
        // Kılavuz bu işte parçanın sökülü kalmasını istiyorsa ("guard removed") geri taktırılmaz.
        const sokuluKalir = kullanilan.some((k) => cumleler(k.content).some((y) => /\b(?:should|must|soll\w*|muss|mussen)\b[^.;]*\b(?:removed|entfernt)\b|\bsokulu olmali/.test(normalize(y)) && ad.every((w) => kokler(y).includes(w))));
        const metin = !sokulen || takilan || sokuluKalir ? null : adimMetni(x);
        if (!metin || eklenen.includes(metin)) continue;
        // Makineyi yeniden çalıştıran adımdan önce; kontrol kartında tek bir dalın içinde kalmasın diye baştan.
        const calistiran = s.findIndex((y, i) => y.tutuldu && !y.giris && !olumsuz(y.metin) && CALISTIRAN.test(normalize(y.metin)) && s.slice(0, i).some((z) => z.tutuldu && SOKEN.test(normalize(z.metin))));
        ekle(kontrollu ? 0 : calistiran > 0 ? calistiran : s.length, c, x, metin);
        kalan--;
        break;
      }
    }
  }
  if (eklenen.length === 0 && tasinan.length === 0) return ayni;
  return { parcalar: p, d: { ...d, parcalar: s, metin: kur(s, birlestir) }, eklenen, tasinan, siraHatasi: null };
}
