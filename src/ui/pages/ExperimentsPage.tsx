import React, { useMemo, useRef, useState } from 'react';
import { OFFLINE_SIMULATION_BANNER } from '../../config/config';
import {
  ABLATION_SPECS,
  ExperimentRunSpec,
  runControlledExperimentBatch,
  ScenarioSubsetKey,
  selectScenariosBySubset,
  STANDARD_SYSTEM_SPECS,
} from '../../eval/benchmark';
import { CaseEvaluationRecord } from '../../eval/metrics';
import { useApp } from '../context/AppContext';
import {
  ArrowRight,
  Download,
  FileJson,
  Pause,
  Play,
  Square,
  Trash2,
} from 'lucide-react';

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const ExperimentsPage: React.FC = () => {
  const {
    store,
    graph,
    rag,
    config,
    updateConfig,
    experimentSessions,
    addExperimentSession,
    clearExperimentSessions,
    setActivePage,
  } = useApp();

  const [subset, setSubset] = useState<ScenarioSubsetKey>('pilot');
  const [selectedLabels, setSelectedLabels] = useState<Set<string>>(
    () => new Set(['baseline_a', 'baseline_b', 'proposed_aev'])
  );

  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [progress, setProgress] = useState<{
    completed: number;
    total: number;
    currentScenario: string;
    currentSpec: string;
    costUsd: number;
  } | null>(null);
  const [liveRecords, setLiveRecords] = useState<CaseEvaluationRecord[]>([]);

  const pausedRef = useRef(false);
  const abortedRef = useRef(false);

  const allAvailableSpecs: ExperimentRunSpec[] = useMemo(
    () => [...STANDARD_SYSTEM_SPECS, ...ABLATION_SPECS],
    []
  );

  const subsetCounts = useMemo(() => {
    const all = store.getScenarios();
    return {
      pilot: all.filter((s) => s.is_pilot).length,
      dev: all.filter((s) => s.split === 'dev').length,
      test: all.filter((s) => s.split === 'test').length,
    };
  }, [store]);

  const toggleSpec = (label: string) => {
    setSelectedLabels((prev) => {
      const next = new Set(prev);
      if (next.has(label)) {
        if (next.size > 1) next.delete(label);
      } else {
        next.add(label);
      }
      return next;
    });
  };

  const handleStartBatch = async () => {
    const specs = allAvailableSpecs.filter((s) => selectedLabels.has(s.runLabel));
    const scenarios = selectScenariosBySubset(store.getScenarios(), subset);
    if (specs.length === 0 || scenarios.length === 0) return;

    pausedRef.current = false;
    abortedRef.current = false;
    setIsRunning(true);
    setIsPaused(false);
    setRunError(null);
    setLiveRecords([]);
    setProgress({
      completed: 0,
      total: specs.length * scenarios.length,
      currentScenario: scenarios[0].scenario_id,
      currentSpec: specs[0].displayName,
      costUsd: 0,
    });

    try {
      const session = await runControlledExperimentBatch({
        specs,
        scenarios,
        subset,
        store,
        graph,
        rag,
        config,
        controller: {
          isPaused: () => pausedRef.current,
          isAborted: () => abortedRef.current,
        },
        onProgress: (info) => {
          setProgress({
            completed: info.completedTasks,
            total: info.totalTasks,
            currentScenario: info.currentScenarioId,
            currentSpec: info.currentSpecName,
            costUsd: info.cumulativeCostUsd,
          });
          if (info.latestRecord) {
            setLiveRecords((prev) => [...prev, info.latestRecord!]);
          }
        },
      });

      if (session.records.length > 0) {
        await addExperimentSession(session);
      }
    } catch (err: unknown) {
      setRunError(
        err instanceof Error ? err.message : 'Experiment batch encountered an error.'
      );
    } finally {
      setIsRunning(false);
      setIsPaused(false);
    }
  };

  const handleTogglePause = () => {
    pausedRef.current = !pausedRef.current;
    setIsPaused(pausedRef.current);
  };

  const handleAbort = () => {
    abortedRef.current = true;
    pausedRef.current = false;
  };

  const latestSession = experimentSessions[0] ?? null;
  const displayedRecords = isRunning
    ? liveRecords
    : latestSession?.records ?? [];

  const exportLatestCsv = () => {
    if (!latestSession) return;
    const cols = [
      'scenario_id',
      'split',
      'is_pilot',
      'typology',
      'is_contradiction_case',
      'run_label',
      'offline_simulated',
      'ground_truth_suspicious',
      'predicted_suspicious',
      'detection_correct',
      'retrieval_recall_at_k',
      'retrieval_mrr',
      'retrieval_context_precision',
      'claim_grounding',
      'citation_validity',
      'investigation_completeness',
      'contradiction_handled',
      'composite_quality_score',
      'latency_ms',
      'total_tokens',
      'cost_usd',
    ];
    const lines = [
      cols.join(','),
      ...latestSession.records.map((r) =>
        [
          r.scenario_id,
          r.split,
          r.is_pilot,
          r.typology,
          r.is_contradiction_case,
          r.run_label,
          r.offline_simulated,
          r.ground_truth_suspicious,
          r.predicted_suspicious,
          r.detection_correct,
          r.retrieval_recall_at_k,
          r.retrieval_mrr,
          r.retrieval_context_precision,
          r.claim_grounding,
          r.citation_validity,
          r.investigation_completeness,
          r.contradiction_handled ?? '',
          r.composite_quality_score,
          r.latency_ms,
          r.total_tokens,
          r.cost_usd.toFixed(6),
        ].join(',')
      ),
    ];
    downloadFile(
      `${latestSession.session_id}_results.csv`,
      lines.join('\n'),
      'text/csv;charset=utf-8'
    );
  };

  const exportReproducibilityJson = () => {
    if (!latestSession) return;
    downloadFile(
      `${latestSession.session_id}_reproducibility_bundle.json`,
      JSON.stringify(latestSession, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const pct =
    progress && progress.total > 0
      ? Math.round((progress.completed / progress.total) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-100">
            Controlled Experiment Runner
          </h1>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
            Execute matched paired runs across Baseline A, Baseline B, Proposed (Multi-Agent + AEV), and AEV ablations under identical seed, corpus, and LLM parameters.
          </p>
        </div>

        {latestSession && !isRunning && (
          <button
            type="button"
            onClick={() => setActivePage('results')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-mc-obsidian dark:bg-mc-gold text-white dark:text-mc-obsidian rounded-md hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
          >
            View Statistical Results & Charts
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {config.offlineMode && (
        <div className="px-4 py-2.5 bg-mc-gold/15 dark:bg-mc-gold/12 border border-mc-gold/50 dark:border-mc-gold/40 rounded-md text-xs text-stone-900 dark:text-mc-gold">
          Demo (Offline) Mode is currently enabled — runs execute instantaneously with zero API cost and are labeled &ldquo;{OFFLINE_SIMULATION_BANNER}&rdquo;. Disable Offline Mode in Settings when ready to collect Live Gemini dissertation metrics.
        </div>
      )}

      {/* Configuration Panel */}
      <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg p-5 space-y-5">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-2">
            <div className="text-xs font-semibold text-stone-900 dark:text-stone-100">
              1. Core Experimental Systems
            </div>
            <div className="space-y-2">
              {STANDARD_SYSTEM_SPECS.map((sp) => (
                <label
                  key={sp.runLabel}
                  className="flex items-center gap-2 text-xs text-stone-700 dark:text-stone-300 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    disabled={isRunning}
                    checked={selectedLabels.has(sp.runLabel)}
                    onChange={() => toggleSpec(sp.runLabel)}
                    className="rounded border-stone-300"
                  />
                  {sp.displayName}
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-stone-900 dark:text-stone-100">
              2. Optional AEV Ablation Configurations
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {ABLATION_SPECS.map((sp) => (
                <label
                  key={sp.runLabel}
                  className="flex items-center gap-2 text-xs text-stone-600 dark:text-stone-400 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    disabled={isRunning}
                    checked={selectedLabels.has(sp.runLabel)}
                    onChange={() => toggleSpec(sp.runLabel)}
                    className="rounded border-stone-300"
                  />
                  {sp.displayName.replace('Proposed ', '')}
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <div className="text-xs font-semibold text-stone-900 dark:text-stone-100">
              3. Scenario Partition & Budget Cap
            </div>
            <div className="space-y-2.5 text-xs">
              <div>
                <label className="block text-stone-500 mb-1">Scenario Set:</label>
                <select
                  disabled={isRunning}
                  value={subset}
                  onChange={(e) => setSubset(e.target.value as ScenarioSubsetKey)}
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-mc-obsidian border border-stone-300 dark:border-stone-700 rounded-md focus:outline-none focus:ring-2 focus:ring-mc-orange"
                >
                  <option value="pilot">
                    Pilot Subset ({subsetCounts.pilot} stratified cases — recommended)
                  </option>
                  <option value="dev">
                    Development Split ({subsetCounts.dev} network-isolated cases)
                  </option>
                  <option value="test">
                    Frozen Test Split ({subsetCounts.test} read-only held-out cases)
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-stone-500 mb-1">
                  Experiment Cost Cap (USD):
                </label>
                <input
                  type="number"
                  step="0.25"
                  min="0.1"
                  disabled={isRunning}
                  value={config.costCapUsd}
                  onChange={(e) =>
                    updateConfig({ costCapUsd: Math.max(0.05, Number(e.target.value) || 1) })
                  }
                  className="w-full px-3 py-1.5 font-mono tabular-nums bg-stone-50 dark:bg-mc-obsidian border border-stone-300 dark:border-stone-700 rounded-md focus:outline-none focus:ring-2 focus:ring-mc-orange"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-stone-500 dark:text-stone-400 font-mono">
            Model: {config.generationModel} · Seed: {config.seed} · Temp: 0 · Max AEV Iters:{' '}
            {config.maxAevIterations}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isRunning ? (
              <>
                {experimentSessions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void clearExperimentSessions()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-stone-600 dark:text-stone-400 hover:text-mc-red border border-stone-200 dark:border-stone-800 rounded-md transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear Saved Runs ({experimentSessions.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleStartBatch()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-mc-red hover:bg-mc-red-hover text-white rounded-md transition-colors cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  Run Experiment ({selectedLabels.size} systems)
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleTogglePause}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-mc-gold text-mc-obsidian rounded-md hover:opacity-90 transition-opacity cursor-pointer"
                >
                  {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  {isPaused ? 'Resume' : 'Pause'}
                </button>
                <button
                  type="button"
                  onClick={handleAbort}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-mc-red hover:bg-mc-red-hover text-white rounded-md transition-colors cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  Stop
                </button>
              </>
            )}
          </div>
        </div>

        {/* Live Progress Bar */}
        {progress && (
          <div className="space-y-2 pt-2">
            <div className="flex items-center justify-between text-xs font-mono tabular-nums text-stone-600 dark:text-stone-300">
              <span>
                {isRunning
                  ? isPaused
                    ? `Paused at ${progress.currentScenario} (${progress.currentSpec})`
                    : `Running ${progress.currentScenario} — ${progress.currentSpec}`
                  : `Finished (${progress.completed}/${progress.total} runs)`}
              </span>
              <span>
                {progress.completed}/{progress.total} ({pct}%) · Cost: $
                {progress.costUsd.toFixed(5)}
              </span>
            </div>
            <div className="w-full h-2 bg-stone-200 dark:bg-stone-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-mc-red via-mc-orange to-mc-gold transition-all duration-150"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )}

        {runError && (
          <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded text-xs text-red-700 dark:text-red-300">
            {runError}
          </div>
        )}
      </div>

      {/* Per-Case Raw Results Table */}
      <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-stone-200 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
              Per-Case Empirical Evaluation Records ({displayedRecords.length})
            </h2>
            {latestSession && !isRunning && (
              <div className="text-xs text-stone-500 font-mono">
                Session {latestSession.session_id} · Subset: {latestSession.subset.toUpperCase()} · Status:{' '}
                {latestSession.stopped_reason}
              </div>
            )}
          </div>

          {latestSession && !isRunning && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={exportLatestCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 rounded-md transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export Raw CSV
              </button>
              <button
                type="button"
                onClick={exportReproducibilityJson}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 rounded-md transition-colors cursor-pointer"
              >
                <FileJson className="w-3.5 h-3.5" />
                Export Config + JSON
              </button>
            </div>
          )}
        </div>

        {displayedRecords.length === 0 ? (
          <div className="py-12 px-4 text-center text-xs text-stone-500 dark:text-stone-400">
            No experiment runs executed yet. Select Pilot (25) above and click &ldquo;Run Experiment&rdquo; to evaluate Baseline A, Baseline B, and Proposed (Multi-Agent + AEV) side by side.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[480px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-stone-50 dark:bg-mc-obsidian border-b border-stone-200 dark:border-stone-800 text-stone-500">
                <tr>
                  <th className="py-2.5 px-3">Scenario</th>
                  <th className="py-2.5 px-3">Typology</th>
                  <th className="py-2.5 px-3">System</th>
                  <th className="py-2.5 px-3 text-right">Detect</th>
                  <th className="py-2.5 px-3 text-right">Recall@k</th>
                  <th className="py-2.5 px-3 text-right">Grounding</th>
                  <th className="py-2.5 px-3 text-right">Citation</th>
                  <th className="py-2.5 px-3 text-right">Complete</th>
                  <th className="py-2.5 px-3 text-right">Contra.</th>
                  <th className="py-2.5 px-3 text-right">Latency</th>
                  <th className="py-2.5 px-3 text-right">Tokens</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200 dark:divide-stone-800 font-mono tabular-nums">
                {displayedRecords.map((r, idx) => (
                  <tr key={`${r.scenario_id}_${r.run_label}_${idx}`} className="hover:bg-stone-50 dark:hover:bg-stone-800/40">
                    <td className="py-2 px-3 font-medium text-stone-900 dark:text-stone-100">
                      {r.scenario_id}
                    </td>
                    <td className="py-2 px-3 font-sans text-stone-600 dark:text-stone-400">
                      {r.typology}
                    </td>
                    <td className="py-2 px-3 text-stone-800 dark:text-stone-200">
                      {r.run_label}
                    </td>
                    <td
                      className={`py-2 px-3 text-right font-semibold ${
                        r.detection_correct === 1
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-mc-red dark:text-red-400'
                      }`}
                    >
                      {r.detection_correct === 1 ? 'OK' : 'ERR'}
                    </td>
                    <td className="py-2 px-3 text-right">
                      {(r.retrieval_recall_at_k * 100).toFixed(0)}%
                    </td>
                    <td className="py-2 px-3 text-right">
                      {(r.claim_grounding * 100).toFixed(0)}%
                    </td>
                    <td className="py-2 px-3 text-right">
                      {(r.citation_validity * 100).toFixed(0)}%
                    </td>
                    <td className="py-2 px-3 text-right font-semibold">
                      {(r.investigation_completeness * 100).toFixed(0)}%
                    </td>
                    <td className="py-2 px-3 text-right">
                      {r.contradiction_handled === null
                        ? '—'
                        : `${(r.contradiction_handled * 100).toFixed(0)}%`}
                    </td>
                    <td className="py-2 px-3 text-right text-stone-500">{r.latency_ms}ms</td>
                    <td className="py-2 px-3 text-right text-stone-500">{r.total_tokens}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
