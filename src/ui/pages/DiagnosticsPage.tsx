import React, { useEffect, useState } from 'react';
import {
  DiagnosticCheckResult,
  runAllDiagnosticsSelfChecks,
} from '../../eval/diagnostics';
import { useApp } from '../context/AppContext';
import { CheckCircle2, Play, XCircle } from 'lucide-react';

export const DiagnosticsPage: React.FC = () => {
  const { store, graph, rag } = useApp();
  const [results, setResults] = useState<DiagnosticCheckResult[]>([]);
  const [running, setRunning] = useState(false);

  const executeSuite = () => {
    setRunning(true);
    setTimeout(() => {
      const out = runAllDiagnosticsSelfChecks(store, graph, rag);
      setResults(out);
      setRunning(false);
    }, 20);
  };

  useEffect(() => {
    executeSuite();
  }, []);

  const passedCount = results.filter((r) => r.passed).length;

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-5">
        <div>
          <div className="text-xs font-mono text-mc-red dark:text-mc-gold">
            Internal Engineering Verification Suite (Shortcut: Shift + Alt + D)
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-100 mt-1">
            Deterministic & AEV Self-Check Diagnostics
          </h1>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
            Unit-test assertions verifying seeded generator determinism, connected-component Dev/Test isolation, BM25, RRF, and AEV catching injected hallucinated IDs and wrong arithmetic.
          </p>
        </div>

        <button
          type="button"
          disabled={running}
          onClick={executeSuite}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-mc-red hover:bg-mc-red-hover text-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Play className="w-3.5 h-3.5" />
          {running ? 'Running Suite...' : 'Re-Run All Self-Checks'}
        </button>
      </div>

      <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between text-xs">
          <span className="font-semibold text-stone-900 dark:text-stone-100">
            Test Suite Summary
          </span>
          <span
            className={`font-mono font-semibold tabular-nums ${
              passedCount === results.length && results.length > 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-mc-gold'
            }`}
          >
            {passedCount} / {results.length} Assertions Passed
          </span>
        </div>

        <div className="divide-y divide-stone-200 dark:divide-stone-800">
          {results.map((r) => (
            <div key={r.id} className="p-4 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
                  {r.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-mc-red shrink-0" />
                  )}
                  <span className="font-mono text-xs text-stone-500">{r.id}</span>
                  <span>{r.name}</span>
                </div>
                <div className="text-xs text-stone-500 pl-6">
                  Module: {r.category}
                </div>
                <p className="text-xs font-mono text-stone-700 dark:text-stone-300 pl-6 leading-relaxed">
                  {r.assertionDetail}
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-stone-500 shrink-0">
                {r.durationMs} ms
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
