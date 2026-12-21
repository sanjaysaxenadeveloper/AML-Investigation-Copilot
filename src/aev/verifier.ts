import { z } from 'zod';
import {
  AGENT_SYSTEM_PROMPTS,
  FINDINGS_RESPONSE_JSON_SCHEMA,
  LLM_JUDGE_JSON_SCHEMA,
} from '../agents/prompts';
import {
  DeterministicCaseBundle,
  inferHypothesisFromBundle,
} from '../agents/specialists';
import { AevAblationToggles, AppConfig } from '../config/config';
import {
  AgentFindingsResponseSchema,
  Finding,
  NumericClaim,
  RetrievedPassage,
  VerificationCheckItem,
  VerificationIterationLog,
} from '../data/schema';
import { InMemoryRelationalStore } from '../data/store';
import { TransactionGraphEngine } from '../graph/graphEngine';
import { AuditLogger } from '../lib/auditLog';
import { callStructuredLlm } from '../lib/llmClient';
import { tokenizeForSearch } from '../rag/bm25';
import { HybridRagEngine } from '../rag/hybridEngine';

const JudgeSchema = z.object({
  supported: z.boolean(),
  rationale: z.string(),
});

export interface AevVerificationOutcome {
  verifiedFindings: Finding[];
  unresolvedHypotheses: Finding[];
  contradictions: Array<{
    description: string;
    involved_finding_ids: string[];
    evidence_ids: string[];
  }>;
  missingInformation: string[];
  iterations: VerificationIterationLog[];
  allPassages: RetrievedPassage[];
  extraLlmCallsUsed: number;
}

const TYPOLOGY_REQUIRED_CHECKLIST: Record<
  string,
  {
    requiredDocPrefixes: string[];
    targetedQuery: string;
    missingInfoPrompts: string[];
  }
> = {
  structuring_smurfing: {
    requiredDocPrefixes: ['DOC-TYP-001', 'DOC-CHK-001'],
    targetedQuery: 'cash structuring sub-threshold smurfing red-flag checklist mandatory quantitative checks DOC-TYP-001 DOC-CHK-001',
    missingInfoPrompts: [
      'External source-of-funds documentation for clustered sub-threshold cash deposits.',
      'Beneficial ownership and commercial rationale for downstream consolidation wire recipient.',
    ],
  },
  fan_out: {
    requiredDocPrefixes: ['DOC-TYP-002', 'DOC-CHK-002'],
    targetedQuery: 'rapid fan-out dispersal networks graph topology checklist payroll distinction',
    missingInfoPrompts: [
      'Executed contracts or payroll roster explaining rapid multi-recipient dispersal.',
      'Origin of funds for initial lump-sum funding credit.',
    ],
  },
  fan_in: {
    requiredDocPrefixes: ['DOC-TYP-003', 'DOC-CHK-002'],
    targetedQuery: 'fan-in aggregation feeder consolidation graph topology checklist billing look-alikes',
    missingInfoPrompts: [
      'Documentation of commercial or familial relationship among inbound feeder accounts.',
      'Beneficial ownership of outbound SWIFT/wire settlement beneficiary.',
    ],
  },
  scatter_gather: {
    requiredDocPrefixes: ['DOC-TYP-004', 'DOC-PROC-004'],
    targetedQuery: 'scatter-gather two-stage relay topology two-hop ego-network expansion protocol',
    missingInfoPrompts: [
      'Economic justification for routing funds across parallel intermediate relay accounts to a common beneficiary.',
    ],
  },
  cycle_round_tripping: {
    requiredDocPrefixes: ['DOC-TYP-005', 'DOC-TYP-016'],
    targetedQuery: 'circular funds flow round-tripping directed cycle detection four-node loops',
    missingInfoPrompts: [
      'Commercial invoices, shipping records, and UBO registries across all accounts in the closed transfer loop.',
    ],
  },
  layering_rapid_passthrough: {
    requiredDocPrefixes: ['DOC-TYP-006', 'DOC-CHK-006'],
    targetedQuery: 'multi-hop layering rapid pass-through conduit quantitative criteria cross-channel',
    missingInfoPrompts: [
      'Commercial rationale for sub-24h high pass-through conduit transfers across unrelated customers.',
      'Beneficial ownership of terminal cross-border wire beneficiary.',
    ],
  },
  mule_account: {
    requiredDocPrefixes: ['DOC-TYP-007', 'DOC-CHK-003'],
    targetedQuery: 'money mule conduit accounts KYC income band discrepancy retention fee checklist',
    missingInfoPrompts: [
      'Customer verification of independent account control vs. third-party mule recruitment.',
      'Source-of-funds evidence for sudden third-party inbound transfers.',
    ],
  },
  dormant_sudden_activity: {
    requiredDocPrefixes: ['DOC-TYP-008', 'DOC-ESC-006'],
    targetedQuery: 'dormant account reactivation sudden burst activity escrow closing triage',
    missingInfoPrompts: [
      'Account-holder authorization confirmation following extended dormancy.',
      'Underlying transaction agreement for outbound wire sweep.',
    ],
  },
  hard_neg_payroll_fan_out: {
    requiredDocPrefixes: ['DOC-TYP-002', 'DOC-CHK-007'],
    targetedQuery: 'hard-negative payroll verification protocol fan-out payroll distinction closure',
    missingInfoPrompts: ['Supervisor verification against active employee payroll roster.'],
  },
  hard_neg_utility_fan_in: {
    requiredDocPrefixes: ['DOC-TYP-003', 'DOC-CHK-008'],
    targetedQuery: 'hard-negative property utility fan-in verification lease collection closure',
    missingInfoPrompts: ['Periodic KYC confirmation of managed property lease schedule.'],
  },
  hard_neg_high_velocity_merchant: {
    requiredDocPrefixes: ['DOC-TYP-010', 'DOC-ESC-001'],
    targetedQuery: 'high-velocity merchant card settlement rhythm false-positive closure criteria',
    missingInfoPrompts: ['Confirm merchant card-processor settlement agreement on file.'],
  },
  hard_neg_family_remittance: {
    requiredDocPrefixes: ['DOC-TYP-011', 'DOC-ESC-001'],
    targetedQuery: 'cross-border remittance corridors family support baseline low-risk closure',
    missingInfoPrompts: ['Routine periodic beneficiary attestation at next scheduled KYC review.'],
  },
  hard_neg_property_settlement: {
    requiredDocPrefixes: ['DOC-TYP-012', 'DOC-ESC-006'],
    targetedQuery: 'real estate high-value escrow one-off settlements dormant escrow triage',
    missingInfoPrompts: ['Archive executed property closing disclosure in customer file.'],
  },
  contradiction_business_velocity: {
    requiredDocPrefixes: ['DOC-TYP-010', 'DOC-CHK-004', 'DOC-ESC-003'],
    targetedQuery: 'contradictory signal resolution cash-intensive merchant offshore wire dual-hypothesis adjudication',
    missingInfoPrompts: [
      'Point-of-sale daily register Z-tapes reconciling cash deposit batches against declared commercial sales.',
      'Executed contract and business rationale for cross-border offshore SWIFT transfer.',
    ],
  },
};

/**
 * Deterministically recomputes any NumericClaim against the store & graph engine.
 */
export function recomputeNumericMetric(
  claim: NumericClaim,
  focalAccountId: string,
  store: InMemoryRelationalStore,
  graph: TransactionGraphEngine,
  structuringThreshold: number
): number {
  const cleanScope =
    claim.scope && store.getAccount(claim.scope) ? claim.scope : focalAccountId;

  switch (claim.metric) {
    case 'account_total_inflow':
      return store.sumAmount(cleanScope, 'in');
    case 'account_total_outflow':
      return store.sumAmount(cleanScope, 'out');
    case 'account_txn_count':
      return store.countTxns(cleanScope, 'both');
    case 'sub_threshold_count':
      return store.structuringScore(cleanScope, structuringThreshold).sub_threshold_count;
    case 'pass_through_ratio':
      return store.passThroughRatio(cleanScope).pass_through_ratio;
    case 'fan_out_degree':
      return graph.fanInFanOut(cleanScope).unique_out_degree;
    case 'fan_in_degree':
      return graph.fanInFanOut(cleanScope).unique_in_degree;
    case 'cycle_count':
      return graph.findCycles(cleanScope, 5).length;
    case 'velocity_max_window_count':
      return store.velocityWindow(cleanScope, 24).max_count_in_window;
    default:
      return claim.value;
  }
}

export function isNumericMatchWithinTolerance(
  metric: NumericClaim['metric'],
  claimed: number,
  observed: number,
  tolerancePct: number
): boolean {
  const exactIntegerMetrics: Array<NumericClaim['metric']> = [
    'account_txn_count',
    'sub_threshold_count',
    'fan_out_degree',
    'fan_in_degree',
    'cycle_count',
    'velocity_max_window_count',
  ];
  if (exactIntegerMetrics.includes(metric)) {
    return Math.round(claimed) === Math.round(observed);
  }
  if (metric === 'pass_through_ratio') {
    return Math.abs(claimed - observed) <= Math.max(0.025, Math.abs(observed) * tolerancePct);
  }
  const allowedDelta = Math.max(1.0, Math.abs(observed) * tolerancePct);
  return Math.abs(claimed - observed) <= allowedDelta;
}

/**
 * Single-pass deterministic check suite (also directly callable by Diagnostics unit tests
 * to prove AEV catches injected fake transaction IDs and wrong numeric claims!).
 */
export function runDeterministicChecksOnFinding(params: {
  finding: Finding;
  focalAccountId: string;
  store: InMemoryRelationalStore;
  graph: TransactionGraphEngine;
  rag: HybridRagEngine;
  toggles: AevAblationToggles;
  numericTolerancePct: number;
  structuringThreshold: number;
}): VerificationCheckItem[] {
  const {
    finding,
    focalAccountId,
    store,
    graph,
    rag,
    toggles,
    numericTolerancePct,
    structuringThreshold,
  } = params;

  const checks: VerificationCheckItem[] = [];

  // 1. Existence Check
  if (toggles.existenceCheck) {
    const missingEvidence: string[] = [];
    for (const eid of finding.evidence_ids) {
      const exists = store.hasEntityId(eid) || graph.hasPathId(eid);
      if (!exists) {
        missingEvidence.push(eid);
      }
    }

    const missingSources: string[] = [];
    for (const sid of finding.source_ids) {
      if (!rag.hasChunkId(sid)) {
        missingSources.push(sid);
      }
    }

    const allMissing = [...missingEvidence, ...missingSources];
    if (allMissing.length > 0) {
      checks.push({
        check_type: 'existence',
        finding_id: finding.finding_id,
        status: 'failed',
        is_llm_judged: false,
        message: `Fabricated or unresolved IDs detected: [${allMissing.join(', ')}]`,
        missing_ids: allMissing,
        remediation_query: {
          tool: 'getAccountTransactions',
          args: { accountId: focalAccountId },
        },
      });
    } else if (finding.evidence_ids.length === 0) {
      checks.push({
        check_type: 'existence',
        finding_id: finding.finding_id,
        status: 'failed',
        is_llm_judged: false,
        message: 'Finding cites zero ledger evidence_ids (TXN-/ACCT-/PATH-).',
        remediation_query: {
          tool: 'getAccountTransactions',
          args: { accountId: focalAccountId },
        },
      });
    } else {
      checks.push({
        check_type: 'existence',
        finding_id: finding.finding_id,
        status: 'passed',
        is_llm_judged: false,
        message: `All ${finding.evidence_ids.length} evidence IDs and ${finding.source_ids.length} chunk IDs exist in store.`,
      });
    }
  }

  // 2. Numeric Check
  if (toggles.numericCheck) {
    const numClaims = finding.numeric_claims ?? [];
    if (numClaims.length === 0) {
      checks.push({
        check_type: 'numeric',
        finding_id: finding.finding_id,
        status: 'passed',
        is_llm_judged: false,
        message: 'No structured numeric claims attached to finding.',
      });
    } else {
      for (const nc of numClaims) {
        const observed = recomputeNumericMetric(
          nc,
          focalAccountId,
          store,
          graph,
          structuringThreshold
        );
        const ok = isNumericMatchWithinTolerance(
          nc.metric,
          nc.value,
          observed,
          numericTolerancePct
        );
        checks.push({
          check_type: 'numeric',
          finding_id: finding.finding_id,
          status: ok ? 'passed' : 'failed',
          is_llm_judged: false,
          message: ok
            ? `Metric ${nc.metric} (${nc.scope}) verified: claimed ${nc.value} ≈ ledger ${observed}.`
            : `Numeric mismatch on ${nc.metric} (${nc.scope}): claimed ${nc.value}, deterministic ledger recomputation = ${observed}.`,
          expected_value: observed,
          observed_value: nc.value,
          remediation_query: ok
            ? undefined
            : {
                tool:
                  nc.metric === 'sub_threshold_count'
                    ? 'structuringScore'
                    : nc.metric === 'pass_through_ratio'
                      ? 'passThroughRatio'
                      : 'sumAmount',
                args: { accountId: focalAccountId },
              },
        });
      }
    }
  }

  // 3. Deterministic Support Check on Material Claims
  if (toggles.supportCheck) {
    const lowerClaim = finding.claim.toLowerCase();
    let deterministicPredicateTested = false;
    let predicateFailedMsg: string | null = null;

    // Test A: Sub-threshold structuring property on cited transactions
    if (
      (lowerClaim.includes('sub-threshold') || lowerClaim.includes('structuring')) &&
      !lowerClaim.includes('zero sub-threshold') &&
      !lowerClaim.includes('0 sub-threshold') &&
      !lowerClaim.includes('no sub-threshold')
    ) {
      deterministicPredicateTested = true;
      const citedTxns = finding.evidence_ids
        .map((id) => store.getTransaction(id))
        .filter((t): t is NonNullable<typeof t> => Boolean(t));
      const subCited = citedTxns.filter(
        (t) => t.amount >= structuringThreshold * 0.8 && t.amount < structuringThreshold
      );
      if (subCited.length === 0) {
        predicateFailedMsg =
          'Claim asserts sub-threshold structuring, but none of the cited transaction IDs fall in the sub-threshold band ($8,000–$9,999.99).';
      }
    }

    // Test B: Closed directed cycle property
    if (
      (lowerClaim.includes('closed directed cycle') ||
        lowerClaim.includes('round-tripping') ||
        lowerClaim.includes('-hop cycle')) &&
      !lowerClaim.includes('zero closed') &&
      !lowerClaim.includes('no closed')
    ) {
      deterministicPredicateTested = true;
      const actualCycles = graph.findCycles(focalAccountId, 5);
      if (actualCycles.length === 0) {
        predicateFailedMsg =
          'Claim asserts a directed transfer cycle, but deterministic cycle search found 0 cycles in the ego network.';
      }
    }

    // Test C: Dormant account claim
    if (
      lowerClaim.includes('dormant-flagged') ||
      lowerClaim.includes('extended dormancy') ||
      lowerClaim.includes('dormant=true')
    ) {
      deterministicPredicateTested = true;
      const acct = store.getAccount(focalAccountId);
      if (!acct?.dormant_flag) {
        predicateFailedMsg = `Claim asserts account ${focalAccountId} was dormant, but ledger dormant_flag is false.`;
      }
    }

    if (predicateFailedMsg) {
      checks.push({
        check_type: 'support',
        finding_id: finding.finding_id,
        status: 'failed',
        is_llm_judged: false,
        message: predicateFailedMsg,
      });
    } else if (deterministicPredicateTested) {
      checks.push({
        check_type: 'support',
        finding_id: finding.finding_id,
        status: 'passed',
        is_llm_judged: false,
        message: 'Cited ledger records deterministically exhibit the claimed structural/quantitative property.',
      });
    }
  }

  return checks;
}

/**
 * Full Adaptive Evidence Verification (AEV) Loop (§7)
 */
export async function runAdaptiveEvidenceVerificationLoop(params: {
  initialFindings: Finding[];
  bundle: DeterministicCaseBundle;
  initialPassages: RetrievedPassage[];
  store: InMemoryRelationalStore;
  graph: TransactionGraphEngine;
  rag: HybridRagEngine;
  config: AppConfig;
  audit: AuditLogger;
}): Promise<AevVerificationOutcome> {
  const {
    bundle,
    store,
    graph,
    rag,
    config,
    audit,
  } = params;

  const toggles = config.aevToggles;
  const maxIter = Math.max(1, config.maxAevIterations);
  const maxExtraLlm = Math.max(0, config.maxExtraLlmCalls);
  let extraLlmCallsUsed = 0;

  let workingFindings: Finding[] = params.initialFindings.map((f) => ({
    ...f,
    evidence_ids: [...f.evidence_ids],
    source_ids: [...f.source_ids],
    supporting_observations: [...f.supporting_observations],
    contradicting_observations: [...f.contradicting_observations],
    numeric_claims: f.numeric_claims ? f.numeric_claims.map((n) => ({ ...n })) : undefined,
  }));

  const passageMap = new Map<string, RetrievedPassage>(
    params.initialPassages.map((p) => [p.chunk.chunk_id, p])
  );

  const hyp = inferHypothesisFromBundle(bundle);
  const checklist = TYPOLOGY_REQUIRED_CHECKLIST[hyp.typology] ?? {
    requiredDocPrefixes: ['DOC-ESC-001'],
    targetedQuery: 'AML investigation escalation guidance human review criteria',
    missingInfoPrompts: ['Verify customer KYC and counterparty relationship records.'],
  };

  const iterations: VerificationIterationLog[] = [];
  const dirtyFindingIds = new Set<string>(workingFindings.map((f) => f.finding_id));
  const latestChecksByFinding = new Map<string, VerificationCheckItem[]>();

  const contradictions: Array<{
    description: string;
    involved_finding_ids: string[];
    evidence_ids: string[];
  }> = [];

  let prevFailedCount = Number.POSITIVE_INFINITY;

  for (let iter = 1; iter <= maxIter; iter++) {
    const iterChecks: VerificationCheckItem[] = [];
    const targetedActions: string[] = [];

    // Verify dirty findings (on iteration 1, all findings; on subsequent iterations, only modified/affected findings!)
    for (const f of workingFindings) {
      if (!dirtyFindingIds.has(f.finding_id) && latestChecksByFinding.has(f.finding_id)) {
        iterChecks.push(...latestChecksByFinding.get(f.finding_id)!);
        continue;
      }

      const fChecks = runDeterministicChecksOnFinding({
        finding: f,
        focalAccountId: bundle.focalAccountId,
        store,
        graph,
        rag,
        toggles,
        numericTolerancePct: config.numericTolerancePct,
        structuringThreshold: config.structuringThreshold,
      });

      // Interpretive claim support check (marked is_llm_judged: true, never counted as independent deterministic verification)
      if (toggles.supportCheck && !fChecks.some((c) => c.check_type === 'support')) {
        const validChunks = f.source_ids
          .map((sid) => rag.getChunk(sid))
          .filter((c): c is NonNullable<typeof c> => Boolean(c));

        if (validChunks.length === 0) {
          fChecks.push({
            check_type: 'support',
            finding_id: f.finding_id,
            status: 'llm_judged_failed',
            is_llm_judged: true,
            message: 'Interpretive claim cites 0 valid knowledge chunks for policy support.',
          });
        } else if (!config.offlineMode && extraLlmCallsUsed < maxExtraLlm) {
          extraLlmCallsUsed += 1;
          const judgeRes = await callStructuredLlm({
            actor: 'AEV_InterpretiveJudge',
            model: config.generationModel,
            systemInstruction: AGENT_SYSTEM_PROMPTS.interpretiveJudge,
            prompt: `CLAIM:\n${f.claim}\n\nSOLE CITED PASSAGES:\n${validChunks
              .map((c) => `[${c.chunk_id}] ${c.text}`)
              .join('\n\n')}`,
            jsonSchema: LLM_JUDGE_JSON_SCHEMA,
            zodSchema: JudgeSchema,
            audit,
            seed: config.seed,
            offlineMode: false,
          });
          fChecks.push({
            check_type: 'support',
            finding_id: f.finding_id,
            status: judgeRes.data.supported ? 'llm_judged_passed' : 'llm_judged_failed',
            is_llm_judged: true,
            message: `[llm_judged] ${judgeRes.data.rationale}`,
          });
        } else {
          // Lexical overlap check over cited passages (still flagged is_llm_judged: true as interpretive proxy)
          const claimTokens = new Set(tokenizeForSearch(f.claim));
          const passageTokens = new Set(
            tokenizeForSearch(validChunks.map((c) => `${c.doc_title} ${c.text}`).join(' '))
          );
          let overlap = 0;
          for (const t of claimTokens) {
            if (passageTokens.has(t)) overlap += 1;
          }
          const ok = overlap >= 2;
          fChecks.push({
            check_type: 'support',
            finding_id: f.finding_id,
            status: ok ? 'llm_judged_passed' : 'llm_judged_failed',
            is_llm_judged: true,
            message: ok
              ? `[llm_judged] Cited passage(s) [${validChunks.map((c) => c.chunk_id).join(', ')}] align lexically with interpretive claim (${overlap} shared domain terms).`
              : `[llm_judged] Weak passage alignment (${overlap} shared terms) between claim and cited source_ids.`,
          });
        }
      }

      latestChecksByFinding.set(f.finding_id, fChecks);
      iterChecks.push(...fChecks);
    }

    // 4. Contradiction Check across findings and KYC profile
    if (toggles.contradictionCheck && iter === 1) {
      contradictions.length = 0;
      const withContraObs = workingFindings.filter(
        (f) => f.contradicting_observations.length > 0
      );

      if (hyp.hasContradictionSignal || (hyp.isLikelySuspicious && hyp.benignSignals.length > 0)) {
        const desc = `Conflicting evidence on ${bundle.focalAccountId}: suspicious ledger pattern (${hyp.typology.replace(/_/g, ' ')}) co-occurs with benign KYC/commercial indicator (${hyp.benignSignals[0] ?? 'established commercial turnover'}).`;
        contradictions.push({
          description: desc,
          involved_finding_ids: workingFindings.map((f) => f.finding_id),
          evidence_ids: [
            bundle.focalAccountId,
            ...bundle.focalTxns.slice(0, 4).map((t) => t.txn_id),
          ],
        });

        // Ensure findings acknowledge contradiction and reflect elevated uncertainty
        workingFindings = workingFindings.map((f) => ({
          ...f,
          contradicting_observations:
            f.contradicting_observations.length > 0
              ? f.contradicting_observations
              : [...hyp.benignSignals],
          uncertainty: f.uncertainty === 'low' ? 'high' : f.uncertainty,
        }));

        iterChecks.push({
          check_type: 'contradiction',
          finding_id: workingFindings[0]?.finding_id ?? 'CASE',
          status: 'warning',
          is_llm_judged: false,
          message: desc,
        });
      } else if (withContraObs.length > 0) {
        iterChecks.push({
          check_type: 'contradiction',
          finding_id: withContraObs[0].finding_id,
          status: 'passed',
          is_llm_judged: false,
          message: `Verified consistent handling of ${withContraObs[0].contradicting_observations.length} benign/contextual KYC observations.`,
        });
      } else {
        iterChecks.push({
          check_type: 'contradiction',
          finding_id: workingFindings[0]?.finding_id ?? 'CASE',
          status: 'passed',
          is_llm_judged: false,
          message: 'No unacknowledged cross-finding or KYC contradictions detected.',
        });
      }
    }

    // 5. Gap Check against required typology evidence checklist
    const missingDocPrefixes: string[] = [];
    if (toggles.gapCheck) {
      const citedDocs = new Set<string>();
      for (const f of workingFindings) {
        for (const sid of f.source_ids) {
          if (rag.hasChunkId(sid)) {
            citedDocs.add(sid.split('#')[0]);
          }
        }
      }

      for (const reqDoc of checklist.requiredDocPrefixes) {
        if (!citedDocs.has(reqDoc)) {
          missingDocPrefixes.push(reqDoc);
        }
      }

      // Also check if graph structural path exists in bundle but was omitted from all findings
      const keyPaths = [
        ...bundle.cycles,
        ...bundle.fanMetrics.scatter_gather_paths,
        ...bundle.fanMetrics.layering_paths,
      ];
      const allCitedEvidence = new Set(workingFindings.flatMap((f) => f.evidence_ids));
      const omittedPath = keyPaths.find((p) => !allCitedEvidence.has(p.path_id));

      if (missingDocPrefixes.length > 0 || omittedPath) {
        iterChecks.push({
          check_type: 'gap',
          finding_id: workingFindings[workingFindings.length - 1]?.finding_id ?? 'GAP',
          status: 'failed',
          is_llm_judged: false,
          message: [
            missingDocPrefixes.length > 0
              ? `Missing required typology/checklist policy citation(s): [${missingDocPrefixes.join(', ')}].`
              : '',
            omittedPath
              ? `Omitted discovered graph topology path ${omittedPath.path_id} (${omittedPath.pattern_type}).`
              : '',
          ]
            .filter(Boolean)
            .join(' '),
          missing_ids: [
            ...missingDocPrefixes,
            ...(omittedPath ? [omittedPath.path_id] : []),
          ],
          remediation_query: {
            tool: 'searchKnowledge',
            args: { query: checklist.targetedQuery },
          },
        });
      } else {
        iterChecks.push({
          check_type: 'gap',
          finding_id: workingFindings[workingFindings.length - 1]?.finding_id ?? 'GAP',
          status: 'passed',
          is_llm_judged: false,
          message: `All required typology evidence & policy checklist items (${checklist.requiredDocPrefixes.join(', ')}) are covered.`,
        });
      }
    }

    const failedChecks = iterChecks.filter(
      (c) => c.status === 'failed' || c.status === 'llm_judged_failed'
    );

    audit.append({
      event_type: 'verification_check',
      actor: `AEV_Verifier_Iter${iter}`,
      summary: `AEV Iteration ${iter}: ${iterChecks.length - failedChecks.length} checks passed, ${failedChecks.length} failed`,
      latency_ms: 2,
      input_tokens: 0,
      output_tokens: 0,
      cost_usd: 0,
      verification_outcome: failedChecks.length === 0 ? 'passed' : 'failed',
    });

    // Stopping Rules (§7):
    // 1. All checks pass
    // 2. Iteration budget or extra LLM budget exhausted, or targetedReRetrieval disabled
    // 3. No progress compared to previous iteration
    const canRepair =
      toggles.targetedReRetrieval &&
      iter < maxIter &&
      failedChecks.length > 0 &&
      failedChecks.length < prevFailedCount;

    if (!canRepair) {
      iterations.push({
        iteration: iter,
        checks: iterChecks,
        failed_count: failedChecks.length,
        targeted_actions_taken: targetedActions,
        resolved_in_iteration: 0,
      });
      break;
    }

    prevFailedCount = failedChecks.length;
    dirtyFindingIds.clear();
    let resolvedCount = 0;

    // Targeted Re-Retrieval & Targeted Repair of ONLY affected findings!
    if (missingDocPrefixes.length > 0 || failedChecks.some((c) => c.check_type === 'support' || c.check_type === 'existence')) {
      const targetedQuery = `${checklist.targetedQuery} ${missingDocPrefixes.join(' ')}`.trim();
      const newHits = await rag.searchKnowledge(targetedQuery, {
        mode: config.offlineMode ? 'bm25' : 'hybrid_rerank',
        topK: 5,
        offlineMode: config.offlineMode,
        audit,
      });
      for (const h of newHits) {
        passageMap.set(h.chunk.chunk_id, h);
      }

      // Also check direct chunk lookup for required policy docs so policy checklists are deterministically retrievable
      for (const docPrefix of missingDocPrefixes) {
        const directChunk = rag.getChunks().find((c) => c.doc_id === docPrefix);
        if (directChunk && !passageMap.has(directChunk.chunk_id)) {
          passageMap.set(directChunk.chunk_id, {
            chunk: directChunk,
            final_score: 0.75,
            bm25_score: 4.0,
            bm25_rank: 6,
            dense_score: 0,
            dense_rank: null,
            rrf_score: 0.015,
            rerank_score: 0.75,
            rerank_rank: passageMap.size + 1,
          });
        }
      }

      targetedActions.push(
        `Targeted searchKnowledge("${targetedQuery.slice(0, 58)}...") retrieved ${newHits.length} chunks.`
      );
      audit.append({
        event_type: 're_retrieval',
        actor: `AEV_TargetedRetrieval_Iter${iter}`,
        summary: `Targeted re-retrieval for failed checks / typology gaps (${missingDocPrefixes.join(', ') || 'support'})`,
        latency_ms: 2,
        input_tokens: 0,
        output_tokens: 0,
        cost_usd: 0,
      });
    }

    const affectedIds = new Set(failedChecks.map((c) => c.finding_id));

    for (let idx = 0; idx < workingFindings.length; idx++) {
      const f = workingFindings[idx];
      if (!affectedIds.has(f.finding_id)) continue;

      const fFailures = failedChecks.filter((c) => c.finding_id === f.finding_id);
      let repaired: Finding = {
        ...f,
        evidence_ids: [...f.evidence_ids],
        source_ids: [...f.source_ids],
        numeric_claims: f.numeric_claims ? f.numeric_claims.map((n) => ({ ...n })) : undefined,
      };

      // Deterministic repair of non-existent IDs (prune fabricated IDs, ensure focalAccountId + valid txns present)
      if (fFailures.some((c) => c.check_type === 'existence')) {
        repaired.evidence_ids = repaired.evidence_ids.filter(
          (id) => store.hasEntityId(id) || graph.hasPathId(id)
        );
        if (repaired.evidence_ids.length === 0) {
          repaired.evidence_ids = [
            bundle.focalAccountId,
            ...bundle.focalTxns.slice(0, 3).map((t) => t.txn_id),
          ];
        }
        repaired.source_ids = repaired.source_ids.filter((sid) => rag.hasChunkId(sid));
        if (repaired.source_ids.length === 0) {
          const firstValid = Array.from(passageMap.keys())[0];
          if (firstValid) repaired.source_ids.push(firstValid);
        }
        targetedActions.push(
          `Pruned invalid IDs on ${f.finding_id} and re-bound verified ledger IDs.`
        );
      }

      // Deterministic repair of mismatched numeric claims via targeted tool recomputation
      if (fFailures.some((c) => c.check_type === 'numeric') && repaired.numeric_claims) {
        repaired.numeric_claims = repaired.numeric_claims.map((nc) => {
          const exactVal = recomputeNumericMetric(
            nc,
            bundle.focalAccountId,
            store,
            graph,
            config.structuringThreshold
          );
          return { ...nc, value: exactVal };
        });
        targetedActions.push(
          `Recomputed deterministic numeric metrics for ${f.finding_id}.`
        );
      }

      // Gap repair: attach newly retrieved required policy/checklist chunks and any omitted graph path
      if (fFailures.some((c) => c.check_type === 'gap' || c.check_type === 'support')) {
        for (const reqDoc of checklist.requiredDocPrefixes) {
          const matchingPassage = Array.from(passageMap.values()).find(
            (p) => p.chunk.doc_id === reqDoc
          );
          if (matchingPassage && !repaired.source_ids.includes(matchingPassage.chunk.chunk_id)) {
            repaired.source_ids.push(matchingPassage.chunk.chunk_id);
          }
        }
        const keyPaths = [
          ...bundle.cycles,
          ...bundle.fanMetrics.scatter_gather_paths,
          ...bundle.fanMetrics.layering_paths,
        ];
        for (const kp of keyPaths) {
          if (!repaired.evidence_ids.includes(kp.path_id)) {
            repaired.evidence_ids.push(kp.path_id, ...kp.txn_ids);
          }
        }
        repaired.evidence_ids = Array.from(new Set(repaired.evidence_ids));
        repaired.source_ids = Array.from(new Set(repaired.source_ids));
        targetedActions.push(
          `Attached targeted policy citations and verified path evidence to ${f.finding_id}.`
        );
      }

      // In Live Gemini mode (if budget permits and claim prose itself had a numeric or support failure), invoke targeted LLM repair on just this finding
      if (
        !config.offlineMode &&
        extraLlmCallsUsed < maxExtraLlm &&
        fFailures.some((c) => c.check_type === 'numeric' || c.check_type === 'support')
      ) {
        extraLlmCallsUsed += 1;
        try {
          const repairRes = await callStructuredLlm({
            actor: `AEV_RepairAgent_Iter${iter}`,
            model: config.generationModel,
            systemInstruction: AGENT_SYSTEM_PROMPTS.aevRepairAgent,
            prompt: `FAILED FINDING:\n${JSON.stringify(repaired, null, 2)}\n\nFAILED CHECKS:\n${fFailures
              .map((c) => `- [${c.check_type}] ${c.message}`)
              .join('\n')}\n\nVERIFIED DETERMINISTIC METRICS:\n- inflow=${bundle.inflowSum}, outflow=${bundle.outflowSum}, txnCount=${bundle.txnCount}, subThreshold=${bundle.structuring.sub_threshold_count}, passThrough=${bundle.passThrough.pass_through_ratio}, cycles=${bundle.cycles.length}\n\nVALID EVIDENCE IDs: [${repaired.evidence_ids.join(', ')}]\nVALID CHUNK IDs:\n${repaired.source_ids
              .map((sid) => `- ${sid}: ${rag.getChunk(sid)?.text ?? ''}`)
              .join('\n')}\n\nReturn repaired finding inside { "findings": [ ... ], "detected_typology_hypothesis": "${hyp.typology}", "elevated_risk_recommended": ${hyp.isLikelySuspicious} }.`,
            jsonSchema: FINDINGS_RESPONSE_JSON_SCHEMA,
            zodSchema: AgentFindingsResponseSchema,
            audit,
            seed: config.seed,
            offlineMode: false,
          });
          if (repairRes.data.findings[0]) {
            const candidate = repairRes.data.findings[0];
            repaired = {
              ...candidate,
              finding_id: f.finding_id,
              agent_origin: `${f.agent_origin ?? 'Agent'}+AEV`,
            };
          }
        } catch {
          // Keep deterministic repaired finding on transient LLM failure
        }
      }

      workingFindings[idx] = repaired;
      dirtyFindingIds.add(f.finding_id);
      resolvedCount += 1;
    }

    iterations.push({
      iteration: iter,
      checks: iterChecks,
      failed_count: failedChecks.length,
      targeted_actions_taken: targetedActions,
      resolved_in_iteration: resolvedCount,
    });
  }

  // Final Partition: Findings with ZERO remaining deterministic failures -> verifiedFindings;
  // Findings with any remaining failure -> unresolvedHypotheses!
  const finalIter = iterations[iterations.length - 1];
  const finalFailedIds = new Set(
    (finalIter?.checks ?? [])
      .filter((c) => c.status === 'failed' || c.status === 'llm_judged_failed')
      .filter((c) => c.check_type !== 'gap') // Gap failure adds to missingInformation rather than invalidating arithmetic-verified observations
      .map((c) => c.finding_id)
  );

  const verifiedFindings: Finding[] = [];
  const unresolvedHypotheses: Finding[] = [];

  for (const f of workingFindings) {
    if (finalFailedIds.has(f.finding_id)) {
      unresolvedHypotheses.push({
        ...f,
        uncertainty: 'high',
        uncertainty_reason: `Demoted by AEV due to unresolved verification issue: ${f.uncertainty_reason}`,
      });
    } else {
      verifiedFindings.push(f);
    }
  }

  // Always populate explicit missing information & unresolved questions for human review
  const missingInformation = [...checklist.missingInfoPrompts];
  const remainingGapFailures = (finalIter?.checks ?? []).filter(
    (c) => c.check_type === 'gap' && c.status === 'failed'
  );
  for (const gf of remainingGapFailures) {
    missingInformation.push(`Unresolved checklist gap: ${gf.message}`);
  }

  return {
    verifiedFindings,
    unresolvedHypotheses,
    contradictions,
    missingInformation,
    iterations,
    allPassages: Array.from(passageMap.values()),
    extraLlmCallsUsed,
  };
}
