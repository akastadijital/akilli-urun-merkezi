// Sahip: A. Kılavuz parçası arama: sözcük örtüşmesi + hata kodu tam eşleşmesi + parça bağlamı.
// Embedding yok (model kararı docs/kararlar.md'de açık); aynı arayüzle sonra eklenir.
import { stem, tokenize } from "./text";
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

/**
 * Soruyla ilgili parçalar, en ilgili önce. İlgisiz soruda BOŞ döner (uydurmanın ilk bariyeri):
 * bir parça ancak ≥2 sözcük, bir hata kodu, tek sözcüklü soruda o sözcük, başlıkta geçen nadir tek sözcük ya da
 * seçili parçaya ait olup ≥1 sözcük eşleştiğinde ilgili sayılır.
 */
export function retrieve(question: string, chunks: ChunkRecord[], opts: RetrieveOptions = {}): Scored[] {
  const qTokens = tokenize(question);
  if (qTokens.length === 0 || chunks.length === 0) return [];

  const indexed = chunks.map((chunk) => ({
    chunk,
    title: new Set(tokenize(chunk.sectionTitle).map(stem)),
    body: new Set(tokenize(chunk.content).map(stem)),
    exact: new Set(tokenize(`${chunk.sectionTitle} ${chunk.content}`)),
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
    if (matched === 0) continue;

    const partHit = opts.partContext !== undefined && c.chunk.partTag === opts.partContext;
    if (partHit) score += 1.5;

    const relevant = matched >= 2 || codeHit || (qTokens.length === 1 && matched === 1) || (matched === 1 && rareTitleHit) || (partHit && matched >= 1);
    if (relevant) results.push({ chunk: c.chunk, score });
  }

  results.sort((a, b) => b.score - a.score);
  return results.slice(0, opts.limit ?? 4);
}
