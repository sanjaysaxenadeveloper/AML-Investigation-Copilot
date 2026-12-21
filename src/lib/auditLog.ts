export type AuditEventType =
  | 'orchestrator_plan'
  | 'tool_call'
  | 'llm_call'
  | 'embedding_call'
  | 'verification_check'
  | 're_retrieval'
  | 'report_synthesis'
  | 'error';

export interface AuditEntry {
  entry_id: string;
  timestamp: string;
  event_type: AuditEventType;
  actor: string;
  summary: string;
  prompt_hash?: string;
  cached?: boolean;
  offline_simulated?: boolean;
  latency_ms: number;
  input_tokens: number;
  output_tokens: number;
  cost_usd: number;
  verification_outcome?: 'passed' | 'failed' | 'llm_judged' | 'skipped' | 'info';
  details?: Record<string, unknown>;
}

export class AuditLogger {
  private readonly entries: AuditEntry[] = [];
  private seq = 0;
  private readonly listeners = new Set<(entry: AuditEntry) => void>();

  onEntry(listener: (entry: AuditEntry) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  append(partial: Omit<AuditEntry, 'entry_id' | 'timestamp'>): AuditEntry {
    this.seq += 1;
    const entry: AuditEntry = {
      entry_id: `AUD-${String(this.seq).padStart(4, '0')}`,
      timestamp: new Date().toISOString(),
      ...partial,
    };
    this.entries.push(Object.freeze(entry));
    for (const listener of this.listeners) {
      listener(entry);
    }
    return entry;
  }

  getEntries(): AuditEntry[] {
    return [...this.entries];
  }

  getTotals(): {
    totalLatencyMs: number;
    totalInputTokens: number;
    totalOutputTokens: number;
    totalTokens: number;
    totalCostUsd: number;
    llmCalls: number;
    cachedCalls: number;
    toolCalls: number;
  } {
    let totalLatencyMs = 0;
    let totalInputTokens = 0;
    let totalOutputTokens = 0;
    let totalCostUsd = 0;
    let llmCalls = 0;
    let cachedCalls = 0;
    let toolCalls = 0;

    for (const e of this.entries) {
      totalLatencyMs += e.latency_ms;
      totalInputTokens += e.input_tokens;
      totalOutputTokens += e.output_tokens;
      totalCostUsd += e.cost_usd;
      if (e.event_type === 'llm_call') {
        llmCalls += 1;
        if (e.cached) cachedCalls += 1;
      }
      if (e.event_type === 'tool_call') {
        toolCalls += 1;
      }
    }

    return {
      totalLatencyMs,
      totalInputTokens,
      totalOutputTokens,
      totalTokens: totalInputTokens + totalOutputTokens,
      totalCostUsd,
      llmCalls,
      cachedCalls,
      toolCalls,
    };
  }
}
