# AML Investigation Copilot

**M.Tech Dissertation Research Prototype:**  
*"An Explainable Multi-Agent RAG Framework for AML Investigation Using Transaction Graphs and Evidence-Grounded Reasoning"*

---

## 1. Research Objective & Experimental Systems

**Research Question:** Does combining specialist analytical agents, 2-hop transaction-graph analytics, and **Adaptive Evidence Verification (AEV)** improve the factual correctness, completeness, and traceability of Anti-Money Laundering (AML) alert investigations compared with single-agent RAG — and at what latency and token cost?

The application enables controlled, paired experiments across three systems using the exact same LLM, seed, synthetic ledger, knowledge corpus, and test cases:

1. **Baseline A — Single-Agent RAG:** One generalist agent receives the alert, direct account transactions, and top-$k$ retrieved AML passages, writing findings and the report in a single pass.
2. **Baseline B — Multi-Agent RAG (No Verification):** Specialist *Transaction Analyst*, *Graph Investigator*, and *Knowledge Retrieval* agents run using deterministic ledger and graph tools, merged by a *Synthesizer* without adaptive verification.
3. **Proposed — Multi-Agent RAG + Adaptive Evidence Verification (AEV):** Specialist agents plus an iterative verification loop (Existence, Numeric Re-computation, Property Support, Contradiction, and Typology Gap checks) with targeted re-retrieval and explicit separation of unresolved hypotheses.

---

## 2. Scope & Ethical Guardrails

- **Synthetic Data Only:** Modelled structurally on IBM AMLSim (~120 customers, ~300 accounts, ~6,000 transactions over 90 days, 120 network-isolated scenarios). No real customer data or banking integration is used.
- **Human-in-the-Loop Decision Support:** Outputs are investigation observations and human-review / Request-for-Information (RFI) recommendations — never criminal accusations, automated account freezes, or automated SAR filings.
- **Persistent Disclaimer:** *"Risk signals are not proof of criminal activity. For human review only."*
- **Strict Separation of Detection vs. Explanation:** Quantitative calculations, velocity bursts, sub-threshold counts, pass-through ratios, and graph cycle/relay searches are 100% deterministic TypeScript tools; the LLM only interprets tool outputs and is audited by AEV.

---

## 3. Setup & Running Locally / in AI Studio

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Environment configuration:**
   - In Google AI Studio Build, `GEMINI_API_KEY` is injected automatically on the Express server (`server.ts`) from **Settings > Secrets**. Never expose or hardcode API keys in client code.
   - If running without an API key, toggle **Demo (Offline) Mode** in the top header or **Settings** page. Offline runs use a deterministic rule-based stand-in + BM25 retrieval and are clearly watermarked *"offline simulation — not for dissertation results"*.
3. **Start full-stack server (Port 3000):**
   ```bash
   npm run dev
   ```

---

## 4. Reproducing a Dissertation Experiment

1. Open **Data & Knowledge** to confirm the PRNG seed (default `20260420`) and inspect the 120 scenarios partitioned by connected transaction network (`60 Dev` / `60 Frozen Test`, zero cross-split edge leakage) and the 65 original synthetic AML knowledge documents.
2. Open **Settings** to confirm the shared generation model (`gemini-helium`), dense embedding model (`gemini-embedding-2`), locked deterministic seed (`Temperature 0`), and AEV budgets (`Max Iterations = 3`, `Max Extra LLM Calls = 8`).
3. Open **Retrieval Lab** and click **Run Retrieval Benchmark** to compare `BM25 Only`, `Dense Vector Only`, `Hybrid (RRF)`, and `Hybrid + Rerank` on Recall@$k$, MRR, and Context Precision.
4. Open **Experiments**, select `Baseline A`, `Baseline B`, and `Proposed — Multi-Agent + AEV` (plus optional AEV component ablations), choose `Pilot Subset (25)` or `Frozen Test Split (60)`, and click **Run Experiment**.
5. Open **Results & Ablations** to view means with **95% percentile bootstrap confidence intervals**, efficiency frontier scatter plots, component ablation deltas, and two-sided **paired sign-flip permutation $p$-values**, then export the raw CSV and full JSON reproducibility bundle.
6. Press **`Shift + Alt + D`** (or click **Open Self-Check Diagnostics** on the **About / Methodology** page) to execute the live unit-test suite proving seeded determinism, zero split leakage, BM25/RRF invariants, and AEV catching injected fabricated transaction IDs (`TXN-FAKE-999999`) and wrong numeric claims.

---

## 5. Known Limitations

1. **Synthetic Distribution Gap:** While seeded typologies include 8 laundering topologies, 5 hard-negative commercial/personal look-alikes (payroll, rent fan-in, merchant card settlements, family remittances, property escrow), and explicit business-velocity contradiction cases, synthetic data cannot replicate real-world adversarial evasion drift.
2. **Interpretive Judge Boundaries:** While existence, numeric, and structural predicates are verified deterministically, qualitative prose alignment uses an `llm_judged` check over cited chunks and is explicitly segregated so it is never counted as independent deterministic verification.
3. **Browser Memory Ceiling:** In-memory relational and `graphology` indexes scale smoothly to ~50,000 transactions in browser tabs; multi-million-edge enterprise ledgers require server-side distributed graph stores.
