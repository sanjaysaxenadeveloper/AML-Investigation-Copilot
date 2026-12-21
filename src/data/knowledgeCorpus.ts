import { KnowledgeDocument } from './schema';

/**
 * 65 original, synthetic AML knowledge documents authored specifically for the
 * AML Investigation Copilot dissertation prototype (~40 typology guides, red-flag checklists,
 * investigation procedures, and escalation guidance + 25 synthetic historical case reports).
 * No real regulatory prose is copied; all URLs use synthetic://doc/... identifiers.
 */
export function buildSyntheticKnowledgeCorpus(): KnowledgeDocument[] {
  const coreDocs: KnowledgeDocument[] = [
    {
      doc_id: 'DOC-TYP-001',
      title: 'Typology Guide: Cash Structuring and Sub-Threshold Smurfing',
      source_type: 'typology_guide',
      publication_date: '2025-02-14',
      jurisdiction: 'Global Synthetic Standard',
      section_headings: ['Pattern Mechanics', 'Quantitative Signals', 'Legitimate Look-Alikes'],
      source_url: 'synthetic://doc/DOC-TYP-001',
      body: `## Pattern Mechanics
Cash structuring, frequently paired with coordinated third-party smurfing, involves breaking a large cash sum into multiple deposits that each fall deliberately below a currency reporting threshold such as 10,000 USD. Depositors may use multiple branch locations, ATMs, or sequential business days within a compressed window so that individual transactions appear routine while aggregate inflow reaches substantial volume.

## Quantitative Signals
Investigators evaluate the structuring score by counting cash or branch inflows falling in the upper sub-threshold band (typically 8,000 USD to 9,999 USD, or 80% to 99.9% of the reporting threshold) over rolling 7-day and 14-day windows. Three or more sub-threshold cash deposits within 10 days, particularly when followed by an outbound wire consolidation within 48 hours, represent a strong quantitative risk indicator requiring transaction-level attribution.

## Legitimate Look-Alikes
Retailers, bakeries, restaurants, and local cash-intensive merchants routinely deposit daily register receipts that may naturally fall between 7,500 USD and 9,800 USD. Analysts must compare deposit cadence and aggregate monthly volume against the customer's declared occupation, business segment, and historical monthly turnover before escalating for human review.`,
    },
    {
      doc_id: 'DOC-TYP-002',
      title: 'Typology Guide: Rapid Fan-Out Dispersal Networks',
      source_type: 'typology_guide',
      publication_date: '2025-02-18',
      jurisdiction: 'Global Synthetic Standard',
      section_headings: ['Dispersal Architecture', 'Graph Metrics', 'Payroll Distinction'],
      source_url: 'synthetic://doc/DOC-TYP-002',
      body: `## Dispersal Architecture
In a fan-out dispersal scheme, a central source account receives a lump-sum credit and rapidly distributes funds across five or more distinct beneficiary accounts in near-equal or randomized tranches. The objective is to fragment placement proceeds across unconnected retail accounts to complicate asset tracing and downstream recovery.

## Graph Metrics
Graph analytics detect fan-out patterns via elevated unique out-degree within a 24-to-72-hour burst window, paired with a high pass-through ratio (total outflow divided by preceding inflow between 0.85 and 1.05). When recipient accounts belong to distinct communities or immediately forward funds cross-border, dispersal risk increases significantly.

## Payroll Distinction
Legitimate commercial payroll produces recurring fan-out bursts on predictable bi-weekly or monthly schedules from an SME or corporate treasury account to domestic employees. When the sender is a verified SME or corporate account with payroll memos and stable recipient overlap across pay cycles, fan-out topology reflects normal operations rather than illicit dispersal.`,
    },
    {
      doc_id: 'DOC-TYP-003',
      title: 'Typology Guide: Fan-In Aggregation and Feeder Consolidation',
      source_type: 'typology_guide',
      publication_date: '2025-02-21',
      jurisdiction: 'Global Synthetic Standard',
      section_headings: ['Aggregation Dynamics', 'In-Degree Concentration', 'Billing & Rent Look-Alikes'],
      source_url: 'synthetic://doc/DOC-TYP-003',
      body: `## Aggregation Dynamics
Fan-in consolidation occurs when numerous unrelated feeder accounts transfer modest amounts into a single collector account over a brief window. Once pooled, the collector account typically executes a single high-value wire transfer or SWIFT settlement to an external or cross-border beneficiary.

## In-Degree Concentration
Key indicators include five or more distinct inbound counterparties within 72 hours where feeder accounts have no documented commercial or familial relationship with the collector, combined with rapid balance depletion (outbound sweep exceeding 85% of aggregated credits).

## Billing & Rent Look-Alikes
Property management companies, homeowners associations, and utility billing aggregators naturally exhibit high inbound fan-in degree around the first five days of each month. Legitimate collection accounts retain funds in operating treasuries or disburse to documented municipal/vendor accounts rather than sweeping immediately to opaque offshore entities.`,
    },
    {
      doc_id: 'DOC-TYP-004',
      title: 'Typology Guide: Scatter-Gather Multi-Path Relay Topologies',
      source_type: 'typology_guide',
      publication_date: '2025-03-01',
      jurisdiction: 'Global Synthetic Standard',
      section_headings: ['Two-Stage Relay Topology', 'Path Reconstruction', 'Verification Requirements'],
      source_url: 'synthetic://doc/DOC-TYP-004',
      body: `## Two-Stage Relay Topology
Scatter-gather combines fan-out and fan-in across an intermediate mule ring. An originator account splits capital across three to six intermediate accounts (the scatter phase), and within hours or days those intermediaries forward nearly identical net amounts to a single downstream beneficiary account (the gather phase).

## Path Reconstruction
Single-hop transaction rules often miss scatter-gather because each intermediary handles only a fraction of total flow. Ego-network expansion at hop depth 2 reveals parallel directed paths sharing common start and end nodes with synchronized timestamps and cumulative pass-through above 85%.

## Verification Requirements
A complete investigation of scatter-gather must cite both the scatter outbound transactions from the origin and the gather inbound transactions at the terminal collector, along with intermediary pass-through ratios.`,
    },
    {
      doc_id: 'DOC-TYP-005',
      title: 'Typology Guide: Circular Funds Flow and Round-Tripping Cycles',
      source_type: 'typology_guide',
      publication_date: '2025-03-05',
      jurisdiction: 'Cross-Border Analytics',
      section_headings: ['Cycle Mechanics', 'Directed Cycle Detection', 'Economic Purpose Assessment'],
      source_url: 'synthetic://doc/DOC-TYP-005',
      body: `## Cycle Mechanics
Round-tripping routes funds through a closed directed loop of three or more accounts (A -> B -> C -> A, or 4-hop variants) so that capital returns to the originating controller disguised as legitimate foreign investment, trade revenue, or loan repayment. Minor fee deductions of 1% to 6% along each hop are common.

## Directed Cycle Detection
Graph cycle search identifies simple directed cycles of length 3 to 5 where edge timestamps are monotonically increasing along the loop or recur within a tight window, and where minimum-to-maximum edge amount ratio stays above 0.75.

## Economic Purpose Assessment
Genuine commercial supply chains rarely form tight closed monetary loops over 24 to 96 hours without offsetting goods refunds or treasury pooling agreements. Investigators must request underlying invoices and beneficial-ownership records for every entity in the cycle.`,
    },
    {
      doc_id: 'DOC-TYP-006',
      title: 'Typology Guide: Multi-Hop Layering and Rapid Pass-Through Chains',
      source_type: 'typology_guide',
      publication_date: '2025-03-10',
      jurisdiction: 'Cross-Border Analytics',
      section_headings: ['Layering Velocity', 'Pass-Through Ratio Thresholds', 'Cross-Channel Hopping'],
      source_url: 'synthetic://doc/DOC-TYP-006',
      body: `## Layering Velocity
Layering separates funds from their origin through sequential account-to-account transfers across three to six hops. Unlike normal commerce where balances rest in operating accounts to pay expenses, layering conduits forward funds within minutes or hours of receipt.

## Pass-Through Ratio Thresholds
An account's pass-through ratio—computed as total outflow divided by total inflow within an investigation window—approaches 0.90 to 1.02 in pure conduit nodes. When three consecutive accounts in a directed chain each show pass-through ratios between 0.88 and 1.02 with dwell times under 12 hours, layering risk is elevated.

## Cross-Channel Hopping
Layering chains frequently switch payment rails mid-flight—for example receiving domestic ACH credits, converting via internal transfer, and exiting through international SWIFT wire—to fragment audit trails across clearing systems.`,
    },
    {
      doc_id: 'DOC-TYP-007',
      title: 'Typology Guide: Money Mule Conduit Accounts and KYC Profile Mismatch',
      source_type: 'typology_guide',
      publication_date: '2025-03-14',
      jurisdiction: 'Retail Financial Crime',
      section_headings: ['Mule Recruitment Indicators', 'Income Band Discrepancy', 'Retention Fee Signatures'],
      source_url: 'synthetic://doc/DOC-TYP-007',
      body: `## Mule Recruitment Indicators
Money mule accounts are typically held by retail customers—often students, gig workers, or newly onboarded individuals with low KYC risk ratings—whose accounts abruptly begin acting as high-throughput payment relays for unrelated third parties.

## Income Band Discrepancy
A primary indicator is severe divergence between declared annual income / monthly turnover and observed 30-day transaction volume. When an account with declared monthly turnover under 4,000 USD processes 35,000 USD or more in rapid inbound-to-outbound transfers, profile mismatch must be documented.

## Retention Fee Signatures
Mules often retain a 3% to 8% commission before wiring the remainder onward, resulting in a pass-through ratio between 0.90 and 0.97 and immediate cross-border SWIFT or wire exits.`,
    },
    {
      doc_id: 'DOC-TYP-008',
      title: 'Typology Guide: Dormant Account Reactivation and Sudden Burst Activity',
      source_type: 'typology_guide',
      publication_date: '2025-03-19',
      jurisdiction: 'Retail & Commercial Banking',
      section_headings: ['Dormancy Baseline', 'Reactivation Shock', 'Legitimate Escrow & Asset Sale Exceptions'],
      source_url: 'synthetic://doc/DOC-TYP-008',
      body: `## Dormancy Baseline
Accounts marked dormant or exhibiting near-zero transaction frequency for 45 to 60+ days establish a quiet behavioral baseline. Criminal networks prize aged dormant accounts because they bypass new-account velocity throttles.

## Reactivation Shock
Sudden reactivation characterized by multiple high-value inbound wires followed within 24 to 48 hours by outbound transfers to unfamiliar or high-risk jurisdictions constitutes a classic dormant-breakout signal.

## Legitimate Escrow & Asset Sale Exceptions
Customers occasionally use long-idle savings accounts to receive a one-off real-estate sale settlement, inheritance distribution, or maturing investment redemption. A single documented closing wire without immediate conduit layering to third-party shells is typically benign once settlement paperwork is verified.`,
    },
    {
      doc_id: 'DOC-TYP-009',
      title: 'Typology Guide: Shell Company Trade Conduits and Invoice Mismatches',
      source_type: 'typology_guide',
      publication_date: '2025-03-22',
      jurisdiction: 'Commercial AML Unit',
      section_headings: ['Opaque Corporate Profiles', 'Round-Dollar Invoicing', 'Counterparty Verification'],
      source_url: 'synthetic://doc/DOC-TYP-009',
      body: `## Opaque Corporate Profiles
Shell entities generally lack physical operating expenses (payroll, utilities, tax remittances, local supplier ACHs) yet move large wholesale wire volumes across jurisdictions.

## Round-Dollar Invoicing
Repeated round-thousand or round-hundred transfers referencing generic memos ("consulting", "trade settlement", "logistics batch") without corresponding operating overhead warrant counterparty network inspection.

## Counterparty Verification
Analysts should inspect the two-hop ego network to check whether multiple ostensible trade counterparties share common funding hubs or circular settlement loops.`,
    },
    {
      doc_id: 'DOC-TYP-010',
      title: 'Typology Guide: High-Velocity Merchant Activity vs. Illicit Smurfing',
      source_type: 'typology_guide',
      publication_date: '2025-03-26',
      jurisdiction: 'Commercial AML Unit',
      section_headings: ['Merchant Settlement Rhythm', 'Contradictory Signal Resolution', 'Documentation Checklist'],
      source_url: 'synthetic://doc/DOC-TYP-010',
      body: `## Merchant Settlement Rhythm
Legitimate e-commerce merchants, wholesale food distributors, and regional retailers generate high daily transaction counts via card settlements and supplier ACH payments. High velocity alone does not imply illicit intent when volume aligns with declared commercial turnover.

## Contradictory Signal Resolution
Investigations frequently encounter contradictory evidence: for instance, a commercial bakery or wholesaler may exhibit declared high turnover that explains overall volume, yet simultaneously show clustered sub-threshold cash deposits or unexplained transfers to unrelated offshore accounts. Analysts must explicitly record both supporting and contradicting observations rather than suppressing conflicting facts.

## Documentation Checklist
To resolve business-velocity contradictions, verify point-of-sale processor statements, tax filings, supplier contracts, and the economic rationale for any non-operating cross-border wires.`,
    },
    {
      doc_id: 'DOC-TYP-011',
      title: 'Typology Guide: Cross-Border Remittance Corridors and Family Support Baseline',
      source_type: 'typology_guide',
      publication_date: '2025-04-01',
      jurisdiction: 'Global Synthetic Standard',
      section_headings: ['Legitimate Remittance Patterns', 'Escalation Triggers'],
      source_url: 'synthetic://doc/DOC-TYP-011',
      body: `## Legitimate Remittance Patterns
Salaried professionals and private-wealth clients frequently send regular monthly or bi-weekly cross-border transfers to1 or 2 consistent family beneficiaries in amounts proportional to declared income (typically 5% to 25% of monthly income) funded from payroll inflows.

## Escalation Triggers
Remittance corridors require deeper review only when funded by anonymous third-party cash deposits, routed through multiple unrelated local senders, or exceeding declared income capacity without verifiable wealth sources.`,
    },
    {
      doc_id: 'DOC-TYP-012',
      title: 'Typology Guide: Real Estate & High-Value Escrow One-Off Settlements',
      source_type: 'typology_guide',
      publication_date: '2025-04-04',
      jurisdiction: 'Private & Retail Banking',
      section_headings: ['Escrow Wire Signatures', 'Red Flags vs. Benign Closings'],
      source_url: 'synthetic://doc/DOC-TYP-012',
      body: `## Escrow Wire Signatures
A single large wire transfer (50,000 USD to 450,000 USD) involving a title agency, escrow account, or documented property closing often triggers automated large-value or dormant-account alert rules.

## Red Flags vs. Benign Closings
When funds originate from accumulated savings or a single verified buyer escrow and remain parked or go directly to a regulated title company without rapid multi-hop layering, cycles, or third-party cash structuring, the alert represents a legitimate high-value transaction suitable for closure after document confirmation.`,
    },
    {
      doc_id: 'DOC-CHK-001',
      title: 'Red-Flag Checklist: Cash Structuring Investigation Evidence Requirements',
      source_type: 'red_flag_checklist',
      publication_date: '2025-04-08',
      jurisdiction: 'Internal Compliance Standards',
      section_headings: ['Mandatory Quantitative Checks', 'Required Contextual Checks'],
      source_url: 'synthetic://doc/DOC-CHK-001',
      body: `## Mandatory Quantitative Checks
1. Exact count and sum of cash deposits within the 8,000–9,999 USD sub-threshold band.
2. Time span between earliest and latest sub-threshold deposit and maximum 24-hour/72-hour velocity count.
3. Downstream disposition of aggregated funds (outbound wires, pass-through ratio, and recipient account IDs).

## Required Contextual Checks
1. Customer KYC risk level, declared occupation, and declared monthly turnover comparison.
2. Source-of-funds verification status (often missing at alert stage and must be flagged as an unresolved question).`,
    },
    {
      doc_id: 'DOC-CHK-002',
      title: 'Red-Flag Checklist: Graph Topology & Conduit Verification Checklist',
      source_type: 'red_flag_checklist',
      publication_date: '2025-04-11',
      jurisdiction: 'Internal Compliance Standards',
      section_headings: ['Graph Evidence Standards', 'Counterparty Relationship Gaps'],
      source_url: 'synthetic://doc/DOC-CHK-002',
      body: `## Graph Evidence Standards
1. Explicit account IDs and transaction IDs along any cited cycle, layering chain, scatter-gather relay, or fan-in/fan-out hub.
2. Computed pass-through ratio and unique in-degree / out-degree of the focal account.
3. Community assignment and centrality indicators within the local ego network.

## Counterparty Relationship Gaps
Whenever money moves across three or more distinct customer entities without payroll or utility memos, beneficial ownership and commercial relationship documentation between counterparties must be listed under missing information if absent from KYC records.`,
    },
    {
      doc_id: 'DOC-CHK-003',
      title: 'Red-Flag Checklist: Mule Account & Dormant Breakout Assessment',
      source_type: 'red_flag_checklist',
      publication_date: '2025-04-15',
      jurisdiction: 'Internal Compliance Standards',
      section_headings: ['Behavioral Delta Metrics', 'Human Review Escalation Criteria'],
      source_url: 'synthetic://doc/DOC-CHK-003',
      body: `## Behavioral Delta Metrics
1. Confirm account open date, dormancy flag, and prior alert history.
2. Compare observed 30-day inflow/outflow totals against declared income band and monthly turnover.
3. Measure dwell time between inbound funding and outbound wire execution.

## Human Review Escalation Criteria
Recommend human compliance review—never automated account freezing or accusation—when observed turnover exceeds declared monthly capacity by >3x alongside rapid pass-through (>0.80) to unrelated accounts.`,
    },
    {
      doc_id: 'DOC-CHK-004',
      title: 'Red-Flag Checklist: Contradictory Signal & Hard-Negative Triage',
      source_type: 'red_flag_checklist',
      publication_date: '2025-04-18',
      jurisdiction: 'Internal Compliance Standards',
      section_headings: ['Evaluating Legitimate Explanations', 'Recording Contradictions'],
      source_url: 'synthetic://doc/DOC-CHK-004',
      body: `## Evaluating Legitimate Explanations
Before recommending escalation, check whether transaction memos, counterparty regularity, and customer segment support a benign explanation such as bi-weekly payroll, monthly tenant rent collection, retail card settlement, family remittance, or one-off escrow closing.

## Recording Contradictions
If a benign KYC profile (e.g., high declared turnover merchant) co-occurs with anomalous sub-threshold cash clustering or circular transfers, the report must place the conflict in the dedicated Contradictions section and assign medium or high uncertainty pending documentary verification.`,
    },
    {
      doc_id: 'DOC-PROC-001',
      title: 'Investigation Procedure: Evidence-Grounded Claim Attribution & Numeric Precision',
      source_type: 'investigation_procedure',
      publication_date: '2025-04-22',
      jurisdiction: 'Quality Assurance Division',
      section_headings: ['Strict ID Citation Rule', 'Deterministic Calculation Standard'],
      source_url: 'synthetic://doc/DOC-PROC-001',
      body: `## Strict ID Citation Rule
Every factual claim in an investigation report must reference existing transaction IDs (TXN-...), account IDs (ACCT-...), or knowledge passage IDs (DOC-...#sec#...). Fabricated identifiers or ungrounded extrapolations invalidate the audit record.

## Deterministic Calculation Standard
All sums, transaction counts, pass-through ratios, velocity window counts, and degree statistics must match deterministic ledger computations within tolerance. Narrative interpretation must never override ledger arithmetic.`,
    },
    {
      doc_id: 'DOC-PROC-002',
      title: 'Investigation Procedure: Non-Accusatory Reporting and Scope Guardrails',
      source_type: 'investigation_procedure',
      publication_date: '2025-04-25',
      jurisdiction: 'Legal & Governance Office',
      section_headings: ['Prohibited Accusatory Language', 'Human-in-the-Loop Disposition'],
      source_url: 'synthetic://doc/DOC-PROC-002',
      body: `## Prohibited Accusatory Language
Investigation outputs must frame anomalies strictly as risk signals, typological alignments, or behavioral deviations—never as proof of guilt, confirmed money laundering, or criminal conviction. Include the standard notice: "Risk signals are not proof of criminal activity. For human review only."

## Human-in-the-Loop Disposition
Automated systems may recommend documentary requests (source of funds, invoices, beneficial ownership) or escalation to a senior human investigator, or suggest standard closure where legitimate business explanations account for observed activity. Automated account freezing or automated regulatory filing is strictly out of scope.`,
    },
    {
      doc_id: 'DOC-PROC-003',
      title: 'Investigation Procedure: Handling Missing Information & Unresolved Hypotheses',
      source_type: 'investigation_procedure',
      publication_date: '2025-05-01',
      jurisdiction: 'Quality Assurance Division',
      section_headings: ['Separating Verified Facts from Hypotheses', 'Standard Documentary Requests'],
      source_url: 'synthetic://doc/DOC-PROC-003',
      body: `## Separating Verified Facts from Hypotheses
Verified ledger observations (confirmed transfers, verified ratios, confirmed graph paths) must be segregated from unresolved hypotheses that depend on external evidence not yet inside bank systems.

## Standard Documentary Requests
Common missing artifacts include: (a) external source-of-wealth / source-of-funds statements for cash deposits, (b) signed commercial invoices or bills of lading for wholesale wires, (c) ultimate beneficial ownership (UBO) registries for corporate counterparties, and (d) closing statements for large real-estate transfers.`,
    },
    {
      doc_id: 'DOC-PROC-004',
      title: 'Investigation Procedure: Two-Hop Ego-Network Expansion Protocol',
      source_type: 'investigation_procedure',
      publication_date: '2025-05-04',
      jurisdiction: 'Graph Analytics Unit',
      section_headings: ['When to Expand Beyond Hop 1', 'Path Citation Format'],
      source_url: 'synthetic://doc/DOC-PROC-004',
      body: `## When to Expand Beyond Hop 1
Single-account transaction logs obscure multi-hop layering chains, 3-to-4-node round-tripping loops, and scatter-gather relays. Whenever pass-through ratio exceeds 0.75 or counterparties share narrow timestamp bursts, expand the ego network to 2 hops and run cycle and shortest-path diagnostics.

## Path Citation Format
Cite specific transaction IDs forming each directed edge along the discovered path so human reviewers can inspect every hop independently.`,
    },
    {
      doc_id: 'DOC-PROC-005',
      title: 'Investigation Procedure: Rolling Velocity Window & Temporal Clustering Analysis',
      source_type: 'investigation_procedure',
      publication_date: '2025-05-07',
      jurisdiction: 'Transaction Analytics Unit',
      section_headings: ['24-Hour and 72-Hour Burst Windows', 'Distinguishing Periodic vs. Episodic Bursts'],
      source_url: 'synthetic://doc/DOC-PROC-005',
      body: `## 24-Hour and 72-Hour Burst Windows
Compute maximum transaction count and cumulative value inside sliding 24-hour and 72-hour windows over the 90-day lookback. Compare peak window concentration against the account's 90-day daily average.

## Distinguishing Periodic vs. Episodic Bursts
Periodic bursts repeating every 14 or 30 days typically reflect payroll or billing cycles, whereas isolated episodic bursts paired with immediate balance drain indicate potential conduit behavior.`,
    },
    {
      doc_id: 'DOC-PROC-006',
      title: 'Investigation Procedure: Cross-Border Jurisdiction & Payment Channel Triage',
      source_type: 'investigation_procedure',
      publication_date: '2025-05-10',
      jurisdiction: 'Cross-Border Analytics',
      section_headings: ['Channel Switching Signatures', 'Jurisdictional Context'],
      source_url: 'synthetic://doc/DOC-PROC-006',
      body: `## Channel Switching Signatures
Assess transitions from cash_deposit or domestic ach inbound rails to international swift or wire outbound rails within 48 hours. Rail switching reduces settlement reversibility.

## Jurisdictional Context
Cross-border activity must always be evaluated alongside customer segment and declared trade geography; international activity by a verified import-export SME differs fundamentally from international SWIFT exits out of a domestic student checking account.`,
    },
    {
      doc_id: 'DOC-ESC-001',
      title: 'Escalation Guidance: Senior Analyst Review Thresholds vs. False-Positive Closure',
      source_type: 'escalation_guidance',
      publication_date: '2025-05-14',
      jurisdiction: 'Compliance Operations',
      section_headings: ['Criteria for Human Review Escalation', 'Criteria for Low-Risk Closure Recommendation'],
      source_url: 'synthetic://doc/DOC-ESC-001',
      body: `## Criteria for Human Review Escalation
Escalate an alert for Level-2 human compliance review when at least one verified structural typology (sub-threshold structuring >=3 deposits, multi-hop pass-through >=0.85, closed directed cycle, scatter-gather relay, or >=3x income-mismatch conduit) is corroborated by ledger evidence and lacks a complete benign documentary explanation.

## Criteria for Low-Risk Closure Recommendation
Recommend low-risk administrative closure (subject to human sign-off) when transaction topology matches a documented legitimate profile—such as bi-weekly payroll fan-out, monthly property/utility collection fan-in, normal merchant settlement velocity, routine family remittance, or documented one-off property escrow—with no circular flows or sub-threshold cash structuring.`,
    },
    {
      doc_id: 'DOC-ESC-002',
      title: 'Escalation Guidance: Customer Outreach & Enhanced Due Diligence (EDD) Requests',
      source_type: 'escalation_guidance',
      publication_date: '2025-05-18',
      jurisdiction: 'Compliance Operations',
      section_headings: ['Targeted RFI Scope', 'Tipping-Off Prevention'],
      source_url: 'synthetic://doc/DOC-ESC-002',
      body: `## Targeted RFI Scope
When an investigation identifies unresolved questions—such as unverified cash origin or unexplained counterparty ties—human reviewers may issue a standard Request for Information (RFI) via relationship managers seeking invoices, contracts, or closing statements.

## Tipping-Off Prevention
All customer communications conducted by authorized human staff must follow routine commercial KYC refresh wording without disclosing internal risk rules or alert scores.`,
    },
    {
      doc_id: 'DOC-ESC-003',
      title: 'Escalation Guidance: Adjudicating Ambiguous and Contradictory Alerts',
      source_type: 'escalation_guidance',
      publication_date: '2025-05-22',
      jurisdiction: 'Compliance Operations',
      section_headings: ['Dual-Hypothesis Documentation', 'Uncertainty Rating Assignment'],
      source_url: 'synthetic://doc/DOC-ESC-003',
      body: `## Dual-Hypothesis Documentation
When strong suspicious indicators (e.g., clustered sub-threshold cash deposits or sudden velocity spikes) collide with strong benign indicators (e.g., declared cash-intensive wholesale/retail business turnover), investigators must document both hypotheses side by side and escalate to human review for documentary reconciliation.

## Uncertainty Rating Assignment
Assign medium or high uncertainty whenever material source-of-funds or counterparty ownership evidence is absent or when KYC profile signals contradict transaction pattern indicators.`,
    },
    {
      doc_id: 'DOC-ESC-004',
      title: 'Escalation Guidance: Quality Audit Checklist for Multi-Agent AI Summaries',
      source_type: 'escalation_guidance',
      publication_date: '2025-05-26',
      jurisdiction: 'AI Governance Committee',
      section_headings: ['Verification Gates', 'Audit Trail Completeness'],
      source_url: 'synthetic://doc/DOC-ESC-004',
      body: `## Verification Gates
Before presenting AI-assisted findings to a human analyst, verify that: (1) every cited ID exists in the active case dataset, (2) every numeric metric matches deterministic ledger recomputation, (3) contradictions are surfaced explicitly, and (4) missing typology evidence is enumerated.

## Audit Trail Completeness
Retain prompt hashes, deterministic tool outputs, verification status per finding, and token/latency telemetry for full post-hoc reproducibility.`,
    },
    // Additional specialized guides & checklists to reach 40 procedural/guidance docs before the 25 historical case reports
    {
      doc_id: 'DOC-TYP-013',
      title: 'Typology Guide: Smurfing Across Coordinated Cash Deposit Branches',
      source_type: 'typology_guide',
      publication_date: '2025-06-01',
      jurisdiction: 'Retail Financial Crime',
      section_headings: ['Temporal Compression', 'Consolidation Wire Exit'],
      source_url: 'synthetic://doc/DOC-TYP-013',
      body: `## Temporal Compression
Coordinated smurfing compresses four to eight sub-threshold cash deposits between 8,500 USD and 9,900 USD into a 3-to-7-day window so cumulative placement exceeds 35,000 USD without triggering a single-item 10,000 USD cash threshold.

## Consolidation Wire Exit
Placement structuring rarely leaves funds idle; look for an outbound wire or internal sweep draining 80% to 98% of the accumulated cash balance shortly after the final cash deposit settles.`,
    },
    {
      doc_id: 'DOC-TYP-014',
      title: 'Typology Guide: Hub-and-Spoke Collector Networks',
      source_type: 'typology_guide',
      publication_date: '2025-06-03',
      jurisdiction: 'Graph Analytics Unit',
      section_headings: ['Centrality Concentration', 'Asymmetric Degree Ratios'],
      source_url: 'synthetic://doc/DOC-TYP-014',
      body: `## Centrality Concentration
Hub-and-spoke collector nodes display high degree centrality within their connected network component, acting either as a many-to-one funnel (fan-in) or a one-to-many distributor (fan-out).

## Asymmetric Degree Ratios
Compare unique in-degree to unique out-degree: ratios above 4:1 (with high outbound concentration to 1 external sink) signal aggregation hubs, while ratios below 1:4 (funded by 1 large inbound wire) signal dispersal hubs.`,
    },
    {
      doc_id: 'DOC-TYP-015',
      title: 'Typology Guide: Asymmetric Fee Decay in Multi-Hop Layering',
      source_type: 'typology_guide',
      publication_date: '2025-06-06',
      jurisdiction: 'Graph Analytics Unit',
      section_headings: ['Stepwise Amount Decay', 'Distinguishing Operating Expenses'],
      source_url: 'synthetic://doc/DOC-TYP-015',
      body: `## Stepwise Amount Decay
As illicit funds traverse a 4-hop layering chain (A -> B -> C -> D -> E), each intermediary typically deducts 1.5% to 5% as a handling fee. Consequently, transfer amounts step down monotonically (e.g., 48,000 -> 46,800 -> 45,500 -> 44,200 USD) within a narrow time horizon.

## Distinguishing Operating Expenses
Normal businesses split incoming revenue across diverse expense categories (rent, payroll, taxes, inventory) of varying magnitudes over weeks rather than forwarding 95% in a single onward payment within hours.`,
    },
    {
      doc_id: 'DOC-TYP-016',
      title: 'Typology Guide: Nested Four-Node Round-Tripping Loops',
      source_type: 'typology_guide',
      publication_date: '2025-06-09',
      jurisdiction: 'Cross-Border Analytics',
      section_headings: ['Four-Hop Cycle Topology', 'Timestamp Ordering'],
      source_url: 'synthetic://doc/DOC-TYP-016',
      body: `## Four-Hop Cycle Topology
To evade simple 2-node reciprocity checks and 3-node triangle filters, sophisticated actors insert a fourth shell or treasury account (A -> B -> C -> D -> A) across domestic and cross-border rails.

## Timestamp Ordering
Verify chronological progression across edges in the cycle and confirm net capital conservation (terminal return amount >= 80% of initial outbound leg).`,
    },
    {
      doc_id: 'DOC-TYP-017',
      title: 'Typology Guide: Student and Gig-Economy Mule Account Profiles',
      source_type: 'typology_guide',
      publication_date: '2025-06-12',
      jurisdiction: 'Retail Financial Crime',
      section_headings: ['Baseline Retail Activity', 'Conduit Takeover Signature'],
      source_url: 'synthetic://doc/DOC-TYP-017',
      body: `## Baseline Retail Activity
Student and entry-level retail accounts normally exhibit low monthly volume (<3,500 USD) composed of small card purchases and modest domestic transfers.

## Conduit Takeover Signature
Sudden receipt of multiple third-party ACH or wire transfers totaling 20,000 to 80,000 USD followed by immediate SWIFT transfers to unfamiliar overseas accounts strongly indicates third-party conduit or mule usage.`,
    },
    {
      doc_id: 'DOC-TYP-018',
      title: 'Typology Guide: Corporate Treasury Pooling vs. Layering Chains',
      source_type: 'typology_guide',
      publication_date: '2025-06-15',
      jurisdiction: 'Commercial AML Unit',
      section_headings: ['Authorized Zero-Balance Sweeps', 'Unrelated Customer Hops'],
      source_url: 'synthetic://doc/DOC-TYP-018',
      body: `## Authorized Zero-Balance Sweeps
Corporate groups often sweep subsidiary balances nightly into a master treasury account owned by the same parent customer_id or documented corporate group.

## Unrelated Customer Hops
When rapid pass-through sweeps cross accounts belonging to completely distinct, unrelated customer_ids across retail and SME segments with no shared ownership, treasury pooling does not apply and layering hypotheses remain active.`,
    },
    {
      doc_id: 'DOC-CHK-005',
      title: 'Red-Flag Checklist: Velocity & Burst Ratio Audit Metrics',
      source_type: 'red_flag_checklist',
      publication_date: '2025-06-18',
      jurisdiction: 'Transaction Analytics Unit',
      section_headings: ['Rolling Window Benchmarks', 'Evidence Logging'],
      source_url: 'synthetic://doc/DOC-CHK-005',
      body: `## Rolling Window Benchmarks
Flag accounts whose peak 24-hour transaction count is >= 4 transfers when 90-day baseline averages < 0.4 transfers/day, particularly when accompanied by sub-threshold amounts or rapid balance forwarding.

## Evidence Logging
Record the exact count of transactions inside the peak velocity window and cite the specific transaction IDs constituting the burst.`,
    },
    {
      doc_id: 'DOC-CHK-006',
      title: 'Red-Flag Checklist: Pass-Through Conduit Quantitative Criteria',
      source_type: 'red_flag_checklist',
      publication_date: '2025-06-21',
      jurisdiction: 'Transaction Analytics Unit',
      section_headings: ['Ratio Formula', 'Interpretation Bands'],
      source_url: 'synthetic://doc/DOC-CHK-006',
      body: `## Ratio Formula
Pass-through ratio is defined over the 90-day window (or burst sub-window) as Total Outflow divided by Total Inflow (when Total Inflow > 0).

## Interpretation Bands
A ratio between 0.85 and 1.05 combined with short holding periods (<48 hours) and minimal operating expense dispersion indicates conduit pass-through behavior requiring counterparty review.`,
    },
    {
      doc_id: 'DOC-CHK-007',
      title: 'Red-Flag Checklist: Hard-Negative Payroll Verification Protocol',
      source_type: 'red_flag_checklist',
      publication_date: '2025-06-24',
      jurisdiction: 'Commercial AML Unit',
      section_headings: ['Payroll Confirmation Signals', 'When to Close Without Escalation'],
      source_url: 'synthetic://doc/DOC-CHK-007',
      body: `## Payroll Confirmation Signals
1. Originating customer is an SME or corporate entity with declared monthly turnover sufficient to cover the payroll batch.
2. Outbound ACH transfers carry payroll/salary descriptors and repeat across bi-weekly cycles to consistent domestic retail recipients.
3. Funding comes from diversified commercial revenue rather than anonymous sub-threshold cash deposits.

## When to Close Without Escalation
If all three criteria hold and no circular return edges exist from employees back to the employer, classify as legitimate payroll fan-out.`,
    },
    {
      doc_id: 'DOC-CHK-008',
      title: 'Red-Flag Checklist: Hard-Negative Property & Utility Fan-In Verification',
      source_type: 'red_flag_checklist',
      publication_date: '2025-06-27',
      jurisdiction: 'Commercial AML Unit',
      section_headings: ['Collection Account Signals', 'Distinction from Feeder Smurfing'],
      source_url: 'synthetic://doc/DOC-CHK-008',
      body: `## Collection Account Signals
1. Collector customer occupation/segment corresponds to property management, leasing, or utility services.
2. Inbound ACH payments correspond to monthly rent or utility fee bands from recurring domestic payers.

## Distinction from Feeder Smurfing
Legitimate rent/utility aggregators disburse to maintenance, tax, and domestic operating accounts rather than immediately wiring 95% of collections to newly formed offshore shells.`,
    },
    {
      doc_id: 'DOC-PROC-007',
      title: 'Investigation Procedure: Citation Integrity & Grounding Audit',
      source_type: 'investigation_procedure',
      publication_date: '2025-07-01',
      jurisdiction: 'AI Governance Committee',
      section_headings: ['Passage-to-Claim Alignment', 'Handling Unsupported Interpretations'],
      source_url: 'synthetic://doc/DOC-PROC-007',
      body: `## Passage-to-Claim Alignment
Knowledge source citations (chunk IDs) attached to a finding must discuss the specific typology, procedure, or red flag asserted in that finding. Unrelated boilerplate citations fail citation validity audits.

## Handling Unsupported Interpretations
Any finding whose numeric or existence checks fail during verification must either be corrected via targeted ledger/knowledge re-query or demoted to an unresolved hypothesis with explicit uncertainty disclosure.`,
    },
    {
      doc_id: 'DOC-PROC-008',
      title: 'Investigation Procedure: Network-Split Evaluation & Leakage Prevention',
      source_type: 'investigation_procedure',
      publication_date: '2025-07-04',
      jurisdiction: 'Research Methodology Standards',
      section_headings: ['Connected-Component Isolation', 'Reproducibility Requirements'],
      source_url: 'synthetic://doc/DOC-PROC-008',
      body: `## Connected-Component Isolation
In graph-structured AML investigations, splitting alerts randomly at the transaction or single-account level causes data leakage when connected counterparties span development and test partitions. Partitions must be assigned at the connected transaction network level.

## Reproducibility Requirements
Record PRNG seed, model identifier, retrieval top-k, and verification iteration budgets alongside every experimental evaluation run.`,
    },
    {
      doc_id: 'DOC-ESC-005',
      title: 'Escalation Guidance: Post-Review Action Matrix for Compliance Teams',
      source_type: 'escalation_guidance',
      publication_date: '2025-07-08',
      jurisdiction: 'Compliance Operations',
      section_headings: ['Standard Recommended Actions', 'Prohibited Automated Actions'],
      source_url: 'synthetic://doc/DOC-ESC-005',
      body: `## Standard Recommended Actions
1. Assign case to a Level-2 human AML investigator for corroboration of verified ledger observations.
2. Obtain source-of-funds / source-of-wealth documentation or commercial invoices via relationship manager RFI.
3. Verify beneficial ownership (UBO) of external wire counterparties.
4. For verified hard-negative look-alikes, document benign rationale and route for supervisor closure sign-off.

## Prohibited Automated Actions
Never auto-freeze accounts, auto-terminate customer relationships, or auto-submit regulatory reports without independent human compliance adjudication.`,
    },
    {
      doc_id: 'DOC-ESC-006',
      title: 'Escalation Guidance: Dormant Reactivation vs. Escrow Closing Triage',
      source_type: 'escalation_guidance',
      publication_date: '2025-07-11',
      jurisdiction: 'Private & Retail Banking',
      section_headings: ['Immediate Conduit Drain vs. Asset Settlement', 'Required Closing Artifacts'],
      source_url: 'synthetic://doc/DOC-ESC-006',
      body: `## Immediate Conduit Drain vs. Asset Settlement
When a dormant account wakes up with multiple third-party inflows and immediately wires >85% out to unrelated overseas accounts, escalate for human review as a dormant-breakout risk. Conversely, a single verified escrow/title settlement wire consistent with property sale proceeds warrants documentary confirmation rather than high-risk escalation.

## Required Closing Artifacts
Request executed HUD/closing disclosure, title company wire confirmation, and deed transfer record if not already indexed in KYC files.`,
    },
  ];

  // Generate 25 synthetic historical case reports (DOC-CASE-001 to DOC-CASE-025) covering every typology & hard negative
  const caseSpecs: Array<{
    id: string;
    title: string;
    date: string;
    jurisdiction: string;
    typologyTopic: string;
    summary: string;
    analytics: string;
    outcome: string;
  }> = [
    {
      id: 'DOC-CASE-001',
      title: 'Historical Case Report: Coordinated Five-Branch Cash Structuring Ring',
      date: '2024-09-12',
      jurisdiction: 'Domestic Retail Review',
      typologyTopic: 'structuring_smurfing',
      summary: 'A retail checking account with declared monthly income of 4,200 USD received six cash deposits between 9,150 USD and 9,850 USD over five consecutive business days (total 57,100 USD).',
      analytics: 'Structuring score flagged 6 sub-threshold items under 10,000 USD; 36 hours after the sixth deposit, 54,500 USD exited via international wire (pass-through ratio 0.95).',
      outcome: 'Escalated to Level-2 human compliance review with RFI for cash source-of-funds; human analyst confirmed unverified third-party cash placement signals.',
    },
    {
      id: 'DOC-CASE-002',
      title: 'Historical Case Report: Sub-Threshold ATM Deposit Clustering',
      date: '2024-09-20',
      jurisdiction: 'Domestic Retail Review',
      typologyTopic: 'structuring_smurfing',
      summary: 'Four cash deposits of 8,900 USD, 9,400 USD, 9,620 USD, and 9,780 USD were credited within 72 hours to a newly active savings account.',
      analytics: 'Rolling 72-hour velocity window captured 4 sub-threshold credits totaling 37,700 USD followed by two ACH transfers draining 93% of inflows.',
      outcome: 'Human reviewer requested deposit origin documentation; case retained under enhanced human monitoring.',
    },
    {
      id: 'DOC-CASE-003',
      title: 'Historical Case Report: Seven-Spoke Fan-Out Dispersal Hub',
      date: '2024-10-02',
      jurisdiction: 'Payment Hub Analytics',
      typologyTopic: 'fan_out',
      summary: 'An SME consulting account received a single 68,000 USD inbound wire and dispersed 64,900 USD across seven unrelated individual accounts within 19 hours.',
      analytics: 'Ego-network analysis measured out-degree = 7, in-degree = 1, and pass-through ratio = 0.954 across distinct graph communities with no payroll history.',
      outcome: 'Escalated to senior human analyst to verify counterparty contracts and business rationale.',
    },
    {
      id: 'DOC-CASE-004',
      title: 'Historical Case Report: Cross-Channel Wire-to-ACH Fan-Out',
      date: '2024-10-11',
      jurisdiction: 'Payment Hub Analytics',
      typologyTopic: 'fan_out',
      summary: 'Following an inbound SWIFT transfer of 82,000 USD, the focal account executed eight outbound ACH transfers of ~9,800 USD each to non-recurring recipients.',
      analytics: 'Combined fan-out topology and sub-10k tranche sizing yielded elevated dispersal indicators.',
      outcome: 'Assigned to human compliance team for beneficial ownership and counterparty verification.',
    },
    {
      id: 'DOC-CASE-005',
      title: 'Historical Case Report: Eight-Feeder Fan-In Collector Sweep',
      date: '2024-10-19',
      jurisdiction: 'Commercial Surveillance',
      typologyTopic: 'fan_in',
      summary: 'Eight unrelated retail accounts transferred between 4,800 USD and 7,200 USD each into a single commercial account over 48 hours, followed by a 46,000 USD SWIFT exit.',
      analytics: 'Graph fan-in detector recorded unique in-degree = 8 within 48 hours and outbound sweep pass-through ratio = 0.94.',
      outcome: 'Escalated for human review; feeder relationship inquiry initiated.',
    },
    {
      id: 'DOC-CASE-006',
      title: 'Historical Case Report: Multi-Region Feeder Aggregation Account',
      date: '2024-10-28',
      jurisdiction: 'Commercial Surveillance',
      typologyTopic: 'fan_in',
      summary: 'Six domestic ACH credits from geographically dispersed senders converged on a low-turnover account and were wired out the next morning.',
      analytics: 'High inbound degree concentration coupled with zero operating expense retention distinguished the account from normal merchant collections.',
      outcome: 'Referred to human investigator for source-of-funds review.',
    },
    {
      id: 'DOC-CASE-007',
      title: 'Historical Case Report: Four-Intermediary Scatter-Gather Relay',
      date: '2024-11-05',
      jurisdiction: 'Graph Intelligence Lab',
      typologyTopic: 'scatter_gather',
      summary: 'Origin account split 60,000 USD into four 15,000 USD transfers to intermediate accounts, all four of which forwarded ~14,500 USD to the same downstream collector within 26 hours.',
      analytics: 'Two-hop ego graph exposed four parallel 2-hop paths reconverging at a single sink with 96.7% aggregate capital preservation.',
      outcome: 'Escalated to human financial crime unit with full 2-hop path citation package.',
    },
    {
      id: 'DOC-CASE-008',
      title: 'Historical Case Report: Synchronized Scatter-Gather Conduit Ring',
      date: '2024-11-14',
      jurisdiction: 'Graph Intelligence Lab',
      typologyTopic: 'scatter_gather',
      summary: 'Three intermediate accounts acted as simultaneous relays between an offshore-funded source and a domestic treasury account over a single weekend.',
      analytics: 'Shortest-path and pass-through metrics confirmed coordinated relay behavior across all three branches.',
      outcome: 'Human review team opened linked-network case across all five accounts.',
    },
    {
      id: 'DOC-CASE-009',
      title: 'Historical Case Report: Three-Entity Round-Tripping Trade Loop',
      date: '2024-11-21',
      jurisdiction: 'Cross-Border Trade Unit',
      typologyTopic: 'cycle_round_tripping',
      summary: 'Account A wired 75,000 USD to Account B, which wired 73,500 USD to Account C, which wired 72,100 USD back to Account A within 64 hours.',
      analytics: 'Directed cycle detection returned a 3-hop closed loop preserving 96.1% of initial principal with monotonically increasing timestamps.',
      outcome: 'Escalated for human review; trade invoices requested to test economic substance.',
    },
    {
      id: 'DOC-CASE-010',
      title: 'Historical Case Report: Four-Hop Cross-Currency Circular Flow',
      date: '2024-11-30',
      jurisdiction: 'Cross-Border Trade Unit',
      typologyTopic: 'cycle_round_tripping',
      summary: 'Four commercial accounts executed sequential wholesale transfers returning 89% of principal to the initiator within four days under generic consulting memos.',
      analytics: 'Cycle detector isolated the 4-node directed cycle and verified zero offsetting goods/tax disbursements.',
      outcome: 'Human investigator requested UBO disclosures across all four entities.',
    },
    {
      id: 'DOC-CASE-011',
      title: 'Historical Case Report: Five-Hop Rapid Layering Chain Under Six Hours',
      date: '2024-12-06',
      jurisdiction: 'Rapid Response Desk',
      typologyTopic: 'layering_rapid_passthrough',
      summary: 'Funds traversed five distinct accounts in 5.5 hours, transitioning from domestic ACH to internal transfers and finally international SWIFT.',
      analytics: 'Intermediate nodes exhibited pass-through ratios of 0.98, 0.97, and 0.96 with median dwell time of 68 minutes.',
      outcome: 'Escalated to human compliance lead with complete hop-by-hop transaction timeline.',
    },
    {
      id: 'DOC-CASE-012',
      title: 'Historical Case Report: Sequential Conduit Layering Across Retail & SME Nodes',
      date: '2024-12-14',
      jurisdiction: 'Rapid Response Desk',
      typologyTopic: 'layering_rapid_passthrough',
      summary: 'A 52,000 USD placement moved across four unrelated customer accounts within 30 hours, losing 2.5% per hop.',
      analytics: 'Stepwise fee decay and 0.95+ pass-through ratios matched multi-hop conduit benchmarks.',
      outcome: 'Referred to Level-2 human analyst for linked counterparty review.',
    },
    {
      id: 'DOC-CASE-013',
      title: 'Historical Case Report: Student Checking Account Used as Money Mule Conduit',
      date: '2024-12-20',
      jurisdiction: 'Retail Financial Crime',
      typologyTopic: 'mule_account',
      summary: 'A university student account (declared monthly turnover 1,500 USD) received four third-party ACH transfers totaling 44,000 USD and wired 41,800 USD abroad within 24 hours.',
      analytics: 'Observed 30-day volume exceeded declared monthly baseline by 29x with a 0.95 pass-through ratio (5% retained commission).',
      outcome: 'Escalated to human compliance team for customer outreach and protective review.',
    },
    {
      id: 'DOC-CASE-014',
      title: 'Historical Case Report: Gig-Worker Account Rapid SWIFT Relay',
      date: '2025-01-05',
      jurisdiction: 'Retail Financial Crime',
      typologyTopic: 'mule_account',
      summary: 'Retail account with low KYC risk rating processed 38,500 USD in sudden external credits and forwarded 36,600 USD via SWIFT.',
      analytics: 'Income-band mismatch and immediate rail switching triggered mule conduit checklist items.',
      outcome: 'Human analyst initiated source-of-funds verification.',
    },
    {
      id: 'DOC-CASE-015',
      title: 'Historical Case Report: 68-Day Dormant Account Sudden Breakout',
      date: '2025-01-12',
      jurisdiction: 'Account Integrity Unit',
      typologyTopic: 'dormant_sudden_activity',
      summary: 'An account with zero activity for 68 days abruptly received three wires totaling 91,000 USD and transferred 88,200 USD to two external accounts the next day.',
      analytics: 'Dormancy flag = true, 48-hour burst concentration = 100% of 90-day volume, pass-through ratio = 0.969.',
      outcome: 'Escalated to human investigator to verify account controller authorization and business purpose.',
    },
    {
      id: 'DOC-CASE-016',
      title: 'Historical Case Report: Reactivated Savings Conduit Burst',
      date: '2025-01-19',
      jurisdiction: 'Account Integrity Unit',
      typologyTopic: 'dormant_sudden_activity',
      summary: 'Long-dormant savings account experienced four rapid inbound transfers and an immediate cross-border wire exit.',
      analytics: 'High velocity shock on dormant baseline without escrow documentation.',
      outcome: 'Assigned to senior human reviewer for customer contact.',
    },
    {
      id: 'DOC-CASE-017',
      title: 'Historical Case Report: False-Positive Closure — Bi-Weekly SME Payroll Fan-Out',
      date: '2025-01-25',
      jurisdiction: 'Quality Calibration Archive',
      typologyTopic: 'hard_neg_payroll_fan_out',
      summary: 'A software engineering SME (declared monthly turnover 180,000 USD) triggered a fan-out alert after dispersing 42,000 USD across eight domestic employee accounts.',
      analytics: 'Although unique out-degree was 8 within 12 hours, transfers carried payroll batch memos, repeated on a 14-day schedule, and had zero circular return flows.',
      outcome: 'Recommended false-positive closure; supervisor confirmed legitimate payroll operation.',
    },
    {
      id: 'DOC-CASE-018',
      title: 'Historical Case Report: False-Positive Closure — Monthly Property Rent Fan-In',
      date: '2025-02-02',
      jurisdiction: 'Quality Calibration Archive',
      typologyTopic: 'hard_neg_utility_fan_in',
      summary: 'A regional property management firm received nine inbound ACH transfers of 1,850–2,400 USD between the 1st and 4th of the month.',
      analytics: 'High inbound degree matched lease collection schedule; funds remained in operating account to pay domestic municipal utilities and maintenance vendors.',
      outcome: 'Closed after human review confirmed documented property management profile.',
    },
    {
      id: 'DOC-CASE-019',
      title: 'Historical Case Report: False-Positive Closure — High-Velocity E-Commerce Merchant',
      date: '2025-02-09',
      jurisdiction: 'Quality Calibration Archive',
      typologyTopic: 'hard_neg_high_velocity_merchant',
      summary: 'An online electronics retailer generated 34 card-settlement inflows and wholesale inventory payouts over 14 days, tripping velocity thresholds.',
      analytics: 'Aggregate volume aligned within 12% of declared monthly turnover (95,000 USD/month) with zero sub-threshold cash deposits or closed loops.',
      outcome: 'Closed as normal commercial velocity following human analyst review.',
    },
    {
      id: 'DOC-CASE-020',
      title: 'Historical Case Report: False-Positive Closure — Regular Family Remittance Corridor',
      date: '2025-02-15',
      jurisdiction: 'Quality Calibration Archive',
      typologyTopic: 'hard_neg_family_remittance',
      summary: 'A senior hospital physician sent 2,500 USD monthly via wire to a single verified family beneficiary abroad, funded directly from salary credits.',
      analytics: 'Cross-border outflows totaled 14% of declared salary with stable 1-to-1 counterparty consistency and no third-party cash funding.',
      outcome: 'Recommended routine closure; verified benign family support.',
    },
    {
      id: 'DOC-CASE-021',
      title: 'Historical Case Report: False-Positive Closure — Documented Property Escrow Settlement',
      date: '2025-02-23',
      jurisdiction: 'Quality Calibration Archive',
      typologyTopic: 'hard_neg_property_settlement',
      summary: 'A quiet private-wealth savings account sent a single 165,000 USD domestic wire to a regulated title escrow account for a residential purchase.',
      analytics: 'Single high-value transfer funded from existing balance; zero third-party pass-through, zero cycles, escrow memo verified.',
      outcome: 'Closed as benign real-estate closing after settlement sheet inspection.',
    },
    {
      id: 'DOC-CASE-022',
      title: 'Historical Case Report: Contradictory Case — Cash-Intensive Bakery with Offshore Wire Anomaly',
      date: '2025-03-02',
      jurisdiction: 'Complex Adjudication Desk',
      typologyTopic: 'contradiction_business_velocity',
      summary: 'A wholesale bakery with 85,000 USD declared monthly cash/card turnover deposited five cash tranches of 9,200–9,750 USD—potentially consistent with busy retail receipts—but wired 45,000 USD to an unrelated offshore shell.',
      analytics: 'Evidence conflicted: KYC business segment plausibly explained cash volume, whereas tight sub-10k clustering plus unrelated offshore SWIFT exit contradicted domestic bakery operations.',
      outcome: 'Escalated to human review with explicit dual-hypothesis contradiction summary and RFI for supplier invoices and register z-tapes.',
    },
    {
      id: 'DOC-CASE-023',
      title: 'Historical Case Report: Contradictory Case — Verified Import SME in Unexpected Three-Node Loop',
      date: '2025-03-08',
      jurisdiction: 'Complex Adjudication Desk',
      typologyTopic: 'contradiction_business_velocity',
      summary: 'An established logistics SME with clean KYC history participated in a 3-hop transfer loop returning 91% of funds within 72 hours under a rebate memo.',
      analytics: 'Established operating history and payroll contradicted shell-company assumptions, yet the rapid closed cycle lacked documented rebate agreements.',
      outcome: 'Escalated with medium-high uncertainty for human contract verification.',
    },
    {
      id: 'DOC-CASE-024',
      title: 'Historical Case Report: Contradictory Case — High-Income Executive Account with Third-Party Cash Spike',
      date: '2025-03-16',
      jurisdiction: 'Complex Adjudication Desk',
      typologyTopic: 'contradiction_business_velocity',
      summary: 'A corporate executive with high declared salary capacity had sufficient wealth band to explain 40,000 USD volume, yet inflows arrived via four 9,500 USD cash deposits rather than payroll ACH.',
      analytics: 'Total volume matched income capacity (contradicting volume-mismatch rules), while cash rail and sub-threshold clustering aligned with structuring indicators.',
      outcome: 'Escalated for human review to clarify cash origin.',
    },
    {
      id: 'DOC-CASE-025',
      title: 'Historical Case Report: Multi-Agent Verification Prevents Wrongful Escalation on Miscounted Deposits',
      date: '2025-03-28',
      jurisdiction: 'AI Governance Post-Mortem',
      typologyTopic: 'hard_neg_high_velocity_merchant',
      summary: 'An unverified single-pass draft erroneously claimed five sub-threshold cash deposits on a merchant account that actually had zero cash deposits and only card settlements.',
      analytics: 'Deterministic numeric verification recomputed sub_threshold_count = 0, invalidated the ungrounded claim, and confirmed benign card-settlement activity.',
      outcome: 'Prevented false escalation and demonstrated necessity of deterministic numeric & support verification.',
    },
  ];

  const caseDocs: KnowledgeDocument[] = caseSpecs.map((c) => ({
    doc_id: c.id,
    title: c.title,
    source_type: 'historical_case_report',
    publication_date: c.date,
    jurisdiction: c.jurisdiction,
    section_headings: ['Case Summary', 'Analytical & Graph Signals', 'Disposition & Review Lessons'],
    source_url: `synthetic://doc/${c.id}`,
    body: `## Case Summary
${c.summary}

## Analytical & Graph Signals
${c.analytics}

## Disposition & Review Lessons
${c.outcome}`,
  }));

  return [...coreDocs, ...caseDocs];
}
