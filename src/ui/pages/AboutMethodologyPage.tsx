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
      <div className="border-b border-stone-200 dark:border-stone-800 pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-mono text-mc-red dark:text-mc-gold">
            M.Tech Dissertation Research Prototype
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-100 mt-1 text-balance">
            An Explainable Multi-Agent RAG Framework for AML Investigation Using Transaction Graphs and Evidence-Grounded Reasoning
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setActivePage('diagnostics')}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Terminal className="w-3.5 h-3.5 text-mc-orange" />
          Open Self-Check Diagnostics
        </button>
      </div>

      {/* Research Question & Controlled Hypothesis */}
      <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg p-6 space-y-4">
        <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
          1. Research Question & Experimental Design
        </h2>
        <p className="text-sm text-stone-700 dark:text-stone-300 leading-relaxed">
          <strong>Primary Research Question:</strong> Does combining specialist analytical agents, 2-hop transaction-graph analytics, and <strong>Adaptive Evidence Verification (AEV)</strong> improve the factual grounding, citation validity, completeness, and contradiction handling of AML investigations compared with single-agent RAG — and at what latency and token cost?
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 text-xs">
          <div className="p-4 bg-stone-50 dark:bg-mc-obsidian border border-stone-200 dark:border-stone-800 rounded-md space-y-1">
            <div className="font-semibold text-stone-900 dark:text-stone-100">
              Baseline A — Single-Agent RAG
            </div>
            <p className="text-stone-600 dark:text-stone-400 leading-relaxed">
              One generalist agent receives the alert, direct focal transactions, and top-k retrieved AML passages, producing findings and the report in a single pass.
            </p>
          </div>
          <div className="p-4 bg-stone-50 dark:bg-mc-obsidian border border-stone-200 dark:border-stone-800 rounded-md space-y-1">
            <div className="font-semibold text-stone-900 dark:text-stone-100">
              Baseline B — Multi-Agent RAG (No AEV)
            </div>
            <p className="text-stone-600 dark:text-stone-400 leading-relaxed">
              Transaction Analyst, Graph Investigator (2-hop ego graph, cycles, scatter-gather, layering), and Knowledge Agent run and merge via a Synthesizer without verification.
            </p>
          </div>
          <div className="p-4 bg-mc-orange/8 dark:bg-mc-orange/12 border border-mc-orange/50 dark:border-mc-orange/60 rounded-md space-y-1">
            <div className="font-semibold text-mc-red dark:text-mc-gold">
              Proposed — Multi-Agent RAG + AEV
            </div>
            <p className="text-stone-600 dark:text-stone-400 leading-relaxed">
              Core dissertation contribution: adds the iterative deterministic & bounded-LLM verification loop with targeted re-retrieval and explicit separation of unresolved hypotheses.
            </p>
          </div>
        </div>
      </div>

      {/* SVG Diagram 1: Overall Multi-Agent + Hybrid RAG System Architecture */}
      <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg p-6 space-y-4">
        <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
          2. System Architecture Diagram
        </h2>
        <div className="w-full overflow-x-auto">
          <svg
            viewBox="0 0 880 300"
            className="w-full min-w-[680px] h-auto text-stone-800 dark:text-stone-200"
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
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#FF5F00" />
              </marker>
            </defs>

            {/* Input Alert Box */}
            <rect x="16" y="105" width="125" height="90" rx="8" fill="none" stroke="#78716C" strokeWidth="1.5" />
            <text x="78" y="138" textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor">
              Rule Alert
            </text>
            <text x="78" y="156" textAnchor="middle" fontSize="10" fill="#78716C">
              Deterministic
            </text>
            <text x="78" y="172" textAnchor="middle" fontSize="10" fill="#78716C">
              Ledger Trigger
            </text>

            {/* Orchestrator */}
            <rect x="175" y="95" width="130" height="110" rx="8" fill="none" stroke="#FF5F00" strokeWidth="2" />
            <text x="240" y="135" textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor">
              State-Machine
            </text>
            <text x="240" y="152" textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor">
              Orchestrator
            </text>
            <text x="240" y="172" textAnchor="middle" fontSize="10" fill="#78716C">
              Budgets + Audit Log
            </text>

            {/* 3 Specialist Agents */}
            <rect x="350" y="20" width="175" height="66" rx="8" fill="none" stroke="#78716C" strokeWidth="1.5" />
            <text x="437" y="47" textAnchor="middle" fontSize="11" fontWeight="600" fill="currentColor">
              Transaction Analyst Agent
            </text>
            <text x="437" y="65" textAnchor="middle" fontSize="10" fill="#78716C">
              Velocity · Structuring · Ratios
            </text>

            <rect x="350" y="117" width="175" height="66" rx="8" fill="none" stroke="#78716C" strokeWidth="1.5" />
            <text x="437" y="144" textAnchor="middle" fontSize="11" fontWeight="600" fill="currentColor">
              Graph Investigator Agent
            </text>
            <text x="437" y="162" textAnchor="middle" fontSize="10" fill="#78716C">
              Cycles · Scatter-Gather · Hops
            </text>

            <rect x="350" y="214" width="175" height="66" rx="8" fill="none" stroke="#78716C" strokeWidth="1.5" />
            <text x="437" y="241" textAnchor="middle" fontSize="11" fontWeight="600" fill="currentColor">
              Knowledge Retrieval Agent
            </text>
            <text x="437" y="259" textAnchor="middle" fontSize="10" fill="#78716C">
              BM25 + Dense + RRF + Rerank
            </text>

            {/* AEV Verifier */}
            <rect x="570" y="85" width="145" height="130" rx="8" fill="none" stroke="#EB001B" strokeWidth="2" />
            <text x="642" y="118" textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor">
              AEV Verifier
            </text>
            <text x="642" y="138" textAnchor="middle" fontSize="10" fill="#78716C">
              1. Existence Gate
            </text>
            <text x="642" y="153" textAnchor="middle" fontSize="10" fill="#78716C">
              2. Numeric Recompute
            </text>
            <text x="642" y="168" textAnchor="middle" fontSize="10" fill="#78716C">
              3. Support & Contra.
            </text>
            <text x="642" y="183" textAnchor="middle" fontSize="10" fill="#78716C">
              4. Gap Re-Retrieval
            </text>

            {/* Final Report */}
            <rect x="750" y="100" width="115" height="100" rx="8" fill="none" stroke="#F79E1B" strokeWidth="1.8" />
            <text x="807" y="135" textAnchor="middle" fontSize="11" fontWeight="600" fill="currentColor">
              Verified Report
            </text>
            <text x="807" y="153" textAnchor="middle" fontSize="10" fill="#78716C">
              Observations vs.
            </text>
            <text x="807" y="168" textAnchor="middle" fontSize="10" fill="#78716C">
              Hypotheses & RFI
            </text>

            {/* Connectors */}
            <line x1="141" y1="150" x2="172" y2="150" stroke="#FF5F00" strokeWidth="1.5" markerEnd="url(#arrow)" />
            <line x1="305" y1="125" x2="347" y2="55" stroke="#FF5F00" strokeWidth="1.5" markerEnd="url(#arrow)" />
            <line x1="305" y1="150" x2="347" y2="150" stroke="#FF5F00" strokeWidth="1.5" markerEnd="url(#arrow)" />
            <line x1="305" y1="175" x2="347" y2="245" stroke="#FF5F00" strokeWidth="1.5" markerEnd="url(#arrow)" />

            <line x1="525" y1="55" x2="568" y2="120" stroke="#FF5F00" strokeWidth="1.5" markerEnd="url(#arrow)" />
            <line x1="525" y1="150" x2="568" y2="150" stroke="#FF5F00" strokeWidth="1.5" markerEnd="url(#arrow)" />
            <line x1="525" y1="245" x2="568" y2="180" stroke="#FF5F00" strokeWidth="1.5" markerEnd="url(#arrow)" />

            <line x1="715" y1="150" x2="747" y2="150" stroke="#EB001B" strokeWidth="1.8" markerEnd="url(#arrow)" />
          </svg>
        </div>
      </div>

      {/* SVG Diagram 2: Adaptive Evidence Verification (AEV) Loop */}
      <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg p-6 space-y-4">
        <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
          3. Adaptive Evidence Verification (AEV) Loop Specification
        </h2>
        <div className="w-full overflow-x-auto">
          <svg
            viewBox="0 0 880 185"
            className="w-full min-w-[680px] h-auto text-stone-800 dark:text-stone-200"
            role="img"
            aria-label="Adaptive Evidence Verification Feedback Loop Diagram"
          >
            <rect x="15" y="35" width="135" height="65" rx="6" fill="none" stroke="#78716C" strokeWidth="1.5" />
            <text x="82" y="63" textAnchor="middle" fontSize="11" fontWeight="600" fill="currentColor">
              Candidate Findings
            </text>
            <text x="82" y="80" textAnchor="middle" fontSize="10" fill="#78716C">
              Strict JSON Schema
            </text>

            <rect x="180" y="35" width="160" height="65" rx="6" fill="none" stroke="#EB001B" strokeWidth="1.5" />
            <text x="260" y="60" textAnchor="middle" fontSize="11" fontWeight="600" fill="currentColor">
              Existence & Numeric
            </text>
            <text x="260" y="78" textAnchor="middle" fontSize="10" fill="#78716C">
              100% Deterministic Tools
            </text>

            <rect x="370" y="35" width="165" height="65" rx="6" fill="none" stroke="#FF5F00" strokeWidth="1.5" />
            <text x="452" y="60" textAnchor="middle" fontSize="11" fontWeight="600" fill="currentColor">
              Support, Contra & Gap
            </text>
            <text x="452" y="78" textAnchor="middle" fontSize="10" fill="#78716C">
              Predicates + Checklist
            </text>

            <rect x="565" y="35" width="140" height="65" rx="6" fill="none" stroke="#F79E1B" strokeWidth="1.5" />
            <text x="635" y="60" textAnchor="middle" fontSize="11" fontWeight="600" fill="currentColor">
              Stopping Gate
            </text>
            <text x="635" y="78" textAnchor="middle" fontSize="10" fill="#78716C">
              Pass / Budget / Stall
            </text>

            <rect x="735" y="35" width="130" height="65" rx="6" fill="none" stroke="#10B981" strokeWidth="1.8" />
            <text x="800" y="60" textAnchor="middle" fontSize="11" fontWeight="600" fill="currentColor">
              Segregated Output
            </text>
            <text x="800" y="78" textAnchor="middle" fontSize="10" fill="#78716C">
              Verified vs Hypothesis
            </text>

            {/* Targeted Re-Retrieval Feedback Arc */}
            <rect x="315" y="128" width="250" height="42" rx="6" fill="none" stroke="#F79E1B" strokeDasharray="4 3" strokeWidth="1.5" />
            <text x="440" y="153" textAnchor="middle" fontSize="11" fontWeight="600" fill="currentColor">
              Targeted Re-Retrieval & Affected-Only Repair
            </text>

            <line x1="150" y1="67" x2="177" y2="67" stroke="#FF5F00" strokeWidth="1.5" markerEnd="url(#arrow)" />
            <line x1="340" y1="67" x2="367" y2="67" stroke="#FF5F00" strokeWidth="1.5" markerEnd="url(#arrow)" />
            <line x1="535" y1="67" x2="562" y2="67" stroke="#FF5F00" strokeWidth="1.5" markerEnd="url(#arrow)" />
            <line x1="705" y1="67" x2="732" y2="67" stroke="#10B981" strokeWidth="1.5" markerEnd="url(#arrow)" />

            <path d="M 635 100 L 635 149 L 568 149" fill="none" stroke="#F79E1B" strokeWidth="1.5" markerEnd="url(#arrow)" />
            <path d="M 315 149 L 260 149 L 260 103" fill="none" stroke="#F79E1B" strokeWidth="1.5" markerEnd="url(#arrow)" />
          </svg>
        </div>
      </div>

      {/* Scope Guardrails & Limitations */}
      <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-mc-orange" />
          <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
            4. Scope Guardrails & Known Dissertation Limitations
          </h2>
        </div>
        <ul className="list-disc list-inside space-y-2 text-xs text-stone-700 dark:text-stone-300 leading-relaxed">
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
