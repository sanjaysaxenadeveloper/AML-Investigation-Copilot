import React, { useState } from 'react';
import {
  OFFLINE_SIMULATION_BANNER,
  SCOPE_DISCLAIMER,
  SYNTHETIC_DATA_DISCLAIMER,
} from './config/config';
import { AppProvider, NavPageId, useApp } from './ui/context/AppContext';
import { AboutMethodologyPage } from './ui/pages/AboutMethodologyPage';
import { AlertQueuePage } from './ui/pages/AlertQueuePage';
import { DataKnowledgePage } from './ui/pages/DataKnowledgePage';
import { DiagnosticsPage } from './ui/pages/DiagnosticsPage';
import { ExperimentsPage } from './ui/pages/ExperimentsPage';
import { InvestigationWorkspacePage } from './ui/pages/InvestigationWorkspacePage';
import { ResultsAblationsPage } from './ui/pages/ResultsAblationsPage';
import { RetrievalLabPage } from './ui/pages/RetrievalLabPage';
import { SettingsPage } from './ui/pages/SettingsPage';
import {
  BarChart3,
  BookOpen,
  Database,
  FileSearch,
  FlaskConical,
  Info,
  ListFilter,
  Menu,
  Moon,
  Settings,
  Sun,
  X,
} from 'lucide-react';

const NAV_ITEMS: Array<{
  id: NavPageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'alerts', label: 'Alert Queue', icon: ListFilter },
  { id: 'workspace', label: 'Investigation Workspace', icon: FileSearch },
  { id: 'retrieval_lab', label: 'Retrieval Lab', icon: BookOpen },
  { id: 'experiments', label: 'Experiments', icon: FlaskConical },
  { id: 'results', label: 'Results & Ablations', icon: BarChart3 },
  { id: 'data_knowledge', label: 'Data & Knowledge', icon: Database },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'about', label: 'About / Methodology', icon: Info },
];

const CopilotShell: React.FC = () => {
  const {
    booting,
    theme,
    toggleTheme,
    activePage,
    setActivePage,
    config,
    updateConfig,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 text-sm">
        Initializing seeded AMLSim store, 2-hop graph index, and hybrid knowledge corpus...
      </div>
    );
  }

  const activeNavLabel =
    activePage === 'diagnostics'
      ? 'Diagnostics Self-Checks'
      : NAV_ITEMS.find((n) => n.id === activePage)?.label ?? 'Alert Queue';

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Left Sidebar (260px Workspace Canvas) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActivePage('alerts')}
            className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 font-display text-left cursor-pointer"
          >
            AML Investigation Copilot
          </button>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Multi-Agent RAG + Graph + AEV
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePage(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Persistent Scope Guardrail Notice in Sidebar Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
          <p className="font-medium text-slate-700 dark:text-slate-300">
            {SCOPE_DISCLAIMER}
          </p>
          <p>{SYNTHETIC_DATA_DISCLAIMER}</p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white dark:bg-slate-900 h-full flex flex-col border-r border-slate-200 dark:border-slate-800 z-10">
            <div className="px-4 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-sm font-bold font-display">
                AML Investigation Copilot
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActivePage(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-md ${
                      isActive
                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Workspace Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean SaaS Top Bar Contract: Breadcrumb Left — Primary Mode & Theme Controls Right */}
        <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 rounded-md"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
              <span>Research Prototype</span>
              <span className="mx-2">/</span>
              <span className="font-medium text-slate-900 dark:text-slate-100">
                {activeNavLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => updateConfig({ offlineMode: !config.offlineMode })}
              className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                config.offlineMode
                  ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-800'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700'
              }`}
              title="Toggle between Live Gemini API Mode and deterministic Demo (Offline) Simulation Mode"
            >
              {config.offlineMode ? 'Demo (Offline) Mode' : `Live: ${config.generationModel}`}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-md transition-colors cursor-pointer"
              aria-label="Toggle dark/light theme"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>

        {/* Persistent Scope & Simulation Guardrail Strip */}
        <div className="bg-slate-100/80 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
          <span>{SCOPE_DISCLAIMER}</span>
          {config.offlineMode && (
            <span className="font-mono text-amber-700 dark:text-amber-300 font-medium">
              [{OFFLINE_SIMULATION_BANNER}]
            </span>
          )}
        </div>

        {/* Active Page Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activePage === 'alerts' && <AlertQueuePage />}
          {activePage === 'workspace' && <InvestigationWorkspacePage />}
          {activePage === 'retrieval_lab' && <RetrievalLabPage />}
          {activePage === 'experiments' && <ExperimentsPage />}
          {activePage === 'results' && <ResultsAblationsPage />}
          {activePage === 'data_knowledge' && <DataKnowledgePage />}
          {activePage === 'settings' && <SettingsPage />}
          {activePage === 'about' && <AboutMethodologyPage />}
          {activePage === 'diagnostics' && <DiagnosticsPage />}
        </main>
      </div>
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <CopilotShell />
    </AppProvider>
  );
}
