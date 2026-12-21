import { DocumentChunk, KnowledgeDocument, RetrievedPassage } from '../data/schema';
import { AuditLogger } from '../lib/auditLog';
import { Bm25Index } from './bm25';
import { chunkKnowledgeDocuments } from './chunker';
import { DenseVectorIndex } from './embeddings';
import { FusedCandidate, reciprocalRankFusion } from './fusion';
import { rerankCandidates } from './rerank';

export type RetrievalMode = 'bm25' | 'dense' | 'hybrid_rrf' | 'hybrid_rerank';

export class HybridRagEngine {
  private chunks: DocumentChunk[] = [];
  private chunkById = new Map<string, DocumentChunk>();
  private bm25Index: Bm25Index;
  private denseIndex: DenseVectorIndex;
  private embeddingModel: string;

  constructor(documents: KnowledgeDocument[], embeddingModel: string) {
    this.embeddingModel = embeddingModel;
    this.chunks = chunkKnowledgeDocuments(documents);
    for (const c of this.chunks) {
      this.chunkById.set(c.chunk_id, c);
    }
    this.bm25Index = new Bm25Index(this.chunks);
    this.denseIndex = new DenseVectorIndex(this.chunks, embeddingModel);
  }

  rebuild(documents: KnowledgeDocument[], embeddingModel?: string): void {
    if (embeddingModel) this.embeddingModel = embeddingModel;
    this.chunks = chunkKnowledgeDocuments(documents);
    this.chunkById.clear();
    for (const c of this.chunks) {
      this.chunkById.set(c.chunk_id, c);
    }
    this.bm25Index = new Bm25Index(this.chunks);
    this.denseIndex = new DenseVectorIndex(this.chunks, this.embeddingModel);
  }

  getChunks(): DocumentChunk[] {
    return this.chunks;
  }

  getChunk(chunkId: string): DocumentChunk | undefined {
    return this.chunkById.get(chunkId);
  }

  hasChunkId(chunkId: string): boolean {
    return this.chunkById.has(chunkId);
  }

  isDenseIndexed(): boolean {
    return this.denseIndex.isIndexed();
  }

  async ensureDenseIndexed(audit?: AuditLogger): Promise<void> {
    await this.denseIndex.ensureIndexed(audit);
  }

  async searchKnowledge(
    query: string,
    options?: {
      mode?: RetrievalMode;
      topK?: number;
      offlineMode?: boolean;
      audit?: AuditLogger;
    }
  ): Promise<RetrievedPassage[]> {
    const topK = options?.topK ?? 6;
    const candidateDepth = Math.max(24, topK * 4);
    const offline = options?.offlineMode ?? false;

    // In Offline Mode, dense embedding API is bypassed cleanly per §2 ("BM25 only")
    let effectiveMode: RetrievalMode = options?.mode ?? 'hybrid_rerank';
    if (offline && effectiveMode === 'dense') {
      effectiveMode = 'bm25';
    }

    const bm25Hits =
      effectiveMode === 'dense' ? [] : this.bm25Index.search(query, candidateDepth);

    const denseHits =
      !offline && effectiveMode !== 'bm25'
        ? await this.denseIndex.search(query, candidateDepth, options?.audit)
        : [];

    if (effectiveMode === 'bm25') {
      return bm25Hits.slice(0, topK).map((h, i) => ({
        chunk: h.chunk,
        final_score: h.score,
        bm25_score: h.score,
        bm25_rank: h.rank,
        dense_score: 0,
        dense_rank: null,
        rrf_score: Math.round((1 / (60 + h.rank)) * 100000) / 100000,
        rerank_score: h.score,
        rerank_rank: i + 1,
      }));
    }

    if (effectiveMode === 'dense') {
      return denseHits.slice(0, topK).map((h, i) => ({
        chunk: h.chunk,
        final_score: h.score,
        bm25_score: 0,
        bm25_rank: null,
        dense_score: h.score,
        dense_rank: h.rank,
        rrf_score: Math.round((1 / (60 + h.rank)) * 100000) / 100000,
        rerank_score: h.score,
        rerank_rank: i + 1,
      }));
    }

    const fused: FusedCandidate[] = reciprocalRankFusion(bm25Hits, denseHits, 60);

    if (effectiveMode === 'hybrid_rrf') {
      return fused.slice(0, topK).map((f, i) => ({
        chunk: f.chunk,
        final_score: f.rrf_score,
        bm25_score: f.bm25_score,
        bm25_rank: f.bm25_rank,
        dense_score: f.dense_score,
        dense_rank: f.dense_rank,
        rrf_score: f.rrf_score,
        rerank_score: f.rrf_score,
        rerank_rank: i + 1,
      }));
    }

    // Default: hybrid_rerank (BM25 + Dense -> RRF -> Rerank)
    return rerankCandidates(query, fused, topK);
  }
}
