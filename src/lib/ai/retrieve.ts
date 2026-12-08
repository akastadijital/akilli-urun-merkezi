// Sahip: A. Kılavuz parçası arama: sözcük örtüşmesi + hata kodu tam eşleşmesi + parça bağlamı.
// Embedding yok (model kararı docs/kararlar.md'de açık); aynı arayüzle sonra eklenir.
import { tetiklenenKavramlar } from "./esanlam";
import { normalize, stem, tokenize } from "./text";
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

  const indexed = chunks.map((chunk) => ({
    chunk,
    title: new Set(tokenize(chunk.sectionTitle).map(stem)),
    body: new Set(tokenize(chunk.content).map(stem)),
    exact: new Set(tokenize(`${chunk.sectionTitle} ${chunk.content}`)),
    kod: kilavuzKodlari(`${chunk.sectionTitle} ${chunk.content}`),
  }));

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
      score += idf * (inTitle ? 1.5 : 1);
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
        if ([...k.kokler].some((t) => c.title.has(t))) kavramBaslikta = true;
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
    const partHit = opts.partContext !== undefined && c.chunk.partTag === opts.partContext;
    if (partHit) score += 1.5;

    const relevant = matched >= 2 || codeHit || (qTokens.length === 1 && matched === 1) || (matched === 1 && rareTitleHit) || (partHit && matched >= 1) || (kavramBaslikta && !kodVarEslesmedi);
    if (relevant) results.push({ chunk: c.chunk, score });
  }

  results.sort((a, b) => b.score - a.score);
  return results.slice(0, opts.limit ?? 4);
}
