import { DocumentChunk } from '../data/schema';
import { AuditLogger } from '../lib/auditLog';
import { embedTextsCached } from '../lib/llmClient';

export interface DenseHit {
  chunk: DocumentChunk;
  score: number;
  rank: number;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export class DenseVectorIndex {
  private readonly chunks: DocumentChunk[];
  private readonly embeddingModel: string;
  private vectors: number[][] = [];
  private indexed = false;

  constructor(chunks: DocumentChunk[], embeddingModel: string) {
    this.chunks = chunks;
    this.embeddingModel = embeddingModel;
  }

  isIndexed(): boolean {
    return this.indexed && this.vectors.length === this.chunks.length;
  }

  async ensureIndexed(audit?: AuditLogger): Promise<void> {
    if (this.isIndexed()) return;
    const texts = this.chunks.map((c) => `${c.doc_title} | ${c.section_heading}\n${c.text}`);
    this.vectors = await embedTextsCached({
      model: this.embeddingModel,
      texts,
      audit,
    });
    this.indexed = true;
  }

  async search(query: string, topK = 20, audit?: AuditLogger): Promise<DenseHit[]> {
    await this.ensureIndexed(audit);
    const [queryVec] = await embedTextsCached({
      model: this.embeddingModel,
      texts: [query],
      audit,
    });

    if (!queryVec || queryVec.length === 0) return [];

    const scored: Array<{ idx: number; score: number }> = [];
    for (let i = 0; i < this.chunks.length; i++) {
      const sim = cosineSimilarity(queryVec, this.vectors[i] ?? []);
      scored.push({ idx: i, score: sim });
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
