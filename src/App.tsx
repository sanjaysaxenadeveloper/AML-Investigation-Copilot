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

const MastercardCirclesMark: React.FC<{ className?: string }> = ({
  className = 'w-8 h-5',
}) => (
  <svg
    viewBox="0 0 38 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`${className} shrink-0`}
    aria-hidden="true"
  >
    <circle cx="13" cy="12" r="10.5" fill="#EB001B" />
    <circle cx="25" cy="12" r="10.5" fill="#F79E1B" />
    <path
      d="M19 3.38A10.48 10.48 0 0 0 15.05 12c0 3.51 1.73 6.62 3.95 8.62A10.48 10.48 0 0 0 22.95 12c0-3.51-1.73-6.62-3.95-8.62Z"
      fill="#FF5F00"
    />
  </svg>
);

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
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-mc-canvas dark:bg-mc-obsidian text-stone-600 dark:text-stone-300 text-sm">
        <MastercardCirclesMark className="w-12 h-8" />
        <span>
          Initializing seeded AMLSim store, 2-hop graph index, and hybrid knowledge corpus...
        </span>
      </div>
    );
  }

  const activeNavLabel =
    activePage === 'diagnostics'
      ? 'Diagnostics Self-Checks'
      : NAV_ITEMS.find((n) => n.id === activePage)?.label ?? 'Alert Queue';

  return (
    <div className="min-h-screen flex flex-col bg-mc-canvas dark:bg-mc-obsidian text-stone-900 dark:text-stone-100">
      {/* Signature 2px Mastercard Tricolor Brand Rule */}
      <div
        className="h-0.5 w-full bg-gradient-to-r from-mc-red via-mc-orange to-mc-gold shrink-0 no-print"
        aria-hidden="true"
      />

      <div className="flex-1 flex min-h-0">
        {/* Desktop Left Sidebar (260px Workspace Canvas) */}
        <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white dark:bg-mc-charcoal border-r border-stone-200 dark:border-stone-800">
          <div className="px-5 py-4 border-b border-stone-200 dark:border-stone-800">
            <button
              type="button"
              onClick={() => setActivePage('alerts')}
              className="flex items-center gap-2.5 text-left cursor-pointer group"
            >
              <MastercardCirclesMark className="w-8 h-5" />
              <span className="text-sm font-bold tracking-tight text-stone-900 dark:text-stone-100 font-display group-hover:text-mc-red dark:group-hover:text-mc-gold transition-colors">
                AML Investigation Copilot
              </span>
            </button>
            <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-1 pl-[42px]">
              Multi-Agent RAG · Graph · AEV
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
                      ? 'bg-mc-orange/12 dark:bg-mc-orange/18 text-mc-red dark:text-mc-gold font-semibold'
                      : 'text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800/70 hover:text-stone-900 dark:hover:text-stone-200'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-mc-orange' : ''
                    }`}
                  />
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Persistent Scope Guardrail Notice in Sidebar Footer */}
          <div className="p-4 border-t border-stone-200 dark:border-stone-800 space-y-2 text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed">
            <p className="font-medium text-stone-700 dark:text-stone-300">
              {SCOPE_DISCLAIMER}
            </p>
            <p>{SYNTHETIC_DATA_DISCLAIMER}</p>
            <div className="pt-1 flex items-center justify-between text-[11px] text-stone-400 dark:text-stone-500">
              <span>FinCrime Intelligence Suite</span>
              <button
                type="button"
                onClick={() => setActivePage('diagnostics')}
                className="hover:text-mc-orange underline underline-offset-2 cursor-pointer"
              >
                Diagnostics
              </button>
            </div>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/60"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative w-64 max-w-[80vw] bg-white dark:bg-mc-charcoal h-full flex flex-col border-r border-stone-200 dark:border-stone-800 z-10">
              <div className="px-4 py-4 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <MastercardCirclesMark className="w-7 h-4" />
                  <span className="text-sm font-bold font-display text-stone-900 dark:text-stone-100">
                    AML Copilot
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1 text-stone-500 hover:text-stone-900 dark:hover:text-stone-200"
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
                          ? 'bg-mc-orange/12 dark:bg-mc-orange/18 text-mc-red dark:text-mc-gold font-semibold'
                          : 'text-stone-600 dark:text-stone-400'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? 'text-mc-orange' : ''
                        }`}
                      />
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
          <header className="bg-white dark:bg-mc-charcoal border-b border-stone-200 dark:border-stone-800 px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-1.5 text-stone-600 dark:text-stone-300 border border-stone-200 dark:border-stone-800 rounded-md"
                aria-label="Open navigation"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div className="text-xs text-stone-500 dark:text-stone-400 truncate">
                <span>Financial Crime &amp; Risk Intelligence</span>
                <span className="mx-2">/</span>
                <span className="font-medium text-stone-900 dark:text-stone-100">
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
                    ? 'bg-mc-gold/15 dark:bg-mc-gold/15 text-stone-900 dark:text-mc-gold border-mc-gold/50 dark:border-mc-gold/40'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200 border-stone-200 dark:border-stone-700 hover:border-mc-orange'
                }`}
                title="Toggle between Live Gemini API Mode and deterministic Demo (Offline) Simulation Mode"
              >
                {config.offlineMode ? 'Demo (Offline) Mode' : `Live: ${config.generationModel}`}
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                className="p-2 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 border border-stone-200 dark:border-stone-800 rounded-md transition-colors cursor-pointer"
                aria-label="Toggle dark/light theme"
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-mc-gold" />
                ) : (
                  <Moon className="w-4 h-4 text-stone-700" />
                )}
              </button>
            </div>
          </header>

          {/* Persistent Scope & Simulation Guardrail Strip */}
          <div className="bg-stone-100/90 dark:bg-stone-900/70 border-b border-stone-200 dark:border-stone-800 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600 dark:text-stone-400">
            <span>{SCOPE_DISCLAIMER}</span>
            {config.offlineMode && (
              <span className="font-mono text-mc-orange-deep dark:text-mc-gold font-medium">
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
