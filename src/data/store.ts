import { GeneratedDataset } from './generator';
import {
  Account,
  AlertStatus,
  BenchmarkScenario,
  Customer,
  KnowledgeDocument,
  Transaction,
  TxnChannel,
} from './schema';

export interface VelocityWindowResult {
  account_id: string;
  window_hours: number;
  max_count_in_window: number;
  max_amount_in_window: number;
  peak_window_start: string | null;
  peak_window_end: string | null;
  peak_txn_ids: string[];
}

export interface StructuringScoreResult {
  account_id: string;
  threshold: number;
  lower_bound: number;
  sub_threshold_count: number;
  sub_threshold_cash_count: number;
  sub_threshold_total_amount: number;
  sub_threshold_txn_ids: string[];
  structuring_score: number; // 0 to 1 normalized deterministic score
}

export interface PassThroughResult {
  account_id: string;
  total_inflow: number;
  total_outflow: number;
  pass_through_ratio: number;
  median_dwell_hours: number | null;
  is_rapid_conduit: boolean;
}

export interface TimelineBucket {
  date: string;
  inflow_amount: number;
  outflow_amount: number;
  cash_inflow_amount: number;
  txn_count: number;
  txn_ids: string[];
}

/**
 * In-memory typed relational store + deterministic query & transaction analytics layer
 * (replaces PostgreSQL + Pandas in browser, persisted to IndexedDB via AppContext).
 */
export class InMemoryRelationalStore {
  private dataset: GeneratedDataset;
  private customerById = new Map<string, Customer>();
  private accountById = new Map<string, Account>();
  private txnById = new Map<string, Transaction>();
  private txnsByAccount = new Map<string, Transaction[]>();
  private scenarioById = new Map<string, BenchmarkScenario>();
  private scenarioByAlertId = new Map<string, BenchmarkScenario>();
  private docById = new Map<string, KnowledgeDocument>();

  constructor(dataset: GeneratedDataset) {
    this.dataset = dataset;
    this.rebuildIndexes();
  }

  private rebuildIndexes(): void {
    this.customerById.clear();
    this.accountById.clear();
    this.txnById.clear();
    this.txnsByAccount.clear();
    this.scenarioById.clear();
    this.scenarioByAlertId.clear();
    this.docById.clear();

    for (const c of this.dataset.customers) {
      this.customerById.set(c.customer_id, c);
    }
    for (const a of this.dataset.accounts) {
      this.accountById.set(a.account_id, a);
      this.txnsByAccount.set(a.account_id, []);
    }
    for (const t of this.dataset.transactions) {
      this.txnById.set(t.txn_id, t);
      const fromList = this.txnsByAccount.get(t.from_acct) ?? [];
      fromList.push(t);
      this.txnsByAccount.set(t.from_acct, fromList);

      if (t.to_acct !== t.from_acct) {
        const toList = this.txnsByAccount.get(t.to_acct) ?? [];
        toList.push(t);
        this.txnsByAccount.set(t.to_acct, toList);
      }
    }
    for (const list of this.txnsByAccount.values()) {
      list.sort((a, b) => a.epoch_ms - b.epoch_ms);
    }
    for (const s of this.dataset.scenarios) {
      this.scenarioById.set(s.scenario_id, s);
      this.scenarioByAlertId.set(s.alert.alert_id, s);
    }
    for (const d of this.dataset.documents) {
      this.docById.set(d.doc_id, d);
    }
  }

  getDataset(): GeneratedDataset {
    return this.dataset;
  }

  getCustomers(): Customer[] {
    return this.dataset.customers;
  }

  getAccounts(): Account[] {
    return this.dataset.accounts;
  }

  getTransactions(): Transaction[] {
    return this.dataset.transactions;
  }

  getScenarios(): BenchmarkScenario[] {
    return this.dataset.scenarios;
  }

  getDocuments(): KnowledgeDocument[] {
    return this.dataset.documents;
  }

  getCustomer(customerId: string): Customer | undefined {
    return this.customerById.get(customerId);
  }

  getAccount(accountId: string): Account | undefined {
    return this.accountById.get(accountId);
  }

  getAccountWithCustomer(accountId: string): { account: Account; customer: Customer } | undefined {
    const account = this.accountById.get(accountId);
    if (!account) return undefined;
    const customer = this.customerById.get(account.customer_id);
    if (!customer) return undefined;
    return { account, customer };
  }

  getTransaction(txnId: string): Transaction | undefined {
    return this.txnById.get(txnId);
  }

  getScenario(scenarioId: string): BenchmarkScenario | undefined {
    return this.scenarioById.get(scenarioId);
  }

  getScenarioByAlert(alertId: string): BenchmarkScenario | undefined {
    return this.scenarioByAlertId.get(alertId);
  }

  getDocument(docId: string): KnowledgeDocument | undefined {
    return this.docById.get(docId);
  }

  hasEntityId(id: string): boolean {
    if (this.txnById.has(id)) return true;
    if (this.accountById.has(id)) return true;
    if (this.customerById.has(id)) return true;
    if (this.docById.has(id)) return true;
    return false;
  }

  updateAlertStatus(alertId: string, status: AlertStatus): void {
    const scen = this.scenarioByAlertId.get(alertId);
    if (scen) {
      scen.alert.status = status;
    }
  }

  addKnowledgeDocument(doc: KnowledgeDocument): void {
    const existingIdx = this.dataset.documents.findIndex((d) => d.doc_id === doc.doc_id);
    if (existingIdx >= 0) {
      this.dataset.documents[existingIdx] = doc;
    } else {
      this.dataset.documents.unshift(doc);
    }
    this.docById.set(doc.doc_id, doc);
  }

  removeKnowledgeDocument(docId: string): void {
    this.dataset.documents = this.dataset.documents.filter((d) => d.doc_id !== docId);
    this.docById.delete(docId);
  }

  // Generic Relational Query Helpers (filter / groupBy / join)
  filterTransactions(predicate: (t: Transaction) => boolean): Transaction[] {
    return this.dataset.transactions.filter(predicate);
  }

  groupBy<T, K extends string>(items: T[], keyFn: (item: T) => K): Record<K, T[]> {
    const out = {} as Record<K, T[]>;
    for (const item of items) {
      const k = keyFn(item);
      if (!out[k]) out[k] = [];
      out[k].push(item);
    }
    return out;
  }

  // ============================================================================
  // Deterministic Transaction Tools (§6 — Plain TypeScript, never LLM)
  // ============================================================================

  getAccountTransactions(
    accountId: string,
    options?: {
      direction?: 'in' | 'out' | 'both';
      channel?: TxnChannel;
      minAmount?: number;
      maxAmount?: number;
    }
  ): Transaction[] {
    const base = this.txnsByAccount.get(accountId) ?? [];
    const dir = options?.direction ?? 'both';
    return base.filter((t) => {
      if (dir === 'in' && t.to_acct !== accountId) return false;
      if (dir === 'out' && t.from_acct !== accountId) return false;
      if (options?.channel && t.channel !== options.channel) return false;
      if (options?.minAmount !== undefined && t.amount < options.minAmount) return false;
      if (options?.maxAmount !== undefined && t.amount > options.maxAmount) return false;
      return true;
    });
  }

  sumAmount(
    accountId: string,
    direction: 'in' | 'out' | 'both' = 'both',
    channel?: TxnChannel
  ): number {
    const txns = this.getAccountTransactions(accountId, { direction, channel });
    const total = txns.reduce((acc, t) => acc + t.amount, 0);
    return Math.round(total * 100) / 100;
  }

  countTxns(
    accountId: string,
    direction: 'in' | 'out' | 'both' = 'both',
    channel?: TxnChannel
  ): number {
    return this.getAccountTransactions(accountId, { direction, channel }).length;
  }

  velocityWindow(accountId: string, windowHours = 24): VelocityWindowResult {
    const txns = this.getAccountTransactions(accountId);
    if (txns.length === 0) {
      return {
        account_id: accountId,
        window_hours: windowHours,
        max_count_in_window: 0,
        max_amount_in_window: 0,
        peak_window_start: null,
        peak_window_end: null,
        peak_txn_ids: [],
      };
    }

    const winMs = windowHours * 3600 * 1000;
    let bestCount = 0;
    let bestAmt = 0;
    let bestSlice: Transaction[] = [];

    let right = 0;
    for (let left = 0; left < txns.length; left++) {
      while (right < txns.length && txns[right].epoch_ms - txns[left].epoch_ms <= winMs) {
        right += 1;
      }
      const slice = txns.slice(left, right);
      const amt = slice.reduce((s, t) => s + t.amount, 0);
      if (slice.length > bestCount || (slice.length === bestCount && amt > bestAmt)) {
        bestCount = slice.length;
        bestAmt = amt;
        bestSlice = slice;
      }
    }

    return {
      account_id: accountId,
      window_hours: windowHours,
      max_count_in_window: bestCount,
      max_amount_in_window: Math.round(bestAmt * 100) / 100,
      peak_window_start: bestSlice[0]?.timestamp ?? null,
      peak_window_end: bestSlice[bestSlice.length - 1]?.timestamp ?? null,
      peak_txn_ids: bestSlice.map((t) => t.txn_id),
    };
  }

  structuringScore(accountId: string, threshold = 10000): StructuringScoreResult {
    const lowerBound = threshold * 0.8; // $8,000 to $9,999.99
    const inbound = this.getAccountTransactions(accountId, { direction: 'in' });
    const subAll = inbound.filter((t) => t.amount >= lowerBound && t.amount < threshold);
    const subCash = subAll.filter((t) => t.channel === 'cash_deposit');
    const totalSubAmt = subAll.reduce((s, t) => s + t.amount, 0);

    // Deterministic score 0..1 combining count of sub-threshold deposits & cash weighting
    const weightedCount = subCash.length * 1.0 + (subAll.length - subCash.length) * 0.45;
    const rawScore = Math.min(1, weightedCount / 4.5);

    return {
      account_id: accountId,
      threshold,
      lower_bound: lowerBound,
      sub_threshold_count: subAll.length,
      sub_threshold_cash_count: subCash.length,
      sub_threshold_total_amount: Math.round(totalSubAmt * 100) / 100,
      sub_threshold_txn_ids: subAll.map((t) => t.txn_id),
      structuring_score: Math.round(rawScore * 1000) / 1000,
    };
  }

  passThroughRatio(accountId: string): PassThroughResult {
    const inflows = this.getAccountTransactions(accountId, { direction: 'in' });
    const outflows = this.getAccountTransactions(accountId, { direction: 'out' });
    const totalIn = inflows.reduce((s, t) => s + t.amount, 0);
    const totalOut = outflows.reduce((s, t) => s + t.amount, 0);
    const ratio = totalIn > 0 ? totalOut / totalIn : 0;

    // Estimate median dwell hours between each outflow and nearest preceding inflow
    const dwells: number[] = [];
    for (const out of outflows) {
      let bestPrev: Transaction | null = null;
      for (const inf of inflows) {
        if (inf.epoch_ms <= out.epoch_ms) {
          bestPrev = inf;
        } else {
          break;
        }
      }
      if (bestPrev) {
        dwells.push((out.epoch_ms - bestPrev.epoch_ms) / 3600000);
      }
    }
    dwells.sort((a, b) => a - b);
    const medianDwell =
      dwells.length > 0
        ? Math.round(dwells[Math.floor(dwells.length / 2)] * 100) / 100
        : null;

    const roundedRatio = Math.round(ratio * 1000) / 1000;
    const isRapidConduit =
      roundedRatio >= 0.82 &&
      roundedRatio <= 1.12 &&
      totalIn >= 15000 &&
      medianDwell !== null &&
      medianDwell <= 48;

    return {
      account_id: accountId,
      total_inflow: Math.round(totalIn * 100) / 100,
      total_outflow: Math.round(totalOut * 100) / 100,
      pass_through_ratio: roundedRatio,
      median_dwell_hours: medianDwell,
      is_rapid_conduit: isRapidConduit,
    };
  }

  timelineBuild(accountId: string): TimelineBucket[] {
    const txns = this.getAccountTransactions(accountId);
    const byDay = new Map<string, TimelineBucket>();

    for (const t of txns) {
      const day = t.timestamp.slice(0, 10);
      const b = byDay.get(day) ?? {
        date: day,
        inflow_amount: 0,
        outflow_amount: 0,
        cash_inflow_amount: 0,
        txn_count: 0,
        txn_ids: [],
      };
      if (t.to_acct === accountId) {
        b.inflow_amount = Math.round((b.inflow_amount + t.amount) * 100) / 100;
        if (t.channel === 'cash_deposit') {
          b.cash_inflow_amount = Math.round((b.cash_inflow_amount + t.amount) * 100) / 100;
        }
      }
      if (t.from_acct === accountId) {
        b.outflow_amount = Math.round((b.outflow_amount + t.amount) * 100) / 100;
      }
      b.txn_count += 1;
      b.txn_ids.push(t.txn_id);
      byDay.set(day, b);
    }

    return Array.from(byDay.values()).sort((a, b) => a.date.localeCompare(b.date));
  }
}
