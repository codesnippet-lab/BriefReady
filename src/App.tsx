import { useCallback, useEffect, useState } from 'react';
import { Menu, Moon, Plus, Search, Sun } from 'lucide-react';
import type { ActivityItem, BriefRecord, HealthResponse } from './types/brief';
import {
  analyzeBrief,
  deleteBrief,
  downloadBriefPdf,
  fetchBriefs,
  fetchHealth,
  submitFollowUpReply,
  updateBrief,
} from './lib/api';
import { LandingView } from './components/LandingView';
import { Sidebar, type NavSection } from './components/Sidebar';
import { HomeView } from './components/HomeView';
import { DashboardView } from './components/DashboardView';
import { NewBriefView } from './components/NewBriefView';
import { BriefAnalysisView, type AnalysisTab } from './components/BriefAnalysisView';
import { JudgeTourBar } from './components/JudgeTourBar';
import { SavedBriefsView } from './components/SavedBriefsView';
import { TemplatesView } from './components/TemplatesView';
import { ActivityView } from './components/ActivityView';
import { SettingsAboutView } from './components/SettingsAboutView';
import { CommandPalette } from './components/CommandPalette';

const SECTION_LABELS: Record<NavSection, string> = {
  home: 'Home',
  dashboard: 'Overview',
  'new-brief': 'New Analysis',
  analysis: 'Brief Analysis',
  saved: 'All Briefs',
  templates: 'Templates',
  activity: 'Activity',
  settings: 'Settings',
};

const ACTIVE_BRIEF_STORAGE_KEY = 'briefready_active_brief_id';
const THEME_STORAGE_KEY = 'briefready_theme_v3';

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const stored = localStorage.getItem(THEME_STORAGE_KEY);
      return stored === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [mode, setMode] = useState<'landing' | 'workspace'>('landing');
  const [section, setSection] = useState<NavSection>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [briefs, setBriefs] = useState<BriefRecord[]>([]);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeBrief, setActiveBrief] = useState<BriefRecord | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [pendingDraft, setPendingDraft] = useState<{
    title: string;
    clientName: string;
    message: string;
  } | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  const [toast, setToast] = useState<{ text: string; tone: 'info' | 'error' } | null>(null);
  const [tourStep, setTourStep] = useState<number | null>(null);
  const [requestedTab, setRequestedTab] = useState<{ tab: AnalysisTab; key: number } | null>(null);

  const TOUR_TAB_ORDER: AnalysisTab[] = ['evidence', 'map3d', 'risk', 'followup'];

  const goToTourStep = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(TOUR_TAB_ORDER.length - 1, nextIdx));
    setTourStep(clamped);
    setRequestedTab({ tab: TOUR_TAB_ORDER[clamped], key: Date.now() });
    setSection('analysis');
    setMode('workspace');
  };

  const handleStartJudgeTour = () => {
    const target = activeBrief ?? briefs[0] ?? null;
    if (!target) {
      setPendingDraft({
        title: 'Bakery Website Redesign',
        clientName: 'Artisan Crumb Bakery',
        message:
          'Hi, I need a website for my bakery with a menu and contact page. It should look modern. I need it before the festival. We will provide the photos later.',
      });
      setSection('new-brief');
      setMode('workspace');
      notify('Click Analyze Message to generate a brief and explore every tab!');
      return;
    }
    setActiveBrief(target);
    setIsDirty(false);
    goToTourStep(0);
  };

  const notify = useCallback((text: string, tone: 'info' | 'error' = 'info') => {
    setToast({ text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage failures
    }
  }, [theme]);

  useEffect(() => {
    if (mode !== 'workspace') return;
    const handleGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, [mode]);

  const refreshData = useCallback(async () => {
    try {
      const [healthRes, listRes] = await Promise.all([fetchHealth(), fetchBriefs()]);
      setHealth(healthRes);
      setBriefs(listRes.briefs);
      setActivity(listRes.activity);
      setLoadError(null);

      let storedId: string | null = null;
      try {
        storedId = localStorage.getItem(ACTIVE_BRIEF_STORAGE_KEY);
      } catch {
        storedId = null;
      }
      if (storedId) {
        const match = listRes.briefs.find((b) => b.id === storedId);
        if (match) {
          setActiveBrief((prev) => prev ?? match);
        }
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to connect to the backend API.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  const openBrief = (brief: BriefRecord) => {
    setActiveBrief(brief);
    setIsDirty(false);
    setSection('analysis');
    setMode('workspace');
    try {
      localStorage.setItem(ACTIVE_BRIEF_STORAGE_KEY, brief.id);
    } catch {
      // Ignore storage errors
    }
  };

  const handleAnalyze = async (payload: { message: string; title: string; clientName: string }) => {
    setAnalyzing(true);
    setAnalyzeError(null);
    try {
      const created = await analyzeBrief(payload);
      setActiveBrief(created);
      setIsDirty(false);
      setSection('analysis');
      setMode('workspace');
      try {
        localStorage.setItem(ACTIVE_BRIEF_STORAGE_KEY, created.id);
      } catch {
        // Ignore storage errors
      }
      await refreshData();
      notify(
        created.analysisSource === 'gemini_ai'
          ? 'Brief analyzed with Gemini AI and saved to SQLite.'
          : 'Brief analyzed with deterministic fallback and saved to SQLite.'
      );
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : 'Failed to analyze client request.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveActive = async () => {
    if (!activeBrief) return;
    setSaving(true);
    try {
      const updated = await updateBrief(activeBrief.id, {
        title: activeBrief.title,
        clientName: activeBrief.clientName,
        requirements: activeBrief.requirements,
        questions: activeBrief.questions,
        checklist: activeBrief.checklist,
        briefSections: activeBrief.briefSections,
      });
      setActiveBrief(updated);
      setIsDirty(false);
      await refreshData();

      if (updated.stats.downgradedCount > 0) {
        notify(
          `Saved. ${updated.stats.downgradedCount} unverified item(s) kept as Unclear to enforce quote verification.`
        );
      } else {
        notify('Changes saved to SQLite.');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save changes.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRenameBrief = async (id: string, newTitle: string) => {
    try {
      const updated = await updateBrief(id, { title: newTitle });
      if (activeBrief?.id === id) {
        setActiveBrief(updated);
      }
      await refreshData();
      notify('Project renamed.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to rename brief.', 'error');
    }
  };

  const handleDeleteBrief = async (id: string) => {
    try {
      await deleteBrief(id);
      if (activeBrief?.id === id) {
        setActiveBrief(null);
        setIsDirty(false);
        setSection('saved');
        try {
          localStorage.removeItem(ACTIVE_BRIEF_STORAGE_KEY);
        } catch {
          // Ignore
        }
      }
      await refreshData();
      notify('Brief deleted from SQLite.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete brief.', 'error');
    }
  };

  const handleExportPdf = async (brief: BriefRecord) => {
    setExportingPdf(true);
    try {
      await downloadBriefPdf(brief);
      notify('PDF brief downloaded.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to export PDF.', 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleSubmitFollowUp = async (message: string) => {
    if (!activeBrief) return null;
    try {
      const result = await submitFollowUpReply(activeBrief.id, {
        message,
        sender: activeBrief.clientName,
      });
      setActiveBrief(result.brief);
      setIsDirty(false);
      await refreshData();
      const conflicts = result.contradictions.length;
      notify(
        conflicts > 0
          ? `Follow-up analyzed — ${conflicts} contradiction(s) flagged!`
          : 'Follow-up reply merged and re-verified.'
      );
      return { diff: result.diff, contradictions: result.contradictions };
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to analyze follow-up.', 'error');
      return null;
    }
  };

  const handleUseTemplate = (draft: { title: string; clientName: string; message: string }) => {
    setPendingDraft(draft);
    setSection('new-brief');
    setMode('workspace');
  };

  const handleDraftConsumed = useCallback(() => {
    setPendingDraft(null);
  }, []);

  if (mode === 'landing') {
    return (
      <LandingView
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onLaunchWorkspace={() => {
          setSection('dashboard');
          setMode('workspace');
        }}
        onCreateFirstBrief={() => {
          setSection('new-brief');
          setMode('workspace');
        }}
        onTryMessageInWorkspace={handleUseTemplate}
      />
    );
  }

  return (
    <div className="min-h-screen flex bg-[#F9FAFB] text-[#111827] dark:bg-[#0B0F19] dark:text-[#E5E7EB]">
      <Sidebar
        activeSection={section}
        onNavigate={setSection}
        onReturnToLanding={() => setMode('landing')}
        savedCount={briefs.length}
        hasActiveBrief={Boolean(activeBrief)}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Workspace Top Bar */}
        <header className="h-16 sticky top-0 z-30 flex items-center justify-between gap-4 px-4 sm:px-8 bg-white/95 dark:bg-[#0B0F19]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              {section !== 'home' && (
                <>
                  <button
                    type="button"
                    onClick={() => setSection('home')}
                    className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors hidden sm:inline"
                  >
                    Home
                  </button>
                  <span className="text-slate-400 dark:text-slate-600 hidden sm:inline" aria-hidden="true">/</span>
                </>
              )}
              <span className="font-semibold text-slate-900 dark:text-slate-50 truncate">
                {section === 'analysis' && activeBrief
                  ? activeBrief.title
                  : SECTION_LABELS[section]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Open command palette"
              className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-colors whitespace-nowrap"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Quick jump</span>
              <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {section !== 'new-brief' && (
              <button
                type="button"
                onClick={() => setSection('new-brief')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                New Brief
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-8 py-6 sm:py-8">
          {loadError && (
            <div
              role="alert"
              className="mb-6 p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/50 text-sm text-rose-700 dark:text-rose-300 flex items-center justify-between gap-4"
            >
              <span>{loadError}</span>
              <button
                type="button"
                onClick={refreshData}
                className="text-xs font-semibold underline shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {section === 'home' && (
            <HomeView
              briefs={briefs}
              onStartNew={() => setSection('new-brief')}
              onOpenBrief={openBrief}
              onViewOverview={() => setSection('dashboard')}
              onViewAllBriefs={() => setSection('saved')}
              onViewTemplates={() => setSection('templates')}
              onOpenShowcase={() => setMode('landing')}
              onStartJudgeTour={handleStartJudgeTour}
            />
          )}

          {section === 'dashboard' && (
            <DashboardView
              briefs={briefs}
              activity={activity}
              loading={loading}
              onCreateNew={() => setSection('new-brief')}
              onOpenBrief={openBrief}
              onViewAllSaved={() => setSection('saved')}
              onViewActivity={() => setSection('activity')}
              onNotify={(msg) => notify(msg)}
            />
          )}

          {section === 'new-brief' && (
            <NewBriefView
              health={health}
              analyzing={analyzing}
              error={analyzeError}
              initialDraft={pendingDraft}
              onDraftConsumed={handleDraftConsumed}
              onAnalyze={handleAnalyze}
            />
          )}

          {section === 'analysis' && activeBrief && (
            <BriefAnalysisView
              brief={activeBrief}
              theme={theme}
              isDirty={isDirty}
              saving={saving}
              exportingPdf={exportingPdf}
              onChangeBrief={(next) => {
                setActiveBrief(next);
                setIsDirty(true);
              }}
              onSave={handleSaveActive}
              onExportPdf={() => handleExportPdf(activeBrief)}
              onDelete={() => handleDeleteBrief(activeBrief.id)}
              onSubmitFollowUp={handleSubmitFollowUp}
              onNotify={(msg) => notify(msg)}
              requestedTab={requestedTab}
            />
          )}

          {section === 'analysis' && !activeBrief && (
            <div className="p-12 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-center">
              <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
                No brief selected
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Analyze a new client request or open a saved project from your library.
              </p>
              <button
                type="button"
                onClick={() => setSection('new-brief')}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700"
              >
                Create New Brief
              </button>
            </div>
          )}

          {section === 'saved' && (
            <SavedBriefsView
              briefs={briefs}
              loading={loading}
              onOpenBrief={openBrief}
              onRenameBrief={handleRenameBrief}
              onDeleteBrief={handleDeleteBrief}
              onExportPdf={handleExportPdf}
              onCreateNew={() => setSection('new-brief')}
            />
          )}

          {section === 'templates' && (
            <TemplatesView onUseTemplate={handleUseTemplate} />
          )}

          {section === 'activity' && (
            <ActivityView
              activity={activity}
              briefs={briefs}
              onOpenBrief={openBrief}
            />
          )}

          {section === 'settings' && (
            <SettingsAboutView
              theme={theme}
              onToggleTheme={setTheme}
              health={health}
            />
          )}
        </main>
      </div>

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        briefs={briefs}
        theme={theme}
        onNavigate={setSection}
        onOpenBrief={openBrief}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onReturnToLanding={() => setMode('landing')}
      />

      {tourStep !== null && section === 'analysis' && activeBrief && (
        <JudgeTourBar
          step={tourStep}
          onPrev={() => goToTourStep(tourStep - 1)}
          onNext={() => goToTourStep(tourStep + 1)}
          onClose={() => setTourStep(null)}
        />
      )}

      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg text-xs font-medium shadow-lg border transition-opacity ${
            toast.tone === 'error'
              ? 'bg-rose-600 text-white border-rose-700'
              : 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-slate-800 dark:border-slate-300'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
