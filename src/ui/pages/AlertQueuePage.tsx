import React, { useMemo, useState } from 'react';
import { SYSTEM_LABELS, SystemVariant } from '../../config/config';
import { AlertStatus } from '../../data/schema';
import { useApp } from '../context/AppContext';
import { ArrowRight, Search } from 'lucide-react';

export const AlertQueuePage: React.FC = () => {
  const {
    store,
    selectedSystemVariant,
    setSelectedSystemVariant,
    launchInvestigation,
    datasetVersion,
  } = useApp();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AlertStatus>('all');
  const [splitFilter, setSplitFilter] = useState<'all' | 'pilot' | 'dev' | 'test'>('all');

  const scenarios = useMemo(() => store.getScenarios(), [store, datasetVersion]);

  const counts = useMemo(() => {
    let dev = 0;
    let test = 0;
    let pilot = 0;
    let needsReview = 0;
    for (const s of scenarios) {
      if (s.split === 'dev') dev += 1;
      else test += 1;
      if (s.is_pilot) pilot += 1;
      if (s.alert.status === 'needs-review') needsReview += 1;
    }
    return { total: scenarios.length, dev, test, pilot, needsReview };
  }, [scenarios]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scenarios.filter((s) => {
      if (statusFilter !== 'all' && s.alert.status !== statusFilter) return false;
      if (splitFilter === 'pilot' && !s.is_pilot) return false;
      if (splitFilter === 'dev' && s.split !== 'dev') return false;
      if (splitFilter === 'test' && s.split !== 'test') return false;
      if (!q) return true;
      const acctInfo = store.getAccountWithCustomer(s.alert.account_id);
      return (
        s.alert.alert_id.toLowerCase().includes(q) ||
        s.scenario_id.toLowerCase().includes(q) ||
        s.alert.account_id.toLowerCase().includes(q) ||
        s.alert.rule_triggered.toLowerCase().includes(q) ||
        (acctInfo?.customer.name.toLowerCase().includes(q) ?? false) ||
        (acctInfo?.customer.occupation.toLowerCase().includes(q) ?? false)
      );
    });
  }, [scenarios, statusFilter, splitFilter, query, store]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-100">
            Alert Triage Queue
          </h1>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
            Deterministic monitoring alerts queued for explainable RAG investigation ·{' '}
            <span className="font-mono tabular-nums">{counts.total}</span> scenarios (
            <span className="font-mono tabular-nums">Dev {counts.dev}</span> /{' '}
            <span className="font-mono tabular-nums">Frozen Test {counts.test}</span> ·{' '}
            <span className="font-mono tabular-nums">Pilot {counts.pilot}</span>)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs font-medium text-stone-600 dark:text-stone-400 whitespace-nowrap">
            Investigation System:
          </label>
          <select
            value={selectedSystemVariant}
            onChange={(e) => setSelectedSystemVariant(e.target.value as SystemVariant)}
            className="px-3 py-2 text-xs font-medium bg-white dark:bg-mc-charcoal border border-stone-300 dark:border-stone-700 rounded-md text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-mc-orange"
          >
            {(Object.keys(SYSTEM_LABELS) as SystemVariant[]).map((k) => (
              <option key={k} value={k}>
                {SYSTEM_LABELS[k].short}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search alert ID, account ID, customer, occupation, or rule..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-md text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-mc-orange"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-stone-100 dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-md">
            {(['all', 'pilot', 'dev', 'test'] as const).map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => setSplitFilter(sp)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  splitFilter === sp
                    ? 'bg-white dark:bg-stone-800 text-mc-red dark:text-mc-gold shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                {sp === 'all'
                  ? 'All Splits'
                  : sp === 'pilot'
                    ? `Pilot (${counts.pilot})`
                    : sp === 'dev'
                      ? `Dev (${counts.dev})`
                      : `Frozen Test (${counts.test})`}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 bg-stone-100 dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-md">
            {(['all', 'new', 'investigating', 'needs-review', 'done'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === st
                    ? 'bg-white dark:bg-stone-800 text-mc-red dark:text-mc-gold shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                {st === 'all' ? 'All Statuses' : st}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* High-Density Alert Table */}
      <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-stone-200 dark:border-stone-800 bg-stone-50/80 dark:bg-mc-obsidian/60 text-xs font-medium text-stone-500 dark:text-stone-400">
                <th className="py-3 px-4">Alert / Scenario</th>
                <th className="py-3 px-4">Focal Account & Customer</th>
                <th className="py-3 px-4">Deterministic Rule Triggered</th>
                <th className="py-3 px-4">Partition</th>
                <th className="py-3 px-4 text-right">Rule Score</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200 dark:divide-stone-800 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 px-4 text-center text-sm text-stone-500 dark:text-stone-400"
                  >
                    No alerts match the current filter criteria. Reset filters to view all{' '}
                    {scenarios.length} queued scenarios.
                  </td>
                </tr>
              ) : (
                filtered.map((sc) => {
                  const info = store.getAccountWithCustomer(sc.alert.account_id);
                  const statusText =
                    sc.alert.status === 'needs-review'
                      ? 'Needs Human Review'
                      : sc.alert.status === 'done'
                        ? 'Reviewed / Closed'
                        : sc.alert.status === 'investigating'
                          ? 'Investigating...'
                          : 'New';

                  const statusColor =
                    sc.alert.status === 'needs-review'
                      ? 'text-mc-orange-deep dark:text-mc-gold font-medium'
                      : sc.alert.status === 'done'
                        ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                        : sc.alert.status === 'investigating'
                          ? 'text-mc-red dark:text-mc-orange font-medium'
                          : 'text-stone-600 dark:text-stone-400';

                  return (
                    <tr
                      key={sc.scenario_id}
                      className="hover:bg-stone-50 dark:hover:bg-stone-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-4 align-middle">
                        <div className="font-mono text-xs font-semibold text-stone-900 dark:text-stone-100">
                          {sc.alert.alert_id}
                        </div>
                        <div className="text-xs text-stone-500 dark:text-stone-400 font-mono">
                          {sc.scenario_id} · {sc.network_id}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 align-middle">
                        <div className="font-medium text-stone-900 dark:text-stone-100">
                          <span className="font-mono text-xs mr-1.5">
                            {sc.alert.account_id}
                          </span>
                          · {info?.customer.name ?? 'Unknown'}
                        </div>
                        <div className="text-xs text-stone-500 dark:text-stone-400">
                          {info?.customer.segment} · {info?.customer.occupation} ·{' '}
                          {info?.account.country}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 align-middle">
                        <div className="text-xs font-medium text-stone-800 dark:text-stone-200">
                          {sc.alert.rule_triggered}
                        </div>
                        <div className="text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                          {sc.alert.alert_time.slice(0, 16).replace('T', ' ')} UTC
                        </div>
                      </td>
                      <td className="py-2.5 px-4 align-middle text-xs text-stone-600 dark:text-stone-400">
                        <span className="font-mono uppercase">{sc.split}</span>
                        {sc.is_pilot ? ' · Pilot-25' : ''}
                      </td>
                      <td className="py-2.5 px-4 align-middle text-right font-mono text-xs font-semibold tabular-nums text-stone-900 dark:text-stone-100">
                        {sc.alert.risk_score}/100
                      </td>
                      <td className={`py-2.5 px-4 align-middle text-xs ${statusColor}`}>
                        {statusText}
                      </td>
                      <td className="py-2.5 px-4 align-middle text-right">
                        <button
                          type="button"
                          onClick={() =>
                            void launchInvestigation(sc.scenario_id, selectedSystemVariant)
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-mc-red hover:bg-mc-red-hover text-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Investigate
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
