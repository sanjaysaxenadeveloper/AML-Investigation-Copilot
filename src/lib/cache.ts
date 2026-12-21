/**
 * IndexedDB Persistence & Deterministic LLM / Embedding Cache
 * Stores:
 * 1. "llm_cache": keyed by hash(model, prompt, systemInstruction, schema)
 * 2. "embedding_cache": keyed by hash(model, text)
 * 3. "app_store": persisted dataset, scenarios, knowledge base, experiment runs, settings
 */

const DB_NAME = 'aml_investigation_copilot_v1';
const DB_VERSION = 1;

const STORE_LLM = 'llm_cache';
const STORE_EMB = 'embedding_cache';
const STORE_APP = 'app_store';

export interface CachedLlmEntry {
  key: string;
  model: string;
  text: string;
  inputTokens: number;
  outputTokens: number;
  createdAt: string;
}

export interface CachedEmbeddingEntry {
  key: string;
  model: string;
  vector: number[];
  createdAt: string;
}

class IndexedDbCache {
  private dbPromise: Promise<IDBDatabase> | null = null;
  private memoryFallbackLlm = new Map<string, CachedLlmEntry>();
  private memoryFallbackEmb = new Map<string, CachedEmbeddingEntry>();
  private memoryFallbackApp = new Map<string, unknown>();

  private openDb(): Promise<IDBDatabase> {
    if (typeof indexedDB === 'undefined') {
      return Promise.reject(new Error('IndexedDB unavailable'));
    }
    if (this.dbPromise) {
      return this.dbPromise;
    }
    this.dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_LLM)) {
          db.createObjectStore(STORE_LLM, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_EMB)) {
          db.createObjectStore(STORE_EMB, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_APP)) {
          db.createObjectStore(STORE_APP);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return this.dbPromise;
  }

  async getLlm(key: string): Promise<CachedLlmEntry | null> {
    if (this.memoryFallbackLlm.has(key)) {
      return this.memoryFallbackLlm.get(key)!;
    }
    try {
      const db = await this.openDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_LLM, 'readonly');
        const req = tx.objectStore(STORE_LLM).get(key);
        req.onsuccess = () => resolve((req.result as CachedLlmEntry | undefined) ?? null);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return null;
    }
  }

  async setLlm(entry: CachedLlmEntry): Promise<void> {
    this.memoryFallbackLlm.set(entry.key, entry);
    try {
      const db = await this.openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_LLM, 'readwrite');
        tx.objectStore(STORE_LLM).put(entry);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Memory fallback already set
    }
  }

  async getEmbedding(key: string): Promise<CachedEmbeddingEntry | null> {
    if (this.memoryFallbackEmb.has(key)) {
      return this.memoryFallbackEmb.get(key)!;
    }
    try {
      const db = await this.openDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_EMB, 'readonly');
        const req = tx.objectStore(STORE_EMB).get(key);
        req.onsuccess = () => resolve((req.result as CachedEmbeddingEntry | undefined) ?? null);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return null;
    }
  }

  async setEmbedding(entry: CachedEmbeddingEntry): Promise<void> {
    this.memoryFallbackEmb.set(entry.key, entry);
    try {
      const db = await this.openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_EMB, 'readwrite');
        tx.objectStore(STORE_EMB).put(entry);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Memory fallback already set
    }
  }

  async getAppState<T>(key: string): Promise<T | null> {
    if (this.memoryFallbackApp.has(key)) {
      return this.memoryFallbackApp.get(key) as T;
    }
    try {
      const db = await this.openDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_APP, 'readonly');
        const req = tx.objectStore(STORE_APP).get(key);
        req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return null;
    }
  }

  async setAppState<T>(key: string, value: T): Promise<void> {
    this.memoryFallbackApp.set(key, value);
    try {
      const db = await this.openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_APP, 'readwrite');
        tx.objectStore(STORE_APP).put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Memory fallback already set
    }
  }

  async getCacheStats(): Promise<{ llmCount: number; embeddingCount: number }> {
    try {
      const db = await this.openDb();
      const llmCount = await new Promise<number>((resolve, reject) => {
        const req = db.transaction(STORE_LLM, 'readonly').objectStore(STORE_LLM).count();
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const embeddingCount = await new Promise<number>((resolve, reject) => {
        const req = db.transaction(STORE_EMB, 'readonly').objectStore(STORE_EMB).count();
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      return { llmCount, embeddingCount };
    } catch {
      return {
        llmCount: this.memoryFallbackLlm.size,
        embeddingCount: this.memoryFallbackEmb.size,
      };
    }
  }

  async clearLlmAndEmbeddingCaches(): Promise<void> {
    this.memoryFallbackLlm.clear();
    this.memoryFallbackEmb.clear();
    try {
      const db = await this.openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction([STORE_LLM, STORE_EMB], 'readwrite');
        tx.objectStore(STORE_LLM).clear();
        tx.objectStore(STORE_EMB).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Cleared memory fallback
    }
  }

  async clearAllAppState(): Promise<void> {
    this.memoryFallbackApp.clear();
    try {
      const db = await this.openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction([STORE_APP], 'readwrite');
        tx.objectStore(STORE_APP).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Cleared memory fallback
    }
  }
}

export const idbCache = new IndexedDbCache();
