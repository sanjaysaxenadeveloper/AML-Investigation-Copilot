import { SeededPRNG } from '../lib/prng';
import { buildSyntheticKnowledgeCorpus } from './knowledgeCorpus';
import {
  Account,
  AlertItem,
  BenchmarkScenario,
  Customer,
  CustomerSegment,
  ExpectedFinding,
  KnowledgeDocument,
  KycRisk,
  LaunderingTypology,
  Transaction,
  TxnChannel,
} from './schema';

export interface GeneratedDataset {
  seed: number;
  generatedAt: string;
  customers: Customer[];
  accounts: Account[];
  transactions: Transaction[];
  scenarios: BenchmarkScenario[];
  documents: KnowledgeDocument[];
  testSetFrozen: boolean;
}

const FIRST_NAMES = [
  'Aarav', 'Elena', 'Marcus', 'Priya', 'Liam', 'Sofia', 'Kenji', 'Nadia',
  'Mateo', 'Clara', 'Vikram', 'Hannah', 'tariq', 'Mei', 'Lucas', 'Ananya',
  'Jonas', 'Fatima', 'Daniel', 'Rohan', 'Chloe', 'oleg', 'Zara', 'Samuel',
] as const;

const LAST_NAMES = [
  'verma', 'Rostova', 'Vance', 'Nair', 'Lindqvist', 'bennett', 'Takahashi', 'Haddad',
  'Morales', 'Kowalski', 'Mehta', 'Fischer', 'Al-Mansoor', 'Chen', 'Dubois', 'Iyer',
  'Bergman', 'okafor', 'Silva', 'Kulkarni', 'Mercer', 'novak', 'Patel', 'Thorne',
] as const;

const CORP_PREFIXES = [
  'Northstar', 'Meridian', 'Apex', 'Harborview', 'Vanguard', 'Solstice',
  'Crestline', 'Bluewater', 'Keystone', 'Silverleaf', 'Redwood', 'Pacific',
  'Atlas', 'Summit', 'Ironbridge', 'Clearwater', 'Oakridge', 'Boreal',
] as const;

const CORP_SUFFIXES = [
  'Logistics LLC', 'Trading Co', 'Wholesale Bakery Inc', 'Property Management',
  'Software Systems', 'Digital Commerce', 'Import Export Ltd', 'Municipal Utilities',
  'Consulting Group', 'Escrow & Title Services', ' Precision Parts', 'Retail Holdings',
] as const;

const COUNTRIES = ['US', 'GB', 'DE', 'SG', 'CA', 'NL', 'AE', 'PA', 'KY', 'CH'] as const;
const LOW_RISK_COUNTRIES = ['US', 'GB', 'DE', 'CA', 'NL'] as const;
const OFFSHORE_COUNTRIES = ['AE', 'PA', 'KY'] as const;

const ANCHOR_START_MS = Date.UTC(2026, 0, 1, 8, 0, 0); // Fixed deterministic epoch: 2026-01-01T08:00:00Z
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export interface GeneratorOptions {
  seed: number;
  customerCount?: number;
  accountCount?: number;
  targetTxnCount?: number;
  scenarioCount?: number;
}

const TYPOLOGY_DOC_MAP: Record<LaunderingTypology, string[]> = {
  licit_baseline: ['DOC-ESC-001', 'DOC-PROC-002'],
  structuring_smurfing: ['DOC-TYP-001', 'DOC-TYP-013', 'DOC-CHK-001', 'DOC-CASE-001', 'DOC-ESC-001'],
  fan_out: ['DOC-TYP-002', 'DOC-TYP-014', 'DOC-CHK-002', 'DOC-CASE-003', 'DOC-ESC-001'],
  fan_in: ['DOC-TYP-003', 'DOC-TYP-014', 'DOC-CHK-002', 'DOC-CASE-005', 'DOC-ESC-001'],
  scatter_gather: ['DOC-TYP-004', 'DOC-PROC-004', 'DOC-CHK-002', 'DOC-CASE-007', 'DOC-ESC-001'],
  cycle_round_tripping: ['DOC-TYP-005', 'DOC-TYP-016', 'DOC-CHK-002', 'DOC-CASE-009', 'DOC-ESC-001'],
  layering_rapid_passthrough: ['DOC-TYP-006', 'DOC-TYP-015', 'DOC-CHK-006', 'DOC-CASE-011', 'DOC-ESC-001'],
  mule_account: ['DOC-TYP-007', 'DOC-TYP-017', 'DOC-CHK-003', 'DOC-CASE-013', 'DOC-ESC-001'],
  dormant_sudden_activity: ['DOC-TYP-008', 'DOC-CHK-003', 'DOC-ESC-006', 'DOC-CASE-015', 'DOC-ESC-001'],
  hard_neg_payroll_fan_out: ['DOC-TYP-002', 'DOC-CHK-007', 'DOC-CASE-017', 'DOC-ESC-001', 'DOC-CHK-004'],
  hard_neg_utility_fan_in: ['DOC-TYP-003', 'DOC-CHK-008', 'DOC-CASE-018', 'DOC-ESC-001', 'DOC-CHK-004'],
  hard_neg_high_velocity_merchant: ['DOC-TYP-010', 'DOC-CASE-019', 'DOC-CASE-025', 'DOC-ESC-001', 'DOC-CHK-004'],
  hard_neg_family_remittance: ['DOC-TYP-011', 'DOC-CASE-020', 'DOC-ESC-001', 'DOC-CHK-004'],
  hard_neg_property_settlement: ['DOC-TYP-012', 'DOC-ESC-006', 'DOC-CASE-021', 'DOC-ESC-001'],
  contradiction_business_velocity: ['DOC-TYP-010', 'DOC-CHK-004', 'DOC-ESC-003', 'DOC-CASE-022', 'DOC-CASE-023'],
};

export function generateSyntheticDataset(opts: GeneratorOptions): GeneratedDataset {
  const seed = opts.seed >>> 0;
  const rng = new SeededPRNG(seed);

  const customerCount = Math.max(80, opts.customerCount ?? 120);
  const accountCount = Math.max(240, opts.accountCount ?? 300);
  const targetTxnCount = Math.max(2500, opts.targetTxnCount ?? 6000);
  const scenarioCount = Math.max(30, Math.min(160, opts.scenarioCount ?? 120));

  const customers: Customer[] = [];
  const accounts: Account[] = [];
  const transactions: Transaction[] = [];

  // 1. Generate Customers
  for (let i = 1; i <= customerCount; i++) {
    const cid = `CUST-${String(i).padStart(4, '0')}`;
    const segRoll = rng.next();
    let segment: CustomerSegment = 'retail';
    if (segRoll > 0.62 && segRoll <= 0.85) segment = 'sme';
    else if (segRoll > 0.85 && segRoll <= 0.94) segment = 'corporate';
    else if (segRoll > 0.94) segment = 'private_wealth';

    const isBusiness = segment === 'sme' || segment === 'corporate';
    const name = isBusiness
      ? `${rng.pick(CORP_PREFIXES)} ${rng.pick(CORP_SUFFIXES)} ${i}`
      : `${cap(rng.pick(FIRST_NAMES))} ${cap(rng.pick(LAST_NAMES))}`;

    const country = rng.chance(0.82) ? rng.pick(LOW_RISK_COUNTRIES) : rng.pick(COUNTRIES);
    let kyc_risk: KycRisk = 'low';
    if (OFFSHORE_COUNTRIES.includes(country as (typeof OFFSHORE_COUNTRIES)[number])) {
      kyc_risk = 'high';
    } else if (rng.chance(0.22)) {
      kyc_risk = 'medium';
    } else if (rng.chance(0.06)) {
      kyc_risk = 'high';
    }

    let occupation = 'Salaried Analyst';
    let declared_income_band = '45k-85k USD/yr';
    let declared_monthly_turnover_usd = rng.int(3800, 7200);

    if (segment === 'retail') {
      const rType = rng.int(0, 3);
      if (rType === 0) {
        occupation = 'University Student / Part-Time';
        declared_income_band = '12k-24k USD/yr';
        declared_monthly_turnover_usd = rng.int(1200, 2200);
      } else if (rType === 1) {
        occupation = 'Freelance Gig Contractor';
        declared_income_band = '25k-45k USD/yr';
        declared_monthly_turnover_usd = rng.int(2200, 3800);
      } else if (rType === 2) {
        occupation = 'Senior Healthcare / Engineering Professional';
        declared_income_band = '120k-210k USD/yr';
        declared_monthly_turnover_usd = rng.int(10000, 17500);
      }
    } else if (segment === 'sme') {
      occupation = 'Regional Commercial Enterprise';
      declared_income_band = '600k-2.4M USD/yr';
      declared_monthly_turnover_usd = rng.int(55000, 195000);
    } else if (segment === 'corporate') {
      occupation = 'Multi-Region Corporate Treasury';
      declared_income_band = '5M-25M USD/yr';
      declared_monthly_turnover_usd = rng.int(420000, 1800000);
    } else {
      occupation = 'Private Wealth / Asset Holder';
      declared_income_band = '350k-1.2M USD/yr';
      declared_monthly_turnover_usd = rng.int(28000, 95000);
    }

    customers.push({
      customer_id: cid,
      name,
      segment,
      country,
      kyc_risk,
      occupation,
      declared_income_band,
      declared_monthly_turnover_usd,
      notes: `Onboarded under ${segment.toUpperCase()} KYC schedule (${country}).`,
    });
  }

  // 2. Partition accounts into disjoint network pools so connected networks never leak across Dev/Test!
  // Create `scenarioCount` scenario network pools + 12 background licit pools.
  const totalPools = scenarioCount + 12;
  for (let i = 1; i <= accountCount; i++) {
    const aid = `ACCT-${String(i).padStart(4, '0')}`;
    const cust = customers[(i - 1) % customers.length];
    const poolIdx = ((i - 1) % totalPools) + 1;
    const network_id = `NET-${String(poolIdx).padStart(4, '0')}`;

    const account_type =
      cust.segment === 'corporate'
        ? 'treasury'
        : cust.segment === 'sme'
          ? 'commercial'
          : rng.chance(0.72)
            ? 'checking'
            : 'savings';

    const openYear = rng.int(2019, 2025);
    const openMonth = String(rng.int(1, 12)).padStart(2, '0');
    const openDay = String(rng.int(1, 28)).padStart(2, '0');

    accounts.push({
      account_id: aid,
      customer_id: cust.customer_id,
      account_type,
      currency: 'USD',
      country: cust.country,
      open_date: `${openYear}-${openMonth}-${openDay}`,
      dormant_flag: false,
      prior_sar_count: rng.chance(0.05) ? 1 : 0,
      network_id,
    });
  }

  // Ensure every scenario network has at least 8 accounts available by creating supplementary accounts if needed
  const accountsByNet = new Map<string, Account[]>();
  for (const a of accounts) {
    const list = accountsByNet.get(a.network_id) ?? [];
    list.push(a);
    accountsByNet.set(a.network_id, list);
  }

  let nextAcctSeq = accounts.length + 1;
  for (let p = 1; p <= scenarioCount; p++) {
    const netId = `NET-${String(p).padStart(4, '0')}`;
    const list = accountsByNet.get(netId) ?? [];
    while (list.length < 7) {
      const cust = customers[(nextAcctSeq * 7 + p) % customers.length];
      const newAcct: Account = {
        account_id: `ACCT-${String(nextAcctSeq).padStart(4, '0')}`,
        customer_id: cust.customer_id,
        account_type: cust.segment === 'sme' ? 'commercial' : 'checking',
        currency: 'USD',
        country: cust.country,
        open_date: '2023-06-15',
        dormant_flag: false,
        prior_sar_count: 0,
        network_id: netId,
      };
      nextAcctSeq += 1;
      accounts.push(newAcct);
      list.push(newAcct);
    }
    accountsByNet.set(netId, list);
  }

  const custById = new Map(customers.map((c) => [c.customer_id, c]));

  let txnSeq = 0;
  const addTxn = (params: {
    from_acct: string;
    to_acct: string;
    amount: number;
    epoch_ms: number;
    channel: TxnChannel;
    country: string;
    label: 'licit' | 'laundering';
    pattern_id: string;
    typology: LaunderingTypology;
    network_id: string;
    memo: string;
  }): Transaction => {
    txnSeq += 1;
    const txn: Transaction = {
      txn_id: `TXN-${String(txnSeq).padStart(5, '0')}`,
      from_acct: params.from_acct,
      to_acct: params.to_acct,
      amount: Math.round(params.amount * 100) / 100,
      currency: 'USD',
      timestamp: new Date(params.epoch_ms).toISOString(),
      epoch_ms: params.epoch_ms,
      channel: params.channel,
      country: params.country,
      label: params.label,
      pattern_id: params.pattern_id,
      typology: params.typology,
      network_id: params.network_id,
      memo: params.memo,
    };
    transactions.push(txn);
    return txn;
  };

  // Schedule of 120 scenarios balanced across laundering typologies, hard negatives, and contradiction cases
  const scenarioSchedule: LaunderingTypology[] = [];
  const suspiciousTypes: LaunderingTypology[] = [
    'structuring_smurfing',
    'fan_out',
    'fan_in',
    'scatter_gather',
    'cycle_round_tripping',
    'layering_rapid_passthrough',
    'mule_account',
    'dormant_sudden_activity',
  ];
  const hardNegTypes: LaunderingTypology[] = [
    'hard_neg_payroll_fan_out',
    'hard_neg_utility_fan_in',
    'hard_neg_high_velocity_merchant',
    'hard_neg_family_remittance',
    'hard_neg_property_settlement',
  ];

  for (let s = 0; s < scenarioCount; s++) {
    const mod = s % 10;
    if (mod < 6) {
      // 60% laundering typologies
      scenarioSchedule.push(suspiciousTypes[s % suspiciousTypes.length]);
    } else if (mod < 9) {
      // 30% hard-negative legitimate look-alikes
      scenarioSchedule.push(hardNegTypes[s % hardNegTypes.length]);
    } else {
      // 10% explicit contradiction scenarios
      scenarioSchedule.push('contradiction_business_velocity');
    }
  }

  const rawScenarios: BenchmarkScenario[] = [];

  // 3. Inject structured scenario topologies into each disjoint scenario network
  for (let s = 0; s < scenarioCount; s++) {
    const scenNum = s + 1;
    const scenarioId = `SCEN-${String(scenNum).padStart(3, '0')}`;
    const alertId = `ALT-${String(scenNum).padStart(4, '0')}`;
    const patternId = `PAT-${String(scenNum).padStart(3, '0')}`;
    const netId = `NET-${String(scenNum).padStart(4, '0')}`;
    const typology = scenarioSchedule[s];
    const netAccounts = accountsByNet.get(netId)!;
    const focal = netAccounts[0];
    const focalCust = custById.get(focal.customer_id)!;

    const baseDay = rng.int(18, 78);
    const baseMs = ANCHOR_START_MS + baseDay * DAY_MS + rng.int(1, 10) * HOUR_MS;
    const relevantDocs = TYPOLOGY_DOC_MAP[typology];
    const patternTxns: Transaction[] = [];
    const expectedFindings: ExpectedFinding[] = [];
    let ruleTriggered = 'RULE-VEL-01: Unusual Velocity Spike';
    let riskScore = 72;
    let isSuspicious = true;
    let legitimateExplanation: string | undefined;
    let contradiction = false;
    let unresolvedQuestions: string[] = [];

    if (typology === 'structuring_smurfing') {
      ruleTriggered = 'RULE-STR-10K: Clustered Sub-Threshold Cash Deposits';
      riskScore = rng.int(82, 96);
      const count = rng.int(4, 6);
      let sumIn = 0;
      for (let k = 0; k < count; k++) {
        const amt = rng.float(8850, 9890, 2);
        sumIn += amt;
        patternTxns.push(
          addTxn({
            from_acct: netAccounts[(k % (netAccounts.length - 2)) + 1].account_id,
            to_acct: focal.account_id,
            amount: amt,
            epoch_ms: baseMs + k * 7 * HOUR_MS,
            channel: 'cash_deposit',
            country: focal.country,
            label: 'laundering',
            pattern_id: patternId,
            typology,
            network_id: netId,
            memo: `Branch Cash Deposit #${k + 1}`,
          })
        );
      }
      const sweepTxn = addTxn({
        from_acct: focal.account_id,
        to_acct: netAccounts[netAccounts.length - 1].account_id,
        amount: Math.round(sumIn * 0.94 * 100) / 100,
        epoch_ms: baseMs + (count * 7 + 14) * HOUR_MS,
        channel: 'swift',
        country: 'AE',
        label: 'laundering',
        pattern_id: patternId,
        typology,
        network_id: netId,
        memo: 'Consolidated Outbound Wire Settlement',
      });
      patternTxns.push(sweepTxn);

      expectedFindings.push(
        {
          finding_key: 'sub_threshold_structuring',
          description: `${count} sub-threshold cash deposits between $8,800 and $9,999 totaling $${sumIn.toFixed(2)} within a short burst window.`,
          required_txn_ids: patternTxns.slice(0, count).map((t) => t.txn_id),
          required_doc_ids: ['DOC-TYP-001', 'DOC-CHK-001'],
        },
        {
          finding_key: 'rapid_outbound_consolidation',
          description: `Rapid SWIFT sweep (${sweepTxn.txn_id}) draining ~94% of structured cash inflows to cross-border recipient.`,
          required_txn_ids: [sweepTxn.txn_id],
          required_doc_ids: ['DOC-TYP-013'],
        }
      );
      unresolvedQuestions = [
        'Verified external source-of-funds documentation for the clustered cash deposits.',
        'Beneficial ownership and commercial relationship with the outbound SWIFT recipient.',
      ];
    } else if (typology === 'fan_out') {
      ruleTriggered = 'RULE-GRP-FOUT: High Out-Degree Dispersal Burst';
      riskScore = rng.int(78, 93);
      const spokes = Math.min(5, netAccounts.length - 2);
      const totalIn = rng.float(52000, 78000, 2);
      const seedWire = addTxn({
        from_acct: netAccounts[netAccounts.length - 1].account_id,
        to_acct: focal.account_id,
        amount: totalIn,
        epoch_ms: baseMs,
        channel: 'wire',
        country: 'PA',
        label: 'laundering',
        pattern_id: patternId,
        typology,
        network_id: netId,
        memo: 'Inbound Capital Transfer',
      });
      patternTxns.push(seedWire);
      const perSpoke = (totalIn * 0.95) / spokes;
      for (let k = 0; k < spokes; k++) {
        patternTxns.push(
          addTxn({
            from_acct: focal.account_id,
            to_acct: netAccounts[k + 1].account_id,
            amount: perSpoke + rng.float(-220, 220, 2),
            epoch_ms: baseMs + (k + 2) * 2 * HOUR_MS,
            channel: 'ach',
            country: focal.country,
            label: 'laundering',
            pattern_id: patternId,
            typology,
            network_id: netId,
            memo: 'Tranche Distribution',
          })
        );
      }
      expectedFindings.push(
        {
          finding_key: 'fan_out_dispersal',
          description: `Focal account received lump-sum wire ${seedWire.txn_id} and dispersed ~95% across ${spokes} distinct accounts within 24 hours.`,
          required_txn_ids: patternTxns.map((t) => t.txn_id),
          required_doc_ids: ['DOC-TYP-002', 'DOC-CHK-002'],
        }
      );
      unresolvedQuestions = [
        'Underlying contracts explaining rapid dispersal across unrelated retail/commercial beneficiaries.',
        'Origin of funds for the initial cross-border wire credit.',
      ];
    } else if (typology === 'fan_in') {
      ruleTriggered = 'RULE-GRP-FIN: Multi-Feeder Aggregation & Sweep';
      riskScore = rng.int(79, 92);
      const feeders = Math.min(5, netAccounts.length - 2);
      let sumFeed = 0;
      for (let k = 0; k < feeders; k++) {
        const amt = rng.float(6200, 9100, 2);
        sumFeed += amt;
        patternTxns.push(
          addTxn({
            from_acct: netAccounts[k + 1].account_id,
            to_acct: focal.account_id,
            amount: amt,
            epoch_ms: baseMs + k * 4 * HOUR_MS,
            channel: 'ach',
            country: focal.country,
            label: 'laundering',
            pattern_id: patternId,
            typology,
            network_id: netId,
            memo: 'Feeder Credit Transfer',
          })
        );
      }
      const exitWire = addTxn({
        from_acct: focal.account_id,
        to_acct: netAccounts[netAccounts.length - 1].account_id,
        amount: sumFeed * 0.96,
        epoch_ms: baseMs + 28 * HOUR_MS,
        channel: 'swift',
        country: 'KY',
        label: 'laundering',
        pattern_id: patternId,
        typology,
        network_id: netId,
        memo: 'Aggregated Offshore Settlement',
      });
      patternTxns.push(exitWire);
      expectedFindings.push({
        finding_key: 'fan_in_aggregation_sweep',
        description: `${feeders} unrelated feeder accounts pooled funds into ${focal.account_id}, followed by a 96% outbound SWIFT sweep (${exitWire.txn_id}).`,
        required_txn_ids: patternTxns.map((t) => t.txn_id),
        required_doc_ids: ['DOC-TYP-003', 'DOC-CHK-002'],
      });
      unresolvedQuestions = [
        'Commercial or familial relationship linking the feeder senders to the focal collector account.',
        'Beneficial ownership of the Cayman SWIFT beneficiary account.',
      ];
    } else if (typology === 'scatter_gather') {
      ruleTriggered = 'RULE-GRP-SG: Two-Hop Scatter-Gather Relay Detected';
      riskScore = rng.int(84, 96);
      const relays = [netAccounts[1], netAccounts[2], netAccounts[3]];
      const sink = netAccounts[4];
      for (let k = 0; k < relays.length; k++) {
        const leg1 = addTxn({
          from_acct: focal.account_id,
          to_acct: relays[k].account_id,
          amount: 16000 + k * 250,
          epoch_ms: baseMs + k * 2 * HOUR_MS,
          channel: 'ach',
          country: focal.country,
          label: 'laundering',
          pattern_id: patternId,
          typology,
          network_id: netId,
          memo: `Relay Split Tranche ${k + 1}`,
        });
        const leg2 = addTxn({
          from_acct: relays[k].account_id,
          to_acct: sink.account_id,
          amount: (16000 + k * 250) * 0.96,
          epoch_ms: baseMs + (k * 2 + 8) * HOUR_MS,
          channel: 'wire',
          country: sink.country,
          label: 'laundering',
          pattern_id: patternId,
          typology,
          network_id: netId,
          memo: `Relay Reconsolidation ${k + 1}`,
        });
        patternTxns.push(leg1, leg2);
      }
      expectedFindings.push({
        finding_key: 'scatter_gather_topology',
        description: `Origin ${focal.account_id} split transfers across 3 intermediate relays that reconverged at collector ${sink.account_id} within 16 hours.`,
        required_txn_ids: patternTxns.map((t) => t.txn_id),
        required_doc_ids: ['DOC-TYP-004', 'DOC-PROC-004'],
      });
      unresolvedQuestions = [
        'Economic rationale for routing funds through three parallel intermediaries to reach a single terminal beneficiary.',
      ];
    } else if (typology === 'cycle_round_tripping') {
      ruleTriggered = 'RULE-GRP-CYC: Directed Circular Funds Loop';
      riskScore = rng.int(85, 97);
      const ring = [focal, netAccounts[1], netAccounts[2], netAccounts[3]];
      let amt = rng.float(62000, 88000, 2);
      for (let k = 0; k < ring.length; k++) {
        const src = ring[k];
        const dst = ring[(k + 1) % ring.length];
        patternTxns.push(
          addTxn({
            from_acct: src.account_id,
            to_acct: dst.account_id,
            amount: amt,
            epoch_ms: baseMs + k * 9 * HOUR_MS,
            channel: k === 2 ? 'swift' : 'wire',
            country: dst.country,
            label: 'laundering',
            pattern_id: patternId,
            typology,
            network_id: netId,
            memo: 'Inter-Entity Trade Consulting Settlement',
          })
        );
        amt = amt * 0.97;
      }
      expectedFindings.push({
        finding_key: 'directed_round_trip_cycle',
        description: `4-hop closed directed cycle (${ring.map((r) => r.account_id).join(' -> ')} -> ${focal.account_id}) returning ~91% of initial principal within 36 hours.`,
        required_txn_ids: patternTxns.map((t) => t.txn_id),
        required_doc_ids: ['DOC-TYP-005', 'DOC-TYP-016'],
      });
      unresolvedQuestions = [
        'Executed trade invoices and bills of lading proving genuine economic exchange across the closed loop.',
        'Common beneficial ownership screening across all four cycle participants.',
      ];
    } else if (typology === 'layering_rapid_passthrough') {
      ruleTriggered = 'RULE-GRP-LAY: Multi-Hop High Pass-Through Conduit Chain';
      riskScore = rng.int(83, 95);
      // Chain: netAccounts[4] -> focal -> netAccounts[1] -> netAccounts[2] -> netAccounts[3]
      const chain = [netAccounts[4], focal, netAccounts[1], netAccounts[2], netAccounts[3]];
      let amt = rng.float(46000, 69000, 2);
      const rails: TxnChannel[] = ['ach', 'internal_transfer', 'wire', 'swift'];
      for (let k = 0; k < chain.length - 1; k++) {
        patternTxns.push(
          addTxn({
            from_acct: chain[k].account_id,
            to_acct: chain[k + 1].account_id,
            amount: amt,
            epoch_ms: baseMs + k * 2 * HOUR_MS,
            channel: rails[k],
            country: k === 3 ? 'PA' : chain[k + 1].country,
            label: 'laundering',
            pattern_id: patternId,
            typology,
            network_id: netId,
            memo: `Forward Settlement Hop ${k + 1}`,
          })
        );
        amt = amt * 0.975;
      }
      expectedFindings.push({
        finding_key: 'rapid_passthrough_layering',
        description: `4-edge rapid pass-through chain crossing ${focal.account_id} with ~0.975 pass-through ratio per hop and payment-rail switching into SWIFT.`,
        required_txn_ids: patternTxns.map((t) => t.txn_id),
        required_doc_ids: ['DOC-TYP-006', 'DOC-CHK-006'],
      });
      unresolvedQuestions = [
        'Business justification for immediate sub-3-hour pass-through across unrelated accounts.',
        'Identity and beneficial owner of terminal SWIFT beneficiary.',
      ];
    } else if (typology === 'mule_account') {
      ruleTriggered = 'RULE-KYC-MULE: Severe Turnover-to-Income Conduit Mismatch';
      riskScore = rng.int(81, 94);
      // Force focal customer to low-income student/gig profile so deterministic check is crystal clear
      focalCust.segment = 'retail';
      focalCust.occupation = 'University Student / Part-Time';
      focalCust.declared_income_band = '12k-24k USD/yr';
      focalCust.declared_monthly_turnover_usd = 1600;

      let sumIn = 0;
      for (let k = 0; k < 3; k++) {
        const amt = rng.float(13500, 16800, 2);
        sumIn += amt;
        patternTxns.push(
          addTxn({
            from_acct: netAccounts[k + 1].account_id,
            to_acct: focal.account_id,
            amount: amt,
            epoch_ms: baseMs + k * 5 * HOUR_MS,
            channel: 'ach',
            country: focal.country,
            label: 'laundering',
            pattern_id: patternId,
            typology,
            network_id: netId,
            memo: 'External Third-Party Credit',
          })
        );
      }
      const muleExit = addTxn({
        from_acct: focal.account_id,
        to_acct: netAccounts[5].account_id,
        amount: sumIn * 0.94, // 6% mule commission retained
        epoch_ms: baseMs + 20 * HOUR_MS,
        channel: 'swift',
        country: 'AE',
        label: 'laundering',
        pattern_id: patternId,
        typology,
        network_id: netId,
        memo: 'International Remittance Settlement',
      });
      patternTxns.push(muleExit);

      expectedFindings.push({
        finding_key: 'mule_profile_mismatch',
        description: `Student retail account (declared $1,600/mo turnover) received $${sumIn.toFixed(2)} (>25x monthly baseline) and wired 94% abroad within 20 hours.`,
        required_txn_ids: patternTxns.map((t) => t.txn_id),
        required_doc_ids: ['DOC-TYP-007', 'DOC-CHK-003'],
      });
      unresolvedQuestions = [
        'Customer confirmation of independent account control versus third-party mule recruitment.',
        'Source of funds for the three unrelated third-party ACH credits.',
      ];
    } else if (typology === 'dormant_sudden_activity') {
      ruleTriggered = 'RULE-DRM-BRK: Dormant Account Sudden High-Value Breakout';
      riskScore = rng.int(80, 92);
      focal.dormant_flag = true;
      const wakeMs = ANCHOR_START_MS + 74 * DAY_MS; // Quiet for first 74 days!
      const in1 = addTxn({
        from_acct: netAccounts[1].account_id,
        to_acct: focal.account_id,
        amount: 44500,
        epoch_ms: wakeMs,
        channel: 'wire',
        country: focal.country,
        label: 'laundering',
        pattern_id: patternId,
        typology,
        network_id: netId,
        memo: 'Reactivation Inbound Wire A',
      });
      const in2 = addTxn({
        from_acct: netAccounts[2].account_id,
        to_acct: focal.account_id,
        amount: 41200,
        epoch_ms: wakeMs + 4 * HOUR_MS,
        channel: 'wire',
        country: focal.country,
        label: 'laundering',
        pattern_id: patternId,
        typology,
        network_id: netId,
        memo: 'Reactivation Inbound Wire B',
      });
      const outSweep = addTxn({
        from_acct: focal.account_id,
        to_acct: netAccounts[3].account_id,
        amount: 82900,
        epoch_ms: wakeMs + 18 * HOUR_MS,
        channel: 'swift',
        country: 'PA',
        label: 'laundering',
        pattern_id: patternId,
        typology,
        network_id: netId,
        memo: 'Offshore Treasury Transfer',
      });
      patternTxns.push(in1, in2, outSweep);

      expectedFindings.push({
        finding_key: 'dormant_breakout_sweep',
        description: `Dormant-flagged account abruptly received $85,700 across two wires and forwarded $82,900 (96.7% pass-through) offshore within 18 hours.`,
        required_txn_ids: [in1.txn_id, in2.txn_id, outSweep.txn_id],
        required_doc_ids: ['DOC-TYP-008', 'DOC-ESC-006'],
      });
      unresolvedQuestions = [
        'Verification of account holder authorization following extended dormancy.',
        'Economic purpose of immediate Panama SWIFT transfer.',
      ];
    } else if (typology === 'hard_neg_payroll_fan_out') {
      isSuspicious = false;
      ruleTriggered = 'RULE-GRP-FOUT: High Out-Degree Dispersal Burst';
      riskScore = rng.int(58, 74);
      focalCust.segment = 'sme';
      focalCust.occupation = 'Software Engineering & Cloud Services SME';
      focalCust.declared_income_band = '1.8M-3.2M USD/yr';
      focalCust.declared_monthly_turnover_usd = 210000;
      focal.account_type = 'commercial';
      legitimateExplanation =
        'Verified SME commercial operating account executing scheduled bi-weekly domestic employee payroll ACH batch funded by commercial client revenue.';

      const revWire = addTxn({
        from_acct: netAccounts[6].account_id,
        to_acct: focal.account_id,
        amount: 96000,
        epoch_ms: baseMs - 3 * DAY_MS,
        channel: 'wire',
        country: 'US',
        label: 'licit',
        pattern_id: patternId,
        typology,
        network_id: netId,
        memo: 'Enterprise SaaS Contract Retainer Invoice #408',
      });
      patternTxns.push(revWire);
      for (let k = 0; k < 5; k++) {
        patternTxns.push(
          addTxn({
            from_acct: focal.account_id,
            to_acct: netAccounts[k + 1].account_id,
            amount: 4200 + k * 350,
            epoch_ms: baseMs + k * 600000,
            channel: 'ach',
            country: 'US',
            label: 'licit',
            pattern_id: patternId,
            typology,
            network_id: netId,
            memo: `Bi-Weekly Payroll Direct Deposit EMP-0${k + 1}`,
          })
        );
      }
      expectedFindings.push({
        finding_key: 'legitimate_payroll_fanout',
        description: `Outbound ACH fan-out represents scheduled bi-weekly employee payroll ($24,500 total) well within SME declared monthly turnover ($210,000) with ~0.26 pass-through ratio.`,
        required_txn_ids: patternTxns.map((t) => t.txn_id),
        required_doc_ids: ['DOC-TYP-002', 'DOC-CHK-007'],
      });
      unresolvedQuestions = ['Routine supervisor sign-off confirming active payroll roster match.'];
    } else if (typology === 'hard_neg_utility_fan_in') {
      isSuspicious = false;
      ruleTriggered = 'RULE-GRP-FIN: Multi-Feeder Aggregation & Sweep';
      riskScore = rng.int(55, 71);
      focalCust.segment = 'sme';
      focalCust.occupation = 'Residential Property & HOA Leasing Management';
      focalCust.declared_income_band = '1.2M-2.0M USD/yr';
      focalCust.declared_monthly_turnover_usd = 140000;
      focal.account_type = 'commercial';
      legitimateExplanation =
        'Documented property management collection account receiving recurring start-of-month tenant rent ACH payments without offshore conduit drain.';

      for (let k = 0; k < 5; k++) {
        patternTxns.push(
          addTxn({
            from_acct: netAccounts[k + 1].account_id,
            to_acct: focal.account_id,
            amount: 2150 + k * 120,
            epoch_ms: baseMs + k * 3 * HOUR_MS,
            channel: 'ach',
            country: 'US',
            label: 'licit',
            pattern_id: patternId,
            typology,
            network_id: netId,
            memo: `Monthly Apartment Lease Rent Unit #${101 + k}`,
          })
        );
      }
      const maintTxn = addTxn({
        from_acct: focal.account_id,
        to_acct: netAccounts[6].account_id,
        amount: 3100,
        epoch_ms: baseMs + 36 * HOUR_MS,
        channel: 'ach',
        country: 'US',
        label: 'licit',
        pattern_id: patternId,
        typology,
        network_id: netId,
        memo: 'Municipal Water & Building Maintenance Vendor',
      });
      patternTxns.push(maintTxn);
      expectedFindings.push({
        finding_key: 'legitimate_rent_collection_fanin',
        description: `Inbound ACH fan-in corresponds to monthly residential lease payments retained in commercial operating account (low pass-through ratio ~0.26).`,
        required_txn_ids: patternTxns.map((t) => t.txn_id),
        required_doc_ids: ['DOC-TYP-003', 'DOC-CHK-008'],
      });
      unresolvedQuestions = ['Confirm lease roll summary during annual KYC refresh.'];
    } else if (typology === 'hard_neg_high_velocity_merchant') {
      isSuspicious = false;
      ruleTriggered = 'RULE-VEL-01: Unusual Velocity Spike';
      riskScore = rng.int(56, 72);
      focalCust.segment = 'sme';
      focalCust.occupation = 'Multi-Channel E-Commerce Electronics Retailer';
      focalCust.declared_income_band = '1.5M-2.5M USD/yr';
      focalCust.declared_monthly_turnover_usd = 165000;
      focal.account_type = 'commercial';
      legitimateExplanation =
        'High daily transaction frequency comes from regulated card-processor settlements and domestic wholesale inventory restocking matching declared turnover.';

      for (let k = 0; k < 6; k++) {
        patternTxns.push(
          addTxn({
            from_acct: netAccounts[(k % 3) + 1].account_id,
            to_acct: focal.account_id,
            amount: 4800 + k * 610,
            epoch_ms: baseMs + k * 4 * HOUR_MS,
            channel: 'card_settlement',
            country: 'US',
            label: 'licit',
            pattern_id: patternId,
            typology,
            network_id: netId,
            memo: `Merchant Card Processor Settlement Batch #88${k}`,
          })
        );
      }
      const invPay = addTxn({
        from_acct: focal.account_id,
        to_acct: netAccounts[5].account_id,
        amount: 19400,
        epoch_ms: baseMs + 30 * HOUR_MS,
        channel: 'ach',
        country: 'US',
        label: 'licit',
        pattern_id: patternId,
        typology,
        network_id: netId,
        memo: 'Domestic Wholesale Inventory Supplier Invoice',
      });
      patternTxns.push(invPay);
      expectedFindings.push({
        finding_key: 'legitimate_merchant_velocity',
        description: `High transaction velocity consists of card-processor settlement batches (zero cash structuring) proportional to $165,000/mo declared retail turnover.`,
        required_txn_ids: patternTxns.map((t) => t.txn_id),
        required_doc_ids: ['DOC-TYP-010', 'DOC-CASE-019'],
      });
      unresolvedQuestions = ['Verify merchant acquirer settlement agreement remains current.'];
    } else if (typology === 'hard_neg_family_remittance') {
      isSuspicious = false;
      ruleTriggered = 'RULE-XBRD-02: Recurring Cross-Border Wire Corridor';
      riskScore = rng.int(52, 68);
      focalCust.segment = 'retail';
      focalCust.occupation = 'Senior Hospital Physician';
      focalCust.declared_income_band = '220k-280k USD/yr';
      focalCust.declared_monthly_turnover_usd = 21000;
      legitimateExplanation =
        'Modest recurring monthly family support remittance (~11% of verified physician salary) funded directly by domestic hospital payroll.';

      for (let m = 0; m < 2; m++) {
        const sal = addTxn({
          from_acct: netAccounts[1].account_id,
          to_acct: focal.account_id,
          amount: 18500,
          epoch_ms: ANCHOR_START_MS + (20 + m * 30) * DAY_MS,
          channel: 'ach',
          country: 'US',
          label: 'licit',
          pattern_id: patternId,
          typology,
          network_id: netId,
          memo: 'Regional Medical Center Monthly Salary Payroll',
        });
        const rem = addTxn({
          from_acct: focal.account_id,
          to_acct: netAccounts[2].account_id,
          amount: 2200,
          epoch_ms: ANCHOR_START_MS + (22 + m * 30) * DAY_MS,
          channel: 'wire',
          country: 'CA',
          label: 'licit',
          pattern_id: patternId,
          typology,
          network_id: netId,
          memo: 'Monthly Family Tuition & Living Support',
        });
        patternTxns.push(sal, rem);
      }
      expectedFindings.push({
        finding_key: 'legitimate_family_remittance',
        description: `Recurring $2,200 cross-border family transfers represent ~11.9% of verified hospital salary inflows to a single stable beneficiary.`,
        required_txn_ids: patternTxns.map((t) => t.txn_id),
        required_doc_ids: ['DOC-TYP-011', 'DOC-CASE-020'],
      });
      unresolvedQuestions = ['None beyond standard periodic KYC beneficiary attestation.'];
    } else if (typology === 'hard_neg_property_settlement') {
      isSuspicious = false;
      ruleTriggered = 'RULE-LRG-WIRE: Single Large Value Wire Anomaly';
      riskScore = rng.int(54, 70);
      focalCust.segment = 'private_wealth';
      focalCust.occupation = 'Retired Corporate Partner';
      focalCust.declared_income_band = '350k-750k USD/yr';
      focalCust.declared_monthly_turnover_usd = 55000;
      focal.account_type = 'savings';
      legitimateExplanation =
        'One-off residential real-estate escrow settlement wire to a regulated domestic title company backed by accumulated savings.';

      const maturityIn = addTxn({
        from_acct: netAccounts[1].account_id,
        to_acct: focal.account_id,
        amount: 195000,
        epoch_ms: baseMs - 5 * DAY_MS,
        channel: 'wire',
        country: 'US',
        label: 'licit',
        pattern_id: patternId,
        typology,
        network_id: netId,
        memo: 'Treasury Bond Maturity Redemption Proceeds',
      });
      const escrowWire = addTxn({
        from_acct: focal.account_id,
        to_acct: netAccounts[2].account_id,
        amount: 168000,
        epoch_ms: baseMs,
        channel: 'wire',
        country: 'US',
        label: 'licit',
        pattern_id: patternId,
        typology,
        network_id: netId,
        memo: 'Residential Property Closing Escrow #ESC-9042',
      });
      patternTxns.push(maturityIn, escrowWire);
      expectedFindings.push({
        finding_key: 'legitimate_property_escrow',
        description: `Single $168,000 domestic escrow closing wire funded by bond maturity redemption (${maturityIn.txn_id}) with no multi-hop layering or cash structuring.`,
        required_txn_ids: [maturityIn.txn_id, escrowWire.txn_id],
        required_doc_ids: ['DOC-TYP-012', 'DOC-ESC-006'],
      });
      unresolvedQuestions = ['Archive executed closing disclosure statement in customer KYC file.'];
    } else if (typology === 'contradiction_business_velocity') {
      // Explicit Contradiction Scenario!
      isSuspicious = true;
      contradiction = true;
      ruleTriggered = 'RULE-STR-10K: Clustered Sub-Threshold Cash + Commercial Profile Conflict';
      riskScore = rng.int(76, 89);
      focalCust.segment = 'sme';
      focalCust.occupation = 'Cash-Intensive Wholesale Bakery & Food Distributor';
      focalCust.declared_income_band = '1.1M-1.9M USD/yr';
      focalCust.declared_monthly_turnover_usd = 125000;
      focal.account_type = 'commercial';
      legitimateExplanation =
        'Customer is an established cash-intensive wholesale bakery whose $125,000/mo declared turnover could plausibly generate high weekly cash register receipts; HOWEVER, tight $9,300-$9,850 sub-threshold clustering paired with an unexplained offshore SWIFT wire to Panama conflicts with domestic bakery operations.';

      let cashSum = 0;
      for (let k = 0; k < 4; k++) {
        const amt = 9350 + k * 140;
        cashSum += amt;
        patternTxns.push(
          addTxn({
            from_acct: netAccounts[k + 1].account_id,
            to_acct: focal.account_id,
            amount: amt,
            epoch_ms: baseMs + k * 12 * HOUR_MS,
            channel: 'cash_deposit',
            country: 'US',
            label: 'laundering',
            pattern_id: patternId,
            typology,
            network_id: netId,
            memo: `Commercial Cash Register Deposit Batch #${k + 1}`,
          })
        );
      }
      // Domestic payroll/flour vendor (supporting benign commercial activity)
      const domesticVendor = addTxn({
        from_acct: focal.account_id,
        to_acct: netAccounts[5].account_id,
        amount: 6400,
        epoch_ms: baseMs + 24 * HOUR_MS,
        channel: 'ach',
        country: 'US',
        label: 'licit',
        pattern_id: patternId,
        typology,
        network_id: netId,
        memo: 'Domestic Grain & Flour Mill Supplier ACH',
      });
      // Anomalous offshore SWIFT wire (conflicting signal!)
      const offshoreSwift = addTxn({
        from_acct: focal.account_id,
        to_acct: netAccounts[6].account_id,
        amount: cashSum * 0.91,
        epoch_ms: baseMs + 54 * HOUR_MS,
        channel: 'swift',
        country: 'PA',
        label: 'laundering',
        pattern_id: patternId,
        typology,
        network_id: netId,
        memo: 'Offshore Consulting Advisory Transfer',
      });
      patternTxns.push(domesticVendor, offshoreSwift);

      expectedFindings.push(
        {
          finding_key: 'contradiction_cash_vs_kyc',
          description: `4 sub-threshold cash deposits ($9,350-$9,770) conflict between plausible wholesale bakery cash turnover ($125,000/mo) and tight sub-10k structuring bands.`,
          required_txn_ids: patternTxns.slice(0, 4).map((t) => t.txn_id),
          required_doc_ids: ['DOC-TYP-010', 'DOC-CHK-004'],
        },
        {
          finding_key: 'contradiction_offshore_exit',
          description: `Offshore Panama SWIFT transfer (${offshoreSwift.txn_id}) for 'Consulting Advisory' contradicts domestic bakery operating profile alongside domestic flour vendor payment (${domesticVendor.txn_id}).`,
          required_txn_ids: [domesticVendor.txn_id, offshoreSwift.txn_id],
          required_doc_ids: ['DOC-ESC-003', 'DOC-CASE-022'],
        }
      );
      unresolvedQuestions = [
        'Point-of-sale register Z-tapes reconciling cash deposit batches against daily bakery sales.',
        'Contract and commercial justification for the Panama SWIFT advisory transfer.',
      ];
    }

    // Add light realistic baseline noise inside the same network_id (ONLY for non-dormant accounts!)
    if (!focal.dormant_flag) {
      const noiseCount = rng.int(4, 8);
      for (let n = 0; n < noiseCount; n++) {
        const a1 = netAccounts[(n + 1) % netAccounts.length];
        const a2 = netAccounts[(n + 2) % netAccounts.length];
        if (a1.account_id === focal.account_id || a2.account_id === focal.account_id) {
          // Keep focal account totals clean unless hard negative merchant
          continue;
        }
        addTxn({
          from_acct: a1.account_id,
          to_acct: a2.account_id,
          amount: rng.float(180, 1450, 2),
          epoch_ms: ANCHOR_START_MS + rng.int(2, 86) * DAY_MS + rng.int(0, 20) * HOUR_MS,
          channel: 'ach',
          country: a1.country,
          label: 'licit',
          pattern_id: 'NONE',
          typology: 'licit_baseline',
          network_id: netId,
          memo: 'Routine Domestic Settlement',
        });
      }
    }

    const latestTxn = patternTxns[patternTxns.length - 1];
    const alertItem: AlertItem = {
      alert_id: alertId,
      account_id: focal.account_id,
      txn_id: latestTxn?.txn_id,
      rule_triggered: ruleTriggered,
      alert_time: new Date((latestTxn?.epoch_ms ?? baseMs) + 2 * HOUR_MS).toISOString(),
      risk_score: riskScore,
      status: 'new',
    };

    rawScenarios.push({
      scenario_id: scenarioId,
      split: 'dev', // Assigned via connected network partition below
      is_pilot: false,
      alert: alertItem,
      network_id: netId,
      ground_truth: {
        is_suspicious: isSuspicious,
        typology,
        expected_findings: expectedFindings,
        legitimate_explanation: legitimateExplanation,
        unresolved_questions: unresolvedQuestions,
        contradiction,
      },
      relevant_doc_ids: relevantDocs,
    });
  }

  // 4. Fill remaining transactions up to `targetTxnCount` strictly inside background networks (NET-(scenarioCount+1)..totalPools)
  const bgPools: Account[][] = [];
  for (let p = scenarioCount + 1; p <= totalPools; p++) {
    const netId = `NET-${String(p).padStart(4, '0')}`;
    const list = accountsByNet.get(netId) ?? [];
    if (list.length >= 2) bgPools.push(list);
  }

  // If bgPools need more accounts to stay diverse, add a couple per bg pool
  if (bgPools.length === 0) {
    bgPools.push(accounts.slice(-10));
  }

  while (transactions.length < targetTxnCount) {
    const pool = rng.pick(bgPools);
    const src = rng.pick(pool);
    let dst = rng.pick(pool);
    if (dst.account_id === src.account_id) {
      dst = pool[(pool.indexOf(src) + 1) % pool.length];
    }
    const chRoll = rng.next();
    let channel: TxnChannel = 'ach';
    if (chRoll > 0.55 && chRoll <= 0.78) channel = 'card_settlement';
    else if (chRoll > 0.78 && chRoll <= 0.91) channel = 'internal_transfer';
    else if (chRoll > 0.91) channel = 'wire';

    addTxn({
      from_acct: src.account_id,
      to_acct: dst.account_id,
      amount: rng.float(45, 3800, 2),
      epoch_ms: ANCHOR_START_MS + rng.int(0, 89) * DAY_MS + rng.int(0, 86399) * 1000,
      channel,
      country: src.country,
      label: 'licit',
      pattern_id: 'NONE',
      typology: 'licit_baseline',
      network_id: src.network_id,
      memo: 'Standard Commercial / Retail Activity',
    });
  }

  // Sort transactions chronologically and maintain stable IDs
  transactions.sort((a, b) => a.epoch_ms - b.epoch_ms || a.txn_id.localeCompare(b.txn_id));

  // 5. Connected-Component Network Verification (Union-Find) & Stratified Dev/Test Split by Network
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let p = parent.get(x) ?? x;
    if (p !== x) {
      p = find(p);
      parent.set(x, p);
    } else {
      parent.set(x, x);
    }
    return p;
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };

  for (const a of accounts) find(a.account_id);
  for (const t of transactions) union(t.from_acct, t.to_acct);

  // Group scenarios by true connected-component root so no edge ever crosses dev/test!
  const componentGroups = new Map<string, BenchmarkScenario[]>();
  for (const sc of rawScenarios) {
    const root = find(sc.alert.account_id);
    const arr = componentGroups.get(root) ?? [];
    arr.push(sc);
    componentGroups.set(root, arr);
  }

  const roots = Array.from(componentGroups.keys()).sort();
  let assignTestToggle = false;
  for (const root of roots) {
    const group = componentGroups.get(root)!;
    const split: 'dev' | 'test' = assignTestToggle ? 'test' : 'dev';
    assignTestToggle = !assignTestToggle;
    for (const sc of group) {
      sc.split = split;
    }
  }

  // Select stratified Pilot (25) subset spanning all typologies across dev split (and test if needed, preferring dev/balanced)
  const pilotTarget = Math.min(25, rawScenarios.length);
  const byTypology = new Map<LaunderingTypology, BenchmarkScenario[]>();
  for (const sc of rawScenarios) {
    const list = byTypology.get(sc.ground_truth.typology) ?? [];
    list.push(sc);
    byTypology.set(sc.ground_truth.typology, list);
  }
  let pilotAssigned = 0;
  const typoKeys = Array.from(byTypology.keys());
  let round = 0;
  while (pilotAssigned < pilotTarget) {
    let addedInRound = false;
    for (const tk of typoKeys) {
      if (pilotAssigned >= pilotTarget) break;
      const candidates = byTypology.get(tk)!;
      if (round < candidates.length) {
        candidates[round].is_pilot = true;
        pilotAssigned += 1;
        addedInRound = true;
      }
    }
    if (!addedInRound) break;
    round += 1;
  }

  const documents = buildSyntheticKnowledgeCorpus();

  return {
    seed,
    generatedAt: new Date(ANCHOR_START_MS + 90 * DAY_MS).toISOString(),
    customers,
    accounts,
    transactions,
    scenarios: rawScenarios,
    documents,
    testSetFrozen: true,
  };
}

export interface CsvColumnMapping {
  txn_id: string;
  from_acct: string;
  to_acct: string;
  amount: string;
  timestamp: string;
  channel?: string;
  country?: string;
  label?: string;
}

export function parseCsvRows(csvText: string): { headers: string[]; rows: Record<string, string>[] } {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length === 0) return { headers: [], rows: [] };

  const splitCsvLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitCsvLine(lines[0]);
  const rows: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const rec: Record<string, string> = {};
    for (let h = 0; h < headers.length; h++) {
      rec[headers[h]] = cols[h] ?? '';
    }
    rows.push(rec);
  }
  return { headers, rows };
}

export function importMappedAmlSimTransactions(
  rows: Record<string, string>[],
  mapping: CsvColumnMapping,
  existingDataset: GeneratedDataset
): GeneratedDataset {
  const acctMap = new Map(existingDataset.accounts.map((a) => [a.account_id, a]));
  const custList = [...existingDataset.customers];
  const newTxns: Transaction[] = [];

  let nextCustIdx = custList.length + 1;
  const ensureAccount = (accountId: string): Account => {
    const cleanId = accountId || 'ACCT-EXT-0001';
    if (acctMap.has(cleanId)) return acctMap.get(cleanId)!;
    const cid = `CUST-EXT-${String(nextCustIdx++).padStart(4, '0')}`;
    custList.push({
      customer_id: cid,
      name: `Imported Entity ${cleanId}`,
      segment: 'retail',
      country: 'US',
      kyc_risk: 'medium',
      occupation: 'Imported AMLSim Account Holder',
      declared_income_band: '50k-100k USD/yr',
      declared_monthly_turnover_usd: 6500,
      notes: 'Created automatically during AMLSim CSV import.',
    });
    const acct: Account = {
      account_id: cleanId,
      customer_id: cid,
      account_type: 'checking',
      currency: 'USD',
      country: 'US',
      open_date: '2024-01-01',
      dormant_flag: false,
      prior_sar_count: 0,
      network_id: 'NET-IMPORT',
    };
    acctMap.set(cleanId, acct);
    return acct;
  };

  rows.forEach((r, idx) => {
    const txnId = r[mapping.txn_id] || `TXN-IMP-${String(idx + 1).padStart(5, '0')}`;
    const fromAcct = ensureAccount(r[mapping.from_acct] || 'ACCT-IMP-1').account_id;
    const toAcct = ensureAccount(r[mapping.to_acct] || 'ACCT-IMP-2').account_id;
    const amt = Number(r[mapping.amount]) || 0;
    const rawTs = r[mapping.timestamp];
    const parsedEpoch = Number.isFinite(Number(rawTs)) && Number(rawTs) > 0
      ? (Number(rawTs) < 1e11 ? ANCHOR_START_MS + Number(rawTs) * HOUR_MS : Number(rawTs))
      : Date.parse(rawTs) || ANCHOR_START_MS + idx * HOUR_MS;

    const rawLabel = mapping.label ? (r[mapping.label] || '').toLowerCase() : '';
    const isLaundering =
      rawLabel === '1' || rawLabel === 'true' || rawLabel === 'laundering' || rawLabel === 'sar';

    newTxns.push({
      txn_id: txnId,
      from_acct: fromAcct,
      to_acct: toAcct,
      amount: Math.round(amt * 100) / 100,
      currency: 'USD',
      timestamp: new Date(parsedEpoch).toISOString(),
      epoch_ms: parsedEpoch,
      channel: ((mapping.channel && r[mapping.channel]) as TxnChannel) || 'wire',
      country: (mapping.country && r[mapping.country]) || 'US',
      label: isLaundering ? 'laundering' : 'licit',
      pattern_id: isLaundering ? 'PAT-IMPORT' : 'NONE',
      typology: isLaundering ? 'layering_rapid_passthrough' : 'licit_baseline',
      network_id: 'NET-IMPORT',
      memo: 'Imported AMLSim CSV record',
    });
  });

  // Create alerts for imported accounts with laundering flags or highest volume
  const importedScenarios = [...existingDataset.scenarios];
  const flaggedAccts = Array.from(
    new Set(newTxns.filter((t) => t.label === 'laundering').map((t) => t.from_acct))
  ).slice(0, 10);

  flaggedAccts.forEach((aid, i) => {
    const relTxns = newTxns.filter((t) => t.from_acct === aid || t.to_acct === aid);
    const scenNum = importedScenarios.length + 1;
    importedScenarios.push({
      scenario_id: `SCEN-IMP-${String(i + 1).padStart(3, '0')}`,
      split: 'dev',
      is_pilot: false,
      alert: {
        alert_id: `ALT-IMP-${String(scenNum).padStart(4, '0')}`,
        account_id: aid,
        txn_id: relTxns[0]?.txn_id,
        rule_triggered: 'RULE-IMP-CSV: Imported AMLSim Suspicious Flag',
        alert_time: new Date().toISOString(),
        risk_score: 85,
        status: 'new',
      },
      network_id: 'NET-IMPORT',
      ground_truth: {
        is_suspicious: true,
        typology: 'layering_rapid_passthrough',
        expected_findings: [
          {
            finding_key: 'imported_suspicious_activity',
            description: `Suspicious transaction flow involving imported account ${aid}.`,
            required_txn_ids: relTxns.slice(0, 3).map((t) => t.txn_id),
            required_doc_ids: ['DOC-TYP-006'],
          },
        ],
        unresolved_questions: ['Verify imported counterparty KYC records.'],
      },
      relevant_doc_ids: ['DOC-TYP-006', 'DOC-CHK-006'],
    });
  });

  return {
    ...existingDataset,
    customers: custList,
    accounts: Array.from(acctMap.values()),
    transactions: [...existingDataset.transactions, ...newTxns].sort(
      (a, b) => a.epoch_ms - b.epoch_ms
    ),
    scenarios: importedScenarios,
  };
}

export function exportTransactionsToCsv(txns: Transaction[]): string {
  const headers = [
    'txn_id',
    'from_acct',
    'to_acct',
    'amount',
    'currency',
    'timestamp',
    'channel',
    'country',
    'label',
    'pattern_id',
    'typology',
    'network_id',
    'memo',
  ];
  const rows = txns.map((t) =>
    [
      t.txn_id,
      t.from_acct,
      t.to_acct,
      t.amount.toFixed(2),
      t.currency,
      t.timestamp,
      t.channel,
      t.country,
      t.label,
      t.pattern_id,
      t.typology,
      t.network_id,
      `"${t.memo.replace(/"/g, '""')}"`,
    ].join(',')
  );
  return [headers.join(','), ...rows].join('\n');
}
