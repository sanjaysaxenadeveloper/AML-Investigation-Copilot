import { DocumentChunk } from '../data/schema';
import { Bm25Hit } from './bm25';
import { DenseHit } from './embeddings';

export interface FusedCandidate {
  chunk: DocumentChunk;
  bm25_score: number;
  bm25_rank: number | null;
  dense_score: number;
  dense_rank: number | null;
  rrf_score: number;
}

/**
 * Reciprocal Rank Fusion (Cormack et al., 2009):
 *   RRF(d) = \sum_{r \in R} \frac{1}{k + rank_r(d)}
 */
export function reciprocalRankFusion(
  bm25Hits: Bm25Hit[],
  denseHits: DenseHit[],
  k = 60
): FusedCandidate[] {
  const byChunkId = new Map<string, FusedCandidate>();

  for (const b of bm25Hits) {
    byChunkId.set(b.chunk.chunk_id, {
      chunk: b.chunk,
      bm25_score: b.score,
      bm25_rank: b.rank,
      dense_score: 0,
      dense_rank: null,
      rrf_score: 1 / (k + b.rank),
    });
  }

  for (const d of denseHits) {
    const existing = byChunkId.get(d.chunk.chunk_id);
    const contrib = 1 / (k + d.rank);
    if (existing) {
      existing.dense_score = d.score;
      existing.dense_rank = d.rank;
      existing.rrf_score += contrib;
    } else {
      byChunkId.set(d.chunk.chunk_id, {
        chunk: d.chunk,
        bm25_score: 0,
        bm25_rank: null,
        dense_score: d.score,
        dense_rank: d.rank,
        rrf_score: contrib,
      });
    }
  }

  const fused = Array.from(byChunkId.values()).map((c) => ({
    ...c,
    rrf_score: Math.round(c.rrf_score * 100000) / 100000,
  }));

  fused.sort(
    (a, b) =>
      b.rrf_score - a.rrf_score || a.chunk.chunk_id.localeCompare(b.chunk.chunk_id)
  );

  return fused;
}
