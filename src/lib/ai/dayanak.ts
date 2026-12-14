// Sahip: A. Cümle düzeyinde dayanak denetimi (kararlar.md 2026-12-14). LLM'in yazdığı her adım/cümle, dayandığı kılavuz
// parçasından BİREBİR alıntıyla gelir; sunucu alıntının o parçada gerçekten geçtiğini ve cümlenin alıntıyı anlattığını
// denetler. Dayanaksız cümle cevaptan atılır; çok şey atılacaksa ya da atılan cümle sayı taşıyorsa cevabın tamamı reddedilir
// (çağıran kılavuz alıntısına düşer). Canlı ölçüm v0.1.47 taraması: LLM kılavuzda olmayan "bağlaç adımlar" ekliyordu
// ("3) Restart and test the result.", "Make small adjustments and test-seal a half-empty box.").
import type { ChunkRecord } from "./store";
import { normalize, stem } from "./text";

/** LLM'in bir adımı/cümlesi ve dayandığı alıntı (alıntı kılavuzun dilinde, parçadan birebir). */
export interface CevapParcasi {
  metin: string;
  alinti?: string;
  id?: string;
}

export interface DayanakSonucu {
  /** Kullanıcıya gidecek, yalnızca dayanaklı cümlelerden oluşan cevap ("" ise cevap reddedildi). */
  metin: string;
  /** Atılan (dayanaksız) cümleler: ölçüm ve kayıt için, kullanıcıya gitmez. */
  atilan: string[];
  /** Alıntısı doğrulanan parçalar (kaynak listesine eklenir). */
  dayanak: ChunkRecord[];
  /** true: cevap bütünüyle reddedildi (çağıran alıntıya düşer). */
  red: boolean;
}

// ≥4 harfli ama anlam taşımayan sözcükler (tr/en/de; sadeleştirilmiş). İçerik oranından düşülür.
const DURAK = new Set(
  (
    "this that with from your have will then them they when what which there their these those into about after before " +
    "also only some more most very just than other such each been were does done sure should would could please using " +
    "used make made following follow steps step below above here first next finally again while until unless where " +
    "manual passage passages section page describes described says according " +
    "lutfen olarak sekilde veya ile icin gibi daha sonra once bunu sunu eger kadar olan adimlari adimi izleyin asagidaki " +
    "kilavuz kilavuza kilavuzda gore bolum sayfa " +
    "oder werden nicht eine einen einer kann muss bitte sind dies diese wenn dann auch noch beim schritte folgende " +
    "anleitung betriebsanleitung laut abschnitt seite"
  ).split(" "),
);

/** Sadeleştirilmiş içerik kökleri: ≥4 harfli sözcüğün kaba kökü (text.ts stem: -ed/-ing atılır, ilk 5 harf); sayılar aynen. */
function kokler(t: string): string[] {
  const n = normalize(t);
  const sozcuk = (n.match(/\p{L}{4,}/gu) ?? []).filter((w) => !DURAK.has(w)).map((w) => stem(w));
  const sayi = n.match(/\d+(?:[.,]\d+)?/g) ?? [];
  return [...sozcuk, ...sayi.map((s) => s.replace(",", "."))];
}

/** Karşılaştırma için düz metin: sadeleştirilmiş, harf/rakam dışı her şey tek boşluk. */
const duz = (t: string) => ` ${normalize(t).replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

/** Baştaki madde işareti/numarası ("1)", "2.", "-", "•") içerik değildir. */
const maddesiz = (t: string) => t.replace(/^[\s>*•\-–]*(?:\d{1,2}[.)]\s+)?/, "").trim();

/** Kısa giriş cümlesi ("Follow these steps:", "Lütfen şu adımları izleyin:") kılavuz iddiası taşımaz: denetlenmez. */
function girisMi(metin: string): boolean {
  return kokler(maddesiz(metin)).length < 3 && !/\d/.test(maddesiz(metin));
}

/** Cümlenin içerik köklerinin kaçta kaçı referansta geçiyor (0-1). */
function ortusme(metin: string, referans: Set<string>): number {
  const k = kokler(maddesiz(metin));
  if (k.length === 0) return 1;
  return k.filter((w) => referans.has(w)).length / k.length;
}

/** Alıntı en az bu kadar içerik kökü taşımalı (tek sözcüklük "alıntı" her parçada bulunur). */
const MIN_ALINTI_KOK = 3;
/** Cümle, alıntısının köklerinin en az bu oranını paylaşmalı (aynı dil). */
const ALINTI_ESIK = 0.5;
/** Alıntısız (eski biçim) cümle, kullanılan parçaların köklerinin en az bu oranını paylaşmalı (aynı dil). */
const ALINTISIZ_ESIK = 0.8;
/** Alıntı parçada birebir yoksa: köklerinin en az bu oranı aynı parçada geçmeli (LLM noktalama/tek sözcük değiştirmiş). */
const YAKIN_ALINTI_ESIK = 0.9;

/**
 * Eski biçim cevap (yalnızca "answer" metni): satırlara, cümlelere ve satır içi madde numaralarına bölünür. Bölümler
 * özgün metinden aynen kesilir ki dayanaklı olanlar birleştirilince biçim korunsun.
 */
export function metniParcala(answer: string): CevapParcasi[] {
  const out: CevapParcasi[] = [];
  for (const satir of answer.split(/\n+/)) {
    const parcalar = satir.split(/(?<=[.!?])\s+(?=\S)|\s+(?=\d{1,2}[.)]\s)/);
    for (const p of parcalar) if (p.trim()) out.push({ metin: p.trim() });
  }
  return out;
}

/**
 * Parçaların dayanağını denetler. `adaylar` LLM'e verilen parçalardır (yalnızca onlara atıf geçerli); `kullanilan` LLM'in
 * sourceIds ile gösterdikleri. `ayniDil`: cevap dili = kılavuz dili (değilse sözcük örtüşmesi ölçülemez; alıntının parçada
 * birebir geçmesi ve sayı denetimi yine yapılır).
 */
export function dayanakDenetle(
  parcalar: CevapParcasi[],
  adaylar: ChunkRecord[],
  kullanilan: ChunkRecord[],
  ayniDil: boolean,
  /** true: LLM alıntılı biçimde cevap verdi; alıntısız cümle hiç kabul edilmez (sözcük örtüşmesi yedeği yalnızca eski biçimde). */
  alintiZorunlu = false,
): DayanakSonucu {
  const byId = new Map(adaylar.map((c) => [c.id, c]));
  const duzCache = new Map<string, string>();
  const parcaDuz = (c: ChunkRecord) => {
    let d = duzCache.get(c.id);
    if (d === undefined) {
      d = duz(`${c.sectionTitle} ${c.content}`);
      duzCache.set(c.id, d);
    }
    return d;
  };
  const kullanilanKok = new Set(kokler(kullanilan.map((c) => `${c.sectionTitle} ${c.content}`).join(" ")));

  const tutulan: string[] = [];
  const atilan: string[] = [];
  const dayanak: ChunkRecord[] = [];
  let icerikTutulan = 0;
  let sayiliAtildi = false;

  for (const p of parcalar) {
    const metin = p.metin.trim();
    if (!metin) continue;
    if (girisMi(metin)) {
      tutulan.push(metin);
      continue;
    }
    let tamam = false;
    const alinti = p.alinti?.trim() ?? "";
    if (alinti && kokler(alinti).length >= MIN_ALINTI_KOK) {
      const a = duz(alinti);
      // Önce gösterilen parça, yoksa LLM'e verilen herhangi bir parça (LLM kimliği karıştırmış olabilir).
      const once = p.id ? byId.get(p.id) : undefined;
      const birebir = (c: ChunkRecord) => parcaDuz(c).includes(a);
      const aKok = kokler(alinti);
      const yakin = (c: ChunkRecord) => {
        const ck = new Set(kokler(`${c.sectionTitle} ${c.content}`));
        return aKok.filter((w) => ck.has(w)).length / aKok.length >= YAKIN_ALINTI_ESIK;
      };
      const kaynak =
        (once && birebir(once) ? once : undefined) ??
        adaylar.find(birebir) ??
        (once && yakin(once) ? once : undefined) ??
        adaylar.find(yakin);
      if (kaynak && (!ayniDil || ortusme(metin, new Set(kokler(alinti))) >= ALINTI_ESIK)) {
        tamam = true;
        if (!dayanak.includes(kaynak)) dayanak.push(kaynak);
      }
    }
    // Alıntısız ya da alıntısı tutmayan cümle: aynı dilde, gösterilen parçalarla güçlü sözcük örtüşmesi yeterli (eski biçim
    // ve LLM'in alıntıyı biraz değiştirdiği durum). Farklı dilde ölçülemez: atılır.
    if (!tamam && !alintiZorunlu && ayniDil && kullanilan.length > 0 && ortusme(metin, kullanilanKok) >= ALINTISIZ_ESIK) tamam = true;
    if (tamam) {
      tutulan.push(metin);
      icerikTutulan++;
    } else {
      atilan.push(metin);
      if (/\d/.test(maddesiz(metin))) sayiliAtildi = true;
    }
  }

  // Red: hiç içerik kalmadı, atılan cümle bir değer/ölçü taşıyordu (yarım talimat yanıltır) ya da cevabın çoğu dayanaksız.
  const red = icerikTutulan === 0 || sayiliAtildi || atilan.length > icerikTutulan;
  return { metin: red ? "" : birlestir(tutulan), atilan, dayanak, red };
}

/** Tutulan parçaları birleştirir: madde numaralı parça yeni satıra, öbürleri aynı satıra. */
function birlestir(parcalar: string[]): string {
  let out = "";
  for (const p of parcalar) {
    if (!out) out = p;
    else if (/^\s*(?:[-*•–]|\d{1,2}[.)])\s/.test(p) || /:$/.test(out)) out += `\n${p}`;
    else out += ` ${p}`;
  }
  return out;
}
