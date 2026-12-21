import { SYSTEM_LABELS, SystemVariant } from '../config/config';
import { SeededPRNG } from '../lib/prng';
import {
  CaseEvaluationRecord,
  ClassificationSummary,
  computeClassificationMetrics,
} from './metrics';

export interface MeanWithCI {
  mean: number;
  ciLow: number;
  ciHigh: number;
  n: number;
}

export interface SystemAggregateSummary {
  runLabel: string;
  displayName: string;
  systemVariant: SystemVariant;
  caseCount: number;
  anyOfflineSimulated: boolean;
  detection: ClassificationSummary;
  detectionF1Bootstrap: MeanWithCI;
  recallAtK: MeanWithCI;
  mrr: MeanWithCI;
  contextPrecision: MeanWithCI;
  claimGrounding: MeanWithCI;
  citationValidity: MeanWithCI;
  completeness: MeanWithCI;
  contradictionRate: MeanWithCI;
  compositeQuality: MeanWithCI;
  latencyMs: MeanWithCI;
  tokens: MeanWithCI;
  costUsd: MeanWithCI;
}

export interface PairedComparisonResult {
  metricName: string;
  baselineLabel: string;
  proposedLabel: string;
  pairedCount: number;
  meanBaseline: number;
  meanProposed: number;
  meanDelta: number;
  deltaCiLow: number;
  deltaCiHigh: number;
  pValue: number;
  significantAt05: boolean;
}

/**
 * Deterministic 95% Percentile Bootstrap Confidence Interval (B = 1000 resamples).
 */
export function bootstrapMeanCI(values: number[], resamples = 1000, seed = 4242): MeanWithCI {
  const n = values.length;
  if (n === 0) {
    return { mean: 0, ciLow: 0, ciHigh: 0, n: 0 };
  }
  const mean = values.reduce((a, b) => a + b, 0) / n;
  if (n === 1) {
    const rounded = Math.round(mean * 10000) / 10000;
    return { mean: rounded, ciLow: rounded, ciHigh: rounded, n: 1 };
  }

  const rng = new SeededPRNG(seed);
  const bootMeans: number[] = new Array(resamples);

  for (let b = 0; b < resamples; b++) {
    let sum = 0;
    for (let i = 0; i < n; i++) {
      sum += values[rng.int(0, n - 1)];
    }
    bootMeans[b] = sum / n;
  }

  bootMeans.sort((a, b) => a - b);
  const lowIdx = Math.max(0, Math.floor(0.025 * resamples));
  const highIdx = Math.min(resamples - 1, Math.floor(0.975 * resamples));

  return {
    mean: Math.round(mean * 10000) / 10000,
    ciLow: Math.round(bootMeans[lowIdx] * 10000) / 10000,
    ciHigh: Math.round(bootMeans[highIdx] * 10000) / 10000,
    n,
  };
}

function bootstrapF1CI(records: CaseEvaluationRecord[], resamples = 800, seed = 5151): MeanWithCI {
  const n = records.length;
  if (n === 0) return { mean: 0, ciLow: 0, ciHigh: 0, n: 0 };
  const baseF1 = computeClassificationMetrics(records).f1;
  if (n === 1) return { mean: baseF1, ciLow: baseF1, ciHigh: baseF1, n: 1 };

  const rng = new SeededPRNG(seed);
  const f1s: number[] = new Array(resamples);
  for (let b = 0; b < resamples; b++) {
    const sample: CaseEvaluationRecord[] = new Array(n);
    for (let i = 0; i < n; i++) {
      sample[i] = records[rng.int(0, n - 1)];
    }
    f1s[b] = computeClassificationMetrics(sample).f1;
  }
  f1s.sort((a, b) => a - b);
  return {
    mean: baseF1,
    ciLow: Math.round(f1s[Math.floor(0.025 * resamples)] * 10000) / 10000,
    ciHigh: Math.round(f1s[Math.floor(0.975 * resamples)] * 10000) / 10000,
    n,
  };
}

export function aggregateSystemMetrics(
  runLabel: string,
  records: CaseEvaluationRecord[],
  displayName?: string
): SystemAggregateSummary {
  const systemVariant: SystemVariant = records[0]?.system_variant ?? 'proposed_aev';
  const resolvedName =
    displayName ??
    (SYSTEM_LABELS[runLabel as SystemVariant]?.short || runLabel);

  const contraRecords = records
    .map((r) => r.contradiction_handled)
    .filter((v): v is number => v !== null);

  return {
    runLabel,
    displayName: resolvedName,
    systemVariant,
    caseCount: records.length,
    anyOfflineSimulated: records.some((r) => r.offline_simulated),
    detection: computeClassificationMetrics(records),
    detectionF1Bootstrap: bootstrapF1CI(records),
    recallAtK: bootstrapMeanCI(records.map((r) => r.retrieval_recall_at_k)),
    mrr: bootstrapMeanCI(records.map((r) => r.retrieval_mrr)),
    contextPrecision: bootstrapMeanCI(records.map((r) => r.retrieval_context_precision)),
    claimGrounding: bootstrapMeanCI(records.map((r) => r.claim_grounding)),
    citationValidity: bootstrapMeanCI(records.map((r) => r.citation_validity)),
    completeness: bootstrapMeanCI(records.map((r) => r.investigation_completeness)),
    contradictionRate: bootstrapMeanCI(contraRecords),
    compositeQuality: bootstrapMeanCI(records.map((r) => r.composite_quality_score)),
    latencyMs: bootstrapMeanCI(records.map((r) => r.latency_ms)),
    tokens: bootstrapMeanCI(records.map((r) => r.total_tokens)),
    costUsd: bootstrapMeanCI(records.map((r) => r.cost_usd)),
  };
}

/**
 * Two-sided Paired Sign-Flip Permutation Test (2,000 permutations) + Bootstrap CI over paired deltas.
 * Non-parametric and exact on bounded [0,1] per-case metrics without normality assumptions.
 */
export function runPairedSignificanceTest(params: {
  metricName: string;
  baselineLabel: string;
  proposedLabel: string;
  baselineRecords: CaseEvaluationRecord[];
  proposedRecords: CaseEvaluationRecord[];
  extractor: (r: CaseEvaluationRecord) => number | null;
}): PairedComparisonResult {
  const {
    metricName,
    baselineLabel,
    proposedLabel,
    baselineRecords,
    proposedRecords,
    extractor,
  } = params;

  const baseByScenario = new Map(baselineRecords.map((r) => [r.scenario_id, r]));
  const deltas: number[] = [];
  let sumBase = 0;
  let sumProp = 0;

  for (const propRec of proposedRecords) {
    const baseRec = baseByScenario.get(propRec.scenario_id);
    if (!baseRec) continue;
    const bVal = extractor(baseRec);
    const pVal = extractor(propRec);
    if (bVal === null || pVal === null) continue;
    sumBase += bVal;
    sumProp += pVal;
    deltas.push(pVal - bVal);
  }

  const n = deltas.length;
  if (n === 0) {
    return {
      metricName,
      baselineLabel,
      proposedLabel,
      pairedCount: 0,
      meanBaseline: 0,
      meanProposed: 0,
      meanDelta: 0,
      deltaCiLow: 0,
      deltaCiHigh: 0,
      pValue: 1,
      significantAt05: false,
    };
  }

  const deltaCI = bootstrapMeanCI(deltas, 1000, 7777);
  const obsAbsMean = Math.abs(deltaCI.mean);

  if (obsAbsMean === 0) {
    return {
      metricName,
      baselineLabel,
      proposedLabel,
      pairedCount: n,
      meanBaseline: Math.round((sumBase / n) * 10000) / 10000,
      meanProposed: Math.round((sumProp / n) * 10000) / 10000,
      meanDelta: 0,
      deltaCiLow: 0,
      deltaCiHigh: 0,
      pValue: 1,
      significantAt05: false,
    };
  }

  const permutations = 2000;
  const rng = new SeededPRNG(9001);
  let extremeCount = 0;

  for (let p = 0; p < permutations; p++) {
    let permSum = 0;
    for (let i = 0; i < n; i++) {
      const sign = rng.chance(0.5) ? 1 : -1;
      permSum += deltas[i] * sign;
    }
    const permMean = Math.abs(permSum / n);
    if (permMean >= obsAbsMean - 1e-12) {
      extremeCount += 1;
    }
  }

  const pValue = Math.round(((extremeCount + 1) / (permutations + 1)) * 10000) / 10000;

  return {
    metricName,
    baselineLabel,
    proposedLabel,
    pairedCount: n,
    meanBaseline: Math.round((sumBase / n) * 10000) / 10000,
    meanProposed: Math.round((sumProp / n) * 10000) / 10000,
    meanDelta: deltaCI.mean,
    deltaCiLow: deltaCI.ciLow,
    deltaCiHigh: deltaCI.ciHigh,
    pValue,
    significantAt05: pValue < 0.05,
  };
}

/**
 * Generates an objective, publication-style narrative summary of experimental outcomes,
 * explicitly highlighting both quality gains AND latency/cost trade-offs or losses.
 */
export function generateObjectiveFindingsSummary(
  summaries: SystemAggregateSummary[],
  pairedTests: PairedComparisonResult[]
): string {
  if (summaries.length === 0) {
    return 'No experimental runs recorded yet. Run an experiment on the Experiments page to compute empirical comparisons.';
  }

  const byLabel = new Map(summaries.map((s) => [s.runLabel, s]));
  const a = byLabel.get('baseline_a');
  const b = byLabel.get('baseline_b');
  const prop = byLabel.get('proposed_aev');

  const lines: string[] = [];
  const anyOffline = summaries.some((s) => s.anyOfflineSimulated);
  if (anyOffline) {
    lines.push(
      'NOTE: One or more evaluated runs used Demo (Offline) Simulation Mode. Re-run with Live Gemini API enabled for dissertation tables.'
    );
  }

  const bestCompleteness = [...summaries].sort(
    (x, y) => y.completeness.mean - x.completeness.mean
  )[0];
  const bestGrounding = [...summaries].sort(
    (x, y) => y.claimGrounding.mean - x.claimGrounding.mean
  )[0];
  const bestF1 = [...summaries].sort(
    (x, y) => y.detection.f1 - x.detection.f1
  )[0];
  const fastest = [...summaries].sort(
    (x, y) => x.latencyMs.mean - y.latencyMs.mean
  )[0];

  lines.push(
    `Across ${summaries[0].caseCount} evaluated cases, ${bestCompleteness.displayName} achieved the highest Investigation Completeness (${(bestCompleteness.completeness.mean * 100).toFixed(1)}%, 95% CI [${(bestCompleteness.completeness.ciLow * 100).toFixed(1)}%, ${(bestCompleteness.completeness.ciHigh * 100).toFixed(1)}%]), while ${bestGrounding.displayName} led on Claim Grounding (${(bestGrounding.claimGrounding.mean * 100).toFixed(1)}%) and ${bestF1.displayName} achieved the highest Detection F1 (${(bestF1.detection.f1 * 100).toFixed(1)}%).`
  );

  if (prop && a) {
    const compTest = pairedTests.find(
      (t) => t.baselineLabel === 'baseline_a' && t.metricName === 'Investigation Completeness'
    );
    const sigStr = compTest
      ? ` (paired Δ = ${(compTest.meanDelta * 100).toFixed(1)} pp, p = ${compTest.pValue.toFixed(4)})`
      : '';
    lines.push(
      `Compared against Single-Agent RAG (Baseline A), Proposed (Multi-Agent + AEV) changed completeness from ${(a.completeness.mean * 100).toFixed(1)}% to ${(prop.completeness.mean * 100).toFixed(1)}%${sigStr} and citation validity from ${(a.citationValidity.mean * 100).toFixed(1)}% to ${(prop.citationValidity.mean * 100).toFixed(1)}%.`
    );
  }

  if (prop && b) {
    const contraDelta =
      (prop.contradictionRate.mean - b.contradictionRate.mean) * 100;
    lines.push(
      `Isolating the AEV contribution (Proposed vs. Multi-Agent Baseline B): adding the verification loop shifted Claim Grounding from ${(b.claimGrounding.mean * 100).toFixed(1)}% to ${(prop.claimGrounding.mean * 100).toFixed(1)}%, Citation Validity from ${(b.citationValidity.mean * 100).toFixed(1)}% to ${(prop.citationValidity.mean * 100).toFixed(1)}%, and Contradiction Handling by ${contraDelta >= 0 ? '+' : ''}${contraDelta.toFixed(1)} percentage points.`
    );
  }

  // Honest Efficiency & Cost Trade-off Disclosure
  if (prop && fastest && fastest.runLabel !== prop.runLabel) {
    const latRatio =
      fastest.latencyMs.mean > 0
        ? (prop.latencyMs.mean / fastest.latencyMs.mean).toFixed(2)
        : '1.00';
    lines.push(
      `Latency & Cost Trade-off: ${fastest.displayName} was the fastest/cheapest configuration (${fastest.latencyMs.mean.toFixed(0)} ms, $${fastest.costUsd.mean.toFixed(5)}/case). Proposed (Multi-Agent + AEV) incurred ${latRatio}x higher mean latency (${prop.latencyMs.mean.toFixed(0)} ms) and $${prop.costUsd.mean.toFixed(5)}/case (${prop.tokens.mean.toFixed(0)} tokens/case) due to multi-specialist calls and targeted AEV re-retrieval.`
    );
  }

  return lines.join(' ');
}
