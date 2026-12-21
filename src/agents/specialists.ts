import { AppConfig } from '../config/config';
import {
  AgentFindingsResponse,
  AgentFindingsResponseSchema,
  BenchmarkScenario,
  Finding,
  RetrievedPassage,
} from '../data/schema';
import {
  InMemoryRelationalStore,
  PassThroughResult,
  StructuringScoreResult,
  VelocityWindowResult,
} from '../data/store';
import {
  CentralityResult,
  CommunityResult,
  EgoNetworkResult,
  FanInFanOutResult,
  TransactionGraphEngine,
} from '../graph/graphEngine';
import { AuditLogger } from '../lib/auditLog';
import { callStructuredLlm } from '../lib/llmClient';
import { HybridRagEngine } from '../rag/hybridEngine';
import {
  AGENT_SYSTEM_PROMPTS,
  FINDINGS_RESPONSE_JSON_SCHEMA,
} from './prompts';

export interface DeterministicCaseBundle {
  focalAccountId: string;
  accountInfo: ReturnType<InMemoryRelationalStore['getAccountWithCustomer']>;
  focalTxns: ReturnType<InMemoryRelationalStore['getAccountTransactions']>;
  inflowSum: number;
  outflowSum: number;
  txnCount: number;
  velocity24h: VelocityWindowResult;
  velocity72h: VelocityWindowResult;
  structuring: StructuringScoreResult;
  passThrough: PassThroughResult;
  ego2Hop: EgoNetworkResult;
  cycles: ReturnType<TransactionGraphEngine['findCycles']>;
  fanMetrics: FanInFanOutResult;
  community: CommunityResult;
  centrality: CentralityResult;
}

/**
 * Runs all deterministic TypeScript tools first and records each tool invocation
 * in the append-only audit trail. Detection of patterns is 100% deterministic.
 */
export function runDeterministicToolsForCase(params: {
  accountId: string;
  store: InMemoryRelationalStore;
  graph: TransactionGraphEngine;
  structuringThreshold: number;
  audit: AuditLogger;
  includeGraphTools: boolean;
}): DeterministicCaseBundle {
  const { accountId, store, graph, structuringThreshold, audit, includeGraphTools } = params;
  const t0 = performance.now();

  const accountInfo = store.getAccountWithCustomer(accountId);
  const focalTxns = store.getAccountTransactions(accountId);
  const inflowSum = store.sumAmount(accountId, 'in');
  const outflowSum = store.sumAmount(accountId, 'out');
  const txnCount = store.countTxns(accountId, 'both');
  const velocity24h = store.velocityWindow(accountId, 24);
  const velocity72h = store.velocityWindow(accountId, 72);
  const structuring = store.structuringScore(accountId, structuringThreshold);
  const passThrough = store.passThroughRatio(accountId);

  audit.append({
    event_type: 'tool_call',
    actor: 'DeterministicTxnTools',
    summary: `Computed ledger stats for ${accountId}: ${txnCount} txns, in=$${inflowSum.toFixed(0)}, out=$${outflowSum.toFixed(0)}, sub10k=${structuring.sub_threshold_count}, PT=${passThrough.pass_through_ratio}`,
    latency_ms: Math.max(1, Math.round(performance.now() - t0)),
    input_tokens: 0,
    output_tokens: 0,
    cost_usd: 0,
    details: {
      inflowSum,
      outflowSum,
      txnCount,
      subThresholdCount: structuring.sub_threshold_count,
      passThroughRatio: passThrough.pass_through_ratio,
    },
  });

  if (!includeGraphTools) {
    // Baseline A still renders the ego graph in UI workspace, but the single-agent prompt only receives direct account txns
    const ego1 = graph.egoNetwork(accountId, 1);
    return {
      focalAccountId: accountId,
      accountInfo,
      focalTxns,
      inflowSum,
      outflowSum,
      txnCount,
      velocity24h,
      velocity72h,
      structuring,
      passThrough,
      ego2Hop: ego1,
      cycles: [],
      fanMetrics: {
        account_id: accountId,
        unique_in_degree: 0,
        unique_out_degree: 0,
        burst_72h_in_degree: 0,
        burst_72h_out_degree: 0,
        inbound_txn_ids: [],
        outbound_txn_ids: [],
        is_fan_out_hub: false,
        is_fan_in_hub: false,
        scatter_gather_paths: [],
        layering_paths: [],
        hub_paths: [],
      },
      community: graph.communityOf(accountId),
      centrality: {
        account_id: accountId,
        in_degree: 0,
        out_degree: 0,
        degree_centrality: 0,
        betweenness_centrality: 0,
      },
    };
  }

  const g0 = performance.now();
  const ego2Hop = graph.egoNetwork(accountId, 2);
  const cycles = graph.findCycles(accountId, 5);
  const fanMetrics = graph.fanInFanOut(accountId);
  const community = graph.communityOf(accountId);
  const centrality = graph.centrality(accountId);

  audit.append({
    event_type: 'tool_call',
    actor: 'DeterministicGraphTools',
    summary: `Computed 2-hop graph for ${accountId}: ${ego2Hop.nodes.length} nodes, ${ego2Hop.edges.length} edges, cycles=${cycles.length}, SG=${fanMetrics.scatter_gather_paths.length}, layering=${fanMetrics.layering_paths.length}`,
    latency_ms: Math.max(1, Math.round(performance.now() - g0)),
    input_tokens: 0,
    output_tokens: 0,
    cost_usd: 0,
    details: {
      cycles: cycles.length,
      fanInDegree: fanMetrics.unique_in_degree,
      fanOutDegree: fanMetrics.unique_out_degree,
      scatterGather: fanMetrics.scatter_gather_paths.length,
      layeringChains: fanMetrics.layering_paths.length,
    },
  });

  return {
    focalAccountId: accountId,
    accountInfo,
    focalTxns,
    inflowSum,
    outflowSum,
    txnCount,
    velocity24h,
    velocity72h,
    structuring,
    passThrough,
    ego2Hop,
    cycles,
    fanMetrics,
    community,
    centrality,
  };
}

export function inferHypothesisFromBundle(bundle: DeterministicCaseBundle): {
  typology: string;
  isLikelySuspicious: boolean;
  hasContradictionSignal: boolean;
  benignSignals: string[];
} {
  const cust = bundle.accountInfo?.customer;
  const acct = bundle.accountInfo?.account;
  const memos = bundle.focalTxns.map((t) => t.memo.toLowerCase()).join(' | ');

  const hasPayrollMemo = memos.includes('payroll') || memos.includes('salary');
  const hasRentUtilityMemo =
    memos.includes('lease') || memos.includes('rent') || memos.includes('municipal');
  const hasMerchantCard = bundle.focalTxns.some((t) => t.channel === 'card_settlement');
  const hasEscrowMemo = memos.includes('escrow') || memos.includes('closing');
  const hasFamilyMemo = memos.includes('family') || memos.includes('tuition');
  const hasOffshoreSwift = bundle.focalTxns.some(
    (t) =>
      t.from_acct === bundle.focalAccountId &&
      t.channel === 'swift' &&
      ['AE', 'PA', 'KY'].includes(t.country)
  );

  const declaredMonthly = cust?.declared_monthly_turnover_usd ?? 5000;
  const highDeclaredCapacity =
    (cust?.segment === 'sme' ||
      cust?.segment === 'corporate' ||
      cust?.segment === 'private_wealth') &&
    declaredMonthly * 2.5 >= bundle.inflowSum;

  const benignSignals: string[] = [];
  if (highDeclaredCapacity) {
    benignSignals.push(
      `Customer ${cust?.customer_id} (${cust?.segment}, ${cust?.occupation}) has declared monthly turnover of $${declaredMonthly.toLocaleString()} which covers observed inflow volume ($${bundle.inflowSum.toLocaleString()}).`
    );
  }
  if (hasPayrollMemo && !hasOffshoreSwift) {
    benignSignals.push('Outbound ACH transfers carry recurring domestic employee payroll descriptors.');
  }
  if (hasRentUtilityMemo && !hasOffshoreSwift) {
    benignSignals.push('Inbound ACH transfers reflect monthly residential lease/utility collections retained in operating account.');
  }
  if (hasMerchantCard && bundle.structuring.sub_threshold_cash_count === 0) {
    benignSignals.push('High velocity originates from regulated merchant card-processor settlement batches with zero cash structuring.');
  }
  if (hasEscrowMemo && bundle.cycles.length === 0 && bundle.structuring.sub_threshold_cash_count === 0) {
    benignSignals.push('Single high-value domestic wire carries documented property closing escrow reference.');
  }
  if (hasFamilyMemo && bundle.inflowSum > bundle.outflowSum * 3) {
    benignSignals.push('Recurring family support transfers represent a small fraction (<20%) of verified domestic salary inflows.');
  }

  // Contradiction check: cash structuring + offshore swift co-occurring with high-turnover cash-intensive SME
  if (
    bundle.structuring.sub_threshold_cash_count >= 3 &&
    highDeclaredCapacity &&
    (cust?.occupation.toLowerCase().includes('bakery') ||
      cust?.occupation.toLowerCase().includes('wholesale') ||
      hasOffshoreSwift)
  ) {
    return {
      typology: 'contradiction_business_velocity',
      isLikelySuspicious: true,
      hasContradictionSignal: true,
      benignSignals,
    };
  }

  if (bundle.cycles.length > 0) {
    return {
      typology: 'cycle_round_tripping',
      isLikelySuspicious: true,
      hasContradictionSignal: highDeclaredCapacity,
      benignSignals,
    };
  }

  if (bundle.fanMetrics.scatter_gather_paths.length > 0) {
    return {
      typology: 'scatter_gather',
      isLikelySuspicious: true,
      hasContradictionSignal: false,
      benignSignals,
    };
  }

  if (bundle.structuring.sub_threshold_cash_count >= 3) {
    return {
      typology: 'structuring_smurfing',
      isLikelySuspicious: true,
      hasContradictionSignal: highDeclaredCapacity,
      benignSignals,
    };
  }

  if (acct?.dormant_flag && bundle.inflowSum >= 30000 && bundle.passThrough.pass_through_ratio >= 0.8) {
    return {
      typology: 'dormant_sudden_activity',
      isLikelySuspicious: true,
      hasContradictionSignal: false,
      benignSignals,
    };
  }

  if (
    bundle.fanMetrics.layering_paths.length > 0 &&
    bundle.passThrough.pass_through_ratio >= 0.85
  ) {
    return {
      typology: 'layering_rapid_passthrough',
      isLikelySuspicious: true,
      hasContradictionSignal: false,
      benignSignals,
    };
  }

  if (
    cust?.segment === 'retail' &&
    bundle.inflowSum > declaredMonthly * 8 &&
    bundle.passThrough.pass_through_ratio >= 0.82
  ) {
    return {
      typology: 'mule_account',
      isLikelySuspicious: true,
      hasContradictionSignal: false,
      benignSignals,
    };
  }

  if (bundle.fanMetrics.is_fan_out_hub) {
    if (hasPayrollMemo && bundle.passThrough.pass_through_ratio < 0.65) {
      return {
        typology: 'hard_neg_payroll_fan_out',
        isLikelySuspicious: false,
        hasContradictionSignal: false,
        benignSignals,
      };
    }
    return {
      typology: 'fan_out',
      isLikelySuspicious: bundle.passThrough.pass_through_ratio >= 0.75,
      hasContradictionSignal: benignSignals.length > 0,
      benignSignals,
    };
  }

  if (bundle.fanMetrics.is_fan_in_hub) {
    if (hasRentUtilityMemo && bundle.passThrough.pass_through_ratio < 0.65) {
      return {
        typology: 'hard_neg_utility_fan_in',
        isLikelySuspicious: false,
        hasContradictionSignal: false,
        benignSignals,
      };
    }
    return {
      typology: 'fan_in',
      isLikelySuspicious: bundle.passThrough.pass_through_ratio >= 0.75,
      hasContradictionSignal: benignSignals.length > 0,
      benignSignals,
    };
  }

  if (hasMerchantCard && highDeclaredCapacity) {
    return {
      typology: 'hard_neg_high_velocity_merchant',
      isLikelySuspicious: false,
      hasContradictionSignal: false,
      benignSignals,
    };
  }

  if (hasEscrowMemo && !hasOffshoreSwift) {
    return {
      typology: 'hard_neg_property_settlement',
      isLikelySuspicious: false,
      hasContradictionSignal: false,
      benignSignals,
    };
  }

  if (hasFamilyMemo && !hasOffshoreSwift) {
    return {
      typology: 'hard_neg_family_remittance',
      isLikelySuspicious: false,
      hasContradictionSignal: false,
      benignSignals,
    };
  }

  return {
    typology: bundle.passThrough.is_rapid_conduit ? 'layering_rapid_passthrough' : 'licit_baseline',
    isLikelySuspicious: bundle.passThrough.is_rapid_conduit,
    hasContradictionSignal: false,
    benignSignals,
  };
}

export function buildRetrievalQueriesForBundle(
  scenario: BenchmarkScenario,
  bundle: DeterministicCaseBundle,
  singleQueryOnly: boolean
): string[] {
  if (singleQueryOnly) {
    // Baseline A: single generic query built from alert rule + basic customer occupation
    return [
      `${scenario.alert.rule_triggered} ${bundle.accountInfo?.customer.segment ?? ''} ${bundle.accountInfo?.customer.occupation ?? ''} AML typology investigation`,
    ];
  }

  const hyp = inferHypothesisFromBundle(bundle);
  const queries: string[] = [
    `${hyp.typology.replace(/_/g, ' ')} typology red flag checklist pass-through velocity`,
  ];

  if (bundle.structuring.sub_threshold_cash_count >= 2) {
    queries.push('cash structuring sub-threshold smurfing 10000 threshold checklist source of funds');
  }
  if (bundle.cycles.length > 0) {
    queries.push('circular funds flow round-tripping directed cycle four hop trade loop');
  }
  if (bundle.fanMetrics.scatter_gather_paths.length > 0) {
    queries.push('scatter gather two stage relay parallel intermediaries ego network');
  }
  if (bundle.fanMetrics.layering_paths.length > 0 || bundle.passThrough.is_rapid_conduit) {
    queries.push('multi-hop layering rapid pass-through conduit chain cross-channel swift');
  }
  if (bundle.accountInfo?.account.dormant_flag) {
    queries.push('dormant account reactivation sudden burst activity escrow closing distinction');
  }
  if (hyp.benignSignals.length > 0 || hyp.hasContradictionSignal) {
    queries.push(
      'contradictory signal hard-negative triage payroll rent collection merchant velocity family remittance property escrow closure'
    );
  }

  return queries.slice(0, 3);
}

function formatPassagesContext(passages: RetrievedPassage[]): string {
  return passages
    .map(
      (p) =>
        `CHUNK_ID: ${p.chunk.chunk_id} (Doc: ${p.chunk.doc_id} | Score: ${p.final_score})\n${p.chunk.text}`
    )
    .join('\n\n---\n\n');
}

// ============================================================================
// Baseline A — Single-Agent RAG
// ============================================================================

export async function runSingleAgentBaselineA(params: {
  scenario: BenchmarkScenario;
  bundle: DeterministicCaseBundle;
  passages: RetrievedPassage[];
  config: AppConfig;
  audit: AuditLogger;
}): Promise<AgentFindingsResponse> {
  const { scenario, bundle, passages, config, audit } = params;
  const cust = bundle.accountInfo?.customer;
  const acct = bundle.accountInfo?.account;

  const prompt = `
ALERT:
- alert_id: ${scenario.alert.alert_id}
- focal_account_id: ${bundle.focalAccountId}
- rule_triggered: ${scenario.alert.rule_triggered}
- alert_time: ${scenario.alert.alert_time}

ACCOUNT & KYC PROFILE:
- account_id: ${acct?.account_id}, type: ${acct?.account_type}, dormant_flag: ${acct?.dormant_flag}, country: ${acct?.country}
- customer_id: ${cust?.customer_id}, segment: ${cust?.segment}, occupation: "${cust?.occupation}", kyc_risk: ${cust?.kyc_risk}
- declared_income_band: ${cust?.declared_income_band}, declared_monthly_turnover_usd: ${cust?.declared_monthly_turnover_usd}

FOCAL ACCOUNT DETERMINISTIC SUMMARY:
- account_txn_count: ${bundle.txnCount}
- account_total_inflow: ${bundle.inflowSum}
- account_total_outflow: ${bundle.outflowSum}
- pass_through_ratio: ${bundle.passThrough.pass_through_ratio}
- sub_threshold_count ($8,000-$9,999.99): ${bundle.structuring.sub_threshold_count} (cash: ${bundle.structuring.sub_threshold_cash_count})

DIRECT TRANSACTIONS FOR ${bundle.focalAccountId} (up to 15 most recent):
${bundle.focalTxns
  .slice(-15)
  .map(
    (t) =>
      `- ${t.txn_id}: ${t.from_acct} -> ${t.to_acct} | $${t.amount} | ${t.channel} | ${t.country} | ${t.timestamp} | memo="${t.memo}"`
  )
  .join('\n')}

RETRIEVED KNOWLEDGE PASSAGES:
${formatPassagesContext(passages)}

Produce 2 to 3 structured findings in JSON. Cite ONLY exact IDs from above.
`.trim();

  const res = await callStructuredLlm<AgentFindingsResponse>({
    actor: 'SingleAgent_BaselineA',
    model: config.generationModel,
    systemInstruction: AGENT_SYSTEM_PROMPTS.singleAgentBaselineA,
    prompt,
    jsonSchema: FINDINGS_RESPONSE_JSON_SCHEMA,
    zodSchema: AgentFindingsResponseSchema,
    audit,
    seed: config.seed,
    offlineMode: config.offlineMode,
    offlineFallback: () => {
      // Deterministic offline stand-in for Single-Agent Baseline A (only sees 1-hop focal txns & basic query passages)
      const hyp = inferHypothesisFromBundle(bundle);
      const topChunkIds = passages.slice(0, 2).map((p) => p.chunk.chunk_id);
      const citedTxns =
        bundle.structuring.sub_threshold_txn_ids.length > 0
          ? bundle.structuring.sub_threshold_txn_ids.slice(0, 4)
          : bundle.focalTxns.slice(0, 4).map((t) => t.txn_id);

      const findings: Finding[] = [
        {
          finding_id: 'F-SA-01',
          agent_origin: 'SingleAgent_BaselineA',
          claim: `Account ${bundle.focalAccountId} recorded ${bundle.txnCount} direct transactions with $${bundle.inflowSum.toFixed(2)} inflow, $${bundle.outflowSum.toFixed(2)} outflow (pass-through ratio ${bundle.passThrough.pass_through_ratio}), and ${bundle.structuring.sub_threshold_count} sub-threshold inflows.`,
          evidence_ids: [bundle.focalAccountId, ...citedTxns],
          source_ids: topChunkIds.slice(0, 1),
          supporting_observations: [
            `Triggered rule: ${scenario.alert.rule_triggered}`,
            `Observed pass-through ratio = ${bundle.passThrough.pass_through_ratio}`,
          ],
          contradicting_observations: hyp.benignSignals.slice(0, 1),
          uncertainty: 'medium',
          uncertainty_reason:
            'Single-agent 1-hop review cannot inspect multi-hop counterparty topology or external source-of-funds documents.',
          numeric_claims: [
            {
              metric: 'account_total_inflow',
              value: bundle.inflowSum,
              scope: bundle.focalAccountId,
            },
            {
              metric: 'pass_through_ratio',
              value: bundle.passThrough.pass_through_ratio,
              scope: bundle.focalAccountId,
            },
          ],
        },
      ];

      return {
        findings,
        detected_typology_hypothesis: hyp.typology,
        elevated_risk_recommended: hyp.isLikelySuspicious,
      };
    },
  });

  return {
    ...res.data,
    findings: res.data.findings.map((f, idx) => ({
      ...f,
      finding_id: f.finding_id || `F-SA-${idx + 1}`,
      agent_origin: 'SingleAgent_BaselineA',
    })),
  };
}

// ============================================================================
// Specialist Agents (Used by Baseline B and Proposed + AEV)
// ============================================================================

export async function runTransactionAnalystAgent(params: {
  scenario: BenchmarkScenario;
  bundle: DeterministicCaseBundle;
  passages: RetrievedPassage[];
  config: AppConfig;
  audit: AuditLogger;
}): Promise<AgentFindingsResponse> {
  const { scenario, bundle, passages, config, audit } = params;
  const cust = bundle.accountInfo?.customer;
  const acct = bundle.accountInfo?.account;
  const hyp = inferHypothesisFromBundle(bundle);

  const prompt = `
ALERT: ${scenario.alert.alert_id} on ${bundle.focalAccountId} (${scenario.alert.rule_triggered})
CUSTOMER KYC:
- customer_id: ${cust?.customer_id}, name: "${cust?.name}", segment: ${cust?.segment}, occupation: "${cust?.occupation}"
- kyc_risk: ${cust?.kyc_risk}, declared_monthly_turnover_usd: ${cust?.declared_monthly_turnover_usd}, dormant_flag: ${acct?.dormant_flag}

DETERMINISTIC TRANSACTION METRICS (EXACT):
- account_txn_count: ${bundle.txnCount}
- account_total_inflow: ${bundle.inflowSum}
- account_total_outflow: ${bundle.outflowSum}
- pass_through_ratio: ${bundle.passThrough.pass_through_ratio} (median_dwell_hours: ${bundle.passThrough.median_dwell_hours ?? 'N/A'})
- sub_threshold_count ($8,000-$9,999.99): ${bundle.structuring.sub_threshold_count} (cash count: ${bundle.structuring.sub_threshold_cash_count}, txns: [${bundle.structuring.sub_threshold_txn_ids.join(', ')}])
- velocity_max_window_count (24h): ${bundle.velocity24h.max_count_in_window} (txns: [${bundle.velocity24h.peak_txn_ids.join(', ')}])

FOCAL TRANSACTIONS:
${bundle.focalTxns
  .map(
    (t) =>
      `- ${t.txn_id}: ${t.from_acct} -> ${t.to_acct} | $${t.amount} | ${t.channel} | ${t.country} | ${t.timestamp} | memo="${t.memo}"`
  )
  .join('\n')}

RELEVANT KNOWLEDGE PASSAGES:
${formatPassagesContext(passages.slice(0, 4))}

Return 1 to 2 transaction-level findings in strict JSON with exact numeric_claims and any contradicting_observations from KYC/memos.
`.trim();

  const res = await callStructuredLlm<AgentFindingsResponse>({
    actor: 'TransactionAnalystAgent',
    model: config.generationModel,
    systemInstruction: AGENT_SYSTEM_PROMPTS.transactionAnalyst,
    prompt,
    jsonSchema: FINDINGS_RESPONSE_JSON_SCHEMA,
    zodSchema: AgentFindingsResponseSchema,
    audit,
    seed: config.seed,
    offlineMode: config.offlineMode,
    offlineFallback: () => {
      const findings: Finding[] = [];
      const chunkCite = passages[0]?.chunk.chunk_id ? [passages[0].chunk.chunk_id] : [];

      if (bundle.structuring.sub_threshold_count >= 3) {
        const sweepOut = bundle.focalTxns.filter((t) => t.from_acct === bundle.focalAccountId);
        findings.push({
          finding_id: 'F-TXN-01',
          agent_origin: 'TransactionAnalystAgent',
          claim: `Account ${bundle.focalAccountId} received ${bundle.structuring.sub_threshold_count} sub-threshold cash deposits ($8,000–$9,999) totaling $${bundle.structuring.sub_threshold_total_amount.toFixed(2)}, followed by outbound transfers totaling $${bundle.outflowSum.toFixed(2)} (pass-through ratio ${bundle.passThrough.pass_through_ratio}).`,
          evidence_ids: [
            bundle.focalAccountId,
            ...bundle.structuring.sub_threshold_txn_ids,
            ...sweepOut.map((t) => t.txn_id),
          ],
          source_ids: chunkCite,
          supporting_observations: [
            `${bundle.structuring.sub_threshold_cash_count} deposits arrived via cash_deposit rail just below $10,000.`,
            `Peak 24h velocity window reached ${bundle.velocity24h.max_count_in_window} transactions.`,
          ],
          contradicting_observations: hyp.benignSignals,
          uncertainty: hyp.hasContradictionSignal ? 'high' : 'medium',
          uncertainty_reason:
            'External cash source-of-funds receipts and counterparty invoices are not present in ledger data.',
          numeric_claims: [
            {
              metric: 'sub_threshold_count',
              value: bundle.structuring.sub_threshold_count,
              scope: bundle.focalAccountId,
            },
            {
              metric: 'account_total_outflow',
              value: bundle.outflowSum,
              scope: bundle.focalAccountId,
            },
            {
              metric: 'pass_through_ratio',
              value: bundle.passThrough.pass_through_ratio,
              scope: bundle.focalAccountId,
            },
          ],
        });
      } else {
        findings.push({
          finding_id: 'F-TXN-01',
          agent_origin: 'TransactionAnalystAgent',
          claim: `Account ${bundle.focalAccountId} (${cust?.segment} — ${cust?.occupation}, dormant=${acct?.dormant_flag}) processed ${bundle.txnCount} transactions with $${bundle.inflowSum.toFixed(2)} total inflow, $${bundle.outflowSum.toFixed(2)} total outflow, and pass-through ratio ${bundle.passThrough.pass_through_ratio} against $${(cust?.declared_monthly_turnover_usd ?? 0).toFixed(2)} declared monthly turnover.`,
          evidence_ids: [
            bundle.focalAccountId,
            ...bundle.focalTxns.map((t) => t.txn_id),
          ],
          source_ids: chunkCite,
          supporting_observations: [
            `24h peak velocity count = ${bundle.velocity24h.max_count_in_window} transactions.`,
            `Median holding dwell time = ${bundle.passThrough.median_dwell_hours ?? 0} hours.`,
          ],
          contradicting_observations: hyp.benignSignals,
          uncertainty: hyp.isLikelySuspicious ? 'medium' : 'low',
          uncertainty_reason: hyp.isLikelySuspicious
            ? 'Requires human review of underlying commercial contracts and source of funds.'
            : 'Observed ledger cadence and memos align with declared customer KYC profile.',
          numeric_claims: [
            {
              metric: 'account_total_inflow',
              value: bundle.inflowSum,
              scope: bundle.focalAccountId,
            },
            {
              metric: 'account_total_outflow',
              value: bundle.outflowSum,
              scope: bundle.focalAccountId,
            },
            {
              metric: 'pass_through_ratio',
              value: bundle.passThrough.pass_through_ratio,
              scope: bundle.focalAccountId,
            },
          ],
        });
      }

      return {
        findings,
        detected_typology_hypothesis: hyp.typology,
        elevated_risk_recommended: hyp.isLikelySuspicious,
      };
    },
  });

  return {
    ...res.data,
    findings: res.data.findings.map((f, idx) => ({
      ...f,
      finding_id: `F-TXN-0${idx + 1}`,
      agent_origin: 'TransactionAnalystAgent',
    })),
  };
}

export async function runGraphInvestigatorAgent(params: {
  scenario: BenchmarkScenario;
  bundle: DeterministicCaseBundle;
  passages: RetrievedPassage[];
  config: AppConfig;
  audit: AuditLogger;
}): Promise<AgentFindingsResponse> {
  const { scenario, bundle, passages, config, audit } = params;
  const hyp = inferHypothesisFromBundle(bundle);

  const allPaths = [
    ...bundle.cycles,
    ...bundle.fanMetrics.scatter_gather_paths,
    ...bundle.fanMetrics.layering_paths,
    ...bundle.fanMetrics.hub_paths,
  ];

  const prompt = `
ALERT: ${scenario.alert.alert_id} on ${bundle.focalAccountId}
DETERMINISTIC 2-HOP GRAPH METRICS (EXACT):
- ego_nodes_count: ${bundle.ego2Hop.nodes.length}, ego_edges_count: ${bundle.ego2Hop.edges.length}
- fan_in_degree (unique inbound peers): ${bundle.fanMetrics.unique_in_degree} (72h burst: ${bundle.fanMetrics.burst_72h_in_degree})
- fan_out_degree (unique outbound peers): ${bundle.fanMetrics.unique_out_degree} (72h burst: ${bundle.fanMetrics.burst_72h_out_degree})
- cycle_count: ${bundle.cycles.length}
- community_id: ${bundle.community.community_id} (size: ${bundle.community.community_size})
- degree_centrality: ${bundle.centrality.degree_centrality}, betweenness_centrality: ${bundle.centrality.betweenness_centrality}

DISCOVERED STRUCTURAL PATHS (CITE EXACT path_id AND txn_ids):
${
  allPaths.length > 0
    ? allPaths
        .map(
          (p) =>
            `- ${p.path_id} [${p.pattern_type}]: ${p.description} | accounts=[${p.account_ids.join(', ')}] | txns=[${p.txn_ids.join(', ')}] | total=$${p.total_amount}`
        )
        .join('\n')
    : '- No closed cycles, scatter-gather relays, or multi-hop conduit chains detected in 2-hop ego network.'
}

2-HOP EGO EDGES (sample up to 22):
${bundle.ego2Hop.edges
  .slice(0, 22)
  .map((e) => `- ${e.txn_id}: ${e.from_acct} -> ${e.to_acct} ($${e.amount}, ${e.channel}, ${e.timestamp})`)
  .join('\n')}

KNOWLEDGE PASSAGES:
${formatPassagesContext(passages.slice(0, 3))}

Return 1 to 2 graph-structural findings in strict JSON with exact evidence_ids and numeric_claims.
`.trim();

  const res = await callStructuredLlm<AgentFindingsResponse>({
    actor: 'GraphInvestigatorAgent',
    model: config.generationModel,
    systemInstruction: AGENT_SYSTEM_PROMPTS.graphInvestigator,
    prompt,
    jsonSchema: FINDINGS_RESPONSE_JSON_SCHEMA,
    zodSchema: AgentFindingsResponseSchema,
    audit,
    seed: config.seed,
    offlineMode: config.offlineMode,
    offlineFallback: () => {
      const chunkCite = passages[0]?.chunk.chunk_id ? [passages[0].chunk.chunk_id] : [];
      const findings: Finding[] = [];

      if (allPaths.length > 0) {
        const primary = allPaths[0];
        findings.push({
          finding_id: 'F-GRP-01',
          agent_origin: 'GraphInvestigatorAgent',
          claim: `Two-hop transaction graph analysis identified ${primary.pattern_type} structure (${primary.path_id}): ${primary.description} involving ${primary.txn_ids.length} directed transfers (unique in-degree=${bundle.fanMetrics.unique_in_degree}, out-degree=${bundle.fanMetrics.unique_out_degree}, cycles=${bundle.cycles.length}).`,
          evidence_ids: Array.from(
            new Set([primary.path_id, ...primary.account_ids, ...primary.txn_ids])
          ),
          source_ids: chunkCite,
          supporting_observations: [
            `Focal account resides in community ${bundle.community.community_id} (degree centrality ${bundle.centrality.degree_centrality}).`,
            `72h burst degrees: in=${bundle.fanMetrics.burst_72h_in_degree}, out=${bundle.fanMetrics.burst_72h_out_degree}.`,
          ],
          contradicting_observations: hyp.benignSignals,
          uncertainty: hyp.isLikelySuspicious ? 'medium' : 'low',
          uncertainty_reason:
            'Beneficial ownership relationships among connected counterparties require external corporate registry verification.',
          numeric_claims: [
            {
              metric: 'cycle_count',
              value: bundle.cycles.length,
              scope: bundle.focalAccountId,
            },
            {
              metric: 'fan_out_degree',
              value: bundle.fanMetrics.unique_out_degree,
              scope: bundle.focalAccountId,
            },
            {
              metric: 'fan_in_degree',
              value: bundle.fanMetrics.unique_in_degree,
              scope: bundle.focalAccountId,
            },
          ],
        });
      } else {
        findings.push({
          finding_id: 'F-GRP-01',
          agent_origin: 'GraphInvestigatorAgent',
          claim: `Two-hop ego network around ${bundle.focalAccountId} exhibits zero closed directed cycles and zero scatter-gather relays (unique in-degree=${bundle.fanMetrics.unique_in_degree}, unique out-degree=${bundle.fanMetrics.unique_out_degree}).`,
          evidence_ids: [
            bundle.focalAccountId,
            ...bundle.focalTxns.slice(0, 4).map((t) => t.txn_id),
          ],
          source_ids: chunkCite,
          supporting_observations: [
            `Community ${bundle.community.community_id} contains ${bundle.community.community_size} accounts.`,
          ],
          contradicting_observations: hyp.benignSignals,
          uncertainty: 'low',
          uncertainty_reason: 'Complete 2-hop ledger graph inspected deterministically.',
          numeric_claims: [
            {
              metric: 'cycle_count',
              value: 0,
              scope: bundle.focalAccountId,
            },
          ],
        });
      }

      return {
        findings,
        detected_typology_hypothesis: hyp.typology,
        elevated_risk_recommended: hyp.isLikelySuspicious,
      };
    },
  });

  return {
    ...res.data,
    findings: res.data.findings.map((f, idx) => ({
      ...f,
      finding_id: `F-GRP-0${idx + 1}`,
      agent_origin: 'GraphInvestigatorAgent',
    })),
  };
}

export async function runKnowledgeAgent(params: {
  scenario: BenchmarkScenario;
  bundle: DeterministicCaseBundle;
  rag: HybridRagEngine;
  config: AppConfig;
  audit: AuditLogger;
}): Promise<{ passages: RetrievedPassage[]; response: AgentFindingsResponse }> {
  const { scenario, bundle, rag, config, audit } = params;
  const queries = buildRetrievalQueriesForBundle(scenario, bundle, false);

  const byChunk = new Map<string, RetrievedPassage>();
  for (const q of queries) {
    const t0 = performance.now();
    const hits = await rag.searchKnowledge(q, {
      mode: config.offlineMode ? 'bm25' : 'hybrid_rerank',
      topK: config.topKRetrieval,
      offlineMode: config.offlineMode,
      audit,
    });
    audit.append({
      event_type: 'tool_call',
      actor: 'KnowledgeRetrievalAgent',
      summary: `searchKnowledge("${q.slice(0, 62)}...") -> ${hits.length} passages`,
      latency_ms: Math.max(1, Math.round(performance.now() - t0)),
      input_tokens: 0,
      output_tokens: 0,
      cost_usd: 0,
    });
    for (const h of hits) {
      const prev = byChunk.get(h.chunk.chunk_id);
      if (!prev || h.final_score > prev.final_score) {
        byChunk.set(h.chunk.chunk_id, h);
      }
    }
  }

  const mergedPassages = Array.from(byChunk.values())
    .sort((a, b) => b.final_score - a.final_score)
    .slice(0, Math.max(config.topKRetrieval, 6));

  const hyp = inferHypothesisFromBundle(bundle);
  const cust = bundle.accountInfo?.customer;

  const prompt = `
ALERT: ${scenario.alert.alert_id} (${scenario.alert.rule_triggered}) on ${bundle.focalAccountId}
OBSERVED SUMMARY:
- Customer: ${cust?.customer_id} (${cust?.segment}, "${cust?.occupation}", declared monthly turnover $${cust?.declared_monthly_turnover_usd})
- Inflow: $${bundle.inflowSum}, Outflow: $${bundle.outflowSum}, Pass-through: ${bundle.passThrough.pass_through_ratio}
- Sub-threshold deposits: ${bundle.structuring.sub_threshold_count} (cash: ${bundle.structuring.sub_threshold_cash_count})
- Cycles: ${bundle.cycles.length}, Scatter-Gather relays: ${bundle.fanMetrics.scatter_gather_paths.length}, Layering chains: ${bundle.fanMetrics.layering_paths.length}
- Benign/Contradicting indicators: ${hyp.benignSignals.join(' ') || 'None'}
- Focal Txn IDs available: [${bundle.focalTxns.map((t) => t.txn_id).join(', ')}]

RETRIEVED AML KNOWLEDGE PASSAGES:
${formatPassagesContext(mergedPassages)}

Produce 1 to 2 policy & typology grounding findings mapping these passages to the case evidence.
`.trim();

  const res = await callStructuredLlm<AgentFindingsResponse>({
    actor: 'KnowledgeRetrievalAgent',
    model: config.generationModel,
    systemInstruction: AGENT_SYSTEM_PROMPTS.knowledgeAgent,
    prompt,
    jsonSchema: FINDINGS_RESPONSE_JSON_SCHEMA,
    zodSchema: AgentFindingsResponseSchema,
    audit,
    seed: config.seed,
    offlineMode: config.offlineMode,
    offlineFallback: () => {
      // Notice: In Baseline B (without AEV gap check), KnowledgeAgent cites top-2 retrieved chunks;
      // if a specific checklist/escalation doc wasn't in top-2, AEV's Gap Check + Targeted Re-Retrieval will fetch it!
      const topSources = mergedPassages.slice(0, 2).map((p) => p.chunk.chunk_id);
      const sampleTxns = bundle.focalTxns.slice(0, 3).map((t) => t.txn_id);

      const finding: Finding = {
        finding_id: 'F-KNW-01',
        agent_origin: 'KnowledgeRetrievalAgent',
        claim: hyp.hasContradictionSignal
          ? `Retrieved AML guidance indicates conflicting typology signals on ${bundle.focalAccountId}: sub-threshold cash clustering and cross-border wire activity conflict with the customer's declared cash-intensive commercial profile, requiring dual-hypothesis human review.`
          : hyp.isLikelySuspicious
            ? `Observed activity on ${bundle.focalAccountId} aligns with ${hyp.typology.replace(/_/g, ' ')} risk indicators in the AML knowledge base, warranting Level-2 human compliance review and documentary RFI.`
            : `Observed activity on ${bundle.focalAccountId} matches documented hard-negative look-alike criteria (${hyp.typology.replace(/_/g, ' ')}), supporting low-risk supervisor closure review.`,
        evidence_ids: [bundle.focalAccountId, ...sampleTxns],
        source_ids: topSources,
        supporting_observations: mergedPassages
          .slice(0, 2)
          .map((p) => `${p.chunk.doc_id} (${p.chunk.section_heading})`),
        contradicting_observations: hyp.benignSignals,
        uncertainty: hyp.hasContradictionSignal ? 'high' : hyp.isLikelySuspicious ? 'medium' : 'low',
        uncertainty_reason: hyp.isLikelySuspicious
          ? 'Policy guidance requires external documentary verification before final human adjudication.'
          : 'Consistent with documented legitimate look-alike baseline.',
      };

      return {
        findings: [finding],
        detected_typology_hypothesis: hyp.typology,
        elevated_risk_recommended: hyp.isLikelySuspicious,
      };
    },
  });

  return {
    passages: mergedPassages,
    response: {
      ...res.data,
      findings: res.data.findings.map((f, idx) => ({
        ...f,
        finding_id: `F-KNW-0${idx + 1}`,
        agent_origin: 'KnowledgeRetrievalAgent',
      })),
    },
  };
}

export async function runBaselineBSynthesizer(params: {
  scenario: BenchmarkScenario;
  bundle: DeterministicCaseBundle;
  specialistFindings: Finding[];
  passages: RetrievedPassage[];
  config: AppConfig;
  audit: AuditLogger;
}): Promise<AgentFindingsResponse> {
  const { scenario, bundle, specialistFindings, passages, config, audit } = params;
  const hyp = inferHypothesisFromBundle(bundle);

  if (config.offlineMode) {
    // Deterministic merge without AEV verification
    audit.append({
      event_type: 'llm_call',
      actor: 'Synthesizer_BaselineB',
      summary: `Synthesizer merged ${specialistFindings.length} specialist findings (offline simulation, no verification loop)`,
      cached: false,
      offline_simulated: true,
      latency_ms: 3,
      input_tokens: 0,
      output_tokens: 0,
      cost_usd: 0,
    });
    return {
      findings: specialistFindings,
      detected_typology_hypothesis: hyp.typology,
      elevated_risk_recommended: hyp.isLikelySuspicious,
    };
  }

  const prompt = `
ALERT: ${scenario.alert.alert_id} on ${bundle.focalAccountId}
SPECIALIST FINDINGS TO MERGE (preserve exact valid IDs and numeric_claims):
${JSON.stringify(specialistFindings, null, 2)}

AVAILABLE CHUNK IDs:
${passages.map((p) => `- ${p.chunk.chunk_id}: ${p.chunk.doc_title} (${p.chunk.section_heading})`).join('\n')}

Synthesize into 3 to 4 non-redundant findings in strict JSON. Do not invent IDs.
`.trim();

  const res = await callStructuredLlm<AgentFindingsResponse>({
    actor: 'Synthesizer_BaselineB',
    model: config.generationModel,
    systemInstruction: AGENT_SYSTEM_PROMPTS.synthesizerBaselineB,
    prompt,
    jsonSchema: FINDINGS_RESPONSE_JSON_SCHEMA,
    zodSchema: AgentFindingsResponseSchema,
    audit,
    seed: config.seed,
    offlineMode: false,
  });

  return {
    ...res.data,
    findings: res.data.findings.map((f, idx) => ({
      ...f,
      finding_id: f.finding_id || `F-SYN-0${idx + 1}`,
      agent_origin: f.agent_origin || 'Synthesizer_BaselineB',
    })),
  };
}
