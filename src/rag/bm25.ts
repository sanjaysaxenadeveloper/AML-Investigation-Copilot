import { DocumentChunk } from '../data/schema';

const STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'has', 'have',
  'in', 'into', 'is', 'it', 'its', 'of', 'on', 'or', 'that', 'the', 'their',
  'this', 'to', 'was', 'were', 'will', 'with', 'such', 'than', 'then', 'when',
  'where', 'which', 'who', 'may', 'can', 'also', 'each', 'more', 'most', 'other',
]);

export function tokenizeForSearch(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, ' ')
    .split(/\s+/)
    .map((t) => {
      // Light deterministic suffix stemming for AML vocabulary alignment
      if (t.length > 6 && t.endsWith('ing')) return t.slice(0, -3);
      if (t.length > 5 && t.endsWith('tions')) return t.slice(0, -1);
      if (t.length > 5 && t.endsWith('ies')) return `${t.slice(0, -3)}y`;
      if (t.length > 4 && t.endsWith('s') && !t.endsWith('ss')) return t.slice(0, -1);
      return t;
    })
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

export interface Bm25Hit {
  chunk: DocumentChunk;
  score: number;
  rank: number;
}

export class Bm25Index {
  private readonly chunks: DocumentChunk[];
  private readonly docTermFreqs: Map<string, number>[] = [];
  private readonly docLengths: number[] = [];
  private readonly idf = new Map<string, number>();
  private readonly avgDocLen: number;
  private readonly k1: number;
  private readonly b: number;

  constructor(chunks: DocumentChunk[], k1 = 1.5, b = 0.75) {
    this.chunks = chunks;
    this.k1 = k1;
    this.b = b;

    const df = new Map<string, number>();
    let totalLen = 0;

    for (const chunk of chunks) {
      const fullText = `${chunk.doc_title} ${chunk.section_heading} ${chunk.text}`;
      const tokens = tokenizeForSearch(fullText);
      this.docLengths.push(tokens.length);
      totalLen += tokens.length;

      const tf = new Map<string, number>();
      for (const tok of tokens) {
        tf.set(tok, (tf.get(tok) ?? 0) + 1);
      }
      this.docTermFreqs.push(tf);

      for (const term of tf.keys()) {
        df.set(term, (df.get(term) ?? 0) + 1);
      }
    }

    this.avgDocLen = chunks.length > 0 ? totalLen / chunks.length : 1;
    const N = chunks.length;

    for (const [term, freq] of df.entries()) {
      // Standard Robertson-Sparck Jones smoothed BM25 IDF
      const score = Math.log(1 + (N - freq + 0.5) / (freq + 0.5));
      this.idf.set(term, score);
    }
  }

  search(query: string, topK = 20): Bm25Hit[] {
    const qTerms = tokenizeForSearch(query);
    if (qTerms.length === 0 || this.chunks.length === 0) return [];

    const scored: Array<{ idx: number; score: number }> = [];

    for (let i = 0; i < this.chunks.length; i++) {
      const tf = this.docTermFreqs[i];
      const dl = this.docLengths[i];
      let score = 0;

      for (const qt of qTerms) {
        const f = tf.get(qt) ?? 0;
        if (f === 0) continue;
        const termIdf = this.idf.get(qt) ?? 0;
        const numer = f * (this.k1 + 1);
        const denom = f + this.k1 * (1 - this.b + this.b * (dl / this.avgDocLen));
        score += termIdf * (numer / denom);
      }

      if (score > 0) {
        scored.push({ idx: i, score });
      }
    }

    scored.sort(
      (a, b) =>
        b.score - a.score ||
        this.chunks[a.idx].chunk_id.localeCompare(this.chunks[b.idx].chunk_id)
    );

    return scored.slice(0, topK).map((s, rankIdx) => ({
      chunk: this.chunks[s.idx],
      score: Math.round(s.score * 10000) / 10000,
      rank: rankIdx + 1,
    }));
  }
}
