import React from 'react';
import {
  SCOPE_DISCLAIMER,
  SYNTHETIC_DATA_DISCLAIMER,
} from '../../config/config';
import { useApp } from '../context/AppContext';
import { ShieldCheck, Terminal } from 'lucide-react';

export const AboutMethodologyPage: React.FC = () => {
  const { setActivePage } = useApp();

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
            M.Tech Dissertation Research Prototype
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 mt-1 text-balance">
            An Explainable Multi-Agent RAG Framework for AML Investigation Using Transaction Graphs and Evidence-Grounded Reasoning
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setActivePage('diagnostics')}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Terminal className="w-3.5 h-3.5" />
          Open Self-Check Diagnostics
        </button>
      </div>

      {/* Research Question & Controlled Hypothesis */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          1. Research Question & Experimental Design
        </h2>
        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          <strong>Primary Research Question:</strong> Does combining specialist analytical agents, 2-hop transaction-graph analytics, and <strong>Adaptive Evidence Verification (AEV)</strong> improve the factual grounding, citation validity, completeness, and contradiction handling of AML investigations compared with single-agent RAG — and at what latency and token cost?
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 text-xs">
          <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md space-y-1">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              Baseline A — Single-Agent RAG
            </div>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              One generalist agent receives the alert, direct focal transactions, and top-k retrieved AML passages, producing findings and the report in a single pass.
            </p>
          </div>
          <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md space-y-1">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              Baseline B — Multi-Agent RAG (No AEV)
            </div>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Transaction Analyst, Graph Investigator (2-hop ego graph, cycles, scatter-gather, layering), and Knowledge Agent run and merge via a Synthesizer without verification.
            </p>
          </div>
          <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-blue-300 dark:border-blue-800 rounded-md space-y-1">
            <div className="font-semibold text-blue-700 dark:text-blue-300">
              Proposed — Multi-Agent RAG + AEV
            </div>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Core dissertation contribution: adds the iterative deterministic & bounded-LLM verification loop with targeted re-retrieval and explicit separation of unresolved hypotheses.
            </p>
          </div>
        </div>
      </div>

      {/* SVG Diagram 1: Overall Multi-Agent + Hybrid RAG System Architecture */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          2. System Architecture Diagram
        </h2>
        <div className="w-full overflow-x-auto">
          <svg
            viewBox="0 0 880 300"
            className="w-full min-w-[680px] h-auto text-slate-800 dark:text-slate-200"
            role="img"
            aria-label="Multi-Agent Hybrid RAG and AEV System Architecture Diagram"
          >
            <defs>
              <marker
                id="arrow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#3b82f6" />
              </marker>
            </defs>

            {/* Input Alert Box */}
            <rect x="16" y="105" width="125" height="90" rx="8" fill="none" stroke="#64748b" strokeWidth="1.5" />
            <text x="78" y="138" textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor">
              Rule Alert
            </text>
            <text x="78" y="156" textAnchor="middle" fontSize="10" fill="#64748b">
              Deterministic
            </text>
            <text x="78" y="172" textAnchor="middle" fontSize="10" fill="#64748b">
              Ledger Trigger
            </text>

            {/* Orchestrator */}
            <rect x="175" y="95" width="130" height="110" rx="8" fill="none" stroke="#2563eb" strokeWidth="2" />
            <text x="240" y="135" textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor">
              State-Machine
            </text>
            <text x="240" y="152" textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor">
              Orchestrator
            </text>
            <text x="240" y="172" textAnchor="middle" fontSize="10" fill="#64748b">
              Budgets + Audit Log
            </text>

            {/* 3 Specialist Agents */}
            <rect x="350" y="20" width="175" height="66" rx="8" fill="none" stroke="#64748b" strokeWidth="1.5" />
            <text x="437" y="47" textAnchor="middle" fontSize="11" fontWeight="600" fill="currentColor">
              Transaction Analyst Agent
            </text>
            <text x="437" y="65" textAnchor="middle" fontSize="10" fill="#64748b">
              Velocity · Structuring · Ratios
            </text>

            <rect x="350" y="117" width="175" height="66" rx="8" fill="none" stroke="#64748b" strokeWidth="1.5" />
            <text x="437" y="144" textAnchor="middle" fontSize="11" fontWeight="600" fill="currentColor">
              Graph Investigator Agent
            </text>
            <text x="437" y="162" textAnchor="middle" fontSize="10" fill="#64748b">
              Cycles · Scatter-Gather · Hops
            </text>

            <rect x="350" y="214" width="175" height="66" rx="8" fill="none" stroke="#64748b" strokeWidth="1.5" />
            <text x="437" y="241" textAnchor="middle" fontSize="11" fontWeight="600" fill="currentColor">
              Knowledge Retrieval Agent
            </text>
            <text x="437" y="259" textAnchor="middle" fontSize="10" fill="#64748b">
              BM25 + Dense + RRF + Rerank
            </text>

            {/* AEV Verifier */}
            <rect x="570" y="85" width="145" height="130" rx="8" fill="none" stroke="#10b981" strokeWidth="2" />
            <text x="642" y="118" textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor">
              AEV Verifier
            </text>
            <text x="642" y="138" textAnchor="middle" fontSize="10" fill="#64748b">
              1. Existence Gate
            </text>
            <text x="642" y="153" textAnchor="middle" fontSize="10" fill="#64748b">
              2. Numeric Recompute
            </text>
            <text x="642" y="168" textAnchor="middle" fontSize="10" fill="#64748b">
              3. Support & Contra.
            </text>
            <text x="642" y="183" textAnchor="middle" fontSize="10" fill="#64748b">
              4. Gap Re-Retrieval
            </text>

            {/* Final Report */}
            <rect x="750" y="100" width="115" height="100" rx="8" fill="none" stroke="#64748b" strokeWidth="1.5" />
            <text x="807" y="135" textAnchor="middle" fontSize="11" fontWeight="600" fill="currentColor">
              Verified Report
            </text>
            <text x="807" y="153" textAnchor="middle" fontSize="10" fill="#64748b">
              Observations vs.
            </text>
            <text x="807" y="168" textAnchor="middle" fontSize="10" fill="#64748b">
              Hypotheses & RFI
            </text>

            {/* Connectors */}
            <line x1="141" y1="150" x2="172" y2="150" stroke="#3b82f6" strokeWidth="1.5" markerEnd="url(#arrow)" />
            <line x1="305" y1="125" x2="347" y2="55" stroke="#3b82f6" strokeWidth="1.5" markerEnd="url(#arrow)" />
            <line x1="305" y1="150" x2="347" y2="150" stroke="#3b82f6" strokeWidth="1.5" markerEnd="url(#arrow)" />
            <line x1="305" y1="175" x2="347" y2="245" stroke="#3b82f6" strokeWidth="1.5" markerEnd="url(#arrow)" />

            <line x1="525" y1="55" x2="568" y2="120" stroke="#3b82f6" strokeWidth="1.5" markerEnd="url(#arrow)" />
            <line x1="525" y1="150" x2="568" y2="150" stroke="#3b82f6" strokeWidth="1.5" markerEnd="url(#arrow)" />
            <line x1="525" y1="245" x2="568" y2="180" stroke="#3b82f6" strokeWidth="1.5" markerEnd="url(#arrow)" />

            <line x1="715" y1="150" x2="747" y2="150" stroke="#10b981" strokeWidth="1.8" markerEnd="url(#arrow)" />
          </svg>
        </div>
      </div>

      {/* SVG Diagram 2: Adaptive Evidence Verification (AEV) Loop */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          3. Adaptive Evidence Verification (AEV) Loop Specification
        </h2>
        <div className="w-full overflow-x-auto">
          <svg
            viewBox="0 0 880 185"
            className="w-full min-w-[680px] h-auto text-slate-800 dark:text-slate-200"
            role="img"
            aria-label="Adaptive Evidence Verification Feedback Loop Diagram"
          >
            <rect x="15" y="35" width="135" height="65" rx="6" fill="none" stroke="#64748b" strokeWidth="1.5" />
            <text x="82" y="63" textAnchor="middle" fontSize="11" fontWeight="600" fill="currentColor">
              Candidate Findings
            </text>
            <text x="82" y="80" textAnchor="middle" fontSize="10" fill="#64748b">
              Strict JSON Schema
            </text>

            <rect x="180" y="35" width="160" height="65" rx="6" fill="none" stroke="#2563eb" strokeWidth="1.5" />
            <text x="260" y="60" textAnchor="middle" fontSize="11" fontWeight="600" fill="currentColor">
              Existence & Numeric
            </text>
            <text x="260" y="78" textAnchor="middle" fontSize="10" fill="#64748b">
              100% Deterministic Tools
            </text>

            <rect x="370" y="35" width="165" height="65" rx="6" fill="none" stroke="#2563eb" strokeWidth="1.5" />
            <text x="452" y="60" textAnchor="middle" fontSize="11" fontWeight="600" fill="currentColor">
              Support, Contra & Gap
            </text>
            <text x="452" y="78" textAnchor="middle" fontSize="10" fill="#64748b">
              Predicates + Checklist
            </text>

            <rect x="565" y="35" width="140" height="65" rx="6" fill="none" stroke="#d97706" strokeWidth="1.5" />
            <text x="635" y="60" textAnchor="middle" fontSize="11" fontWeight="600" fill="currentColor">
              Stopping Gate
            </text>
            <text x="635" y="78" textAnchor="middle" fontSize="10" fill="#64748b">
              Pass / Budget / Stall
            </text>

            <rect x="735" y="35" width="130" height="65" rx="6" fill="none" stroke="#10b981" strokeWidth="1.8" />
            <text x="800" y="60" textAnchor="middle" fontSize="11" fontWeight="600" fill="currentColor">
              Segregated Output
            </text>
            <text x="800" y="78" textAnchor="middle" fontSize="10" fill="#64748b">
              Verified vs Hypothesis
            </text>

            {/* Targeted Re-Retrieval Feedback Arc */}
            <rect x="315" y="128" width="250" height="42" rx="6" fill="none" stroke="#d97706" strokeDasharray="4 3" strokeWidth="1.5" />
            <text x="440" y="153" textAnchor="middle" fontSize="11" fontWeight="600" fill="currentColor">
              Targeted Re-Retrieval & Affected-Only Repair
            </text>

            <line x1="150" y1="67" x2="177" y2="67" stroke="#3b82f6" strokeWidth="1.5" markerEnd="url(#arrow)" />
            <line x1="340" y1="67" x2="367" y2="67" stroke="#3b82f6" strokeWidth="1.5" markerEnd="url(#arrow)" />
            <line x1="535" y1="67" x2="562" y2="67" stroke="#3b82f6" strokeWidth="1.5" markerEnd="url(#arrow)" />
            <line x1="705" y1="67" x2="732" y2="67" stroke="#10b981" strokeWidth="1.5" markerEnd="url(#arrow)" />

            <path d="M 635 100 L 635 149 L 568 149" fill="none" stroke="#d97706" strokeWidth="1.5" markerEnd="url(#arrow)" />
            <path d="M 315 149 L 260 149 L 260 103" fill="none" stroke="#d97706" strokeWidth="1.5" markerEnd="url(#arrow)" />
          </svg>
        </div>
      </div>

      {/* Scope Guardrails & Limitations */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-blue-600" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            4. Scope Guardrails & Known Dissertation Limitations
          </h2>
        </div>
        <ul className="list-disc list-inside space-y-2 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
          <li>
            <strong>Non-Accusatory Human-in-the-Loop Mandate:</strong> {SCOPE_DISCLAIMER} The system produces structured investigation summaries and Request-for-Information (RFI) recommendations — never automated account freezes or automated SAR filings.
          </li>
          <li>
            <strong>Synthetic Data & Privacy:</strong> {SYNTHETIC_DATA_DISCLAIMER} All 65 built-in AML knowledge documents and historical cases are originally authored synthetic texts (`synthetic://doc/...`).
          </li>
          <li>
            <strong>Separation of Detection vs. Explanation:</strong> Quantitative anomaly metrics, cycle search, and numeric checks are 100% deterministic TypeScript computations; the LLM is restricted strictly to structured synthesis, policy mapping, and clearly tagged `llm_judged` interpretive checks.
          </li>
          <li>
            <strong>Known Limitations:</strong> Synthetic typologies cannot capture the full adversarial drift of real banking traffic; interpretive `llm_judged` checks share model family priors with specialist agents and are therefore never counted as independent deterministic verification.
          </li>
        </ul>
      </div>
    </div>
  );
};
