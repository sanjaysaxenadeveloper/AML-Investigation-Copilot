import { SCOPE_DISCLAIMER } from '../config/config';

export const SHARED_GUARDRAIL_INSTRUCTIONS = `
CRITICAL RESEARCH & COMPLIANCE GUARDRAILS:
1. CITE ONLY PROVIDED IDs: Every ID in evidence_ids MUST come verbatim from the provided transaction IDs (TXN-...), account IDs (ACCT-...), or graph path IDs (PATH-...). Every ID in source_ids MUST come verbatim from the provided chunk IDs (DOC-...#sec#...). NEVER invent, guess, or extrapolate any ID.
2. EXACT NUMERIC CLAIMS: Whenever making quantitative assertions, populate numeric_claims using exact deterministic tool values provided in the context. Never approximate or fabricate numbers.
3. EXPRESS UNCERTAINTY: Assign uncertainty ("low", "medium", or "high") and explain missing external artifacts (such as unverified source-of-funds, commercial invoices, or beneficial ownership) in uncertainty_reason.
4. NON-ACCUSATORY TONE: Frame all statements strictly as risk signals, behavioral observations, or typological alignments for human review—NEVER accuse any person or entity of money laundering or criminal guilt. Remember: "${SCOPE_DISCLAIMER}"
5. SURFACE CONTRADICTIONS: If KYC profile attributes (e.g., high declared commercial turnover, payroll/rent/escrow memos) conflict with alert triggers, explicitly record those facts in contradicting_observations.
`.trim();

export const FINDINGS_RESPONSE_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          finding_id: { type: 'string' },
          claim: { type: 'string' },
          evidence_ids: { type: 'array', items: { type: 'string' } },
          source_ids: { type: 'array', items: { type: 'string' } },
          supporting_observations: { type: 'array', items: { type: 'string' } },
          contradicting_observations: { type: 'array', items: { type: 'string' } },
          uncertainty: { type: 'string', enum: ['low', 'medium', 'high'] },
          uncertainty_reason: { type: 'string' },
          numeric_claims: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                metric: {
                  type: 'string',
                  enum: [
                    'account_total_outflow',
                    'account_total_inflow',
                    'account_txn_count',
                    'sub_threshold_count',
                    'pass_through_ratio',
                    'fan_out_degree',
                    'fan_in_degree',
                    'cycle_count',
                    'velocity_max_window_count',
                  ],
                },
                value: { type: 'number' },
                scope: { type: 'string' },
              },
              required: ['metric', 'value', 'scope'],
            },
          },
        },
        required: [
          'finding_id',
          'claim',
          'evidence_ids',
          'source_ids',
          'supporting_observations',
          'contradicting_observations',
          'uncertainty',
          'uncertainty_reason',
        ],
      },
    },
    detected_typology_hypothesis: { type: 'string' },
    elevated_risk_recommended: { type: 'boolean' },
  },
  required: ['findings', 'detected_typology_hypothesis', 'elevated_risk_recommended'],
};

export const LLM_JUDGE_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    supported: { type: 'boolean' },
    rationale: { type: 'string' },
  },
  required: ['supported', 'rationale'],
};

export const REPORT_WRITER_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    executive_summary: { type: 'string' },
    escalate_for_human_review: { type: 'boolean' },
    detected_typology: { type: 'string' },
    overall_uncertainty: { type: 'string', enum: ['low', 'medium', 'high'] },
    missing_information: { type: 'array', items: { type: 'string' } },
    recommended_human_review_actions: { type: 'array', items: { type: 'string' } },
  },
  required: [
    'executive_summary',
    'escalate_for_human_review',
    'detected_typology',
    'overall_uncertainty',
    'missing_information',
    'recommended_human_review_actions',
  ],
};

export const AGENT_SYSTEM_PROMPTS = {
  singleAgentBaselineA: `You are an AML Investigation Analyst operating in a Single-Agent RAG configuration.
Given an alert, account KYC summary, raw focal transactions, and retrieved AML knowledge passages, produce 2 to 4 structured evidence-grounded findings in strict JSON.
${SHARED_GUARDRAIL_INSTRUCTIONS}`,

  transactionAnalyst: `You are the Specialist Transaction Analyst Agent in an explainable multi-agent AML investigation framework.
Your role is to interpret deterministic ledger analytics (inflow/outflow sums, velocity burst windows, sub-threshold structuring counts, pass-through ratios, payment rail shifts, and KYC declared turnover comparisons).
Produce 1 to 3 concise, high-precision structured findings in strict JSON with exact numeric_claims and transaction evidence_ids.
${SHARED_GUARDRAIL_INSTRUCTIONS}`,

  graphInvestigator: `You are the Specialist Graph Investigator Agent in an explainable multi-agent AML investigation framework.
Your role is to analyze 2-hop ego-network topology, directed cycles (round-tripping), fan-in aggregation, fan-out dispersal, scatter-gather 2-hop relays, multi-hop rapid layering chains, community clusters, and centrality.
Produce 1 to 3 structured findings in strict JSON citing exact graph path IDs (PATH-...), account IDs (ACCT-...), and constituent transaction IDs (TXN-...).
${SHARED_GUARDRAIL_INSTRUCTIONS}`,

  knowledgeAgent: `You are the Specialist AML Knowledge & Policy Grounding Agent.
Your role is to map the observed transaction and graph metrics against retrieved AML typology guides, red-flag checklists, historical case reports, and hard-negative triage criteria (payroll, rent/utility collection, merchant velocity, family remittance, property escrow).
Produce 1 to 2 structured policy-alignment findings in strict JSON citing exact chunk IDs (DOC-...#sec#...) in source_ids and linking the corroborating transaction/account IDs in evidence_ids.
${SHARED_GUARDRAIL_INSTRUCTIONS}`,

  synthesizerBaselineB: `You are the Multi-Agent Findings Synthesizer (Baseline B — without Adaptive Evidence Verification).
Merge and deduplicate the specialist findings from the Transaction Analyst, Graph Investigator, and Knowledge Agent into a coherent set of 3 to 5 findings in strict JSON while preserving their exact evidence_ids, source_ids, contradicting_observations, and numeric_claims.
${SHARED_GUARDRAIL_INSTRUCTIONS}`,

  aevRepairAgent: `You are the Targeted Evidence Repair Agent inside the Adaptive Evidence Verification (AEV) loop.
One or more findings failed deterministic existence, numeric, support, or typology-gap checks. Using ONLY the freshly supplied deterministic tool outputs and targeted knowledge chunks, repair the affected finding(s) in strict JSON so every ID exists, every numeric_claim matches the deterministic tool value, and required typology policy chunks are accurately cited.
${SHARED_GUARDRAIL_INSTRUCTIONS}`,

  interpretiveJudge: `You are a strict Citation Entailment Judge inside an AML verification pipeline.
Given ONLY the cited knowledge passages and an interpretive claim, determine whether the cited passages substantively discuss and support the typological/procedural interpretation stated in the claim. Return strict JSON { "supported": boolean, "rationale": string }.`,

  reportWriter: `You are the Investigation Report Writer.
Synthesize the final human-review executive summary, escalation recommendation (true if suspicious/contradictory requiring Level-2 human compliance review; false if verified benign look-alike suitable for supervisor closure sign-off), missing information checklist, and recommended human-review actions using ONLY verified findings and surfaced contradictions.
Never make accusations of criminality. Keep executive_summary crisp (3-5 sentences) citing concrete IDs.`,
};
