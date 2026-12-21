import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { OFFLINE_SIMULATION_BANNER } from '../../config/config';
import { ABLATION_SPECS, STANDARD_SYSTEM_SPECS } from '../../eval/benchmark';
import {
  aggregateSystemMetrics,
  generateObjectiveFindingsSummary,
  MeanWithCI,
  PairedComparisonResult,
  runPairedSignificanceTest,
  SystemAggregateSummary,
} from '../../eval/stats';
import { useApp } from '../context/AppContext';
import { FlaskConical } from 'lucide-react';

function fmtPctCI(m: MeanWithCI): string {
  if (m.n === 0) return '—';
  return `${(m.mean * 100).toFixed(1)}% [${(m.ciLow * 100).toFixed(1)}, ${(m.ciHigh * 100).toFixed(1)}]`;
}

export const ResultsAblationsPage: React.FC = () => {
  const { experimentSessions, setActivePage, theme } = useApp();
  const [selectedSessionIdx, setSelectedSessionIdx] = useState(0);

  const activeSession = experimentSessions[selectedSessionIdx] ?? null;

  const { coreSummaries, ablationSummaries, pairedTests, narrativeSummary } =
    useMemo(() => {
      if (!activeSession) {
        return {
          coreSummaries: [] as SystemAggregateSummary[],
          ablationSummaries: [] as SystemAggregateSummary[],
          pairedTests: [] as PairedComparisonResult[],
          narrativeSummary: '',
        };
      }

      const byLabel = new Map<string, typeof activeSession.records>();
      for (const r of activeSession.records) {
        const list = byLabel.get(r.run_label) ?? [];
        list.push(r);
        byLabel.set(r.run_label, list);
      }

      const specNameMap = new Map(
        [...STANDARD_SYSTEM_SPECS, ...ABLATION_SPECS].map((s) => [
          s.runLabel,
          s.displayName,
        ])
      );

      const core: SystemAggregateSummary[] = [];
      const ablations: SystemAggregateSummary[] = [];

      for (const [label, recs] of byLabel.entries()) {
        const agg = aggregateSystemMetrics(label, recs, specNameMap.get(label));
        if (label.startsWith('ablation_')) {
          ablations.push(agg);
        } else {
          core.push(agg);
        }
      }

      const proposedRecs = byLabel.get('proposed_aev') ?? [];
      const tests: PairedComparisonResult[] = [];

      for (const baseKey of ['baseline_a', 'baseline_b']) {
        const baseRecs = byLabel.get(baseKey);
        if (baseRecs && proposedRecs.length > 0) {
          tests.push(
            runPairedSignificanceTest({
              metricName: 'Investigation Completeness',
              baselineLabel: baseKey,
              proposedLabel: 'proposed_aev',
              baselineRecords: baseRecs,
              proposedRecords: proposedRecs,
              extractor: (r) => r.investigation_completeness,
            }),
            runPairedSignificanceTest({
              metricName: 'Claim Grounding',
              baselineLabel: baseKey,
              proposedLabel: 'proposed_aev',
              baselineRecords: baseRecs,
              proposedRecords: proposedRecs,
              extractor: (r) => r.claim_grounding,
            }),
            runPairedSignificanceTest({
              metricName: 'Citation Validity',
              baselineLabel: baseKey,
              proposedLabel: 'proposed_aev',
              baselineRecords: baseRecs,
              proposedRecords: proposedRecs,
              extractor: (r) => r.citation_validity,
            }),
            runPairedSignificanceTest({
              metricName: 'Composite Quality Score',
              baselineLabel: baseKey,
              proposedLabel: 'proposed_aev',
              baselineRecords: baseRecs,
              proposedRecords: proposedRecs,
              extractor: (r) => r.composite_quality_score,
            })
          );
        }
      }

      const narrative = generateObjectiveFindingsSummary(core, tests);
      return {
        coreSummaries: core,
        ablationSummaries: ablations,
        pairedTests: tests,
        narrativeSummary: narrative,
      };
    }, [activeSession]);

  if (!activeSession) {
    return (
      <div className="space-y-6">
        <div className="border-b border-stone-200 dark:border-stone-800 pb-5">
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-100">
            Results, Statistical Significance & AEV Ablations
          </h1>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
            Empirical dissertation metrics with 95% bootstrap confidence intervals and paired permutation tests.
          </p>
        </div>

        <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg p-12 text-center space-y-4">
          <FlaskConical className="w-8 h-8 text-mc-orange mx-auto" />
          <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
            No Experiment Sessions Recorded Yet
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400 max-w-lg mx-auto leading-relaxed">
            Per strict research integrity rules, zero numbers are ever fabricated or pre-filled. Execute the Pilot (25 cases) or Dev/Test suite on the Experiments page to populate live tables, bootstrap CIs, and paired significance tests.
          </p>
          <button
            type="button"
            onClick={() => setActivePage('experiments')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-mc-red hover:bg-mc-red-hover text-white rounded-md transition-colors cursor-pointer"
          >
            Go to Controlled Experiment Runner
          </button>
        </div>
      </div>
    );
  }

  const qualityChartData = coreSummaries.map((s) => ({
    system:
      s.runLabel === 'baseline_a'
        ? 'Baseline A'
        : s.runLabel === 'baseline_b'
          ? 'Baseline B'
          : s.runLabel === 'proposed_aev'
            ? 'Proposed + AEV'
            : s.displayName,
    'Detection F1': Number((s.detection.f1 * 100).toFixed(1)),
    'Claim Grounding': Number((s.claimGrounding.mean * 100).toFixed(1)),
    'Citation Validity': Number((s.citationValidity.mean * 100).toFixed(1)),
    Completeness: Number((s.completeness.mean * 100).toFixed(1)),
    'Contradiction Handling': Number((s.contradictionRate.mean * 100).toFixed(1)),
  }));

  const scatterData = [...coreSummaries, ...ablationSummaries].map((s) => ({
    name: s.displayName,
    latencyMs: Number(s.latencyMs.mean.toFixed(1)),
    qualityPct: Number((s.compositeQuality.mean * 100).toFixed(2)),
    tokens: Math.max(50, Math.round(s.tokens.mean)),
  }));

  const proposedSummary = coreSummaries.find((s) => s.runLabel === 'proposed_aev');

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-100">
            Results, Statistical Significance & AEV Ablations
          </h1>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
            Means reported with 95% percentile bootstrap confidence intervals (1,000 resamples) and two-sided paired sign-flip permutation p-values.
          </p>
        </div>

        <select
          value={selectedSessionIdx}
          onChange={(e) => setSelectedSessionIdx(Number(e.target.value))}
          className="px-3 py-2 text-xs font-mono bg-white dark:bg-mc-charcoal border border-stone-300 dark:border-stone-700 rounded-md focus:outline-none focus:ring-2 focus:ring-mc-orange"
        >
          {experimentSessions.map((sess, i) => (
            <option key={sess.session_id} value={i}>
              {sess.session_id} · {sess.subset.toUpperCase()} ({sess.scenario_count} cases ·{' '}
              {sess.specs.length} configs)
            </option>
          ))}
        </select>
      </div>

      {coreSummaries.some((s) => s.anyOfflineSimulated) && (
        <div className="px-4 py-2.5 bg-mc-gold/15 dark:bg-mc-gold/12 border border-mc-gold/50 dark:border-mc-gold/40 rounded-md text-xs font-medium text-stone-900 dark:text-mc-gold">
          Simulation Flag: This session includes runs from Demo (Offline) Mode —{' '}
          <strong>{OFFLINE_SIMULATION_BANNER}</strong>.
        </div>
      )}

      {/* Auto-Generated Objective Findings Summary */}
      <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg p-5 space-y-2">
        <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
          Automated Empirical Findings Summary (Including Latency & Cost Trade-Offs)
        </h2>
        <p className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed">
          {narrativeSummary}
        </p>
      </div>

      {/* Main Comparison Table: A vs B vs Proposed */}
      <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-stone-200 dark:border-stone-800">
          <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
            Primary System Comparison (Mean & 95% Bootstrap CI)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-mc-obsidian/60 text-stone-500">
                <th className="py-2.5 px-4">Metric</th>
                {coreSummaries.map((s) => (
                  <th key={s.runLabel} className="py-2.5 px-4 text-right">
                    {s.displayName} (n={s.caseCount})
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200 dark:divide-stone-800 font-mono tabular-nums">
              <tr>
                <td className="py-2.5 px-4 font-sans font-medium text-stone-800 dark:text-stone-200">
                  Detection Precision / Recall
                </td>
                {coreSummaries.map((s) => (
                  <td key={s.runLabel} className="py-2.5 px-4 text-right">
                    {(s.detection.precision * 100).toFixed(1)}% / {(s.detection.recall * 100).toFixed(1)}%
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-sans font-medium text-stone-800 dark:text-stone-200">
                  Detection F1 [95% CI]
                </td>
                {coreSummaries.map((s) => (
                  <td key={s.runLabel} className="py-2.5 px-4 text-right font-semibold">
                    {fmtPctCI(s.detectionF1Bootstrap)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-sans font-medium text-stone-800 dark:text-stone-200">
                  Retrieval Recall@k [95% CI]
                </td>
                {coreSummaries.map((s) => (
                  <td key={s.runLabel} className="py-2.5 px-4 text-right">
                    {fmtPctCI(s.recallAtK)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-sans font-medium text-stone-800 dark:text-stone-200">
                  Retrieval MRR / Context Precision
                </td>
                {coreSummaries.map((s) => (
                  <td key={s.runLabel} className="py-2.5 px-4 text-right">
                    {(s.mrr.mean * 100).toFixed(1)}% / {(s.contextPrecision.mean * 100).toFixed(1)}%
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-sans font-medium text-stone-800 dark:text-stone-200">
                  Claim Grounding [95% CI]
                </td>
                {coreSummaries.map((s) => (
                  <td key={s.runLabel} className="py-2.5 px-4 text-right font-semibold">
                    {fmtPctCI(s.claimGrounding)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-sans font-medium text-stone-800 dark:text-stone-200">
                  Citation Validity [95% CI]
                </td>
                {coreSummaries.map((s) => (
                  <td key={s.runLabel} className="py-2.5 px-4 text-right">
                    {fmtPctCI(s.citationValidity)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-sans font-medium text-stone-800 dark:text-stone-200">
                  Investigation Completeness [95% CI]
                </td>
                {coreSummaries.map((s) => (
                  <td key={s.runLabel} className="py-2.5 px-4 text-right font-semibold text-mc-red dark:text-mc-gold">
                    {fmtPctCI(s.completeness)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-sans font-medium text-stone-800 dark:text-stone-200">
                  Contradiction Handling Rate [95% CI]
                </td>
                {coreSummaries.map((s) => (
                  <td key={s.runLabel} className="py-2.5 px-4 text-right">
                    {fmtPctCI(s.contradictionRate)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-sans font-medium text-stone-800 dark:text-stone-200">
                  Mean Latency per Case (ms)
                </td>
                {coreSummaries.map((s) => (
                  <td key={s.runLabel} className="py-2.5 px-4 text-right text-stone-600 dark:text-stone-400">
                    {s.latencyMs.mean.toFixed(0)} ms [{s.latencyMs.ciLow.toFixed(0)}, {s.latencyMs.ciHigh.toFixed(0)}]
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-sans font-medium text-stone-800 dark:text-stone-200">
                  Mean Tokens / Est. Cost per Case
                </td>
                {coreSummaries.map((s) => (
                  <td key={s.runLabel} className="py-2.5 px-4 text-right text-stone-600 dark:text-stone-400">
                    {s.tokens.mean.toFixed(0)} tok · ${s.costUsd.mean.toFixed(5)}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Charts: Quality Comparison & Latency vs Quality Scatter */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg p-5 space-y-3">
          <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
            Investigation Quality Metrics by System (%)
          </h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={qualityChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke={theme === 'dark' ? '#292524' : '#E7E5E4'} />
                <XAxis dataKey="system" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: theme === 'dark' ? '#1C1B1A' : '#FFFFFF',
                    borderColor: theme === 'dark' ? '#44403C' : '#D6D3D1',
                    fontSize: 11,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="Detection F1" fill="#78716C" />
                <Bar dataKey="Claim Grounding" fill="#FF5F00" />
                <Bar dataKey="Citation Validity" fill="#F79E1B" />
                <Bar dataKey="Completeness" fill="#EB001B" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg p-5 space-y-3">
          <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
            Efficiency Frontier: Mean Latency (ms) vs. Composite Quality (%)
          </h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 20, bottom: 10, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={theme === 'dark' ? '#292524' : '#E7E5E4'} />
                <XAxis
                  type="number"
                  dataKey="latencyMs"
                  name="Mean Latency"
                  unit=" ms"
                  tick={{ fontSize: 11 }}
                />
                <YAxis
                  type="number"
                  dataKey="qualityPct"
                  name="Composite Quality"
                  unit="%"
                  domain={['auto', 100]}
                  tick={{ fontSize: 11 }}
                />
                <ZAxis type="number" dataKey="tokens" range={[80, 280]} name="Mean Tokens" />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  contentStyle={{
                    backgroundColor: theme === 'dark' ? '#1C1B1A' : '#FFFFFF',
                    borderColor: theme === 'dark' ? '#44403C' : '#D6D3D1',
                    fontSize: 11,
                  }}
                />
                <Scatter name="Evaluated Systems" data={scatterData} fill="#FF5F00" />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Paired Statistical Significance Table */}
      {pairedTests.length > 0 && (
        <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-stone-200 dark:border-stone-800">
            <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
              Paired Statistical Significance Tests (Proposed vs. Baselines over Matched Scenarios)
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-mc-obsidian/60 text-stone-500">
                  <th className="py-2.5 px-4">Comparison</th>
                  <th className="py-2.5 px-4">Metric</th>
                  <th className="py-2.5 px-4 text-right">Paired N</th>
                  <th className="py-2.5 px-4 text-right">Baseline Mean</th>
                  <th className="py-2.5 px-4 text-right">Proposed Mean</th>
                  <th className="py-2.5 px-4 text-right">Paired Δ [95% CI]</th>
                  <th className="py-2.5 px-4 text-right">Permutation p-value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200 dark:divide-stone-800 font-mono tabular-nums">
                {pairedTests.map((pt, idx) => (
                  <tr key={idx}>
                    <td className="py-2.5 px-4 font-sans text-stone-800 dark:text-stone-200">
                      Proposed vs. {pt.baselineLabel === 'baseline_a' ? 'Baseline A' : 'Baseline B'}
                    </td>
                    <td className="py-2.5 px-4 font-sans font-medium text-stone-900 dark:text-stone-100">
                      {pt.metricName}
                    </td>
                    <td className="py-2.5 px-4 text-right">{pt.pairedCount}</td>
                    <td className="py-2.5 px-4 text-right">
                      {(pt.meanBaseline * 100).toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-4 text-right font-semibold">
                      {(pt.meanProposed * 100).toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {pt.meanDelta >= 0 ? '+' : ''}
                      {(pt.meanDelta * 100).toFixed(1)} pp [{(pt.deltaCiLow * 100).toFixed(1)},{' '}
                      {(pt.deltaCiHigh * 100).toFixed(1)}]
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-semibold ${
                        pt.significantAt05
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-stone-500'
                      }`}
                    >
                      p = {pt.pValue.toFixed(4)} {pt.significantAt05 ? '(p < 0.05)' : '(n.s.)'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* AEV Component Ablation Study Table */}
      <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-stone-200 dark:border-stone-800">
          <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
            AEV Component Ablation Study
          </h2>
        </div>
        {ablationSummaries.length === 0 ? (
          <div className="p-6 text-xs text-stone-500 dark:text-stone-400">
            No ablation configurations were checked in this session. On the Experiments page, check any of the 6 AEV ablation variants (e.g., <em>w/o Numeric Check</em>, <em>w/o Gap Check</em>, <em>w/o Targeted Re-Retrieval</em>) alongside Proposed to populate component-level ablation deltas here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-mc-obsidian/60 text-stone-500">
                  <th className="py-2.5 px-4">Configuration</th>
                  <th className="py-2.5 px-4 text-right">Detection F1</th>
                  <th className="py-2.5 px-4 text-right">Claim Grounding</th>
                  <th className="py-2.5 px-4 text-right">Citation Validity</th>
                  <th className="py-2.5 px-4 text-right">Completeness</th>
                  <th className="py-2.5 px-4 text-right">Contradiction Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200 dark:divide-stone-800 font-mono tabular-nums">
                {[...(proposedSummary ? [proposedSummary] : []), ...ablationSummaries].map((s) => (
                  <tr key={s.runLabel}>
                    <td className="py-2.5 px-4 font-sans font-medium text-stone-900 dark:text-stone-100">
                      {s.displayName}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {(s.detection.f1 * 100).toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {(s.claimGrounding.mean * 100).toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {(s.citationValidity.mean * 100).toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-4 text-right font-semibold">
                      {(s.completeness.mean * 100).toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {(s.contradictionRate.mean * 100).toFixed(1)}%
                    </td>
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
