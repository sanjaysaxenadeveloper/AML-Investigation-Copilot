import { z } from 'zod';

export type KycRisk = 'low' | 'medium' | 'high';
export type CustomerSegment = 'retail' | 'sme' | 'corporate' | 'private_wealth';
export type TxnChannel = 'wire' | 'ach' | 'cash_deposit' | 'swift' | 'internal_transfer' | 'card_settlement';

export type LaunderingTypology =
  | 'licit_baseline'
  | 'structuring_smurfing'
  | 'fan_out'
  | 'fan_in'
  | 'scatter_gather'
  | 'cycle_round_tripping'
  | 'layering_rapid_passthrough'
  | 'mule_account'
  | 'dormant_sudden_activity'
  | 'hard_neg_payroll_fan_out'
  | 'hard_neg_utility_fan_in'
  | 'hard_neg_high_velocity_merchant'
  | 'hard_neg_family_remittance'
  | 'hard_neg_property_settlement'
  | 'contradiction_business_velocity';

export interface Customer {
  customer_id: string;
  name: string;
  segment: CustomerSegment;
  country: string;
  kyc_risk: KycRisk;
  occupation: string;
  declared_income_band: string;
  declared_monthly_turnover_usd: number;
  notes: string;
}

export interface Account {
  account_id: string;
  customer_id: string;
  account_type: 'checking' | 'savings' | 'commercial' | 'treasury';
  currency: string;
  country: string;
  open_date: string;
  dormant_flag: boolean;
  prior_sar_count: number;
  network_id: string;
}

export interface Transaction {
  txn_id: string;
  from_acct: string;
  to_acct: string;
  amount: number;
  currency: string;
  timestamp: string; // ISO string
  epoch_ms: number;
  channel: TxnChannel;
  country: string;
  label: 'licit' | 'laundering';
  pattern_id: string;
  typology: LaunderingTypology;
  network_id: string;
  memo: string;
}

export type AlertStatus = 'new' | 'investigating' | 'needs-review' | 'done';

export interface AlertItem {
  alert_id: string;
  account_id: string;
  txn_id?: string;
  rule_triggered: string;
  alert_time: string;
  risk_score: number; // deterministic rule score 0-100
  status: AlertStatus;
}

export interface ExpectedFinding {
  finding_key: string;
  description: string;
  required_txn_ids: string[];
  required_doc_ids: string[];
}

export interface ScenarioGroundTruth {
  is_suspicious: boolean;
  typology: LaunderingTypology;
  expected_findings: ExpectedFinding[];
  legitimate_explanation?: string;
  unresolved_questions: string[];
  contradiction?: boolean;
}

export interface BenchmarkScenario {
  scenario_id: string;
  split: 'dev' | 'test';
  is_pilot: boolean;
  alert: AlertItem;
  network_id: string;
  ground_truth: ScenarioGroundTruth;
  relevant_doc_ids: string[];
}

export type KnowledgeSourceType =
  | 'typology_guide'
  | 'red_flag_checklist'
  | 'investigation_procedure'
  | 'escalation_guidance'
  | 'historical_case_report'
  | 'uploaded_guidance';

export interface KnowledgeDocument {
  doc_id: string;
  title: string;
  source_type: KnowledgeSourceType;
  publication_date: string;
  jurisdiction: string;
  section_headings: string[];
  source_url: string;
  body: string;
}

export interface DocumentChunk {
  chunk_id: string; // docId#sec#n
  doc_id: string;
  doc_title: string;
  source_type: KnowledgeSourceType;
  section_heading: string;
  section_index: number;
  chunk_index: number;
  text: string;
  source_url: string;
}

export interface RetrievedPassage {
  chunk: DocumentChunk;
  final_score: number;
  bm25_score: number;
  bm25_rank: number | null;
  dense_score: number;
  dense_rank: number | null;
  rrf_score: number;
  rerank_score: number;
  rerank_rank: number;
}

// Strict Zod schemas for Agent JSON outputs
export const NumericClaimSchema = z.object({
  metric: z.enum([
    'account_total_outflow',
    'account_total_inflow',
    'account_txn_count',
    'sub_threshold_count',
    'pass_through_ratio',
    'fan_out_degree',
    'fan_in_degree',
    'cycle_count',
    'velocity_max_window_count',
  ]),
  value: z.number(),
  scope: z.string(), // e.g., account_id or "ACCT-0001:outflow"
});

export type NumericClaim = z.infer<typeof NumericClaimSchema>;

export const FollowUpQuerySchema = z.object({
  tool: z.enum([
    'getAccountTransactions',
    'sumAmount',
    'countTxns',
    'velocityWindow',
    'structuringScore',
    'egoNetwork',
    'findCycles',
    'fanInFanOut',
    'passThroughRatio',
    'searchKnowledge',
  ]),
  args: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
});

export type FollowUpQuery = z.infer<typeof FollowUpQuerySchema>;

export const FindingSchema = z.object({
  finding_id: z.string(),
  agent_origin: z.string().optional(),
  claim: z.string(),
  evidence_ids: z.array(z.string()),
  source_ids: z.array(z.string()),
  supporting_observations: z.array(z.string()),
  contradicting_observations: z.array(z.string()),
  uncertainty: z.enum(['low', 'medium', 'high']),
  uncertainty_reason: z.string(),
  follow_up_query: FollowUpQuerySchema.optional(),
  numeric_claims: z.array(NumericClaimSchema).optional(),
});

export type Finding = z.infer<typeof FindingSchema>;

export const AgentFindingsResponseSchema = z.object({
  findings: z.array(FindingSchema),
  detected_typology_hypothesis: z.string().optional(),
  elevated_risk_recommended: z.boolean().optional(),
});

export type AgentFindingsResponse = z.infer<typeof AgentFindingsResponseSchema>;

export interface VerificationCheckItem {
  check_type: 'existence' | 'numeric' | 'support' | 'contradiction' | 'gap';
  finding_id: string;
  status: 'passed' | 'failed' | 'llm_judged_passed' | 'llm_judged_failed' | 'warning' | 'skipped';
  is_llm_judged: boolean;
  message: string;
  expected_value?: number | string;
  observed_value?: number | string;
  missing_ids?: string[];
  remediation_query?: FollowUpQuery;
}

export interface VerificationIterationLog {
  iteration: number;
  checks: VerificationCheckItem[];
  failed_count: number;
  targeted_actions_taken: string[];
  resolved_in_iteration: number;
}

export interface FinalInvestigationReport {
  report_id: string;
  scenario_id: string;
  alert_id: string;
  account_id: string;
  system_variant: 'baseline_a' | 'baseline_b' | 'proposed_aev';
  offline_simulated: boolean;
  generated_at: string;
  executive_summary: string;
  escalate_for_human_review: boolean;
  detected_typology: string;
  overall_uncertainty: 'low' | 'medium' | 'high';
  verified_observations: Finding[];
  unresolved_hypotheses: Finding[];
  contradictions: Array<{
    description: string;
    involved_finding_ids: string[];
    evidence_ids: string[];
  }>;
  missing_information: string[];
  recommended_human_review_actions: string[];
  disclaimer: string;
}

export interface GraphPathRecord {
  path_id: string;
  description: string;
  account_ids: string[];
  txn_ids: string[];
  total_amount: number;
  pattern_type: 'cycle' | 'layering_chain' | 'fan_out' | 'fan_in' | 'scatter_gather';
}
