import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AevAblationToggles,
  OFFLINE_SIMULATION_BANNER,
  SCOPE_DISCLAIMER,
  SYSTEM_LABELS,
  SystemVariant,
} from '../../config/config';
import { Finding, Transaction } from '../../data/schema';
import { EgoNode } from '../../graph/graphEngine';
import { AccountForceGraph } from '../components/AccountForceGraph';
import { useApp } from '../context/AppContext';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileJson,
  Play,
  Printer,
  XCircle,
} from 'lucide-react';

type WorkspaceTab =
  | 'timeline'
  | 'graph'
  | 'passages'
  | 'findings'
  | 'verification'
  | 'report';

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const InvestigationWorkspacePage: React.FC = () => {
  const {
    store,
    graph,
    config,
    updateConfig,
    theme,
    selectedScenarioId,
    setSelectedScenarioId,
    selectedSystemVariant,
    setSelectedSystemVariant,
    activeRun,
    isInvestigating,
    liveState,
    liveAuditStream,
    investigationError,
    launchInvestigation,
  } = useApp();

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('report');
  const [focusedEvidenceId, setFocusedEvidenceId] = useState<string | null>(null);
  const [selectedGraphEntity, setSelectedGraphEntity] = useState<
    { type: 'node'; node: EgoNode } | { type: 'edge'; txn: Transaction } | null
  >(null);

  const scenarios = useMemo(() => store.getScenarios(), [store]);
  const scenario = useMemo(
    () => store.getScenario(selectedScenarioId) ?? scenarios[0],
    [store, selectedScenarioId, scenarios]
  );

  const accountWithCustomer = useMemo(
    () =>
      scenario
        ? store.getAccountWithCustomer(scenario.alert.account_id)
        : undefined,
    [scenario, store]
  );

  const previewTimeline = useMemo(
    () =>
      activeRun?.timeline ??
      (scenario ? store.timelineBuild(scenario.alert.account_id) : []),
    [activeRun, scenario, store]
  );

  const previewEgoGraph = useMemo(
    () =>
      activeRun?.ego_graph ??
      (scenario ? graph.egoNetwork(scenario.alert.account_id, 2) : null),
    [activeRun, scenario, graph]
  );

  const focalTransactions = useMemo(
    () =>
      scenario ? store.getAccountTransactions(scenario.alert.account_id) : [],
    [scenario, store]
  );

  const discoveredGraphPaths = useMemo(() => {
    if (!scenario) return [];
    const cyc = graph.findCycles(scenario.alert.account_id, 5);
    const fan = graph.fanInFanOut(scenario.alert.account_id);
    return [
      ...cyc,
      ...fan.scatter_gather_paths,
      ...fan.layering_paths,
      ...fan.hub_paths,
    ];
  }, [scenario, graph]);

  // Build set of highlighted IDs across verified findings + focusedEvidenceId
  const highlightedGraphIds = useMemo(() => {
    const ids = new Set<string>();
    if (focusedEvidenceId) {
      ids.add(focusedEvidenceId);
      const p = graph.getPath(focusedEvidenceId);
      if (p) {
        p.account_ids.forEach((a) => ids.add(a));
        p.txn_ids.forEach((t) => ids.add(t));
      }
    }
    for (const f of activeRun?.verified_findings ?? []) {
      for (const eid of f.evidence_ids) {
        ids.add(eid);
        const p = graph.getPath(eid);
        if (p) {
          p.account_ids.forEach((a) => ids.add(a));
          p.txn_ids.forEach((t) => ids.add(t));
        }
      }
    }
    return ids;
  }, [activeRun, focusedEvidenceId, graph]);

  const handleEvidenceJump = (id: string) => {
    setFocusedEvidenceId(id);
    if (id.includes('#sec#') || id.startsWith('DOC-')) {
      setActiveTab('passages');
    } else if (id.startsWith('PATH-') || id.startsWith('ACCT-')) {
      setActiveTab('graph');
    } else if (id.startsWith('TXN-')) {
      setActiveTab('timeline');
    }
  };

  const renderEvidenceButtons = (ids: string[]) => (
    <div className="flex flex-wrap items-center gap-1.5">
      {ids.map((id) => (
        <button
          key={id}
          type="button"
          onClick={() => handleEvidenceJump(id)}
          className={`px-2 py-0.5 text-xs font-mono rounded border transition-colors cursor-pointer ${
            focusedEvidenceId === id
              ? 'bg-mc-red text-white border-mc-red'
              : 'bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200 border-stone-300 dark:border-stone-700 hover:border-mc-orange'
          }`}
          title="Click to jump to underlying transaction, graph node/path, or knowledge passage"
        >
          {id}
        </button>
      ))}
    </div>
  );

  const exportReportMarkdown = () => {
    if (!activeRun) return;
    const r = activeRun.report;
    const md = [
      `# AML Investigation Report — ${r.report_id}`,
      ``,
      `> **Disclaimer**: ${SCOPE_DISCLAIMER}`,
      r.offline_simulated ? `> **Simulation Mode**: ${OFFLINE_SIMULATION_BANNER}` : '',
      ``,
      `- **Scenario / Alert**: ${r.scenario_id} / ${r.alert_id}`,
      `- **Focal Account**: ${r.account_id}`,
      `- **System Configuration**: ${SYSTEM_LABELS[r.system_variant].full}`,
      `- **Human Review Escalation Recommended**: ${r.escalate_for_human_review ? 'Yes (Level-2 Compliance Review)' : 'No (Supervisor False-Positive Closure Review)'}`,
      `- **Detected Typology Alignment**: ${r.detected_typology}`,
      `- **Overall Uncertainty**: ${r.overall_uncertainty.toUpperCase()}`,
      `- **Generated At**: ${r.generated_at}`,
      ``,
      `## Executive Summary`,
      r.executive_summary,
      ``,
      `## 1. Verified Observations (${r.verified_observations.length})`,
      ...r.verified_observations.map(
        (f) =>
          `- **[${f.finding_id}]** (Uncertainty: ${f.uncertainty}) ${f.claim}\n  - Evidence IDs: ${f.evidence_ids.join(', ')}\n  - Knowledge Citations: ${f.source_ids.join(', ') || 'None'}`
      ),
      ``,
      `## 2. Unresolved Hypotheses (${r.unresolved_hypotheses.length})`,
      ...(r.unresolved_hypotheses.length === 0
        ? ['- None']
        : r.unresolved_hypotheses.map(
            (f) => `- **[${f.finding_id}]** ${f.claim} (${f.uncertainty_reason})`
          )),
      ``,
      `## 3. Contradictions (${r.contradictions.length})`,
      ...(r.contradictions.length === 0
        ? ['- No conflicting KYC/pattern signals detected.']
        : r.contradictions.map(
            (c) => `- ${c.description} (Evidence: ${c.evidence_ids.join(', ')})`
          )),
      ``,
      `## 4. Missing Information`,
      ...r.missing_information.map((m) => `- ${m}`),
      ``,
      `## 5. Recommended Human-Review Actions`,
      ...r.recommended_human_review_actions.map((a, idx) => `${idx + 1}. ${a}`),
      ``,
      `## 6. Reproducibility & Audit Summary`,
      `- Total Latency: ${activeRun.totals.totalLatencyMs} ms`,
      `- Total Tokens: ${activeRun.totals.totalTokens}`,
      `- Estimated Cost: $${activeRun.totals.totalCostUsd.toFixed(5)}`,
    ]
      .filter((l) => l !== undefined)
      .join('\n');

    downloadTextFile(`${r.report_id}.md`, md, 'text/markdown;charset=utf-8');
  };

  const exportReportJson = () => {
    if (!activeRun) return;
    downloadTextFile(
      `${activeRun.report.report_id}.json`,
      JSON.stringify(activeRun, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const toggleAblation = (key: keyof AevAblationToggles) => {
    updateConfig({
      aevToggles: {
        ...config.aevToggles,
        [key]: !config.aevToggles[key],
      },
    });
  };

  if (!scenario) return null;

  return (
    <div className="space-y-6">
      {/* Case Control Bar */}
      <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono">
              <span>{scenario.scenario_id}</span>
              <span>·</span>
              <span>{scenario.alert.alert_id}</span>
              <span>·</span>
              <span>Network {scenario.network_id}</span>
              <span>·</span>
              <span className="uppercase">{scenario.split} Split</span>
              {scenario.is_pilot && (
                <>
                  <span>·</span>
                  <span>Pilot-25</span>
                </>
              )}
            </div>
            <h1 className="text-xl font-semibold text-stone-900 dark:text-stone-100">
              {scenario.alert.account_id} — {accountWithCustomer?.customer.name}
            </h1>
            <div className="text-xs text-stone-600 dark:text-stone-400">
              <span>Rule: {scenario.alert.rule_triggered}</span>
              <span className="mx-2">·</span>
              <span>Segment: {accountWithCustomer?.customer.segment}</span>
              <span className="mx-2">·</span>
              <span>Occupation: {accountWithCustomer?.customer.occupation}</span>
              <span className="mx-2">·</span>
              <span className="font-mono tabular-nums">
                Declared Monthly Turnover: $
                {(accountWithCustomer?.customer.declared_monthly_turnover_usd ?? 0).toLocaleString()}
              </span>
              <span className="mx-2">·</span>
              <span>
                Dormant Flag: {accountWithCustomer?.account.dormant_flag ? 'Yes' : 'No'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 no-print">
            <select
              value={scenario.scenario_id}
              onChange={(e) => setSelectedScenarioId(e.target.value)}
              className="px-3 py-2 text-xs font-mono bg-stone-50 dark:bg-mc-obsidian border border-stone-300 dark:border-stone-700 rounded-md text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-mc-orange"
            >
              {scenarios.map((s) => (
                <option key={s.scenario_id} value={s.scenario_id}>
                  {s.scenario_id} ({s.alert.alert_id} · {s.alert.account_id})
                </option>
              ))}
            </select>

            <select
              value={selectedSystemVariant}
              onChange={(e) => setSelectedSystemVariant(e.target.value as SystemVariant)}
              className="px-3 py-2 text-xs font-medium bg-stone-50 dark:bg-mc-obsidian border border-stone-300 dark:border-stone-700 rounded-md text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-mc-orange"
            >
              {(Object.keys(SYSTEM_LABELS) as SystemVariant[]).map((v) => (
                <option key={v} value={v}>
                  {SYSTEM_LABELS[v].short}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={isInvestigating}
              onClick={() =>
                void launchInvestigation(scenario.scenario_id, selectedSystemVariant)
              }
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-mc-red hover:bg-mc-red-hover disabled:opacity-50 text-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              {isInvestigating ? 'Running Agents...' : 'Run Investigation'}
            </button>
          </div>
        </div>

        {/* AEV Ablation Toggles (Active when Proposed + AEV is selected) */}
        {selectedSystemVariant === 'proposed_aev' && (
          <div className="pt-3 border-t border-stone-200 dark:border-stone-800 flex flex-wrap items-center gap-4 text-xs no-print">
            <span className="font-medium text-stone-700 dark:text-stone-300">
              AEV Verification Gates (Ablation Toggles):
            </span>
            {(
              [
                ['existenceCheck', 'Existence Check'],
                ['numericCheck', 'Numeric Check'],
                ['supportCheck', 'Support Check'],
                ['contradictionCheck', 'Contradiction Check'],
                ['gapCheck', 'Typology Gap Check'],
                ['targetedReRetrieval', 'Targeted Re-Retrieval'],
              ] as Array<[keyof AevAblationToggles, string]>
            ).map(([key, label]) => (
              <label
                key={key}
                className="inline-flex items-center gap-1.5 text-stone-600 dark:text-stone-300 cursor-pointer select-none"
              >
                <input
                  type="checkbox"
                  checked={config.aevToggles[key]}
                  onChange={() => toggleAblation(key)}
                  className="rounded border-stone-300"
                />
                {label}
              </label>
            ))}
          </div>
        )}
      </div>

      {/* Error State Banner */}
      {investigationError && (
        <div className="p-4 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="text-sm font-semibold text-red-800 dark:text-red-300 flex items-center gap-2">
              <XCircle className="w-4 h-4 shrink-0" />
              Investigation Execution Error
            </div>
            <p className="text-xs text-red-700 dark:text-red-300">{investigationError}</p>
          </div>
          {!config.offlineMode && (
            <button
              type="button"
              onClick={() => updateConfig({ offlineMode: true })}
              className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-mc-charcoal border border-red-300 dark:border-red-800 text-red-800 dark:text-red-200 rounded-md hover:bg-red-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Enable Demo (Offline) Mode
            </button>
          )}
        </div>
      )}

      {/* Live Agent State-Machine Progress Stream while running */}
      {isInvestigating && (
        <div className="p-4 bg-white dark:bg-mc-charcoal border border-mc-orange/60 dark:border-mc-orange/70 rounded-lg space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-mc-red dark:text-mc-gold">
              Orchestrator State Machine Running — Current Node: {liveState}
            </span>
            <span className="text-xs font-mono text-stone-500 tabular-nums">
              {liveAuditStream.length} events logged
            </span>
          </div>
          <div className="max-h-36 overflow-y-auto space-y-1 font-mono text-xs text-stone-600 dark:text-stone-300 bg-stone-50 dark:bg-mc-obsidian p-3 rounded border border-stone-200 dark:border-stone-800">
            {liveAuditStream.map((e) => (
              <div key={e.entry_id}>
                [{e.entry_id}] {e.actor}: {e.summary} ({e.latency_ms}ms)
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-100 dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg no-print">
        {(
          [
            ['report', 'Final Report & Audit Trail'],
            ['findings', `Findings (${activeRun ? activeRun.verified_findings.length + activeRun.unresolved_hypotheses.length : 0})`],
            ['verification', `AEV Verification (${activeRun?.verification_iterations.length ?? 0} iters)`],
            ['timeline', `Timeline & Ledger (${focalTransactions.length})`],
            ['graph', `Account Graph (${previewEgoGraph?.nodes.length ?? 0} nodes)`],
            ['passages', `Retrieved Passages (${activeRun?.retrieved_passages.length ?? 0})`],
          ] as Array<[WorkspaceTab, string]>
        ).map(([tabKey, label]) => (
          <button
            key={tabKey}
            type="button"
            onClick={() => setActiveTab(tabKey)}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === tabKey
                ? 'bg-white dark:bg-stone-800 text-mc-red dark:text-mc-gold font-semibold shadow-xs'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: Timeline & Ledger */}
      {activeTab === 'timeline' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg p-5">
            <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100 mb-1">
              90-Day Transaction Velocity & Cash Flow Timeline
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400 mb-4">
              Daily aggregated inflows, cash deposit placements, and outflows for{' '}
              <span className="font-mono">{scenario.alert.account_id}</span>
            </p>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={previewTimeline}>
                  <CartesianGrid strokeDasharray="3 3" stroke={theme === 'dark' ? '#292524' : '#E7E5E4'} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: theme === 'dark' ? '#1C1B1A' : '#FFFFFF',
                      borderColor: theme === 'dark' ? '#44403C' : '#D6D3D1',
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="inflow_amount" name="Total Inflow ($)" fill="#F79E1B" />
                  <Bar dataKey="cash_inflow_amount" name="Cash Deposit Inflow ($)" fill="#FF5F00" />
                  <Bar dataKey="outflow_amount" name="Total Outflow ($)" fill="#EB001B" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                Focal Account Ledger Records ({focalTransactions.length})
              </h3>
              {focusedEvidenceId?.startsWith('TXN-') && (
                <span className="text-xs font-mono text-mc-red dark:text-mc-gold font-medium">
                  Focused Evidence: {focusedEvidenceId}
                </span>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-mc-obsidian/60 text-stone-500 dark:text-stone-400">
                    <th className="py-2.5 px-4">Txn ID</th>
                    <th className="py-2.5 px-4">Timestamp</th>
                    <th className="py-2.5 px-4">From → To</th>
                    <th className="py-2.5 px-4">Channel · Country</th>
                    <th className="py-2.5 px-4">Memo</th>
                    <th className="py-2.5 px-4 text-right">Amount (USD)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
                  {focalTransactions.map((t) => {
                    const isFocused = focusedEvidenceId === t.txn_id;
                    const isCited = highlightedGraphIds.has(t.txn_id);
                    return (
                      <tr
                        key={t.txn_id}
                        className={
                          isFocused
                            ? 'bg-mc-orange/12 dark:bg-mc-orange/20'
                            : isCited
                              ? 'bg-emerald-50/50 dark:bg-emerald-950/20'
                              : 'hover:bg-stone-50 dark:hover:bg-stone-800/40'
                        }
                      >
                        <td className="py-2.5 px-4 font-mono font-medium text-stone-900 dark:text-stone-100">
                          {t.txn_id}
                          {isCited ? ' · Cited' : ''}
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-stone-600 dark:text-stone-400">
                          {t.timestamp.slice(0, 16).replace('T', ' ')}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-stone-800 dark:text-stone-200">
                          {t.from_acct} → {t.to_acct}
                        </td>
                        <td className="py-2.5 px-4 text-stone-600 dark:text-stone-400">
                          {t.channel} · {t.country}
                        </td>
                        <td className="py-2.5 px-4 text-stone-700 dark:text-stone-300">
                          {t.memo}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-stone-900 dark:text-stone-100">
                          ${t.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Interactive 2-Hop Account Graph */}
      {activeTab === 'graph' && previewEgoGraph && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <AccountForceGraph
              egoGraph={previewEgoGraph}
              highlightedIds={highlightedGraphIds}
              theme={theme}
              onSelectEntity={setSelectedGraphEntity}
            />

            {discoveredGraphPaths.length > 0 && (
              <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg p-4 space-y-3">
                <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                  Deterministic Structural Paths Detected ({discoveredGraphPaths.length})
                </h3>
                <div className="divide-y divide-stone-200 dark:divide-stone-800 text-xs">
                  {discoveredGraphPaths.map((p) => (
                    <div key={p.path_id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-semibold text-stone-900 dark:text-stone-100">
                          {p.path_id}
                        </span>
                        <span className="mx-2 text-stone-400">·</span>
                        <span className="text-stone-700 dark:text-stone-300">{p.description}</span>
                        <div className="mt-1 font-mono text-stone-500">
                          Txns: {p.txn_ids.join(', ')} · Total: ${p.total_amount.toLocaleString()}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setFocusedEvidenceId(p.path_id)}
                        className="px-2.5 py-1 text-xs font-medium bg-stone-100 dark:bg-stone-800 hover:bg-mc-red hover:text-white rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Highlight Path
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg p-5 space-y-4">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
              Graph Node & Edge Inspector
            </h3>
            {!selectedGraphEntity ? (
              <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                Click any account node or directed transaction arrow in the force-directed graph to inspect KYC attributes, pass-through ratios, community clusters, and transfer details.
              </p>
            ) : selectedGraphEntity.type === 'node' ? (
              <div className="space-y-3 text-xs">
                <div className="pb-2 border-b border-stone-200 dark:border-stone-800">
                  <div className="font-mono text-sm font-semibold text-stone-900 dark:text-stone-100">
                    {selectedGraphEntity.node.account_id}
                  </div>
                  <div className="text-stone-600 dark:text-stone-400">
                    {selectedGraphEntity.node.customer_name} ({selectedGraphEntity.node.customer_id})
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 text-stone-700 dark:text-stone-300">
                  <div>Segment: {selectedGraphEntity.node.segment}</div>
                  <div>KYC Risk: {selectedGraphEntity.node.kyc_risk}</div>
                  <div>Country: {selectedGraphEntity.node.country}</div>
                  <div>Hop Distance: {selectedGraphEntity.node.hop_distance}</div>
                  <div>Community: {selectedGraphEntity.node.community_id}</div>
                  <div>Dormant: {selectedGraphEntity.node.dormant_flag ? 'Yes' : 'No'}</div>
                  <div className="col-span-2 font-mono tabular-nums pt-1">
                    Total Inflow: ${selectedGraphEntity.node.total_inflow.toLocaleString()}
                  </div>
                  <div className="col-span-2 font-mono tabular-nums">
                    Total Outflow: ${selectedGraphEntity.node.total_outflow.toLocaleString()}
                  </div>
                  <div className="col-span-2 font-mono tabular-nums font-semibold">
                    Pass-Through Ratio: {selectedGraphEntity.node.pass_through_ratio}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="pb-2 border-b border-stone-200 dark:border-stone-800">
                  <div className="font-mono text-sm font-semibold text-stone-900 dark:text-stone-100">
                    {selectedGraphEntity.txn.txn_id}
                  </div>
                  <div className="font-mono text-stone-600 dark:text-stone-400">
                    {selectedGraphEntity.txn.from_acct} → {selectedGraphEntity.txn.to_acct}
                  </div>
                </div>
                <div className="space-y-1.5 text-stone-700 dark:text-stone-300">
                  <div className="font-mono font-semibold tabular-nums text-sm">
                    Amount: ${selectedGraphEntity.txn.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })} USD
                  </div>
                  <div>Channel: {selectedGraphEntity.txn.channel}</div>
                  <div>Country: {selectedGraphEntity.txn.country}</div>
                  <div className="font-mono">Timestamp: {selectedGraphEntity.txn.timestamp}</div>
                  <div>Memo: {selectedGraphEntity.txn.memo}</div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Retrieved Knowledge Passages */}
      {activeTab === 'passages' && (
        <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                Hybrid RAG Retrieved Passages
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Section-chunked AML guidance ranked via BM25 + Dense Vector + Reciprocal Rank Fusion + Reranker
              </p>
            </div>
          </div>

          {!activeRun ? (
            <p className="text-sm text-stone-500 py-8 text-center">
              Click &ldquo;Run Investigation&rdquo; above to retrieve and rank AML knowledge passages for this alert.
            </p>
          ) : (
            <div className="divide-y divide-stone-200 dark:divide-stone-800">
              {activeRun.retrieved_passages.map((p) => {
                const isFocused =
                  focusedEvidenceId === p.chunk.chunk_id ||
                  focusedEvidenceId === p.chunk.doc_id;
                return (
                  <div
                    key={p.chunk.chunk_id}
                    className={`py-4 space-y-2 ${
                      isFocused ? 'bg-mc-orange/10 dark:bg-mc-orange/20 px-3 rounded-md' : ''
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="font-medium text-sm text-stone-900 dark:text-stone-100">
                        <span className="font-mono text-xs text-mc-red dark:text-mc-gold mr-2">
                          {p.chunk.chunk_id}
                        </span>
                        {p.chunk.doc_title}
                      </div>
                      <div className="text-xs font-mono tabular-nums text-stone-500 dark:text-stone-400">
                        Final={p.final_score.toFixed(3)} · BM25 #{p.bm25_rank ?? '—'} · Dense #
                        {p.dense_rank ?? '—'} · RRF={p.rrf_score.toFixed(4)} · Rerank #{p.rerank_rank}
                      </div>
                    </div>
                    <div className="text-xs text-stone-500 dark:text-stone-400">
                      Section: {p.chunk.section_heading} · Type: {p.chunk.source_type} · Source:{' '}
                      <span className="font-mono">{p.chunk.source_url}</span>
                    </div>
                    <p className="text-xs text-stone-700 dark:text-stone-300 whitespace-pre-line leading-relaxed">
                      {p.chunk.text}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Structured Findings */}
      {activeTab === 'findings' && (
        <div className="space-y-4">
          {!activeRun ? (
            <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg p-8 text-center text-sm text-stone-500">
              Run an investigation to inspect structured specialist findings and clickable evidence links.
            </div>
          ) : (
            [...activeRun.verified_findings, ...activeRun.unresolved_hypotheses].map(
              (f: Finding) => {
                const isUnresolved = activeRun.unresolved_hypotheses.some(
                  (u) => u.finding_id === f.finding_id
                );
                return (
                  <div
                    key={f.finding_id}
                    className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="text-stone-500 dark:text-stone-400">
                        <span className="font-mono font-semibold text-stone-900 dark:text-stone-100">
                          {f.finding_id}
                        </span>
                        <span className="mx-2">·</span>
                        <span>Agent: {f.agent_origin ?? 'Specialist'}</span>
                        <span className="mx-2">·</span>
                        <span
                          className={
                            isUnresolved
                              ? 'text-amber-600 dark:text-amber-400 font-semibold'
                              : 'text-emerald-600 dark:text-emerald-400 font-semibold'
                          }
                        >
                          {isUnresolved ? 'Unresolved Hypothesis' : 'Verified Observation'}
                        </span>
                      </div>
                      <div className="text-stone-600 dark:text-stone-300 font-medium">
                        Uncertainty: <span className="uppercase font-mono">{f.uncertainty}</span>
                      </div>
                    </div>

                    <p className="text-sm text-stone-900 dark:text-stone-100 leading-relaxed">
                      {f.claim}
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                      <div className="space-y-1">
                        <div className="text-xs font-medium text-stone-500">
                          Ledger & Graph Evidence (click to inspect):
                        </div>
                        {renderEvidenceButtons(f.evidence_ids)}
                      </div>
                      <div className="space-y-1">
                        <div className="text-xs font-medium text-stone-500">
                          Knowledge Source Citations (click to inspect):
                        </div>
                        {f.source_ids.length > 0 ? (
                          renderEvidenceButtons(f.source_ids)
                        ) : (
                          <span className="text-xs text-stone-400">None cited</span>
                        )}
                      </div>
                    </div>

                    {f.numeric_claims && f.numeric_claims.length > 0 && (
                      <div className="pt-2 text-xs text-stone-600 dark:text-stone-400 font-mono tabular-nums">
                        Numeric Assertions:{' '}
                        {f.numeric_claims
                          .map((n) => `${n.metric}(${n.scope}) = ${n.value}`)
                          .join(' · ')}
                      </div>
                    )}

                    {f.contradicting_observations.length > 0 && (
                      <div className="pt-2 text-xs text-amber-700 dark:text-amber-300">
                        <span className="font-semibold">Contradicting Observations: </span>
                        {f.contradicting_observations.join(' | ')}
                      </div>
                    )}

                    <div className="text-xs text-stone-500 dark:text-stone-400">
                      Uncertainty Rationale: {f.uncertainty_reason}
                    </div>
                  </div>
                );
              }
            )
          )}
        </div>
      )}

      {/* TAB 5: Adaptive Evidence Verification (AEV) Panel */}
      {activeTab === 'verification' && (
        <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg p-5 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
              Adaptive Evidence Verification (AEV) Trace
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Deterministic Existence, Numeric, Property-Support, Contradiction, and Gap Checks + Bounded Targeted Re-Retrieval
            </p>
          </div>

          {!activeRun ? (
            <p className="text-sm text-stone-500 py-8 text-center">
              Run an investigation to view verification checks and iterative remediation logs.
            </p>
          ) : activeRun.system_variant !== 'proposed_aev' ? (
            <div className="p-4 bg-stone-50 dark:bg-mc-obsidian border border-stone-200 dark:border-stone-800 rounded-md text-xs text-stone-600 dark:text-stone-300">
              Current run used <strong>{SYSTEM_LABELS[activeRun.system_variant].full}</strong>, which deliberately omits the Adaptive Evidence Verification loop as an experimental baseline. Switch the system selector above to <strong>Proposed (Multi-Agent + AEV)</strong> and click &ldquo;Run Investigation&rdquo; to execute the verification loop on this same alert.
            </div>
          ) : (
            <div className="space-y-6">
              {activeRun.verification_iterations.map((it) => (
                <div
                  key={it.iteration}
                  className="border border-stone-200 dark:border-stone-800 rounded-md overflow-hidden"
                >
                  <div className="px-4 py-2.5 bg-stone-50 dark:bg-mc-obsidian border-b border-stone-200 dark:border-stone-800 flex items-center justify-between text-xs">
                    <span className="font-semibold text-stone-900 dark:text-stone-100">
                      AEV Loop Iteration #{it.iteration}
                    </span>
                    <span className="font-mono tabular-nums text-stone-600 dark:text-stone-400">
                      {it.checks.length - it.failed_count} passed · {it.failed_count} failed
                    </span>
                  </div>

                  <div className="divide-y divide-stone-200 dark:divide-stone-800 text-xs">
                    {it.checks.map((chk, idx) => {
                      const passed =
                        chk.status === 'passed' || chk.status === 'llm_judged_passed';
                      const warn = chk.status === 'warning';
                      return (
                        <div key={idx} className="px-4 py-2.5 flex items-start justify-between gap-4">
                          <div className="space-y-0.5">
                            <div className="font-medium text-stone-900 dark:text-stone-100 flex items-center gap-2">
                              {passed ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              ) : warn ? (
                                <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                              ) : (
                                <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                              )}
                              <span className="font-mono uppercase">{chk.check_type}</span>
                              <span>·</span>
                              <span className="font-mono">{chk.finding_id}</span>
                              {chk.is_llm_judged && (
                                <span className="text-stone-500 font-mono">
                                  (llm_judged — interpretive only)
                                </span>
                              )}
                            </div>
                            <p className="text-stone-600 dark:text-stone-300 pl-5">
                              {chk.message}
                            </p>
                          </div>
                          <span className="font-mono text-stone-500 shrink-0">{chk.status}</span>
                        </div>
                      );
                    })}
                  </div>

                  {it.targeted_actions_taken.length > 0 && (
                    <div className="px-4 py-2.5 bg-mc-orange/10 dark:bg-mc-orange/15 border-t border-stone-200 dark:border-stone-800 text-xs space-y-1">
                      <div className="font-semibold text-mc-red dark:text-mc-gold">
                        Targeted Re-Retrieval & Remediation Actions Executed:
                      </div>
                      {it.targeted_actions_taken.map((act, i) => (
                        <div key={i} className="font-mono text-stone-700 dark:text-stone-300">
                          → {act}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 6: Final Report & Audit Trail */}
      {activeTab === 'report' && (
        <div className="space-y-6">
          {!activeRun ? (
            <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg p-10 text-center space-y-3">
              <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                Ready to Investigate {scenario.alert.alert_id} ({scenario.alert.account_id})
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400 max-w-xl mx-auto">
                Click &ldquo;Run Investigation&rdquo; above to execute{' '}
                <strong>{SYSTEM_LABELS[selectedSystemVariant].full}</strong> on this alert and generate an evidence-grounded human-review report with full audit telemetry.
              </p>
              <button
                type="button"
                disabled={isInvestigating}
                onClick={() =>
                  void launchInvestigation(scenario.scenario_id, selectedSystemVariant)
                }
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-mc-red hover:bg-mc-red-hover text-white rounded-md transition-colors cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Run {SYSTEM_LABELS[selectedSystemVariant].short}
              </button>
            </div>
          ) : (
            <>
              {activeRun.offline_simulated && (
                <div className="px-4 py-2.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-md text-xs font-medium text-amber-900 dark:text-amber-200">
                  Mode Notice: Generated in Demo (Offline) Mode — {OFFLINE_SIMULATION_BANNER}.
                </div>
              )}

              <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg p-6 space-y-6">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-4">
                  <div className="space-y-1">
                    <div className="text-xs font-mono text-stone-500 dark:text-stone-400">
                      {activeRun.report.report_id} · {SYSTEM_LABELS[activeRun.system_variant].full}
                    </div>
                    <h2 className="text-lg font-semibold text-stone-900 dark:text-stone-100">
                      Disposition Recommendation:{' '}
                      <span
                        className={
                          activeRun.report.escalate_for_human_review
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }
                      >
                        {activeRun.report.escalate_for_human_review
                          ? 'Escalate for Level-2 Human Compliance Review'
                          : 'Recommend Low-Risk Closure (Supervisor Sign-Off)'}
                      </span>
                    </h2>
                    <div className="text-xs text-stone-600 dark:text-stone-400">
                      Typology Alignment: <span className="font-mono">{activeRun.report.detected_typology}</span>
                      <span className="mx-2">·</span>
                      Overall Uncertainty:{' '}
                      <span className="font-mono uppercase font-semibold">
                        {activeRun.report.overall_uncertainty}
                      </span>
                      <span className="mx-2">·</span>
                      Latency: <span className="font-mono tabular-nums">{activeRun.totals.totalLatencyMs} ms</span>
                      <span className="mx-2">·</span>
                      Tokens: <span className="font-mono tabular-nums">{activeRun.totals.totalTokens}</span>
                      <span className="mx-2">·</span>
                      Est. Cost:{' '}
                      <span className="font-mono tabular-nums">
                        ${activeRun.totals.totalCostUsd.toFixed(5)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 no-print">
                    <button
                      type="button"
                      onClick={exportReportMarkdown}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 rounded-md transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Markdown
                    </button>
                    <button
                      type="button"
                      onClick={exportReportJson}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 rounded-md transition-colors cursor-pointer"
                    >
                      <FileJson className="w-3.5 h-3.5" />
                      JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 rounded-md transition-colors cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Print / PDF
                    </button>
                  </div>
                </div>

                {/* Executive Summary */}
                <div className="space-y-1.5">
                  <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                    Executive Summary
                  </h3>
                  <p className="text-sm text-stone-700 dark:text-stone-300 leading-relaxed">
                    {activeRun.report.executive_summary}
                  </p>
                </div>

                {/* 1. Verified Observations */}
                <div className="space-y-3 pt-2 border-t border-stone-200 dark:border-stone-800">
                  <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                    1. Verified Observations ({activeRun.report.verified_observations.length})
                  </h3>
                  {activeRun.report.verified_observations.length === 0 ? (
                    <p className="text-xs text-stone-500">No observations passed verification.</p>
                  ) : (
                    <div className="space-y-3">
                      {activeRun.report.verified_observations.map((f) => (
                        <div
                          key={f.finding_id}
                          className="p-3.5 bg-stone-50 dark:bg-mc-obsidian/60 border border-stone-200 dark:border-stone-800 rounded-md space-y-2"
                        >
                          <div className="flex items-center justify-between text-xs text-stone-500">
                            <span className="font-mono font-semibold text-stone-800 dark:text-stone-200">
                              {f.finding_id} · {f.agent_origin}
                            </span>
                            <span>
                              Uncertainty: <strong className="uppercase font-mono">{f.uncertainty}</strong>
                            </span>
                          </div>
                          <p className="text-xs text-stone-800 dark:text-stone-200 leading-relaxed">
                            {f.claim}
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            {renderEvidenceButtons([...f.evidence_ids, ...f.source_ids])}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 2. Unresolved Hypotheses */}
                <div className="space-y-2 pt-2 border-t border-stone-200 dark:border-stone-800">
                  <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                    2. Unresolved Hypotheses ({activeRun.report.unresolved_hypotheses.length})
                  </h3>
                  {activeRun.report.unresolved_hypotheses.length === 0 ? (
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      All candidate findings were verified or reconciled within budget.
                    </p>
                  ) : (
                    <ul className="space-y-2 text-xs text-stone-700 dark:text-stone-300">
                      {activeRun.report.unresolved_hypotheses.map((u) => (
                        <li key={u.finding_id} className="p-3 bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 rounded-md">
                          <span className="font-mono font-semibold">{u.finding_id}:</span> {u.claim}{' '}
                          <span className="text-stone-500">({u.uncertainty_reason})</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* 3. Contradictions */}
                <div className="space-y-2 pt-2 border-t border-stone-200 dark:border-stone-800">
                  <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                    3. Surfaced Contradictions ({activeRun.report.contradictions.length})
                  </h3>
                  {activeRun.report.contradictions.length === 0 ? (
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      No conflicting KYC profile vs. transaction topology signals detected.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {activeRun.report.contradictions.map((c, idx) => (
                        <div
                          key={idx}
                          className="p-3 bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-md space-y-1.5 text-xs"
                        >
                          <p className="text-amber-950 dark:text-amber-200">{c.description}</p>
                          {renderEvidenceButtons(c.evidence_ids)}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 4. Missing Information & 5. Recommended Actions */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-stone-200 dark:border-stone-800">
                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                      4. Missing Information & Documentary Gaps
                    </h3>
                    <ul className="list-disc list-inside space-y-1 text-xs text-stone-700 dark:text-stone-300">
                      {activeRun.report.missing_information.map((m, idx) => (
                        <li key={idx}>{m}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                      5. Recommended Human-Review Actions
                    </h3>
                    <ol className="list-decimal list-inside space-y-1 text-xs text-stone-700 dark:text-stone-300">
                      {activeRun.report.recommended_human_review_actions.map((a, idx) => (
                        <li key={idx}>{a}</li>
                      ))}
                    </ol>
                  </div>
                </div>
              </div>

              {/* Append-Only Audit Log */}
              <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg overflow-hidden">
                <div className="px-5 py-3.5 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                    Append-Only Reproducibility Audit Trail ({activeRun.audit_log.length} entries)
                  </h3>
                  <span className="text-xs font-mono text-stone-500 tabular-nums">
                    LLM Calls: {activeRun.totals.llmCalls} (Cached: {activeRun.totals.cachedCalls}) · Deterministic Tools: {activeRun.totals.toolCalls}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-mc-obsidian/50 text-stone-500">
                        <th className="py-2 px-4">ID</th>
                        <th className="py-2 px-4">Actor · Event</th>
                        <th className="py-2 px-4">Summary</th>
                        <th className="py-2 px-4">Prompt Hash</th>
                        <th className="py-2 px-4 text-right">Latency</th>
                        <th className="py-2 px-4 text-right">Tokens</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200 dark:divide-stone-800 font-mono">
                      {activeRun.audit_log.map((e) => (
                        <tr key={e.entry_id}>
                          <td className="py-2 px-4 text-stone-500">{e.entry_id}</td>
                          <td className="py-2 px-4 text-stone-800 dark:text-stone-200">
                            {e.actor} · {e.event_type}
                          </td>
                          <td className="py-2 px-4 font-sans text-stone-700 dark:text-stone-300">
                            {e.summary}
                          </td>
                          <td className="py-2 px-4 text-stone-500">
                            {e.prompt_hash ?? '—'}
                            {e.cached ? ' (cache)' : ''}
                          </td>
                          <td className="py-2 px-4 text-right tabular-nums">{e.latency_ms}ms</td>
                          <td className="py-2 px-4 text-right tabular-nums">
                            {e.input_tokens + e.output_tokens}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
