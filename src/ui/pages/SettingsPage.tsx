import React, { useEffect, useState } from 'react';
import {
  AVAILABLE_EMBEDDING_MODELS,
  AVAILABLE_GENERATION_MODELS,
  DEFAULT_AEV_TOGGLES,
  DEFAULT_CONFIG,
  OFFLINE_SIMULATION_BANNER,
} from '../../config/config';
import { idbCache } from '../../lib/cache';
import { useApp } from '../context/AppContext';
import { RotateCcw, Trash2 } from 'lucide-react';

export const SettingsPage: React.FC = () => {
  const { config, updateConfig, serverApiKeyConfigured } = useApp();
  const [cacheStats, setCacheStats] = useState<{
    llmCount: number;
    embeddingCount: number;
  }>({ llmCount: 0, embeddingCount: 0 });
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const refreshCacheStats = async () => {
    const st = await idbCache.getCacheStats();
    setCacheStats(st);
  };

  useEffect(() => {
    void refreshCacheStats();
  }, []);

  const handleClearCaches = async () => {
    await idbCache.clearLlmAndEmbeddingCaches();
    await refreshCacheStats();
    setStatusMsg('Cleared IndexedDB LLM and embedding caches.');
  };

  const handleResetDefaults = () => {
    updateConfig({
      ...DEFAULT_CONFIG,
      offlineMode: !serverApiKeyConfigured,
      aevToggles: { ...DEFAULT_AEV_TOGGLES },
    });
    setStatusMsg('Restored default dissertation configuration.');
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="border-b border-stone-200 dark:border-stone-800 pb-5 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-100">
            Experiment & Runtime Settings
          </h1>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
            Configure Gemini models, verification loop budgets, concurrency limits, and deterministic IndexedDB caching.
          </p>
        </div>

        <button
          type="button"
          onClick={handleResetDefaults}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 rounded-md transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Defaults
        </button>
      </div>

      {statusMsg && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-md text-xs text-emerald-800 dark:text-emerald-300">
          {statusMsg}
        </div>
      )}

      {/* Execution Mode & Gemini Models */}
      <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-stone-200 dark:border-stone-800">
          <div className="space-y-0.5">
            <div className="text-sm font-semibold text-stone-900 dark:text-stone-100">
              Demo (Offline) Simulation Mode
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Deterministic rule-based LLM stand-in + BM25 lexical retrieval so the entire app works with zero API calls. Outputs are explicitly labeled &ldquo;{OFFLINE_SIMULATION_BANNER}&rdquo;.
            </p>
            <p className="text-xs font-mono text-stone-500 pt-1">
              Server Gemini Environment Status:{' '}
              {serverApiKeyConfigured
                ? 'Configured via AI Studio Secrets'
                : 'No server key detected (configure in AI Studio Settings > Secrets for Live Gemini runs)'}
            </p>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={config.offlineMode}
              onChange={(e) => updateConfig({ offlineMode: e.target.checked })}
              className="w-4 h-4 rounded border-stone-300"
            />
            {config.offlineMode ? 'Offline Mode ON' : 'Live Gemini Mode'}
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block font-medium text-stone-700 dark:text-stone-300 mb-1">
              Generation Model (Shared across A, B, Proposed)
            </label>
            <select
              value={config.generationModel}
              onChange={(e) => updateConfig({ generationModel: e.target.value })}
              className="w-full px-3 py-2 bg-stone-50 dark:bg-mc-obsidian border border-stone-300 dark:border-stone-700 rounded-md focus:outline-none focus:ring-2 focus:ring-mc-orange"
            >
              {AVAILABLE_GENERATION_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-medium text-stone-700 dark:text-stone-300 mb-1">
              Dense Embedding Model
            </label>
            <select
              value={config.embeddingModel}
              onChange={(e) => updateConfig({ embeddingModel: e.target.value })}
              className="w-full px-3 py-2 bg-stone-50 dark:bg-mc-obsidian border border-stone-300 dark:border-stone-700 rounded-md focus:outline-none focus:ring-2 focus:ring-mc-orange"
            >
              {AVAILABLE_EMBEDDING_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-medium text-stone-700 dark:text-stone-300 mb-1">
              Sampling Temperature (Locked)
            </label>
            <input
              type="text"
              readOnly
              disabled
              value="0.0 (Deterministic Seed-Locked)"
              className="w-full px-3 py-2 font-mono bg-stone-100 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-md text-stone-500 cursor-not-allowed"
            />
          </div>
        </div>
      </div>

      {/* AEV & Concurrency Budgets */}
      <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg p-5 space-y-4">
        <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
          Adaptive Evidence Verification (AEV) & Rate-Limit Budgets
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block text-stone-600 dark:text-stone-400 mb-1">
              Max AEV Loop Iterations (Default 3)
            </label>
            <input
              type="number"
              min={1}
              max={6}
              value={config.maxAevIterations}
              onChange={(e) =>
                updateConfig({
                  maxAevIterations: Math.max(1, Math.min(6, Number(e.target.value) || 3)),
                })
              }
              className="w-full px-3 py-2 font-mono bg-stone-50 dark:bg-mc-obsidian border border-stone-300 dark:border-stone-700 rounded-md focus:outline-none focus:ring-2 focus:ring-mc-orange"
            />
          </div>

          <div>
            <label className="block text-stone-600 dark:text-stone-400 mb-1">
              Max Extra AEV LLM Calls / Case (Default 8)
            </label>
            <input
              type="number"
              min={0}
              max={20}
              value={config.maxExtraLlmCalls}
              onChange={(e) =>
                updateConfig({
                  maxExtraLlmCalls: Math.max(0, Math.min(20, Number(e.target.value) || 8)),
                })
              }
              className="w-full px-3 py-2 font-mono bg-stone-50 dark:bg-mc-obsidian border border-stone-300 dark:border-stone-700 rounded-md focus:outline-none focus:ring-2 focus:ring-mc-orange"
            />
          </div>

          <div>
            <label className="block text-stone-600 dark:text-stone-400 mb-1">
              API Concurrency Limit (Default 3)
            </label>
            <input
              type="number"
              min={1}
              max={10}
              value={config.concurrencyLimit}
              onChange={(e) =>
                updateConfig({
                  concurrencyLimit: Math.max(1, Math.min(10, Number(e.target.value) || 3)),
                })
              }
              className="w-full px-3 py-2 font-mono bg-stone-50 dark:bg-mc-obsidian border border-stone-300 dark:border-stone-700 rounded-md focus:outline-none focus:ring-2 focus:ring-mc-orange"
            />
          </div>

          <div>
            <label className="block text-stone-600 dark:text-stone-400 mb-1">
              Hybrid Retrieval Top-k Passages
            </label>
            <input
              type="number"
              min={3}
              max={12}
              value={config.topKRetrieval}
              onChange={(e) =>
                updateConfig({
                  topKRetrieval: Math.max(3, Math.min(12, Number(e.target.value) || 6)),
                })
              }
              className="w-full px-3 py-2 font-mono bg-stone-50 dark:bg-mc-obsidian border border-stone-300 dark:border-stone-700 rounded-md focus:outline-none focus:ring-2 focus:ring-mc-orange"
            />
          </div>

          <div>
            <label className="block text-stone-600 dark:text-stone-400 mb-1">
              Numeric Check Tolerance (%)
            </label>
            <input
              type="number"
              step="0.5"
              min={0}
              max={10}
              value={Math.round(config.numericTolerancePct * 1000) / 10}
              onChange={(e) =>
                updateConfig({
                  numericTolerancePct: Math.max(0, Number(e.target.value) / 100),
                })
              }
              className="w-full px-3 py-2 font-mono bg-stone-50 dark:bg-mc-obsidian border border-stone-300 dark:border-stone-700 rounded-md focus:outline-none focus:ring-2 focus:ring-mc-orange"
            />
          </div>

          <div>
            <label className="block text-stone-600 dark:text-stone-400 mb-1">
              Cash Structuring Threshold (USD)
            </label>
            <input
              type="number"
              step={500}
              min={2000}
              value={config.structuringThreshold}
              onChange={(e) =>
                updateConfig({
                  structuringThreshold: Math.max(2000, Number(e.target.value) || 10000),
                })
              }
              className="w-full px-3 py-2 font-mono bg-stone-50 dark:bg-mc-obsidian border border-stone-300 dark:border-stone-700 rounded-md focus:outline-none focus:ring-2 focus:ring-mc-orange"
            />
          </div>
        </div>
      </div>

      {/* Deterministic IndexedDB Cache */}
      <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
            IndexedDB Reproducibility Cache
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Caches LLM responses and embeddings by SHA-256 hash of <span className="font-mono">(model, prompt, schema)</span> · Currently cached:{' '}
            <span className="font-mono font-semibold text-stone-800 dark:text-stone-200 tabular-nums">
              {cacheStats.llmCount} LLM responses
            </span>{' '}
            and{' '}
            <span className="font-mono font-semibold text-stone-800 dark:text-stone-200 tabular-nums">
              {cacheStats.embeddingCount} chunk embeddings
            </span>
            .
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleClearCaches()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-mc-red dark:text-red-400 border border-red-200 dark:border-red-900 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Clear LLM & Embedding Cache
        </button>
      </div>
    </div>
  );
};
