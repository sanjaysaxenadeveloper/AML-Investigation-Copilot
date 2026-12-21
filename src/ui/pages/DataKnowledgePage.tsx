import React, { useMemo, useState } from 'react';
import { SYNTHETIC_DATA_DISCLAIMER } from '../../config/config';
import {
  CsvColumnMapping,
  exportTransactionsToCsv,
  parseCsvRows,
} from '../../data/generator';
import { KnowledgeDocument, KnowledgeSourceType } from '../../data/schema';
import { useApp } from '../context/AppContext';
import { Download, FileUp, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';

export const DataKnowledgePage: React.FC = () => {
  const {
    store,
    rag,
    config,
    updateConfig,
    regenerateDataset,
    importCsvTransactions,
    addOrUpdateDocument,
    deleteDocument,
    datasetVersion,
  } = useApp();

  const [seedInput, setSeedInput] = useState(config.seed);
  const [custInput, setCustInput] = useState(config.customerCount);
  const [acctInput, setAcctInput] = useState(config.accountCount);
  const [txnInput, setTxnInput] = useState(config.targetTxnCount);
  const [scenInput, setScenInput] = useState(config.scenarioCount);
  const [regenerating, setRegenerating] = useState(false);

  // CSV Column-Mapping State
  const [parsedCsv, setParsedCsv] = useState<{
    headers: string[];
    rows: Record<string, string>[];
  } | null>(null);
  const [csvMapping, setCsvMapping] = useState<CsvColumnMapping>({
    txn_id: '',
    from_acct: '',
    to_acct: '',
    amount: '',
    timestamp: '',
    channel: '',
    country: '',
    label: '',
  });
  const [csvNotice, setCsvNotice] = useState<string | null>(null);

  // Knowledge Base Manager State
  const [docSearch, setDocSearch] = useState('');
  const [selectedDocId, setSelectedDocId] = useState<string>('DOC-TYP-001');
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocType, setNewDocType] = useState<KnowledgeSourceType>('uploaded_guidance');
  const [newDocJurisdiction, setNewDocJurisdiction] = useState('Public Guidance');
  const [newDocBody, setNewDocBody] = useState('');

  const stats = useMemo(() => {
    const txns = store.getTransactions();
    const scenarios = store.getScenarios();
    const launderingTxns = txns.filter((t) => t.label === 'laundering').length;
    const suspiciousScenarios = scenarios.filter((s) => s.ground_truth.is_suspicious).length;
    const hardNegScenarios = scenarios.filter((s) => !s.ground_truth.is_suspicious).length;
    const contraScenarios = scenarios.filter((s) => s.ground_truth.contradiction).length;
    const devScenarios = scenarios.filter((s) => s.split === 'dev').length;
    const testScenarios = scenarios.filter((s) => s.split === 'test').length;

    return {
      customers: store.getCustomers().length,
      accounts: store.getAccounts().length,
      txns: txns.length,
      launderingTxns,
      scenarios: scenarios.length,
      suspiciousScenarios,
      hardNegScenarios,
      contraScenarios,
      devScenarios,
      testScenarios,
      docs: store.getDocuments().length,
      chunks: rag.getChunks().length,
    };
  }, [store, rag, datasetVersion]);

  const handleRegenerate = async () => {
    setRegenerating(true);
    try {
      const patch = {
        seed: Number(seedInput) || 20260420,
        customerCount: Math.max(80, Number(custInput) || 120),
        accountCount: Math.max(240, Number(acctInput) || 300),
        targetTxnCount: Math.max(2500, Number(txnInput) || 6000),
        scenarioCount: Math.max(30, Math.min(160, Number(scenInput) || 120)),
      };
      updateConfig(patch);
      await regenerateDataset(patch);
    } finally {
      setRegenerating(false);
    }
  };

  const handleExportDatasetCsv = () => {
    const csv = exportTransactionsToCsv(store.getTransactions());
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `amlsim_synthetic_seed_${config.seed}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseCsvRows(text);
    if (parsed.headers.length === 0) {
      setCsvNotice('Uploaded CSV file contained no headers.');
      return;
    }
    const guess = (candidates: string[]) =>
      parsed.headers.find((h) =>
        candidates.some((c) => h.toLowerCase().includes(c))
      ) ?? parsed.headers[0];

    setParsedCsv(parsed);
    setCsvMapping({
      txn_id: guess(['tran_id', 'txn_id', 'id']),
      from_acct: guess(['orig_acct', 'from_acct', 'sender', 'source']),
      to_acct: guess(['bene_acct', 'to_acct', 'receiver', 'target']),
      amount: guess(['base_amt', 'amount', 'amt']),
      timestamp: guess(['tran_timestamp', 'timestamp', 'step', 'date']),
      channel: parsed.headers.find((h) => h.toLowerCase().includes('type') || h.toLowerCase().includes('channel')) ?? '',
      country: parsed.headers.find((h) => h.toLowerCase().includes('country')) ?? '',
      label: parsed.headers.find((h) => h.toLowerCase().includes('sar') || h.toLowerCase().includes('label') || h.toLowerCase().includes('is_laundering')) ?? '',
    });
    setCsvNotice(null);
  };

  const handleConfirmCsvImport = async () => {
    if (!parsedCsv) return;
    await importCsvTransactions(parsedCsv.rows, csvMapping);
    setCsvNotice(`Imported ${parsedCsv.rows.length} AMLSim CSV transactions into store.`);
    setParsedCsv(null);
  };

  const handleDocFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setNewDocTitle(file.name.replace(/\.(txt|md|pdf)$/i, ''));
    setNewDocBody(text);
    setShowUploadForm(true);
  };

  const handleSaveNewDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDocTitle.trim() || !newDocBody.trim()) return;
    const docId = `DOC-UPL-${String(Date.now()).slice(-4)}`;
    const headings = Array.from(newDocBody.matchAll(/^##\s+(.+)$/gm)).map((m) =>
      m[1].trim()
    );
    const doc: KnowledgeDocument = {
      doc_id: docId,
      title: newDocTitle.trim(),
      source_type: newDocType,
      publication_date: new Date().toISOString().slice(0, 10),
      jurisdiction: newDocJurisdiction.trim() || 'Uploaded Corpus',
      section_headings: headings.length > 0 ? headings : ['Uploaded Section'],
      source_url: `synthetic://uploaded/${docId}`,
      body: newDocBody.includes('## ')
        ? newDocBody.trim()
        : `## Uploaded Guidance\n${newDocBody.trim()}`,
    };
    await addOrUpdateDocument(doc);
    setSelectedDocId(doc.doc_id);
    setNewDocTitle('');
    setNewDocBody('');
    setShowUploadForm(false);
  };

  const filteredDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return store.getDocuments().filter((d) => {
      if (!q) return true;
      return (
        d.doc_id.toLowerCase().includes(q) ||
        d.title.toLowerCase().includes(q) ||
        d.source_type.toLowerCase().includes(q) ||
        d.body.toLowerCase().includes(q)
      );
    });
  }, [store, docSearch, datasetVersion]);

  const activeDoc =
    store.getDocument(selectedDocId) ?? filteredDocs[0] ?? store.getDocuments()[0];

  return (
    <div className="space-y-6">
      <div className="border-b border-stone-200 dark:border-stone-800 pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-100">
          Synthetic Dataset & AML Knowledge Corpus
        </h1>
        <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
          {SYNTHETIC_DATA_DISCLAIMER}
        </p>
      </div>

      {/* Dataset Overview Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg p-4">
          <div className="text-xs text-stone-500">Entities</div>
          <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-stone-900 dark:text-stone-100">
            {stats.accounts} Accts · {stats.customers} Cust
          </div>
          <div className="text-xs text-stone-500 mt-0.5">PRNG Seed: {config.seed}</div>
        </div>
        <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg p-4">
          <div className="text-xs text-stone-500">90-Day Ledger Volume</div>
          <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-stone-900 dark:text-stone-100">
            {stats.txns.toLocaleString()} Txns
          </div>
          <div className="text-xs text-stone-500 mt-0.5 font-mono tabular-nums">
            {stats.launderingTxns} laundering · {stats.txns - stats.launderingTxns} licit
          </div>
        </div>
        <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg p-4">
          <div className="text-xs text-stone-500">Benchmark Scenarios</div>
          <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-stone-900 dark:text-stone-100">
            {stats.scenarios} Total (Dev {stats.devScenarios} / Test {stats.testScenarios})
          </div>
          <div className="text-xs text-stone-500 mt-0.5">
            {stats.suspiciousScenarios} susp · {stats.hardNegScenarios} hard-neg · {stats.contraScenarios} contra
          </div>
        </div>
        <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg p-4">
          <div className="text-xs text-stone-500">Knowledge Corpus</div>
          <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-stone-900 dark:text-stone-100">
            {stats.docs} Docs · {stats.chunks} Chunks
          </div>
          <div className="text-xs text-stone-500 mt-0.5">
            Frozen Test Set: Read-Only Network Split
          </div>
        </div>
      </div>

      {/* Seeded Generator & CSV Import/Export */}
      <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
              Seeded AMLSim-Style Generator & CSV Interoperability
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Deterministic Mulberry32 generator with connected-component Dev/Test network isolation.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportDatasetCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 rounded-md transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export Dataset CSV
            </button>

            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 rounded-md transition-colors cursor-pointer">
              <FileUp className="w-3.5 h-3.5" />
              Import AMLSim CSV
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => void handleCsvFileSelect(e)}
                className="hidden"
              />
            </label>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 items-end pt-1">
          <div>
            <label className="block text-xs text-stone-500 mb-1">PRNG Seed</label>
            <input
              type="number"
              value={seedInput}
              onChange={(e) => setSeedInput(Number(e.target.value))}
              className="w-full px-2.5 py-1.5 text-xs font-mono bg-stone-50 dark:bg-mc-obsidian border border-stone-300 dark:border-stone-700 rounded-md focus:outline-none focus:ring-2 focus:ring-mc-orange"
            />
          </div>
          <div>
            <label className="block text-xs text-stone-500 mb-1">Customers</label>
            <input
              type="number"
              value={custInput}
              onChange={(e) => setCustInput(Number(e.target.value))}
              className="w-full px-2.5 py-1.5 text-xs font-mono bg-stone-50 dark:bg-mc-obsidian border border-stone-300 dark:border-stone-700 rounded-md focus:outline-none focus:ring-2 focus:ring-mc-orange"
            />
          </div>
          <div>
            <label className="block text-xs text-stone-500 mb-1">Accounts</label>
            <input
              type="number"
              value={acctInput}
              onChange={(e) => setAcctInput(Number(e.target.value))}
              className="w-full px-2.5 py-1.5 text-xs font-mono bg-stone-50 dark:bg-mc-obsidian border border-stone-300 dark:border-stone-700 rounded-md focus:outline-none focus:ring-2 focus:ring-mc-orange"
            />
          </div>
          <div>
            <label className="block text-xs text-stone-500 mb-1">Transactions</label>
            <input
              type="number"
              value={txnInput}
              onChange={(e) => setTxnInput(Number(e.target.value))}
              className="w-full px-2.5 py-1.5 text-xs font-mono bg-stone-50 dark:bg-mc-obsidian border border-stone-300 dark:border-stone-700 rounded-md focus:outline-none focus:ring-2 focus:ring-mc-orange"
            />
          </div>
          <div>
            <label className="block text-xs text-stone-500 mb-1">Scenarios</label>
            <input
              type="number"
              value={scenInput}
              onChange={(e) => setScenInput(Number(e.target.value))}
              className="w-full px-2.5 py-1.5 text-xs font-mono bg-stone-50 dark:bg-mc-obsidian border border-stone-300 dark:border-stone-700 rounded-md focus:outline-none focus:ring-2 focus:ring-mc-orange"
            />
          </div>
          <button
            type="button"
            disabled={regenerating}
            onClick={() => void handleRegenerate()}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-mc-red hover:bg-mc-red-hover text-white rounded-md transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${regenerating ? 'animate-spin' : ''}`} />
            Regenerate
          </button>
        </div>

        {csvNotice && (
          <div className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
            {csvNotice}
          </div>
        )}

        {/* Interactive Column-Mapping Dialog for Imported AMLSim CSV */}
        {parsedCsv && (
          <div className="p-4 bg-stone-50 dark:bg-mc-obsidian border border-mc-orange/60 dark:border-mc-orange/70 rounded-md space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                Map AMLSim CSV Columns ({parsedCsv.rows.length} rows detected)
              </h3>
              <button
                type="button"
                onClick={() => setParsedCsv(null)}
                className="text-xs text-stone-500 hover:text-stone-800 dark:hover:text-stone-200 cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              {(
                [
                  ['txn_id', 'Transaction ID *'],
                  ['from_acct', 'Origin Account *'],
                  ['to_acct', 'Beneficiary Account *'],
                  ['amount', 'Amount *'],
                  ['timestamp', 'Timestamp / Step *'],
                  ['channel', 'Channel (Optional)'],
                  ['country', 'Country (Optional)'],
                  ['label', 'SAR / Laundering Label'],
                ] as Array<[keyof CsvColumnMapping, string]>
              ).map(([field, label]) => (
                <div key={field}>
                  <label className="block text-stone-500 mb-1">{label}</label>
                  <select
                    value={csvMapping[field] ?? ''}
                    onChange={(e) =>
                      setCsvMapping((prev) => ({ ...prev, [field]: e.target.value }))
                    }
                    className="w-full px-2 py-1.5 bg-white dark:bg-mc-charcoal border border-stone-300 dark:border-stone-700 rounded focus:outline-none focus:ring-2 focus:ring-mc-orange"
                  >
                    <option value="">— Unmapped —</option>
                    {parsedCsv.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void handleConfirmCsvImport()}
                className="px-4 py-1.5 text-xs font-semibold bg-mc-red hover:bg-mc-red-hover text-white rounded-md cursor-pointer"
              >
                Confirm & Import Rows
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Knowledge Base Document Manager */}
      <div className="bg-white dark:bg-mc-charcoal border border-stone-200 dark:border-stone-800 rounded-lg p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
              AML Knowledge Base Manager ({stats.docs} Documents)
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Original synthetic typology guides, checklists, procedures, escalation rules, and 25 case reports. Upload public guidance (.txt/.md/PDF-as-text) anytime.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 rounded-md cursor-pointer">
              <FileUp className="w-3.5 h-3.5" />
              Load .txt / .md File
              <input
                type="file"
                accept=".txt,.md,text/plain,text/markdown"
                onChange={(e) => void handleDocFileUpload(e)}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={() => setShowUploadForm((s) => !s)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-mc-red hover:bg-mc-red-hover text-white rounded-md cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Guidance Doc
            </button>
          </div>
        </div>

        {showUploadForm && (
          <form
            onSubmit={(e) => void handleSaveNewDoc(e)}
            className="p-4 bg-stone-50 dark:bg-mc-obsidian border border-stone-200 dark:border-stone-800 rounded-md space-y-3 text-xs"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={newDocTitle}
                onChange={(e) => setNewDocTitle(e.target.value)}
                placeholder="Document Title (e.g., FATF Trade-Based Guidance)"
                className="px-3 py-2 bg-white dark:bg-mc-charcoal border border-stone-300 dark:border-stone-700 rounded focus:outline-none focus:ring-2 focus:ring-mc-orange"
              />
              <select
                value={newDocType}
                onChange={(e) => setNewDocType(e.target.value as KnowledgeSourceType)}
                className="px-3 py-2 bg-white dark:bg-mc-charcoal border border-stone-300 dark:border-stone-700 rounded focus:outline-none focus:ring-2 focus:ring-mc-orange"
              >
                <option value="uploaded_guidance">uploaded_guidance</option>
                <option value="typology_guide">typology_guide</option>
                <option value="red_flag_checklist">red_flag_checklist</option>
                <option value="investigation_procedure">investigation_procedure</option>
                <option value="escalation_guidance">escalation_guidance</option>
              </select>
              <input
                type="text"
                value={newDocJurisdiction}
                onChange={(e) => setNewDocJurisdiction(e.target.value)}
                placeholder="Jurisdiction"
                className="px-3 py-2 bg-white dark:bg-mc-charcoal border border-stone-300 dark:border-stone-700 rounded focus:outline-none focus:ring-2 focus:ring-mc-orange"
              />
            </div>
            <textarea
              rows={5}
              required
              value={newDocBody}
              onChange={(e) => setNewDocBody(e.target.value)}
              placeholder="Paste Markdown or plain text (use '## Section Heading' for section-aware chunking)..."
              className="w-full p-3 font-mono bg-white dark:bg-mc-charcoal border border-stone-300 dark:border-stone-700 rounded focus:outline-none focus:ring-2 focus:ring-mc-orange"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowUploadForm(false)}
                className="px-3 py-1.5 text-stone-600 dark:text-stone-400 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 font-semibold bg-mc-red hover:bg-mc-red-hover text-white rounded cursor-pointer"
              >
                Index Document into Hybrid RAG
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={docSearch}
                onChange={(e) => setDocSearch(e.target.value)}
                placeholder="Filter knowledge corpus..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-stone-50 dark:bg-mc-obsidian border border-stone-200 dark:border-stone-800 rounded-md focus:outline-none focus:ring-2 focus:ring-mc-orange"
              />
            </div>
            <div className="max-h-96 overflow-y-auto divide-y divide-stone-200 dark:divide-stone-800 border border-stone-200 dark:border-stone-800 rounded-md">
              {filteredDocs.map((d) => (
                <button
                  key={d.doc_id}
                  type="button"
                  onClick={() => setSelectedDocId(d.doc_id)}
                  className={`w-full text-left px-3 py-2.5 text-xs transition-colors cursor-pointer ${
                    activeDoc?.doc_id === d.doc_id
                      ? 'bg-mc-orange/12 dark:bg-mc-orange/18 text-mc-red dark:text-mc-gold'
                      : 'hover:bg-stone-50 dark:hover:bg-stone-800/50 text-stone-700 dark:text-stone-300'
                  }`}
                >
                  <div className="font-mono font-semibold">{d.doc_id}</div>
                  <div className="truncate font-medium">{d.title}</div>
                  <div className="text-stone-400 text-[11px]">
                    {d.source_type} · {d.publication_date}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-2 border border-stone-200 dark:border-stone-800 rounded-md p-4 space-y-3">
            {activeDoc ? (
              <>
                <div className="flex items-start justify-between gap-3 border-b border-stone-200 dark:border-stone-800 pb-3">
                  <div>
                    <div className="text-xs font-mono text-stone-500">
                      {activeDoc.doc_id} · {activeDoc.source_type} · {activeDoc.jurisdiction} ·{' '}
                      {activeDoc.publication_date}
                    </div>
                    <h3 className="text-base font-semibold text-stone-900 dark:text-stone-100 mt-0.5">
                      {activeDoc.title}
                    </h3>
                    <div className="text-xs font-mono text-stone-400 mt-0.5">
                      {activeDoc.source_url}
                    </div>
                  </div>
                  {activeDoc.doc_id.startsWith('DOC-UPL-') && (
                    <button
                      type="button"
                      onClick={() => void deleteDocument(activeDoc.doc_id)}
                      className="p-1.5 text-mc-red hover:bg-red-50 dark:hover:bg-red-950/40 rounded cursor-pointer"
                      title="Delete uploaded document"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <pre className="text-xs font-sans text-stone-700 dark:text-stone-300 whitespace-pre-wrap leading-relaxed max-h-80 overflow-y-auto">
                  {activeDoc.body}
                </pre>
              </>
            ) : (
              <p className="text-xs text-stone-500">Select a document to inspect its contents.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
