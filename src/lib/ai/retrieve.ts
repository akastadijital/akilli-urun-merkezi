// Sahip: A. Kılavuz parçası arama: sözcük örtüşmesi + hata kodu tam eşleşmesi + parça bağlamı.
// Embedding yok (model kararı docs/kararlar.md'de açık); aynı arayüzle sonra eklenir.
import { tetiklenenKavramlar } from "./esanlam";
import { normalize, stem, tokenize, tokenizeSay } from "./text";
import type { ChunkRecord } from "./store";

export interface Scored {
  chunk: ChunkRecord;
  score: number;
}

export interface RetrieveOptions {
  /** 3D'de seçilen parça (parts.tag): bu parçaya ait bölümler öncelikli */
  partContext?: string;
  limit?: number;
}

const BM25_K1 = 1.2;
const BM25_B = 0.75;
const BASLIK_AGIRLIGI = 3;
const DEVAM_PARCASI = /\(part \d+\)\s*$/i;
/** Başlıksız ön bölüm (isle.ts ONSOZ): konusu başında anlatılmaz, parçaları sayfa sınırından bölünür; hepsi eşittir. */
const ON_BOLUM = /^(?:front matter|başlangıç|vorspann)(?!\p{L})/iu;
const ILK_PARCA_BONUSU = 2;
/**
 * Belirti sorusu ("pressure relief valve opens repeatedly", "sürekli sigorta atıyor", "startet nicht") arıza giderme
 * tablosundan cevaplanır. Tablo uzun olduğu için çoğu zaman "(part N)" parçasıdır ve ilk parça bonusunu alamaz; ince
 * bölümlenmiş kılavuzda (EMAX: her bileşen ayrı bölüm) kısa bileşen tanımı ("13 Blow Down Valve … opens") öne geçiyordu.
 */
const BELIRTI =
  /\b(repeatedly|keeps?|won'?t|doesn'?t|does not|fails?|trips?|leak\w*|noisy|overheat\w*|surekli|durmadan|tekrar tekrar|calismiyor|acilmiyor|durmuyor|sizdiriyor|standig|immer wieder|startet nicht|lauft nicht|undicht)\b/;
const ARIZA_TABLOSU =
  /\b(troubleshooting|possible causes?|resolutions?|corrective measures?|stoerungsbeseitigung|storungsbeseitigung|abhilfe|ariza giderme|olasi neden\w*)\b/;
const ARIZA_TABLOSU_BONUSU = 3;

/** Kılavuzdaki hata kodu biçimi: 1-3 harf + isteğe bağlı tire + rakam ("E-12", "E12", "F03"). Anahtar: "e12". */
const KILAVUZ_KODU = /\b([a-z]{1,3})-?(\d{1,4})\b/g;
/** Sorudaki kod: ayrıca boşluklu yazım ("e 12"). */
const SORU_KODU = /\b([a-z]{1,3})[\s-]?(\d{1,4})\b/g;
/** Bu sözcüklerden biri varsa sorudaki tek başına sayı hata kodu numarası sayılır ("error 12" ~ "E-12"). */
const KOD_SOZCUGU = /\b(error|err|code|fault|alarm|hata|hatasi|kod|kodu|ariza|fehler|fehlercode|stoerung|storung)\b/;

function kilavuzKodlari(metin: string): { tam: Set<string>; sayi: Set<string> } {
  const tam = new Set<string>();
  const sayi = new Set<string>();
  for (const m of normalize(metin).matchAll(KILAVUZ_KODU)) {
    tam.add(m[1] + Number(m[2]));
    sayi.add(String(Number(m[2])));
  }
  return { tam, sayi };
}

/** Sorudaki kod anahtarları ("e12") ve kod sözcüğüyle birlikte geçen tek başına numaralar ("12"). */
export function soruKodlari(soru: string): { tam: Set<string>; sayi: Set<string> } {
  const n = normalize(soru);
  const tam = new Set<string>();
  for (const m of n.matchAll(SORU_KODU)) tam.add(m[1] + Number(m[2]));
  const sayi = new Set<string>();
  if (KOD_SOZCUGU.test(n)) for (const m of n.matchAll(/(?<![a-z0-9-])(\d{1,4})\b/g)) sayi.add(String(Number(m[1])));
  return { tam, sayi };
}

/**
 * Soruyla ilgili parçalar, en ilgili önce. İlgisiz soruda BOŞ döner (uydurmanın ilk bariyeri):
 * bir parça ancak ≥2 sözcük, bir hata kodu, tek sözcüklü soruda o sözcük, başlıkta geçen nadir tek sözcük ya da
 * seçili parçaya ait olup ≥1 sözcük eşleştiğinde ilgili sayılır.
 */
export function retrieve(question: string, chunks: ChunkRecord[], opts: RetrieveOptions = {}): Scored[] {
  const qTokens = tokenize(question);
  if (qTokens.length === 0 || chunks.length === 0) return [];
  const qKod = soruKodlari(question);
  const kavramlar = tetiklenenKavramlar(qTokens);
  const belirti = BELIRTI.test(normalize(question));

  const indexed = chunks.map((chunk) => {
    const say = tokenizeSay(chunk.content);
    // Kök başına geçiş sayısı (BM25 terim sıklığı) ve parça uzunluğu.
    const tf = new Map<string, number>();
    for (const [t, n] of say.sayac) tf.set(stem(t), (tf.get(stem(t)) ?? 0) + n);
    return {
      chunk,
      title: new Set(tokenize(chunk.sectionTitle).map(stem)),
      body: new Set(tokenize(chunk.content).map(stem)),
      exact: new Set(tokenize(`${chunk.sectionTitle} ${chunk.content}`)),
      kod: kilavuzKodlari(`${chunk.sectionTitle} ${chunk.content}`),
      tf,
      uzunluk: say.uzunluk,
    };
  });
  const ortUzunluk = Math.max(1, indexed.reduce((t, c) => t + c.uzunluk, 0) / indexed.length);

  const df = new Map<string, number>();
  for (const q of qTokens) {
    const s = stem(q);
    df.set(s, indexed.filter((c) => c.title.has(s) || c.body.has(s)).length);
  }

  const results: Scored[] = [];
  for (const c of indexed) {
    let score = 0;
    let matched = 0;
    let codeHit = false;
    let rareTitleHit = false;
    let kavramBaslikta = false;
    for (const q of qTokens) {
      const s = stem(q);
      const inTitle = c.title.has(s);
      const inBody = c.body.has(s);
      if (!inTitle && !inBody) continue;
      const share = (df.get(s) ?? 0) / indexed.length;
      matched++;
      if (inTitle && share <= 0.1) rareTitleHit = true;
      const idf = Math.log(1 + indexed.length / (1 + (df.get(s) ?? 0)));
      // BM25: sık geçen ve kısa parçada yoğun sözcük, uzun parçada tek geçişten çok daha güçlüdür; başlık geçişi ek ağırlık.
      const tfw = (c.tf.get(s) ?? 0) + (inTitle ? BASLIK_AGIRLIGI : 0);
      score += (idf * (tfw * (BM25_K1 + 1))) / (tfw + BM25_K1 * (1 - BM25_B + (BM25_B * c.uzunluk) / ortUzunluk));
      if (/\d/.test(q) && c.exact.has(q)) {
        codeHit = true;
        score += 3;
      }
    }
    // Günlük dil: sorudaki "takıldı", "öttü" gibi sözcük, kılavuzun "sıkışma", "alarm" terimine eşlenir. Kavram parçaya tek eşleşme sayılır;
    // sorunun kendi sözcüğü zaten eşleştiyse ikinci kez sayılmaz.
    for (const k of kavramlar) {
      const kendisi = [...k.tetikleyen].some((t) => c.title.has(t) || c.body.has(t));
      if (!kendisi && [...k.kokler].some((t) => c.title.has(t) || c.body.has(t))) {
        matched++;
        score += 1.5;
        // Kavram bölüm BAŞLIĞINDA geçiyorsa güçlü kanıt ("unplug" ~ "Disconnecting the power supply"): iki zayıf genel eşleşmenin önüne geçer.
        if ([...k.kokler].some((t) => c.title.has(t))) {
          kavramBaslikta = true;
          score += 2.5;
        }
      }
    }
    // Gevşek kod yazımı: "e 12" / "E12" ~ "E-12"; "error 12" / "hata 12" ~ kılavuzdaki 12 numaralı kod.
    if (!codeHit && ([...qKod.tam].some((k) => c.kod.tam.has(k)) || [...qKod.sayi].some((k) => c.kod.sayi.has(k)))) {
      codeHit = true;
      score += 3;
    }
    if (matched === 0 && !codeHit) continue;

    // Soruda kod/numara var ama kılavuzda yok ("error 13"): genel kavram eşleşmesi onu "Hata kodları" başlığına bağlamasın.
    const kodVarEslesmedi = !codeHit && (qKod.tam.size > 0 || qKod.sayi.size > 0);
    // Uzun bölüm "(part 2)" gibi parçalara bölünür; sorulan konu çoğunlukla bölümün başında (ilk parça) anlatılır.
    if (!DEVAM_PARCASI.test(c.chunk.sectionTitle) || ON_BOLUM.test(c.chunk.sectionTitle)) score += ILK_PARCA_BONUSU;
    // Arıza tablosunun devam parçası da ilk parça sayılır (tablonun her parçası kendi satırlarıyla bağımsızdır).
    if (belirti && ARIZA_TABLOSU.test(normalize(`${c.chunk.sectionTitle} ${c.chunk.content}`))) {
      score += ARIZA_TABLOSU_BONUSU;
      if (DEVAM_PARCASI.test(c.chunk.sectionTitle)) score += ILK_PARCA_BONUSU;
    }
    const partHit = opts.partContext !== undefined && c.chunk.partTag === opts.partContext;
    if (partHit) score += 1.5;

    const relevant = matched >= 2 || codeHit || (qTokens.length === 1 && matched === 1) || (matched === 1 && rareTitleHit) || (partHit && matched >= 1) || (kavramBaslikta && !kodVarEslesmedi);
    if (relevant) results.push({ chunk: c.chunk, score });
  }

  results.sort((a, b) => b.score - a.score);
  return results.slice(0, opts.limit ?? 4);
}

/**
 * Sorunun sorduğu arıza kodları ("e12"): yalnızca arıza sözcüğüyle ("error", "Fehler", "hata") ya da arıza kodu öneki
 * (E, F, Err, AL) ile yazılmış kodlar. "M8 bolt", "A4 paper" gibi ölçü/biçim adları kod sayılmaz. Emniyet ağı içindir
 * (answer.ts: arıza kodunun bölümü riskliyse uyarı).
 */
export function soruArizaKodlari(soru: string): Set<string> {
  const n = normalize(soru);
  const sozcuk = KOD_SOZCUGU.test(n);
  const sonuc = new Set<string>();
  for (const m of n.matchAll(SORU_KODU)) {
    if (sozcuk || /^(e|f|er|err|al)$/.test(m[1])) sonuc.add(m[1] + Number(m[2]));
  }
  return sonuc;
}

/**
 * Arıza kodu öneki (kılavuzlarda görülen: E-12, E071, F03, Err 5, AL02). Sıkı eşleşme yalnızca bunları kod sayar: "M8 bolt",
 * "A4", "PK-200", "at 80 °C", "to 30" kod değildir (güvenlik incelemesi 2026-12-14, B1).
 */
const ARIZA_ONEKI = /^(e|f|er|err|al)$/;

/**
 * Sorudaki kesin arıza kodları: arıza önekli kod ("E-12", "err 5") ve kod sözcüğüyle yazılmış numara ("error 12", "hata 12").
 * Arama sıralaması gevşek `soruKodlari`yla puanlar; "kod var mı" kararları (LLM bölüm seçimini atlama, netleştirici soru
 * yasağı, LLM yokken alıntı) bununla verilir.
 */
export function soruKesinKodlari(soru: string): { tam: Set<string>; sayi: Set<string> } {
  const k = soruKodlari(soru);
  return { tam: new Set([...k.tam].filter((x) => ARIZA_ONEKI.test(x.replace(/\d+$/, "")))), sayi: k.sayi };
}

/** Kılavuz metnindeki arıza önekli kodlar (boşluklu yazım dahil: "Err 5", "AL 02") ve numaraları. */
function kilavuzArizaKodlari(metin: string): { tam: Set<string>; sayi: Set<string> } {
  const tam = new Set<string>();
  const sayi = new Set<string>();
  for (const m of normalize(metin).matchAll(SORU_KODU)) {
    if (!ARIZA_ONEKI.test(m[1])) continue;
    tam.add(m[1] + Number(m[2]));
    sayi.add(String(Number(m[2])));
  }
  return { tam, sayi };
}

/**
 * Parça sorudaki arıza kodunu taşıyor mu (sıkı): "E-12" ~ "e12", ya da kod sözcüğüyle yazılmış numara ("error 12") kılavuzdaki
 * arıza önekli bir kodun numarasıyla aynı. LLM yokken gösterilebilecek kesin eşleşme budur; şüphede eşleşmez (servise aktarılır).
 */
export function parcaSoruKodunuTasiyor(chunk: { sectionTitle: string; content: string }, soru: string): boolean {
  const k = soruKesinKodlari(soru);
  if (k.tam.size === 0 && k.sayi.size === 0) return false;
  const p = kilavuzArizaKodlari(`${chunk.sectionTitle} ${chunk.content}`);
  return [...k.tam].some((x) => p.tam.has(x)) || [...k.sayi].some((x) => p.sayi.has(x));
}

/** Parçanın başlığında ya da metninde bu kodlardan biri geçiyor mu ("E-12" ~ "e12"). */
export function parcaKodIceriyor(chunk: { sectionTitle: string; content: string }, kodlar: Set<string>): boolean {
  if (kodlar.size === 0) return false;
  for (const k of kilavuzKodlari(`${chunk.sectionTitle} ${chunk.content}`).tam) if (kodlar.has(k)) return true;
  return false;
}
