import { RetrievedPassage } from '../data/schema';
import { tokenizeForSearch } from './bm25';
import { FusedCandidate } from './fusion';

function buildBigrams(tokens: string[]): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i < tokens.length - 1; i++) {
    out.add(`${tokens[i]}_${tokens[i + 1]}`);
  }
  return out;
}

/**
 * Cross-signal lexical + bigram + title/heading boost reranker over RRF candidates.
 * Combines normalized RRF prior with exact query-term coverage, phrase bigram overlap,
 * and typology title/heading alignment.
 */
export function rerankCandidates(
  query: string,
  candidates: FusedCandidate[],
  topK: number
): RetrievedPassage[] {
  if (candidates.length === 0) return [];
  const qTokens = tokenizeForSearch(query);
  const qUnique = Array.from(new Set(qTokens));
  const qBigrams = buildBigrams(qTokens);

  const maxRrf = Math.max(...candidates.map((c) => c.rrf_score), 1e-6);

  const scored = candidates.map((cand) => {
    const titleTokens = new Set(
      tokenizeForSearch(`${cand.chunk.doc_title} ${cand.chunk.section_heading}`)
    );
    const bodyTokensArr = tokenizeForSearch(cand.chunk.text);
    const bodyTokens = new Set(bodyTokensArr);
    const bodyBigrams = buildBigrams(bodyTokensArr);

    let termCoverage = 0;
    let titleOverlap = 0;
    if (qUnique.length > 0) {
      let covered = 0;
      let inTitle = 0;
      for (const qt of qUnique) {
        if (bodyTokens.has(qt) || titleTokens.has(qt)) covered += 1;
        if (titleTokens.has(qt)) inTitle += 1;
      }
      termCoverage = covered / qUnique.length;
      titleOverlap = inTitle / qUnique.length;
    }

    let bigramOverlap = 0;
    if (qBigrams.size > 0) {
      let bgMatch = 0;
      for (const bg of qBigrams) {
        if (bodyBigrams.has(bg)) bgMatch += 1;
      }
      bigramOverlap = bgMatch / qBigrams.size;
    }

    // Source priority boost: typology guides & checklists slightly favored over raw case anecdotes on ties
    const sourcePrior =
      cand.chunk.source_type === 'typology_guide' ||
      cand.chunk.source_type === 'red_flag_checklist'
        ? 0.04
        : 0.0;

    const normRrf = cand.rrf_score / maxRrf;
    const rerankScore =
      0.45 * normRrf +
      0.28 * termCoverage +
      0.17 * titleOverlap +
      0.06 * bigramOverlap +
      sourcePrior;

    return {
      cand,
      rerankScore: Math.round(rerankScore * 10000) / 10000,
    };
  });

  scored.sort(
    (a, b) =>
      b.rerankScore - a.rerankScore ||
      a.cand.chunk.chunk_id.localeCompare(b.cand.chunk.chunk_id)
  );

  return scored.slice(0, topK).map((item, idx) => ({
    chunk: item.cand.chunk,
    final_score: item.rerankScore,
    bm25_score: item.cand.bm25_score,
    bm25_rank: item.cand.bm25_rank,
    dense_score: item.cand.dense_score,
    dense_rank: item.cand.dense_rank,
    rrf_score: item.cand.rrf_score,
    rerank_score: item.rerankScore,
    rerank_rank: idx + 1,
  }));
}
