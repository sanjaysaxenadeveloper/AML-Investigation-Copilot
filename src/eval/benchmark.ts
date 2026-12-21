import {
  AevAblationToggles,
  AppConfig,
  DEFAULT_AEV_TOGGLES,
  SystemVariant,
} from '../config/config';
import { BenchmarkScenario } from '../data/schema';
import { InMemoryRelationalStore } from '../data/store';
import { TransactionGraphEngine } from '../graph/graphEngine';
import {
  executeInvestigationStateMachine,
  InvestigationRunResult,
} from '../orchestrator/orchestrator';
import { HybridRagEngine, RetrievalMode } from '../rag/hybridEngine';
import {
  CaseEvaluationRecord,
  computeRetrievalMetricsForPassages,
  evaluateInvestigationRun,
  RetrievalMetricsSummary,
} from './metrics';

export type ScenarioSubsetKey = 'pilot' | 'dev' | 'test' | 'all';

export interface ExperimentRunSpec {
  runLabel: string;
  displayName: string;
  systemVariant: SystemVariant;
  aevOverrides?: Partial<AevAblationToggles>;
}

export const STANDARD_SYSTEM_SPECS: ExperimentRunSpec[] = [
  {
    runLabel: 'baseline_a',
    displayName: 'Baseline A — Single-Agent RAG',
    systemVariant: 'baseline_a',
  },
  {
    runLabel: 'baseline_b',
    displayName: 'Baseline B — Multi-Agent (No AEV)',
    systemVariant: 'baseline_b',
  },
  {
    runLabel: 'proposed_aev',
    displayName: 'Proposed — Multi-Agent + AEV',
    systemVariant: 'proposed_aev',
  },
];

export const ABLATION_SPECS: ExperimentRunSpec[] = [
  {
    runLabel: 'ablation_no_existence',
    displayName: 'Proposed w/o Existence Check',
    systemVariant: 'proposed_aev',
    aevOverrides: { existenceCheck: false },
  },
  {
    runLabel: 'ablation_no_numeric',
    displayName: 'Proposed w/o Numeric Check',
    systemVariant: 'proposed_aev',
    aevOverrides: { numericCheck: false },
  },
  {
    runLabel: 'ablation_no_support',
    displayName: 'Proposed w/o Support Check',
    systemVariant: 'proposed_aev',
    aevOverrides: { supportCheck: false },
  },
  {
    runLabel: 'ablation_no_contradiction',
    displayName: 'Proposed w/o Contradiction Check',
    systemVariant: 'proposed_aev',
    aevOverrides: { contradictionCheck: false },
  },
  {
    runLabel: 'ablation_no_gap',
    displayName: 'Proposed w/o Gap Check',
    systemVariant: 'proposed_aev',
    aevOverrides: { gapCheck: false },
  },
  {
    runLabel: 'ablation_no_reretrieval',
    displayName: 'Proposed w/o Targeted Re-Retrieval',
    systemVariant: 'proposed_aev',
    aevOverrides: { targetedReRetrieval: false },
  },
];

export interface ExperimentController {
  isPaused: () => boolean;
  isAborted: () => boolean;
}

export interface ExperimentSessionRecord {
  session_id: string;
  created_at: string;
  subset: ScenarioSubsetKey;
  scenario_count: number;
  config_snapshot: AppConfig;
  specs: ExperimentRunSpec[];
  records: CaseEvaluationRecord[];
  cumulative_cost_usd: number;
  stopped_reason?: 'completed' | 'aborted' | 'cost_cap_reached';
}

export function selectScenariosBySubset(
  scenarios: BenchmarkScenario[],
  subset: ScenarioSubsetKey
): BenchmarkScenario[] {
  if (subset === 'pilot') return scenarios.filter((s) => s.is_pilot);
  if (subset === 'dev') return scenarios.filter((s) => s.split === 'dev');
  if (subset === 'test') return scenarios.filter((s) => s.split === 'test');
  return scenarios;
}

async function waitWhilePaused(ctrl: ExperimentController): Promise<void> {
  while (ctrl.isPaused() && !ctrl.isAborted()) {
    await new Promise((r) => setTimeout(r, 200));
  }
}

export async function runControlledExperimentBatch(params: {
  specs: ExperimentRunSpec[];
  scenarios: BenchmarkScenario[];
  subset: ScenarioSubsetKey;
  store: InMemoryRelationalStore;
  graph: TransactionGraphEngine;
  rag: HybridRagEngine;
  config: AppConfig;
  controller: ExperimentController;
  onProgress: (info: {
    completedTasks: number;
    totalTasks: number;
    currentScenarioId: string;
    currentSpecName: string;
    cumulativeCostUsd: number;
    latestRecord?: CaseEvaluationRecord;
    latestRun?: InvestigationRunResult;
  }) => void;
}): Promise<ExperimentSessionRecord> {
  const {
    specs,
    scenarios,
    subset,
    store,
    graph,
    rag,
    config,
    controller,
    onProgress,
  } = params;

  const totalTasks = scenarios.length * specs.length;
  let completedTasks = 0;
  let cumulativeCostUsd = 0;
  const records: CaseEvaluationRecord[] = [];
  let stoppedReason: ExperimentSessionRecord['stopped_reason'] = 'completed';

  // Pre-warm dense embeddings once if in Live Gemini Mode
  if (!config.offlineMode) {
    await rag.ensureDenseIndexed();
  }

  outer: for (const scenario of scenarios) {
    for (const spec of specs) {
      await waitWhilePaused(controller);
      if (controller.isAborted()) {
        stoppedReason = 'aborted';
        break outer;
      }

      if (!config.offlineMode && cumulativeCostUsd >= config.costCapUsd) {
        stoppedReason = 'cost_cap_reached';
        break outer;
      }

      const effectiveConfig: AppConfig = {
        ...config,
        aevToggles: {
          ...DEFAULT_AEV_TOGGLES,
          ...config.aevToggles,
          ...(spec.aevOverrides ?? {}),
        },
      };

      const runResult = await executeInvestigationStateMachine({
        scenario,
        systemVariant: spec.systemVariant,
        store,
        graph,
        rag,
        config: effectiveConfig,
      });

      const evalRec = evaluateInvestigationRun({
        run: runResult,
        store,
        graph,
        rag,
        topK: effectiveConfig.topKRetrieval,
        numericTolerancePct: effectiveConfig.numericTolerancePct,
        structuringThreshold: effectiveConfig.structuringThreshold,
        runLabel: spec.runLabel,
      });

      records.push(evalRec);
      cumulativeCostUsd += evalRec.cost_usd;
      completedTasks += 1;

      onProgress({
        completedTasks,
        totalTasks,
        currentScenarioId: scenario.scenario_id,
        currentSpecName: spec.displayName,
        cumulativeCostUsd,
        latestRecord: evalRec,
        latestRun: runResult,
      });
    }
  }

  return {
    session_id: `EXP-${Date.now()}`,
    created_at: new Date().toISOString(),
    subset,
    scenario_count: scenarios.length,
    config_snapshot: JSON.parse(JSON.stringify(config)) as AppConfig,
    specs,
    records,
    cumulative_cost_usd: Math.round(cumulativeCostUsd * 100000) / 100000,
    stopped_reason: stoppedReason,
  };
}

export interface RetrievalModeBenchmarkRow {
  mode: RetrievalMode;
  modeLabel: string;
  availableInCurrentMode: boolean;
  caseCount: number;
  meanRecallAtK: number;
  meanMrr: number;
  meanContextPrecision: number;
  meanLatencyMs: number;
}

/**
 * Evaluates retrieval independently for the Retrieval Lab page (§5):
 * Compares BM25-only vs. Dense-only vs. Hybrid (RRF) vs. Hybrid + Rerank against scenario relevant_doc_ids.
 */
export async function evaluateRetrievalModesBenchmark(params: {
  scenarios: BenchmarkScenario[];
  store: InMemoryRelationalStore;
  rag: HybridRagEngine;
  topK: number;
  offlineMode: boolean;
}): Promise<RetrievalModeBenchmarkRow[]> {
  const { scenarios, store, rag, topK, offlineMode } = params;

  const modes: Array<{ mode: RetrievalMode; label: string }> = [
    { mode: 'bm25', label: 'BM25 Lexical Only' },
    { mode: 'dense', label: 'Dense Vector Only (Gemini Embedding 2)' },
    { mode: 'hybrid_rrf', label: 'Hybrid (BM25 + Dense + RRF)' },
    { mode: 'hybrid_rerank', label: 'Hybrid + Reranker (Proposed Pipeline)' },
  ];

  if (!offlineMode) {
    await rag.ensureDenseIndexed();
  }

  const rows: RetrievalModeBenchmarkRow[] = [];

  for (const m of modes) {
    if (offlineMode && m.mode === 'dense') {
      rows.push({
        mode: m.mode,
        modeLabel: `${m.label} [Requires Live Gemini Key]`,
        availableInCurrentMode: false,
        caseCount: 0,
        meanRecallAtK: 0,
        meanMrr: 0,
        meanContextPrecision: 0,
        meanLatencyMs: 0,
      });
      continue;
    }

    let sumRecall = 0;
    let sumMrr = 0;
    let sumCp = 0;
    let sumLat = 0;

    for (const sc of scenarios) {
      const acctInfo = store.getAccountWithCustomer(sc.alert.account_id);
      const st = store.structuringScore(sc.alert.account_id);
      const pt = store.passThroughRatio(sc.alert.account_id);
      const txns = store.getAccountTransactions(sc.alert.account_id);
      const memos = txns.slice(0, 4).map((t) => t.memo).join(' ');

      const query = [
        sc.alert.rule_triggered,
        acctInfo?.customer.segment ?? '',
        acctInfo?.customer.occupation ?? '',
        acctInfo?.account.dormant_flag ? 'dormant reactivation' : '',
        st.sub_threshold_cash_count >= 3 ? 'cash structuring sub-threshold smurfing' : '',
        pt.is_rapid_conduit ? 'rapid pass-through conduit layering' : '',
        memos,
      ]
        .filter(Boolean)
        .join(' ');

      const t0 = performance.now();
      const passages = await rag.searchKnowledge(query, {
        mode: m.mode,
        topK,
        offlineMode,
      });
      sumLat += performance.now() - t0;

      const met: RetrievalMetricsSummary = computeRetrievalMetricsForPassages(
        passages,
        sc.relevant_doc_ids,
        topK
      );
      sumRecall += met.recall_at_k;
      sumMrr += met.mrr;
      sumCp += met.context_precision;
    }

    const n = Math.max(1, scenarios.length);
    rows.push({
      mode: m.mode,
      modeLabel:
        offlineMode && (m.mode === 'hybrid_rrf' || m.mode === 'hybrid_rerank')
          ? `${m.label} (BM25 + RRF/Rerank Offline)`
          : m.label,
      availableInCurrentMode: true,
      caseCount: scenarios.length,
      meanRecallAtK: Math.round((sumRecall / n) * 10000) / 10000,
      meanMrr: Math.round((sumMrr / n) * 10000) / 10000,
      meanContextPrecision: Math.round((sumCp / n) * 10000) / 10000,
      meanLatencyMs: Math.round((sumLat / n) * 10) / 10,
    });
  }

  return rows;
}
