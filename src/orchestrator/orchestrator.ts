import { z } from 'zod';
import { runAdaptiveEvidenceVerificationLoop } from '../aev/verifier';
import {
  AGENT_SYSTEM_PROMPTS,
  REPORT_WRITER_JSON_SCHEMA,
} from '../agents/prompts';
import {
  buildRetrievalQueriesForBundle,
  DeterministicCaseBundle,
  inferHypothesisFromBundle,
  runBaselineBSynthesizer,
  runDeterministicToolsForCase,
  runGraphInvestigatorAgent,
  runKnowledgeAgent,
  runSingleAgentBaselineA,
  runTransactionAnalystAgent,
} from '../agents/specialists';
import {
  AppConfig,
  OFFLINE_SIMULATION_BANNER,
  SCOPE_DISCLAIMER,
  SystemVariant,
} from '../config/config';
import {
  BenchmarkScenario,
  FinalInvestigationReport,
  Finding,
  RetrievedPassage,
  VerificationIterationLog,
} from '../data/schema';
import { InMemoryRelationalStore, TimelineBucket } from '../data/store';
import { EgoNetworkResult, TransactionGraphEngine } from '../graph/graphEngine';
import { AuditEntry, AuditLogger } from '../lib/auditLog';
import { callStructuredLlm } from '../lib/llmClient';
import { HybridRagEngine } from '../rag/hybridEngine';

export type OrchestratorNodeState =
  | 'INIT'
  | 'DETERMINISTIC_ANALYTICS'
  | 'DISPATCH_SPECIALISTS'
  | 'SYNTHESIZE_FINDINGS'
  | 'AEV_VERIFICATION_LOOP'
  | 'REPORT_WRITER'
  | 'COMPLETED'
  | 'FAILED';

const ReportWriterOutputSchema = z.object({
  executive_summary: z.string(),
  escalate_for_human_review: z.boolean(),
  detected_typology: z.string(),
  overall_uncertainty: z.enum(['low', 'medium', 'high']),
  missing_information: z.array(z.string()),
  recommended_human_review_actions: z.array(z.string()),
});

export interface InvestigationRunResult {
  run_id: string;
  scenario: BenchmarkScenario;
  system_variant: SystemVariant;
  offline_simulated: boolean;
  started_at: string;
  completed_at: string;
  state_history: OrchestratorNodeState[];
  timeline: TimelineBucket[];
  ego_graph: EgoNetworkResult;
  retrieved_passages: RetrievedPassage[];
  initial_findings: Finding[];
  verified_findings: Finding[];
  unresolved_hypotheses: Finding[];
  verification_iterations: VerificationIterationLog[];
  report: FinalInvestigationReport;
  audit_log: AuditEntry[];
  totals: ReturnType<AuditLogger['getTotals']>;
}

/**
 * Typed State-Machine Orchestrator (LangGraph-equivalent in TypeScript)
 * Coordinates Baseline A, Baseline B, and Proposed (Multi-Agent + AEV) under identical
 * data, knowledge corpus, LLM model, and deterministic tools.
 */
export async function executeInvestigationStateMachine(params: {
  scenario: BenchmarkScenario;
  systemVariant: SystemVariant;
  store: InMemoryRelationalStore;
  graph: TransactionGraphEngine;
  rag: HybridRagEngine;
  config: AppConfig;
  onProgress?: (state: OrchestratorNodeState, entry?: AuditEntry) => void;
}): Promise<InvestigationRunResult> {
  const { scenario, systemVariant, store, graph, rag, config, onProgress } = params;
  const startedAt = new Date().toISOString();
  const audit = new AuditLogger();
  const stateHistory: OrchestratorNodeState[] = [];

  const transition = (next: OrchestratorNodeState) => {
    stateHistory.push(next);
    onProgress?.(next);
  };

  const unsub = audit.onEntry((entry) => {
    const current = stateHistory[stateHistory.length - 1] ?? 'INIT';
    onProgress?.(current, entry);
  });

  try {
    transition('INIT');
    audit.append({
      event_type: 'orchestrator_plan',
      actor: 'Orchestrator',
      summary: `Initialized ${systemVariant} workflow for ${scenario.scenario_id} (Alert ${scenario.alert.alert_id} on ${scenario.alert.account_id})`,
      offline_simulated: config.offlineMode,
      latency_ms: 1,
      input_tokens: 0,
      output_tokens: 0,
      cost_usd: 0,
    });

    // Node 1: Deterministic Tools
    transition('DETERMINISTIC_ANALYTICS');
    const includeGraphTools = systemVariant !== 'baseline_a';
    const bundle: DeterministicCaseBundle = runDeterministicToolsForCase({
      accountId: scenario.alert.account_id,
      store,
      graph,
      structuringThreshold: config.structuringThreshold,
      audit,
      includeGraphTools,
    });

    const timeline = store.timelineBuild(scenario.alert.account_id);
    // UI always gets 2-hop ego graph for interactive visualization
    const uiEgoGraph =
      systemVariant === 'baseline_a'
        ? graph.egoNetwork(scenario.alert.account_id, 2)
        : bundle.ego2Hop;

    // Node 2: Dispatch Agent(s)
    transition('DISPATCH_SPECIALISTS');
    let initialFindings: Finding[] = [];
    let passages: RetrievedPassage[] = [];

    if (systemVariant === 'baseline_a') {
      const [singleQuery] = buildRetrievalQueriesForBundle(scenario, bundle, true);
      const t0 = performance.now();
      passages = await rag.searchKnowledge(singleQuery, {
        mode: config.offlineMode ? 'bm25' : 'hybrid_rerank',
        topK: config.topKRetrieval,
        offlineMode: config.offlineMode,
        audit,
      });
      audit.append({
        event_type: 'tool_call',
        actor: 'SingleAgent_BaselineA',
        summary: `searchKnowledge("${singleQuery.slice(0, 60)}...") -> ${passages.length} passages`,
        latency_ms: Math.max(1, Math.round(performance.now() - t0)),
        input_tokens: 0,
        output_tokens: 0,
        cost_usd: 0,
      });

      const respA = await runSingleAgentBaselineA({
        scenario,
        bundle,
        passages,
        config,
        audit,
      });
      initialFindings = respA.findings;
    } else {
      // Multi-Agent Specialist Dispatch: Knowledge Agent first so Transaction & Graph Agents can also cite retrieved chunk IDs
      const knwOut = await runKnowledgeAgent({
        scenario,
        bundle,
        rag,
        config,
        audit,
      });
      passages = knwOut.passages;

      const [txnOut, grpOut] = await Promise.all([
        runTransactionAnalystAgent({
          scenario,
          bundle,
          passages,
          config,
          audit,
        }),
        runGraphInvestigatorAgent({
          scenario,
          bundle,
          passages,
          config,
          audit,
        }),
      ]);

      const rawCombined = [
        ...txnOut.findings,
        ...grpOut.findings,
        ...knwOut.response.findings,
      ];

      if (systemVariant === 'baseline_b') {
        transition('SYNTHESIZE_FINDINGS');
        const synthOut = await runBaselineBSynthesizer({
          scenario,
          bundle,
          specialistFindings: rawCombined,
          passages,
          config,
          audit,
        });
        initialFindings = synthOut.findings;
      } else {
        initialFindings = rawCombined;
      }
    }

    // Node 3: Adaptive Evidence Verification (only for proposed_aev!)
    let verifiedFindings: Finding[] = initialFindings;
    let unresolvedHypotheses: Finding[] = [];
    let contradictions: FinalInvestigationReport['contradictions'] = [];
    let missingInformation: string[] = [];
    let verificationIterations: VerificationIterationLog[] = [];

    if (systemVariant === 'proposed_aev') {
      transition('AEV_VERIFICATION_LOOP');
      const aevOut = await runAdaptiveEvidenceVerificationLoop({
        initialFindings,
        bundle,
        initialPassages: passages,
        store,
        graph,
        rag,
        config,
        audit,
      });
      verifiedFindings = aevOut.verifiedFindings;
      unresolvedHypotheses = aevOut.unresolvedHypotheses;
      contradictions = aevOut.contradictions;
      missingInformation = aevOut.missingInformation;
      verificationIterations = aevOut.iterations;
      passages = aevOut.allPassages;
    } else {
      // Baselines A and B have no AEV loop: surface only raw agent-noted contradictions if any
      const hyp = inferHypothesisFromBundle(bundle);
      missingInformation = [
        'External documentary verification not checked via AEV gap loop.',
      ];
      if (
        systemVariant === 'baseline_b' &&
        initialFindings.some((f) => f.contradicting_observations.length > 0) &&
        hyp.hasContradictionSignal
      ) {
        contradictions = [
          {
            description: initialFindings.find((f) => f.contradicting_observations.length > 0)!
              .contradicting_observations[0],
            involved_finding_ids: [initialFindings[0].finding_id],
            evidence_ids: [bundle.focalAccountId],
          },
        ];
      }
    }

    // Node 4: Report Writer (strictly from verified findings)
    transition('REPORT_WRITER');
    const hyp = inferHypothesisFromBundle(bundle);

    const reportPrompt = `
CASE: ${scenario.scenario_id} | Alert: ${scenario.alert.alert_id} | Focal Account: ${bundle.focalAccountId}
SYSTEM VARIANT: ${systemVariant}
VERIFIED FINDINGS:
${JSON.stringify(verifiedFindings, null, 2)}

UNRESOLVED HYPOTHESES:
${JSON.stringify(unresolvedHypotheses, null, 2)}

SURFACED CONTRADICTIONS:
${JSON.stringify(contradictions, null, 2)}

PRELIMINARY MISSING INFORMATION:
${JSON.stringify(missingInformation, null, 2)}

Write the final structured report metadata in strict JSON. Remember: never make criminal accusations; recommend Level-2 human compliance review escalation ONLY when risk indicators are not explained by a verified benign look-alike profile.
`.trim();

    const writerRes = await callStructuredLlm<z.infer<typeof ReportWriterOutputSchema>>({
      actor: 'ReportWriterAgent',
      model: config.generationModel,
      systemInstruction: AGENT_SYSTEM_PROMPTS.reportWriter,
      prompt: reportPrompt,
      jsonSchema: REPORT_WRITER_JSON_SCHEMA,
      zodSchema: ReportWriterOutputSchema,
      audit,
      seed: config.seed,
      offlineMode: config.offlineMode,
      offlineFallback: () => {
        const escalate = hyp.isLikelySuspicious;
        const summaryPrefix = `[${OFFLINE_SIMULATION_BANNER.toUpperCase()}] `;
        const execSummary = escalate
          ? `${summaryPrefix}Investigation of alert ${scenario.alert.alert_id} on account ${bundle.focalAccountId} identified risk signals consistent with ${hyp.typology.replace(/_/g, ' ')} (${verifiedFindings.length} verified observations, ${contradictions.length} contradictions). Total inflow was $${bundle.inflowSum.toFixed(2)} and outflow was $${bundle.outflowSum.toFixed(2)} (pass-through ratio ${bundle.passThrough.pass_through_ratio}). Case is recommended for Level-2 human compliance review and documentary RFI.`
          : `${summaryPrefix}Investigation of alert ${scenario.alert.alert_id} on account ${bundle.focalAccountId} indicates activity consistent with a documented legitimate look-alike (${hyp.typology.replace(/_/g, ' ')}). Observed flows ($${bundle.inflowSum.toFixed(2)} inflow, pass-through ratio ${bundle.passThrough.pass_through_ratio}) align with customer ${bundle.accountInfo?.customer.customer_id}'s declared ${bundle.accountInfo?.customer.segment} profile. Recommended for supervisor low-risk closure review.`;

        const actions = escalate
          ? [
              'Route case dossier and verified ledger citations to a Level-2 human AML investigator.',
              'Issue relationship-manager RFI for external source-of-funds and commercial invoices.',
              'Conduct beneficial ownership (UBO) screening on external wire counterparties.',
            ]
          : [
              'Document verified legitimate commercial/personal rationale in case log.',
              'Route to human compliance supervisor for false-positive closure sign-off.',
            ];

        const overallUncertainty: 'low' | 'medium' | 'high' =
          hyp.hasContradictionSignal ? 'high' : escalate ? 'medium' : 'low';

        return {
          executive_summary: execSummary,
          escalate_for_human_review: escalate,
          detected_typology: hyp.typology,
          overall_uncertainty: overallUncertainty,
          missing_information: missingInformation,
          recommended_human_review_actions: actions,
        };
      },
    });

    const report: FinalInvestigationReport = {
      report_id: `RPT-${scenario.scenario_id}-${systemVariant.toUpperCase()}`,
      scenario_id: scenario.scenario_id,
      alert_id: scenario.alert.alert_id,
      account_id: scenario.alert.account_id,
      system_variant: systemVariant,
      offline_simulated: config.offlineMode,
      generated_at: new Date().toISOString(),
      executive_summary: writerRes.data.executive_summary,
      escalate_for_human_review: writerRes.data.escalate_for_human_review,
      detected_typology: writerRes.data.detected_typology,
      overall_uncertainty: writerRes.data.overall_uncertainty,
      verified_observations: verifiedFindings,
      unresolved_hypotheses: unresolvedHypotheses,
      contradictions,
      missing_information: Array.from(
        new Set([...missingInformation, ...writerRes.data.missing_information])
      ),
      recommended_human_review_actions: writerRes.data.recommended_human_review_actions,
      disclaimer: config.offlineMode
        ? `${SCOPE_DISCLAIMER} (${OFFLINE_SIMULATION_BANNER})`
        : SCOPE_DISCLAIMER,
    };

    audit.append({
      event_type: 'report_synthesis',
      actor: 'Orchestrator',
      summary: `Completed ${systemVariant} report: escalate=${report.escalate_for_human_review}, verified=${verifiedFindings.length}, unresolved=${unresolvedHypotheses.length}`,
      offline_simulated: config.offlineMode,
      latency_ms: 1,
      input_tokens: 0,
      output_tokens: 0,
      cost_usd: 0,
    });

    transition('COMPLETED');
    return {
      run_id: `${scenario.scenario_id}_${systemVariant}_${Date.now()}`,
      scenario,
      system_variant: systemVariant,
      offline_simulated: config.offlineMode,
      started_at: startedAt,
      completed_at: new Date().toISOString(),
      state_history: stateHistory,
      timeline,
      ego_graph: uiEgoGraph,
      retrieved_passages: passages,
      initial_findings: initialFindings,
      verified_findings: verifiedFindings,
      unresolved_hypotheses: unresolvedHypotheses,
      verification_iterations: verificationIterations,
      report,
      audit_log: audit.getEntries(),
      totals: audit.getTotals(),
    };
  } catch (err: unknown) {
    transition('FAILED');
    const msg = err instanceof Error ? err.message : 'Unknown investigation failure';
    audit.append({
      event_type: 'error',
      actor: 'Orchestrator',
      summary: msg,
      latency_ms: 0,
      input_tokens: 0,
      output_tokens: 0,
      cost_usd: 0,
    });
    throw err;
  } finally {
    unsub();
  }
}
