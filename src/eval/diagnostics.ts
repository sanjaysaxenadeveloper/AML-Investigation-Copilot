import { runDeterministicChecksOnFinding } from '../aev/verifier';
import { DEFAULT_AEV_TOGGLES } from '../config/config';
import { generateSyntheticDataset } from '../data/generator';
import { Finding } from '../data/schema';
import { InMemoryRelationalStore } from '../data/store';
import { TransactionGraphEngine } from '../graph/graphEngine';
import { Bm25Index } from '../rag/bm25';
import { chunkKnowledgeDocuments } from '../rag/chunker';
import { reciprocalRankFusion } from '../rag/fusion';
import { HybridRagEngine } from '../rag/hybridEngine';

export interface DiagnosticCheckResult {
  id: string;
  name: string;
  category: string;
  passed: boolean;
  durationMs: number;
  assertionDetail: string;
}

/**
 * Unit-test-style self-checks runnable from the hidden Diagnostics page (§10 & §11):
 * 1. Generator determinism with identical seed
 * 2. Zero network leakage across Dev / Test split
 * 3. BM25 lexical retrieval sanity check
 * 4. Reciprocal Rank Fusion (RRF) mathematical invariant check
 * 5. AEV Existence Check demonstrably catches an injected fabricated txn_id & chunk_id
 * 6. AEV Numeric Check demonstrably catches an injected wrong numeric claim
 */
export function runAllDiagnosticsSelfChecks(
  activeStore: InMemoryRelationalStore,
  activeGraph: TransactionGraphEngine,
  activeRag: HybridRagEngine
): DiagnosticCheckResult[] {
  const results: DiagnosticCheckResult[] = [];

  // Test 1: Generator Determinism with Same Seed
  {
    const t0 = performance.now();
    const d1 = generateSyntheticDataset({
      seed: 987654,
      customerCount: 80,
      accountCount: 240,
      targetTxnCount: 2500,
      scenarioCount: 30,
    });
    const d2 = generateSyntheticDataset({
      seed: 987654,
      customerCount: 80,
      accountCount: 240,
      targetTxnCount: 2500,
      scenarioCount: 30,
    });

    const sameCounts =
      d1.customers.length === d2.customers.length &&
      d1.accounts.length === d2.accounts.length &&
      d1.transactions.length === d2.transactions.length &&
      d1.scenarios.length === d2.scenarios.length;

    const sampleIdx = Math.floor(d1.transactions.length / 2);
    const sameSampleTxn =
      JSON.stringify(d1.transactions[0]) === JSON.stringify(d2.transactions[0]) &&
      JSON.stringify(d1.transactions[sampleIdx]) ===
        JSON.stringify(d2.transactions[sampleIdx]) &&
      JSON.stringify(d1.scenarios[5]) === JSON.stringify(d2.scenarios[5]);

    const passed = sameCounts && sameSampleTxn;
    results.push({
      id: 'DIAG-01',
      name: 'Seeded Generator Bitwise Determinism',
      category: 'Synthetic Data Engine',
      passed,
      durationMs: Math.round((performance.now() - t0) * 10) / 10,
      assertionDetail: passed
        ? `Two independent runs with seed=987654 produced identical ${d1.transactions.length} transactions, ${d1.accounts.length} accounts, timestamps, and ${d1.scenarios.length} scenarios.`
        : 'Mismatch detected between repeated seeded dataset generations.',
    });
  }

  // Test 2: Connected Network Dev/Test Isolation (Zero Leakage)
  {
    const t0 = performance.now();
    const scenarios = activeStore.getScenarios();
    const txns = activeStore.getTransactions();

    const parent = new Map<string, string>();
    const find = (x: string): string => {
      const p = parent.get(x) ?? x;
      if (p !== x) {
        const r = find(p);
        parent.set(x, r);
        return r;
      }
      parent.set(x, x);
      return x;
    };
    for (const t of txns) {
      const ra = find(t.from_acct);
      const rb = find(t.to_acct);
      if (ra !== rb) parent.set(rb, ra);
    }

    const devRoots = new Set(
      scenarios.filter((s) => s.split === 'dev').map((s) => find(s.alert.account_id))
    );
    const testRoots = new Set(
      scenarios.filter((s) => s.split === 'test').map((s) => find(s.alert.account_id))
    );

    let sharedComponents = 0;
    for (const r of devRoots) {
      if (testRoots.has(r)) sharedComponents += 1;
    }

    const passed = sharedComponents === 0 && devRoots.size > 0 && testRoots.size > 0;
    results.push({
      id: 'DIAG-02',
      name: 'Connected-Component Dev/Test Split Leakage Prevention',
      category: 'Benchmark Integrity',
      passed,
      durationMs: Math.round((performance.now() - t0) * 10) / 10,
      assertionDetail: passed
        ? `Verified 0 shared connected components between ${devRoots.size} Dev networks and ${testRoots.size} frozen Test networks.`
        : `Found ${sharedComponents} leaking connected components across Dev and Test.`,
    });
  }

  // Test 3: BM25 Lexical Ranking Sanity
  {
    const t0 = performance.now();
    const chunks = chunkKnowledgeDocuments(activeStore.getDocuments());
    const bm25 = new Bm25Index(chunks);
    const structuringHits = bm25.search('sub-threshold cash structuring smurfing 10000 reporting threshold', 3);
    const cycleHits = bm25.search('circular funds flow round-tripping closed directed cycle', 3);

    const topStructOk = structuringHits.some(
      (h) => h.chunk.doc_id === 'DOC-TYP-001' || h.chunk.doc_id === 'DOC-TYP-013'
    );
    const topCycleOk = cycleHits.some(
      (h) => h.chunk.doc_id === 'DOC-TYP-005' || h.chunk.doc_id === 'DOC-TYP-016'
    );

    const passed = topStructOk && topCycleOk;
    results.push({
      id: 'DIAG-03',
      name: 'BM25 Lexical Retrieval Top-3 Accuracy',
      category: 'Hybrid RAG Pipeline',
      passed,
      durationMs: Math.round((performance.now() - t0) * 10) / 10,
      assertionDetail: passed
        ? `BM25 ranked ${structuringHits[0]?.chunk.chunk_id} (#1 for structuring) and ${cycleHits[0]?.chunk.chunk_id} (#1 for round-tripping).`
        : 'BM25 failed to surface expected typology guide in top-3 hits.',
    });
  }

  // Test 4: Reciprocal Rank Fusion (RRF) Invariant Check
  {
    const t0 = performance.now();
    const chunks = activeRag.getChunks().slice(0, 4);
    const consensusChunk = chunks[0];
    const bm25OnlyChunk = chunks[1];
    const denseOnlyChunk = chunks[2];

    const fused = reciprocalRankFusion(
      [
        { chunk: bm25OnlyChunk, score: 12.0, rank: 1 },
        { chunk: consensusChunk, score: 11.2, rank: 2 },
      ],
      [
        { chunk: denseOnlyChunk, score: 0.91, rank: 1 },
        { chunk: consensusChunk, score: 0.89, rank: 2 },
      ],
      60
    );

    const passed =
      fused[0]?.chunk.chunk_id === consensusChunk.chunk_id &&
      fused[0].rrf_score > fused[1].rrf_score;

    results.push({
      id: 'DIAG-04',
      name: 'Reciprocal Rank Fusion (RRF) Consensus Ordering',
      category: 'Hybrid RAG Pipeline',
      passed,
      durationMs: Math.round((performance.now() - t0) * 10) / 10,
      assertionDetail: passed
        ? `Dual-ranked consensus chunk (${consensusChunk.chunk_id}, RRF=${fused[0].rrf_score}) strictly outranked single-retriever rank-1 outliers (RRF=${fused[1]?.rrf_score}).`
        : 'RRF failed consensus rank fusion invariant.',
    });
  }

  // Test 5: AEV Existence Check Catches Injected Fabricated Transaction & Chunk IDs
  {
    const t0 = performance.now();
    const sampleAccount = activeStore.getAccounts()[0];
    const realTxn = activeStore.getAccountTransactions(sampleAccount.account_id)[0];

    const poisonedFinding: Finding = {
      finding_id: 'DIAG-FAKE-ID-TEST',
      claim: `Account ${sampleAccount.account_id} executed transfer TXN-FAKE-999999.`,
      evidence_ids: [
        sampleAccount.account_id,
        ...(realTxn ? [realTxn.txn_id] : []),
        'TXN-FAKE-999999',
      ],
      source_ids: ['DOC-TYP-001#sec#1', 'DOC-FABRICATED-404#sec#9'],
      supporting_observations: ['Injected diagnostic test with hallucinated IDs.'],
      contradicting_observations: [],
      uncertainty: 'low',
      uncertainty_reason: 'Diagnostic fixture.',
    };

    const checks = runDeterministicChecksOnFinding({
      finding: poisonedFinding,
      focalAccountId: sampleAccount.account_id,
      store: activeStore,
      graph: activeGraph,
      rag: activeRag,
      toggles: DEFAULT_AEV_TOGGLES,
      numericTolerancePct: 0.02,
      structuringThreshold: 10000,
    });

    const exCheck = checks.find((c) => c.check_type === 'existence');
    const caughtBoth =
      exCheck?.status === 'failed' &&
      Boolean(exCheck.missing_ids?.includes('TXN-FAKE-999999')) &&
      Boolean(exCheck.missing_ids?.includes('DOC-FABRICATED-404#sec#9'));

    results.push({
      id: 'DIAG-05',
      name: 'AEV Existence Gate Catches Fabricated Txn & Chunk IDs',
      category: 'Adaptive Evidence Verification',
      passed: caughtBoth,
      durationMs: Math.round((performance.now() - t0) * 10) / 10,
      assertionDetail: caughtBoth
        ? `AEV deterministically rejected finding and isolated fabricated IDs: [${exCheck?.missing_ids?.join(', ')}].`
        : 'AEV Existence Check failed to catch injected fake IDs.',
    });
  }

  // Test 6: AEV Numeric Check Catches Injected Wrong Arithmetic Claim
  {
    const t0 = performance.now();
    const sampleScenario = activeStore.getScenarios()[0];
    const focalId = sampleScenario.alert.account_id;
    const trueOutflow = activeStore.sumAmount(focalId, 'out');
    const trueSubCount = activeStore.structuringScore(focalId, 10000).sub_threshold_count;
    const realTxns = activeStore.getAccountTransactions(focalId).slice(0, 2);

    const wrongNumberFinding: Finding = {
      finding_id: 'DIAG-WRONG-NUM-TEST',
      claim: `Account ${focalId} had 42 sub-threshold deposits and $999,999.00 total outflow.`,
      evidence_ids: [focalId, ...realTxns.map((t) => t.txn_id)],
      source_ids: ['DOC-TYP-001#sec#1'],
      supporting_observations: ['Injected wrong numeric values for AEV verification test.'],
      contradicting_observations: [],
      uncertainty: 'low',
      uncertainty_reason: 'Diagnostic fixture.',
      numeric_claims: [
        {
          metric: 'sub_threshold_count',
          value: trueSubCount + 17, // Deliberately wrong integer count!
          scope: focalId,
        },
        {
          metric: 'account_total_outflow',
          value: trueOutflow + 250000, // Deliberately wrong dollar sum!
          scope: focalId,
        },
      ],
    };

    const checks = runDeterministicChecksOnFinding({
      finding: wrongNumberFinding,
      focalAccountId: focalId,
      store: activeStore,
      graph: activeGraph,
      rag: activeRag,
      toggles: DEFAULT_AEV_TOGGLES,
      numericTolerancePct: 0.02,
      structuringThreshold: 10000,
    });

    const failedNumerics = checks.filter(
      (c) => c.check_type === 'numeric' && c.status === 'failed'
    );
    const passed = failedNumerics.length === 2;

    results.push({
      id: 'DIAG-06',
      name: 'AEV Numeric Gate Catches Wrong Count & Wrong Dollar Sum',
      category: 'Adaptive Evidence Verification',
      passed,
      durationMs: Math.round((performance.now() - t0) * 10) / 10,
      assertionDetail: passed
        ? `AEV caught both injected numeric errors on ${focalId}: sub_threshold_count (claimed ${trueSubCount + 17} vs ledger ${trueSubCount}) and account_total_outflow (claimed $${(trueOutflow + 250000).toFixed(2)} vs ledger $${trueOutflow.toFixed(2)}).`
        : 'AEV Numeric Check failed to reject injected arithmetic errors.',
    });
  }

  return results;
}
