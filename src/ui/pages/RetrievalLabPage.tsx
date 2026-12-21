import React, { useState } from 'react';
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
import { RetrievedPassage } from '../../data/schema';
import {
  evaluateRetrievalModesBenchmark,
  RetrievalModeBenchmarkRow,
  ScenarioSubsetKey,
  selectScenariosBySubset,
} from '../../eval/benchmark';
import { RetrievalMode } from '../../rag/hybridEngine';
import { useApp } from '../context/AppContext';
import { Play, Search } from 'lucide-react';

export const RetrievalLabPage: React.FC = () => {
  const { store, rag, config, theme } = useApp();

  const [subset, setSubset] = useState<ScenarioSubsetKey>('pilot');
  const [topK, setTopK] = useState<number>(config.topKRetrieval);
  const [runningBench, setRunningBench] = useState(false);
  const [benchError, setBenchError] = useState<string | null>(null);
  const [benchRows, setBenchRows] = useState<RetrievalModeBenchmarkRow[]>([]);

  const [sandboxQuery, setSandboxQuery] = useState(
    'clustered sub-threshold cash deposits under 10000 USD followed by outbound wire consolidation'
  );
  const [sandboxMode, setSandboxMode] = useState<RetrievalMode>('hybrid_rerank');
  const [sandboxHits, setSandboxHits] = useState<RetrievedPassage[]>([]);
  const [searchingSandbox, setSearchingSandbox] = useState(false);

  const handleRunRetrievalBenchmark = async () => {
    setRunningBench(true);
    setBenchError(null);
    try {
      const targetScenarios = selectScenariosBySubset(store.getScenarios(), subset);
      const rows = await evaluateRetrievalModesBenchmark({
        scenarios: targetScenarios,
        store,
        rag,
        topK,
        offlineMode: config.offlineMode,
      });
      setBenchRows(rows);
    } catch (err: unknown) {
      setBenchError(
        err instanceof Error ? err.message : 'Retrieval benchmark failed.'
      );
    } finally {
      setRunningBench(false);
    }
  };

  const handleSandboxSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!sandboxQuery.trim()) return;
    setSearchingSandbox(true);
    setBenchError(null);
    try {
      const hits = await rag.searchKnowledge(sandboxQuery, {
        mode: sandboxMode,
        topK,
        offlineMode: config.offlineMode,
      });
      setSandboxHits(hits);
    } catch (err: unknown) {
      setBenchError(err instanceof Error ? err.message : 'Query execution failed.');
    } finally {
      setSearchingSandbox(false);
    }
  };

  const chartData = benchRows
    .filter((r) => r.availableInCurrentMode)
    .map((r) => ({
      name:
        r.mode === 'bm25'
          ? 'BM25 Only'
          : r.mode === 'dense'
            ? 'Dense Only'
            : r.mode === 'hybrid_rrf'
              ? 'Hybrid (RRF)'
              : 'Hybrid + Rerank',
      'Recall@k': Number((r.meanRecallAtK * 100).toFixed(1)),
      MRR: Number((r.meanMrr * 100).toFixed(1)),
      'Context Precision': Number((r.meanContextPrecision * 100).toFixed(1)),
    }));

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Retrieval Lab — Independent RAG Pipeline Evaluation
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Isolate and benchmark section-aware chunking ({rag.getChunks().length} chunks across{' '}
          {store.getDocuments().length} AML documents) comparing BM25, Gemini Embedding 2 Dense Vector, Reciprocal Rank Fusion, and Reranking.
        </p>
      </div>

      {benchError && (
        <div className="p-4 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg text-xs text-red-700 dark:text-red-300">
          {benchError}
        </div>
      )}

      {/* Controlled Retrieval Benchmark Section */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              1. Multi-Mode Retrieval Benchmark vs. Scenario Ground-Truth Documents
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Evaluates Recall@k, Mean Reciprocal Rank (MRR), and Context Precision against each scenario&apos;s <span className="font-mono">relevant_doc_ids</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={subset}
              onChange={(e) => setSubset(e.target.value as ScenarioSubsetKey)}
              className="px-3 py-2 text-xs font-medium bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            >
              <option value="pilot">Pilot Subset (25 scenarios)</option>
              <option value="dev">Dev Split (60 scenarios)</option>
              <option value="test">Frozen Test Split (60 scenarios)</option>
            </select>

            <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
              Top-k:
              <input
                type="number"
                min={3}
                max={15}
                value={topK}
                onChange={(e) => setTopK(Math.max(3, Math.min(15, Number(e.target.value) || 6)))}
                className="w-16 px-2 py-1.5 font-mono text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
              />
            </label>

            <button
              type="button"
              disabled={runningBench}
              onClick={() => void handleRunRetrievalBenchmark()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              {runningBench ? 'Evaluating Modes...' : 'Run Retrieval Benchmark'}
            </button>
          </div>
        </div>

        {benchRows.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-md">
            No pre-filled metrics. Click &ldquo;Run Retrieval Benchmark&rdquo; above to measure actual Recall@{topK}, MRR, and Context Precision across all four retrieval pipelines.
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
            <div className="xl:col-span-3 overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-md">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500">
                    <th className="py-2.5 px-4">Retrieval Pipeline</th>
                    <th className="py-2.5 px-4 text-right">Cases</th>
                    <th className="py-2.5 px-4 text-right">Recall@{topK}</th>
                    <th className="py-2.5 px-4 text-right">MRR</th>
                    <th className="py-2.5 px-4 text-right">Context Precision</th>
                    <th className="py-2.5 px-4 text-right">Mean Latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {benchRows.map((r) => (
                    <tr key={r.mode}>
                      <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                        {r.modeLabel}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {r.availableInCurrentMode ? r.caseCount : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {r.availableInCurrentMode ? `${(r.meanRecallAtK * 100).toFixed(1)}%` : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {r.availableInCurrentMode ? `${(r.meanMrr * 100).toFixed(1)}%` : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {r.availableInCurrentMode
                          ? `${(r.meanContextPrecision * 100).toFixed(1)}%`
                          : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {r.availableInCurrentMode ? `${r.meanLatencyMs} ms` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="xl:col-span-2 h-64 border border-slate-200 dark:border-slate-800 rounded-md p-3">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={theme === 'dark' ? '#1e293b' : '#e2e8f0'} />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: theme === 'dark' ? '#0f172a' : '#ffffff',
                      borderColor: theme === 'dark' ? '#334155' : '#cbd5e1',
                      fontSize: 11,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="Recall@k" fill="#2563eb" />
                  <Bar dataKey="MRR" fill="#10b981" />
                  <Bar dataKey="Context Precision" fill="#d97706" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>

      {/* Interactive Query Rank Inspector */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            2. Interactive Passage Fusion & Rerank Inspector
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Inspect individual chunk IDs (<span className="font-mono">docId#sec#n</span>) and compare BM25 rank, Dense cosine rank, RRF score, and final Rerank score.
          </p>
        </div>

        <form onSubmit={handleSandboxSearch} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={sandboxQuery}
              onChange={(e) => setSandboxQuery(e.target.value)}
              placeholder="Enter AML typology or procedure query..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
          </div>

          <select
            value={sandboxMode}
            onChange={(e) => setSandboxMode(e.target.value as RetrievalMode)}
            className="px-3 py-2 text-xs font-medium bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
          >
            <option value="bm25">BM25 Only</option>
            <option value="dense">Dense Vector Only</option>
            <option value="hybrid_rrf">Hybrid (RRF)</option>
            <option value="hybrid_rerank">Hybrid + Rerank</option>
          </select>

          <button
            type="submit"
            disabled={searchingSandbox}
            className="px-4 py-2 text-xs font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-md hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
          >
            {searchingSandbox ? 'Searching...' : 'Retrieve Top-k'}
          </button>
        </form>

        {sandboxHits.length > 0 && (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 pt-2">
            {sandboxHits.map((p) => (
              <div key={p.chunk.chunk_id} className="py-3.5 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    <span className="font-mono text-blue-600 dark:text-blue-400 mr-2">
                      #{p.rerank_rank} · {p.chunk.chunk_id}
                    </span>
                    {p.chunk.doc_title}
                  </div>
                  <div className="font-mono tabular-nums text-slate-500">
                    Final={p.final_score.toFixed(4)} · BM25={p.bm25_score.toFixed(2)} (#
                    {p.bm25_rank ?? '—'}) · Dense={p.dense_score.toFixed(3)} (#
                    {p.dense_rank ?? '—'}) · RRF={p.rrf_score.toFixed(5)}
                  </div>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line">
                  {p.chunk.text}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
