import { z } from 'zod';
import { estimateCostUsd } from '../config/config';
import { AuditLogger } from './auditLog';
import { idbCache } from './cache';
import { sha256Hex } from './prng';

class Semaphore {
  private active = 0;
  private queue: Array<() => void> = [];
  private limit: number;

  constructor(limit: number) {
    this.limit = Math.max(1, limit);
  }

  setLimit(limit: number) {
    this.limit = Math.max(1, limit);
    this.drain();
  }

  async acquire(): Promise<void> {
    if (this.active < this.limit) {
      this.active += 1;
      return;
    }
    await new Promise<void>((resolve) => {
      this.queue.push(resolve);
    });
  }

  release(): void {
    this.active = Math.max(0, this.active - 1);
    this.drain();
  }

  private drain() {
    while (this.active < this.limit && this.queue.length > 0) {
      const next = this.queue.shift();
      if (next) {
        this.active += 1;
        next();
      }
    }
  }
}

const llmSemaphore = new Semaphore(3);

export function setLlmConcurrencyLimit(limit: number): void {
  llmSemaphore.setLimit(limit);
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function extractJsonSubstring(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const firstBracket = trimmed.indexOf('[');
  let start = -1;
  if (firstBrace !== -1 && firstBracket !== -1) {
    start = Math.min(firstBrace, firstBracket);
  } else {
    start = Math.max(firstBrace, firstBracket);
  }
  if (start !== -1) {
    const lastBrace = trimmed.lastIndexOf('}');
    const lastBracket = trimmed.lastIndexOf(']');
    const end = Math.max(lastBrace, lastBracket);
    if (end > start) {
      return trimmed.slice(start, end + 1);
    }
  }
  return trimmed;
}

export interface LlmStructuredRequest<T> {
  actor: string;
  model: string;
  systemInstruction: string;
  prompt: string;
  jsonSchema: Record<string, unknown>;
  zodSchema: z.ZodType<T>;
  audit?: AuditLogger;
  seed?: number;
  offlineFallback?: () => T;
  offlineMode: boolean;
}

export interface LlmStructuredResult<T> {
  data: T;
  rawText: string;
  promptHash: string;
  cached: boolean;
  offlineSimulated: boolean;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

export async function checkServerApiKeyStatus(): Promise<{ configured: boolean }> {
  try {
    const res = await fetch('/api/llm/status');
    if (!res.ok) return { configured: false };
    const json = (await res.json()) as { configured?: boolean };
    return { configured: Boolean(json.configured) };
  } catch {
    return { configured: false };
  }
}

async function postGenerateWithBackoff(payload: {
  model: string;
  systemInstruction: string;
  prompt: string;
  jsonSchema?: Record<string, unknown>;
  seed?: number;
}): Promise<{
  text: string;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
}> {
  const maxRetries = 3;
  let attempt = 0;

  while (true) {
    await llmSemaphore.acquire();
    try {
      const res = await fetch('/api/llm/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const data = (await res.json()) as {
          text: string;
          latencyMs: number;
          inputTokens: number;
          outputTokens: number;
        };
        return data;
      }

      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      const message = errData.error || `HTTP ${res.status}`;

      const isRetryable = res.status === 429 || res.status >= 500;
      if (!isRetryable || attempt >= maxRetries) {
        throw new Error(message);
      }
    } finally {
      llmSemaphore.release();
    }

    attempt += 1;
    const backoffMs = Math.min(8000, 600 * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 250));
    await sleep(backoffMs);
  }
}

export async function callStructuredLlm<T>(
  req: LlmStructuredRequest<T>
): Promise<LlmStructuredResult<T>> {
  const promptHash = await sha256Hex(
    JSON.stringify({
      v: 1,
      model: req.model,
      sys: req.systemInstruction,
      prompt: req.prompt,
      schema: req.jsonSchema,
    })
  );

  if (req.offlineMode) {
    if (!req.offlineFallback) {
      throw new Error(`Offline Mode enabled, but no deterministic fallback registered for ${req.actor}.`);
    }
    const started = performance.now();
    const data = req.offlineFallback();
    const rawText = JSON.stringify(data, null, 2);
    const latencyMs = Math.max(2, Math.round(performance.now() - started));
    req.audit?.append({
      event_type: 'llm_call',
      actor: req.actor,
      summary: `${req.actor} executed via deterministic offline simulation`,
      prompt_hash: promptHash.slice(0, 16),
      cached: false,
      offline_simulated: true,
      latency_ms: latencyMs,
      input_tokens: 0,
      output_tokens: 0,
      cost_usd: 0,
    });
    return {
      data,
      rawText,
      promptHash,
      cached: false,
      offlineSimulated: true,
      latencyMs,
      inputTokens: 0,
      outputTokens: 0,
      costUsd: 0,
    };
  }

  const cached = await idbCache.getLlm(promptHash);
  if (cached) {
    try {
      const extracted = extractJsonSubstring(cached.text);
      const parsed = JSON.parse(extracted);
      const validated = req.zodSchema.parse(parsed);
      const costUsd = estimateCostUsd(req.model, cached.inputTokens, cached.outputTokens);
      req.audit?.append({
        event_type: 'llm_call',
        actor: req.actor,
        summary: `${req.actor} hit IndexedDB deterministic LLM cache (${req.model})`,
        prompt_hash: promptHash.slice(0, 16),
        cached: true,
        offline_simulated: false,
        latency_ms: 1,
        input_tokens: cached.inputTokens,
        output_tokens: cached.outputTokens,
        cost_usd: 0,
      });
      return {
        data: validated,
        rawText: cached.text,
        promptHash,
        cached: true,
        offlineSimulated: false,
        latencyMs: 1,
        inputTokens: cached.inputTokens,
        outputTokens: cached.outputTokens,
        costUsd,
      };
    } catch {
      // Invalid cached entry — re-fetch below
    }
  }

  const firstRes = await postGenerateWithBackoff({
    model: req.model,
    systemInstruction: req.systemInstruction,
    prompt: req.prompt,
    jsonSchema: req.jsonSchema,
    seed: req.seed ?? 42,
  });

  let totalLatency = firstRes.latencyMs;
  let totalIn = firstRes.inputTokens;
  let totalOut = firstRes.outputTokens;
  let candidateText = firstRes.text;

  try {
    const extracted = extractJsonSubstring(candidateText);
    const parsed = JSON.parse(extracted);
    const validated = req.zodSchema.parse(parsed);

    await idbCache.setLlm({
      key: promptHash,
      model: req.model,
      text: candidateText,
      inputTokens: totalIn,
      outputTokens: totalOut,
      createdAt: new Date().toISOString(),
    });

    const costUsd = estimateCostUsd(req.model, totalIn, totalOut);
    req.audit?.append({
      event_type: 'llm_call',
      actor: req.actor,
      summary: `${req.actor} completed structured generation (${req.model})`,
      prompt_hash: promptHash.slice(0, 16),
      cached: false,
      offline_simulated: false,
      latency_ms: totalLatency,
      input_tokens: totalIn,
      output_tokens: totalOut,
      cost_usd: costUsd,
    });

    return {
      data: validated,
      rawText: candidateText,
      promptHash,
      cached: false,
      offlineSimulated: false,
      latencyMs: totalLatency,
      inputTokens: totalIn,
      outputTokens: totalOut,
      costUsd,
    };
  } catch (validationError: unknown) {
    // Repair-and-retry once with explicit Zod validation error message
    const errMsg =
      validationError instanceof Error ? validationError.message : 'Invalid JSON structure';
    const repairPrompt = [
      'Your previous JSON output failed schema validation.',
      `Validation error: ${errMsg}`,
      'Previous raw output:',
      candidateText.slice(0, 4000),
      'Return ONLY corrected valid JSON conforming strictly to the requested schema. Do not invent any IDs.',
    ].join('\n\n');

    const repairRes = await postGenerateWithBackoff({
      model: req.model,
      systemInstruction: req.systemInstruction,
      prompt: `${req.prompt}\n\n---\nREPAIR INSTRUCTION:\n${repairPrompt}`,
      jsonSchema: req.jsonSchema,
      seed: req.seed ?? 42,
    });

    totalLatency += repairRes.latencyMs;
    totalIn += repairRes.inputTokens;
    totalOut += repairRes.outputTokens;
    candidateText = repairRes.text;

    const extracted = extractJsonSubstring(candidateText);
    const parsed = JSON.parse(extracted);
    const validated = req.zodSchema.parse(parsed);

    await idbCache.setLlm({
      key: promptHash,
      model: req.model,
      text: candidateText,
      inputTokens: totalIn,
      outputTokens: totalOut,
      createdAt: new Date().toISOString(),
    });

    const costUsd = estimateCostUsd(req.model, totalIn, totalOut);
    req.audit?.append({
      event_type: 'llm_call',
      actor: req.actor,
      summary: `${req.actor} succeeded after JSON repair-and-retry (${req.model})`,
      prompt_hash: promptHash.slice(0, 16),
      cached: false,
      offline_simulated: false,
      latency_ms: totalLatency,
      input_tokens: totalIn,
      output_tokens: totalOut,
      cost_usd: costUsd,
    });

    return {
      data: validated,
      rawText: candidateText,
      promptHash,
      cached: false,
      offlineSimulated: false,
      latencyMs: totalLatency,
      inputTokens: totalIn,
      outputTokens: totalOut,
      costUsd,
    };
  }
}

export async function embedTextsCached(params: {
  model: string;
  texts: string[];
  audit?: AuditLogger;
}): Promise<number[][]> {
  const { model, texts, audit } = params;
  const results: Array<number[] | null> = new Array(texts.length).fill(null);
  const missingIndices: number[] = [];
  const missingTexts: string[] = [];
  const keys: string[] = [];

  for (let i = 0; i < texts.length; i++) {
    const k = await sha256Hex(`emb:v1:${model}:${texts[i]}`);
    keys.push(k);
    const cached = await idbCache.getEmbedding(k);
    if (cached && cached.vector.length > 0) {
      results[i] = cached.vector;
    } else {
      missingIndices.push(i);
      missingTexts.push(texts[i]);
    }
  }

  if (missingTexts.length > 0) {
    await llmSemaphore.acquire();
    try {
      const started = performance.now();
      const res = await fetch('/api/llm/embed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, texts: missingTexts }),
      });

      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || `Embedding HTTP ${res.status}`);
      }

      const data = (await res.json()) as {
        embeddings: number[][];
        latencyMs: number;
        totalTokens: number;
      };

      for (let j = 0; j < missingIndices.length; j++) {
        const origIdx = missingIndices[j];
        const vec = data.embeddings[j] ?? [];
        results[origIdx] = vec;
        if (vec.length > 0) {
          await idbCache.setEmbedding({
            key: keys[origIdx],
            model,
            vector: vec,
            createdAt: new Date().toISOString(),
          });
        }
      }

      const costUsd = estimateCostUsd(model, data.totalTokens, 0);
      audit?.append({
        event_type: 'embedding_call',
        actor: 'EmbeddingIndex',
        summary: `Embedded ${missingTexts.length} uncached text chunks (${texts.length - missingTexts.length} cached)`,
        cached: false,
        offline_simulated: false,
        latency_ms: Math.round(performance.now() - started),
        input_tokens: data.totalTokens,
        output_tokens: 0,
        cost_usd: costUsd,
      });
    } finally {
      llmSemaphore.release();
    }
  }

  return results.map((vec) => vec ?? []);
}
