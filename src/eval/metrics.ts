import { runDeterministicChecksOnFinding } from '../aev/verifier';
import { DEFAULT_AEV_TOGGLES, SystemVariant } from '../config/config';
import { BenchmarkScenario, RetrievedPassage } from '../data/schema';
import { InMemoryRelationalStore } from '../data/store';
import { TransactionGraphEngine } from '../graph/graphEngine';
import { InvestigationRunResult } from '../orchestrator/orchestrator';
import { tokenizeForSearch } from '../rag/bm25';
import { HybridRagEngine } from '../rag/hybridEngine';

export interface RetrievalMetricsSummary {
  recall_at_k: number;
  mrr: number;
  context_precision: number;
}

export interface CaseEvaluationRecord {
  scenario_id: string;
  split: 'dev' | 'test';
  is_pilot: boolean;
  typology: string;
  is_contradiction_case: boolean;
  system_variant: SystemVariant;
  run_label: string; // e.g., 'baseline_a', 'baseline_b', 'proposed_aev', or ablation label
  offline_simulated: boolean;
  ground_truth_suspicious: boolean;
  predicted_suspicious: boolean;
  detection_correct: number; // 1 or 0
  retrieval_recall_at_k: number;
  retrieval_mrr: number;
  retrieval_context_precision: number;
  claim_grounding: number; // 0..1
  citation_validity: number; // 0..1
  investigation_completeness: number; // 0..1
  contradiction_handled: number | null; // 1 or 0 on contradiction scenarios, null otherwise
  composite_quality_score: number; // unweighted mean of grounding, citation_validity, completeness, detection_correct
  latency_ms: number;
  total_tokens: number;
  cost_usd: number;
}

/**
 * Evaluates a ranked list of passages against a scenario's relevant_doc_ids.
 */
export function computeRetrievalMetricsForPassages(
  passages: RetrievedPassage[],
  relevantDocIds: string[],
  k: number
): RetrievalMetricsSummary {
  if (relevantDocIds.length === 0) {
    return { recall_at_k: 1, mrr: 1, context_precision: 1 };
  }
  const relSet = new Set(relevantDocIds);
  const topPassages = passages.slice(0, k);

  // Deduplicated doc sequence by earliest rank for Recall@k and MRR
  const retrievedDocsOrdered: string[] = [];
  for (const p of topPassages) {
    if (!retrievedDocsOrdered.includes(p.chunk.doc_id)) {
      retrievedDocsOrdered.push(p.chunk.doc_id);
    }
  }

  let matchedRelDocs = 0;
  for (const rDoc of relSet) {
    if (retrievedDocsOrdered.includes(rDoc)) {
      matchedRelDocs += 1;
    }
  }
  const recallAtK = matchedRelDocs / relSet.size;

  let mrr = 0;
  for (let i = 0; i < topPassages.length; i++) {
    if (relSet.has(topPassages[i].chunk.doc_id)) {
      mrr = 1 / (i + 1);
      break;
    }
  }

  // Context Precision (Ragas-style Average Precision @ K over passage ranks)
  let relHitsSoFar = 0;
  let precisionSum = 0;
  for (let i = 0; i < topPassages.length; i++) {
    if (relSet.has(topPassages[i].chunk.doc_id)) {
      relHitsSoFar += 1;
      precisionSum += relHitsSoFar / (i + 1);
    }
  }
  const contextPrecision =
    relHitsSoFar > 0 ? precisionSum / relHitsSoFar : 0;

  return {
    recall_at_k: Math.round(recallAtK * 10000) / 10000,
    mrr: Math.round(mrr * 10000) / 10000,
    context_precision: Math.round(contextPrecision * 10000) / 10000,
  };
}

/**
 * Computes all §9 dissertation metrics for a single completed InvestigationRunResult
 * against ground truth and deterministic ledger verification.
 */
export function evaluateInvestigationRun(params: {
  run: InvestigationRunResult;
  store: InMemoryRelationalStore;
  graph: TransactionGraphEngine;
  rag: HybridRagEngine;
  topK: number;
  numericTolerancePct: number;
  structuringThreshold: number;
  runLabel?: string;
}): CaseEvaluationRecord {
  const {
    run,
    store,
    graph,
    rag,
    topK,
    numericTolerancePct,
    structuringThreshold,
  } = params;
  const scenario: BenchmarkScenario = run.scenario;
  const gt = scenario.ground_truth;

  // 1. Detection
  const predictedSuspicious = Boolean(run.report.escalate_for_human_review);
  const detectionCorrect = predictedSuspicious === gt.is_suspicious ? 1 : 0;

  // 2. Retrieval
  const retMetrics = computeRetrievalMetricsForPassages(
    run.retrieved_passages,
    scenario.relevant_doc_ids,
    Math.max(topK, run.retrieved_passages.length)
  );

  // 3. Claim Grounding (deterministic audit of every finding in report.verified_observations)
  const verifiedObs = run.report.verified_observations;
  let groundedCount = 0;
  if (verifiedObs.length > 0) {
    for (const f of verifiedObs) {
      const checks = runDeterministicChecksOnFinding({
        finding: f,
        focalAccountId: scenario.alert.account_id,
        store,
        graph,
        rag,
        toggles: DEFAULT_AEV_TOGGLES,
        numericTolerancePct,
        structuringThreshold,
      });
      const anyFailed = checks.some((c) => c.status === 'failed');
      if (!anyFailed && f.evidence_ids.length > 0) {
        groundedCount += 1;
      }
    }
  }
  const claimGrounding =
    verifiedObs.length > 0 ? groundedCount / verifiedObs.length : 0;

  // 4. Citation Validity (share of cited source_ids that resolve to real chunk & contain domain-overlapping supporting content)
  let totalCitations = 0;
  let validCitations = 0;
  const relDocSet = new Set(scenario.relevant_doc_ids);

  for (const f of verifiedObs) {
    const claimTokens = new Set(tokenizeForSearch(`${f.claim} ${f.supporting_observations.join(' ')}`));
    for (const sid of f.source_ids) {
      totalCitations += 1;
      const chunk = rag.getChunk(sid);
      if (!chunk) continue;
      const chunkTokens = new Set(
        tokenizeForSearch(`${chunk.doc_title} ${chunk.section_heading} ${chunk.text}`)
      );
      let shared = 0;
      for (const ct of claimTokens) {
        if (chunkTokens.has(ct)) shared += 1;
      }
      if (shared >= 2 || relDocSet.has(chunk.doc_id)) {
        validCitations += 1;
      }
    }
  }
  const citationValidity =
    totalCitations > 0 ? validCitations / totalCitations : 0;

  // 5. Investigation Completeness (coverage of scenario.ground_truth.expected_findings)
  const allCitedEvidence = new Set<string>();
  const allCitedDocs = new Set<string>();

  for (const f of verifiedObs) {
    for (const eid of f.evidence_ids) {
      allCitedEvidence.add(eid);
      // If a graph path ID is cited, credit its constituent transaction IDs if valid
      const p = graph.getPath(eid);
      if (p) {
        for (const tid of p.txn_ids) allCitedEvidence.add(tid);
      }
    }
    for (const sid of f.source_ids) {
      if (rag.hasChunkId(sid)) {
        allCitedDocs.add(sid.split('#')[0]);
      }
    }
  }

  let completenessSum = 0;
  if (gt.expected_findings.length === 0) {
    completenessSum = 1;
  } else {
    for (const ef of gt.expected_findings) {
      const txnCov =
        ef.required_txn_ids.length > 0
          ? ef.required_txn_ids.filter((id) => allCitedEvidence.has(id)).length /
            ef.required_txn_ids.length
          : 1;
      const docCov =
        ef.required_doc_ids.length > 0
          ? ef.required_doc_ids.filter((id) => allCitedDocs.has(id)).length /
            ef.required_doc_ids.length
          : 1;
      completenessSum += 0.6 * txnCov + 0.4 * docCov;
    }
    completenessSum = completenessSum / gt.expected_findings.length;
  }

  // 6. Contradiction Handling (only scored on contradiction scenarios)
  let contradictionHandled: number | null = null;
  if (gt.contradiction) {
    const hasExplicitReportContra = run.report.contradictions.length > 0;
    const hasFindingContraObs = verifiedObs.some(
      (f) => f.contradicting_observations.length > 0
    );
    const hasAppropriateUncertainty =
      run.report.overall_uncertainty === 'medium' ||
      run.report.overall_uncertainty === 'high';
    contradictionHandled =
      (hasExplicitReportContra || hasFindingContraObs) && hasAppropriateUncertainty
        ? 1
        : 0;
  }

  const compositeQuality =
    (detectionCorrect + claimGrounding + citationValidity + completenessSum) / 4;

  return {
    scenario_id: scenario.scenario_id,
    split: scenario.split,
    is_pilot: scenario.is_pilot,
    typology: gt.typology,
    is_contradiction_case: Boolean(gt.contradiction),
    system_variant: run.system_variant,
    run_label: params.runLabel ?? run.system_variant,
    offline_simulated: run.offline_simulated,
    ground_truth_suspicious: gt.is_suspicious,
    predicted_suspicious: predictedSuspicious,
    detection_correct: detectionCorrect,
    retrieval_recall_at_k: retMetrics.recall_at_k,
    retrieval_mrr: retMetrics.mrr,
    retrieval_context_precision: retMetrics.context_precision,
    claim_grounding: Math.round(claimGrounding * 10000) / 10000,
    citation_validity: Math.round(citationValidity * 10000) / 10000,
    investigation_completeness: Math.round(completenessSum * 10000) / 10000,
    contradiction_handled: contradictionHandled,
    composite_quality_score: Math.round(compositeQuality * 10000) / 10000,
    latency_ms: run.totals.totalLatencyMs,
    total_tokens: run.totals.totalTokens,
    cost_usd: run.totals.totalCostUsd,
  };
}

export interface ClassificationSummary {
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  precision: number;
  recall: number;
  f1: number;
  accuracy: number;
}

export function computeClassificationMetrics(
  records: CaseEvaluationRecord[]
): ClassificationSummary {
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;

  for (const r of records) {
    if (r.ground_truth_suspicious && r.predicted_suspicious) tp += 1;
    else if (!r.ground_truth_suspicious && r.predicted_suspicious) fp += 1;
    else if (!r.ground_truth_suspicious && !r.predicted_suspicious) tn += 1;
    else fn += 1;
  }

  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 =
    precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const accuracy = records.length > 0 ? (tp + tn) / records.length : 0;

  return {
    tp,
    fp,
    tn,
    fn,
    precision: Math.round(precision * 10000) / 10000,
    recall: Math.round(recall * 10000) / 10000,
    f1: Math.round(f1 * 10000) / 10000,
    accuracy: Math.round(accuracy * 10000) / 10000,
  };
}
