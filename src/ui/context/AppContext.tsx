import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  AppConfig,
  DEFAULT_CONFIG,
  SystemVariant,
} from '../../config/config';
import {
  CsvColumnMapping,
  GeneratedDataset,
  generateSyntheticDataset,
  importMappedAmlSimTransactions,
} from '../../data/generator';
import { KnowledgeDocument } from '../../data/schema';
import { InMemoryRelationalStore } from '../../data/store';
import { ExperimentSessionRecord } from '../../eval/benchmark';
import { TransactionGraphEngine } from '../../graph/graphEngine';
import { AuditEntry } from '../../lib/auditLog';
import { idbCache } from '../../lib/cache';
import {
  checkServerApiKeyStatus,
  setLlmConcurrencyLimit,
} from '../../lib/llmClient';
import {
  executeInvestigationStateMachine,
  InvestigationRunResult,
  OrchestratorNodeState,
} from '../../orchestrator/orchestrator';
import { HybridRagEngine } from '../../rag/hybridEngine';

export type NavPageId =
  | 'alerts'
  | 'workspace'
  | 'retrieval_lab'
  | 'experiments'
  | 'results'
  | 'data_knowledge'
  | 'settings'
  | 'about'
  | 'diagnostics';

interface AppContextValue {
  booting: boolean;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  activePage: NavPageId;
  setActivePage: (page: NavPageId) => void;
  config: AppConfig;
  updateConfig: (patch: Partial<AppConfig>) => void;
  serverApiKeyConfigured: boolean;
  store: InMemoryRelationalStore;
  graph: TransactionGraphEngine;
  rag: HybridRagEngine;
  datasetVersion: number;
  regenerateDataset: (overrides?: Partial<AppConfig>) => Promise<void>;
  importCsvTransactions: (
    rows: Record<string, string>[],
    mapping: CsvColumnMapping
  ) => Promise<void>;
  addOrUpdateDocument: (doc: KnowledgeDocument) => Promise<void>;
  deleteDocument: (docId: string) => Promise<void>;

  // Workspace investigation state
  selectedScenarioId: string;
  setSelectedScenarioId: (id: string) => void;
  selectedSystemVariant: SystemVariant;
  setSelectedSystemVariant: (v: SystemVariant) => void;
  savedRuns: Record<string, InvestigationRunResult>;
  activeRun: InvestigationRunResult | null;
  isInvestigating: boolean;
  liveState: OrchestratorNodeState | null;
  liveAuditStream: AuditEntry[];
  investigationError: string | null;
  launchInvestigation: (
    scenarioId: string,
    variant: SystemVariant
  ) => Promise<void>;

  // Experiment sessions (strictly empirical — starts empty until user runs experiments)
  experimentSessions: ExperimentSessionRecord[];
  addExperimentSession: (session: ExperimentSessionRecord) => Promise<void>;
  clearExperimentSessions: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

const IDB_KEY_CONFIG = 'config_v1';
const IDB_KEY_DATASET = 'dataset_v1';
const IDB_KEY_EXPERIMENTS = 'experiments_v1';
const IDB_KEY_SAVED_RUNS = 'saved_runs_v1';

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [booting, setBooting] = useState(true);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [activePage, setActivePage] = useState<NavPageId>('alerts');
  const [config, setConfig] = useState<AppConfig>(DEFAULT_CONFIG);
  const [serverApiKeyConfigured, setServerApiKeyConfigured] = useState(false);

  const [dataset, setDataset] = useState<GeneratedDataset>(() =>
    generateSyntheticDataset({
      seed: DEFAULT_CONFIG.seed,
      customerCount: DEFAULT_CONFIG.customerCount,
      accountCount: DEFAULT_CONFIG.accountCount,
      targetTxnCount: DEFAULT_CONFIG.targetTxnCount,
      scenarioCount: DEFAULT_CONFIG.scenarioCount,
    })
  );
  const [datasetVersion, setDatasetVersion] = useState(1);

  const [selectedScenarioId, setSelectedScenarioId] = useState<string>('SCEN-001');
  const [selectedSystemVariant, setSelectedSystemVariant] =
    useState<SystemVariant>('proposed_aev');
  const [savedRuns, setSavedRuns] = useState<Record<string, InvestigationRunResult>>({});
  const [isInvestigating, setIsInvestigating] = useState(false);
  const [liveState, setLiveState] = useState<OrchestratorNodeState | null>(null);
  const [liveAuditStream, setLiveAuditStream] = useState<AuditEntry[]>([]);
  const [investigationError, setInvestigationError] = useState<string | null>(null);

  const [experimentSessions, setExperimentSessions] = useState<
    ExperimentSessionRecord[]
  >([]);

  // Sync HTML .dark class cleanly
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  // Keyboard shortcut Shift+Alt+D for hidden Diagnostics self-check suite
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.shiftKey && e.altKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setActivePage('diagnostics');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Boot: restore persisted IndexedDB state & probe server Gemini API key status
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [savedCfg, savedDs, savedExps, savedWorkspaceRuns, keyStatus] =
          await Promise.all([
            idbCache.getAppState<AppConfig>(IDB_KEY_CONFIG),
            idbCache.getAppState<GeneratedDataset>(IDB_KEY_DATASET),
            idbCache.getAppState<ExperimentSessionRecord[]>(IDB_KEY_EXPERIMENTS),
            idbCache.getAppState<Record<string, InvestigationRunResult>>(
              IDB_KEY_SAVED_RUNS
            ),
            checkServerApiKeyStatus(),
          ]);

        if (cancelled) return;
        setServerApiKeyConfigured(keyStatus.configured);

        const mergedCfg: AppConfig = {
          ...DEFAULT_CONFIG,
          ...(savedCfg ?? {}),
          temperature: 0,
          aevToggles: {
            ...DEFAULT_CONFIG.aevToggles,
            ...(savedCfg?.aevToggles ?? {}),
          },
          // If no server API key is attached and no prior config was saved, enable Demo (Offline) Mode out-of-the-box
          offlineMode:
            savedCfg !== null
              ? savedCfg.offlineMode
              : !keyStatus.configured,
        };

        setConfig(mergedCfg);
        setLlmConcurrencyLimit(mergedCfg.concurrencyLimit);

        if (savedDs && savedDs.scenarios?.length > 0) {
          setDataset(savedDs);
          setSelectedScenarioId(savedDs.scenarios[0].scenario_id);
        } else {
          await idbCache.setAppState(IDB_KEY_DATASET, dataset);
        }

        if (Array.isArray(savedExps)) {
          setExperimentSessions(savedExps);
        }
        if (savedWorkspaceRuns && typeof savedWorkspaceRuns === 'object') {
          setSavedRuns(savedWorkspaceRuns);
        }
      } finally {
        if (!cancelled) setBooting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const store = useMemo(() => new InMemoryRelationalStore(dataset), [dataset, datasetVersion]);
  const graph = useMemo(() => new TransactionGraphEngine(store), [store]);
  const rag = useMemo(
    () => new HybridRagEngine(dataset.documents, config.embeddingModel),
    [dataset.documents, config.embeddingModel, datasetVersion]
  );

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const updateConfig = useCallback((patch: Partial<AppConfig>) => {
    setConfig((prev) => {
      const next: AppConfig = {
        ...prev,
        ...patch,
        temperature: 0,
        aevToggles: {
          ...prev.aevToggles,
          ...(patch.aevToggles ?? {}),
        },
      };
      setLlmConcurrencyLimit(next.concurrencyLimit);
      void idbCache.setAppState(IDB_KEY_CONFIG, next);
      return next;
    });
  }, []);

  const regenerateDataset = useCallback(
    async (overrides?: Partial<AppConfig>) => {
      const eff = { ...config, ...(overrides ?? {}) };
      const fresh = generateSyntheticDataset({
        seed: eff.seed,
        customerCount: eff.customerCount,
        accountCount: eff.accountCount,
        targetTxnCount: eff.targetTxnCount,
        scenarioCount: eff.scenarioCount,
      });
      setDataset(fresh);
      setDatasetVersion((v) => v + 1);
      setSavedRuns({});
      if (fresh.scenarios[0]) {
        setSelectedScenarioId(fresh.scenarios[0].scenario_id);
      }
      await idbCache.setAppState(IDB_KEY_DATASET, fresh);
      await idbCache.setAppState(IDB_KEY_SAVED_RUNS, {});
    },
    [config]
  );

  const importCsvTransactions = useCallback(
    async (rows: Record<string, string>[], mapping: CsvColumnMapping) => {
      const updated = importMappedAmlSimTransactions(rows, mapping, dataset);
      setDataset(updated);
      setDatasetVersion((v) => v + 1);
      await idbCache.setAppState(IDB_KEY_DATASET, updated);
    },
    [dataset]
  );

  const addOrUpdateDocument = useCallback(
    async (doc: KnowledgeDocument) => {
      store.addKnowledgeDocument(doc);
      const updatedDs: GeneratedDataset = {
        ...dataset,
        documents: [...store.getDocuments()],
      };
      setDataset(updatedDs);
      setDatasetVersion((v) => v + 1);
      await idbCache.setAppState(IDB_KEY_DATASET, updatedDs);
    },
    [dataset, store]
  );

  const deleteDocument = useCallback(
    async (docId: string) => {
      store.removeKnowledgeDocument(docId);
      const updatedDs: GeneratedDataset = {
        ...dataset,
        documents: [...store.getDocuments()],
      };
      setDataset(updatedDs);
      setDatasetVersion((v) => v + 1);
      await idbCache.setAppState(IDB_KEY_DATASET, updatedDs);
    },
    [dataset, store]
  );

  const activeRunKey = `${selectedScenarioId}::${selectedSystemVariant}`;
  const activeRun = savedRuns[activeRunKey] ?? null;

  const launchInvestigation = useCallback(
    async (scenarioId: string, variant: SystemVariant) => {
      const scenario = store.getScenario(scenarioId);
      if (!scenario) return;

      setSelectedScenarioId(scenarioId);
      setSelectedSystemVariant(variant);
      setActivePage('workspace');
      setIsInvestigating(true);
      setInvestigationError(null);
      setLiveAuditStream([]);
      setLiveState('INIT');

      store.updateAlertStatus(scenario.alert.alert_id, 'investigating');
      setDatasetVersion((v) => v + 1);

      try {
        const result = await executeInvestigationStateMachine({
          scenario,
          systemVariant: variant,
          store,
          graph,
          rag,
          config,
          onProgress: (st, entry) => {
            setLiveState(st);
            if (entry) {
              setLiveAuditStream((prev) => [...prev, entry]);
            }
          },
        });

        const nextStatus = result.report.escalate_for_human_review
          ? 'needs-review'
          : 'done';
        store.updateAlertStatus(scenario.alert.alert_id, nextStatus);
        setDatasetVersion((v) => v + 1);

        const key = `${scenarioId}::${variant}`;
        setSavedRuns((prev) => {
          const next = { ...prev, [key]: result };
          void idbCache.setAppState(IDB_KEY_SAVED_RUNS, next);
          return next;
        });
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : 'Failed to execute investigation state machine.';
        setInvestigationError(message);
        store.updateAlertStatus(scenario.alert.alert_id, 'new');
        setDatasetVersion((v) => v + 1);
      } finally {
        setIsInvestigating(false);
      }
    },
    [config, graph, rag, store]
  );

  const addExperimentSession = useCallback(
    async (session: ExperimentSessionRecord) => {
      setExperimentSessions((prev) => {
        const next = [session, ...prev];
        void idbCache.setAppState(IDB_KEY_EXPERIMENTS, next);
        return next;
      });
    },
    []
  );

  const clearExperimentSessions = useCallback(async () => {
    setExperimentSessions([]);
    await idbCache.setAppState(IDB_KEY_EXPERIMENTS, []);
  }, []);

  const value: AppContextValue = {
    booting,
    theme,
    toggleTheme,
    activePage,
    setActivePage,
    config,
    updateConfig,
    serverApiKeyConfigured,
    store,
    graph,
    rag,
    datasetVersion,
    regenerateDataset,
    importCsvTransactions,
    addOrUpdateDocument,
    deleteDocument,
    selectedScenarioId,
    setSelectedScenarioId,
    selectedSystemVariant,
    setSelectedSystemVariant,
    savedRuns,
    activeRun,
    isInvestigating,
    liveState,
    liveAuditStream,
    investigationError,
    launchInvestigation,
    experimentSessions,
    addExperimentSession,
    clearExperimentSessions,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
