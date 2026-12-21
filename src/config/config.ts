export type SystemVariant = 'baseline_a' | 'baseline_b' | 'proposed_aev';

export interface AevAblationToggles {
  existenceCheck: boolean;
  numericCheck: boolean;
  supportCheck: boolean;
  contradictionCheck: boolean;
  gapCheck: boolean;
  targetedReRetrieval: boolean;
}

export interface AppConfig {
  generationModel: string;
  embeddingModel: string;
  temperature: 0; // Locked 0 / deterministic seed for scientific reproducibility
  seed: number;
  accountCount: number;
  customerCount: number;
  targetTxnCount: number;
  scenarioCount: number;
  topKRetrieval: number;
  maxAevIterations: number;
  maxExtraLlmCalls: number;
  concurrencyLimit: number;
  numericTolerancePct: number;
  structuringThreshold: number;
  offlineMode: boolean;
  costCapUsd: number;
  aevToggles: AevAblationToggles;
}

export const AVAILABLE_GENERATION_MODELS = [
  {
    id: 'gemini-helium',
    label: 'Gemini Helium (Recommended Fast Research Model)',
    inputCostPer1M: 0.15,
    outputCostPer1M: 0.60,
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen (Balanced Reasoning)',
    inputCostPer1M: 0.30,
    outputCostPer1M: 1.20,
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite (Low-Cost Throughput)',
    inputCostPer1M: 0.075,
    outputCostPer1M: 0.30,
  },
] as const;

export const AVAILABLE_EMBEDDING_MODELS = [
  {
    id: 'gemini-embedding-2',
    label: 'Gemini Embedding 2',
    inputCostPer1M: 0.02,
  },
] as const;

export const DEFAULT_AEV_TOGGLES: AevAblationToggles = {
  existenceCheck: true,
  numericCheck: true,
  supportCheck: true,
  contradictionCheck: true,
  gapCheck: true,
  targetedReRetrieval: true,
};

export const DEFAULT_CONFIG: AppConfig = {
  generationModel: 'gemini-helium',
  embeddingModel: 'gemini-embedding-2',
  temperature: 0,
  seed: 20260420,
  accountCount: 300,
  customerCount: 120,
  targetTxnCount: 6000,
  scenarioCount: 120,
  topKRetrieval: 6,
  maxAevIterations: 3,
  maxExtraLlmCalls: 8,
  concurrencyLimit: 3,
  numericTolerancePct: 0.02, // 2% relative tolerance
  structuringThreshold: 10000,
  offlineMode: false,
  costCapUsd: 2.5,
  aevToggles: { ...DEFAULT_AEV_TOGGLES },
};

export const SYSTEM_LABELS: Record<SystemVariant, { short: string; full: string; description: string }> = {
  baseline_a: {
    short: 'Baseline A (Single-Agent RAG)',
    full: 'Baseline A — Single-Agent RAG',
    description: 'One generalist agent receives the alert, hybrid-retrieved AML passages, and transaction summary, then produces findings and report directly.',
  },
  baseline_b: {
    short: 'Baseline B (Multi-Agent, No AEV)',
    full: 'Baseline B — Multi-Agent RAG (No Verification)',
    description: 'Specialist Transaction, Graph, and Knowledge agents run in parallel and a Synthesizer merges findings without adaptive verification.',
  },
  proposed_aev: {
    short: 'Proposed (Multi-Agent + AEV)',
    full: 'Proposed — Multi-Agent RAG + Adaptive Evidence Verification',
    description: 'Specialist agents + deterministic & bounded-LLM AEV loop (existence, numeric, support, contradiction, gap checks, and targeted re-retrieval).',
  },
};

export const SCOPE_DISCLAIMER =
  'Risk signals are not proof of criminal activity. For human review only.';

export const SYNTHETIC_DATA_DISCLAIMER =
  'Synthetic data modelled on the structure of IBM AMLSim; not real transactions.';

export const OFFLINE_SIMULATION_BANNER =
  'offline simulation — not for dissertation results';

export function estimateCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number
): number {
  const genModel = AVAILABLE_GENERATION_MODELS.find((m) => m.id === model);
  if (genModel) {
    return (
      (inputTokens / 1_000_000) * genModel.inputCostPer1M +
      (outputTokens / 1_000_000) * genModel.outputCostPer1M
    );
  }
  const embModel = AVAILABLE_EMBEDDING_MODELS.find((m) => m.id === model);
  if (embModel) {
    return (inputTokens / 1_000_000) * embModel.inputCostPer1M;
  }
  return (inputTokens / 1_000_000) * 0.15 + (outputTokens / 1_000_000) * 0.6;
}
