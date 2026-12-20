import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Cursor } from './components/hero/Cursor';
import { Hero } from './components/hero/Hero';
import type { HeroNavigationTarget } from './components/hero/HeroNav';
import { OfflineIndicator } from './components/OfflineIndicator';
import { Sidebar } from './components/Sidebar';
import { ToastContainer } from './components/ToastContainer';
import { TopBar } from './components/TopBar';
import { FarmStateProvider, useFarmState } from './hooks/useFarmState';
import { TruthProvider } from './lib/useTruth';

// Lazy-loaded workspace pillars (code split per view)
const ExecutiveCommandView = lazy(() =>
  import('./views/ExecutiveCommandView').then((m) => ({ default: m.ExecutiveCommandView }))
);
const BlockExplorerView = lazy(() =>
  import('./views/BlockExplorerView').then((m) => ({ default: m.BlockExplorerView }))
);
const MLYieldSoilView = lazy(() =>
  import('./views/MLYieldSoilView').then((m) => ({ default: m.MLYieldSoilView }))
);
const CashflowStressView = lazy(() =>
  import('./views/CashflowStressView').then((m) => ({ default: m.CashflowStressView }))
);
const DataCleaningView = lazy(() =>
  import('./views/DataCleaningView').then((m) => ({ default: m.DataCleaningView }))
);
const FieldModeView = lazy(() =>
  import('./components/FieldModeView').then((m) => ({ default: m.FieldModeView }))
);

// Lazy-loaded heavy modals & drawers
const ExecutiveBriefModal = lazy(() =>
  import('./components/ExecutiveBriefModal').then((m) => ({ default: m.ExecutiveBriefModal }))
);
const ArchitectureModal = lazy(() =>
  import('./components/ArchitectureModal').then((m) => ({ default: m.ArchitectureModal }))
);
const CopilotDrawer = lazy(() =>
  import('./components/CopilotDrawer').then((m) => ({ default: m.CopilotDrawer }))
);
const TeacherReviewDrawer = lazy(() =>
  import('./components/TeacherReviewDrawer').then((m) => ({ default: m.TeacherReviewDrawer }))
);
const QuickSearchModal = lazy(() =>
  import('./components/QuickSearchModal').then((m) => ({ default: m.QuickSearchModal }))
);
const InspectorDrawer = lazy(() =>
  import('./components/InspectorDrawer').then((m) => ({ default: m.InspectorDrawer }))
);
const BlockOverrideModal = lazy(() =>
  import('./components/BlockOverrideModal').then((m) => ({ default: m.BlockOverrideModal }))
);
const DailyDataInputModal = lazy(() =>
  import('./components/DailyDataInputModal').then((m) => ({ default: m.DailyDataInputModal }))
);
const DatabaseSettingsModal = lazy(() =>
  import('./components/DatabaseSettingsModal').then((m) => ({ default: m.DatabaseSettingsModal }))
);

const ViewSkeleton: React.FC = () => (
  <div
    role="status"
    aria-label="Loading workspace"
    className="flex min-h-[260px] flex-col gap-3 rounded-xl border border-slate-200 bg-white/60 p-6 dark:border-slate-800 dark:bg-slate-900/50"
  >
    <div className="h-5 w-48 animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" />
    <div className="h-3 w-72 animate-pulse rounded-md bg-slate-100 dark:bg-slate-800/70" />
    <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-24 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/60" />
      ))}
    </div>
  </div>
);

type AppViewMode = 'hero' | 'platform' | 'field';

const WorkspaceShell: React.FC = () => {
  const { t } = useTranslation();
  const {
    activeWorkspace,
    activeSubTab,
    executiveBriefOpen,
    setExecutiveBriefOpen,
    setTeacherGuideOpen,
    searchOpen,
    architectureModalOpen,
    copilotOpen,
    teacherGuideOpen,
    selectedBlockDrawerId,
    selectedZoneNum,
    editingBlockId,
    dailyInputModalOpen,
    dbModalOpen,
    navigateTo,
  } = useFarmState();

  const [viewMode, setViewMode] = useState<AppViewMode>('hero');
  const [heroReplayKey, setHeroReplayKey] = useState(0);
  const mainScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const locked = viewMode === 'platform';
    document.documentElement.classList.toggle('platform-locked', locked);
    document.body.classList.toggle('platform-locked', locked);
    return () => {
      document.documentElement.classList.remove('platform-locked');
      document.body.classList.remove('platform-locked');
    };
  }, [viewMode]);

  useEffect(() => {
    if (viewMode === 'platform') {
      mainScrollRef.current?.scrollTo({ top: 0 });
    }
  }, [viewMode, activeWorkspace, activeSubTab]);

  const handleEnterPlatform = useCallback(
    (target?: HeroNavigationTarget) => {
      navigateTo(target?.workspace ?? 'executive', target?.subTab ?? null);
      setExecutiveBriefOpen(Boolean(target?.openBrief));
      setTeacherGuideOpen(Boolean(target?.openTeacherGuide));
      setViewMode('platform');
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    },
    [navigateTo, setExecutiveBriefOpen, setTeacherGuideOpen]
  );

  const handleReturnToHero = useCallback(() => {
    setViewMode('hero');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const handleReplayIntro = useCallback(() => {
    setHeroReplayKey((k) => k + 1);
    setViewMode('hero');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const handleToggleFieldMode = useCallback(() => {
    setViewMode((prev) => (prev === 'field' ? 'platform' : 'field'));
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  if (viewMode === 'hero') {
    return (
      <>
        <Hero
          onEnterPlatform={handleEnterPlatform}
          replayKey={heroReplayKey}
          onReplayIntro={() => setHeroReplayKey((k) => k + 1)}
        />
        <Cursor />
      </>
    );
  }

  if (viewMode === 'field') {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
        <ErrorBoundary>
          <Suspense fallback={<ViewSkeleton />}>
            <FieldModeView onExit={() => setViewMode('platform')} />
          </Suspense>
        </ErrorBoundary>
        <ToastContainer />
        <OfflineIndicator />
      </div>
    );
  }

  const renderActiveWorkspace = () => {
    switch (activeWorkspace) {
      case 'executive':
        return <ExecutiveCommandView />;
      case 'blocks':
        return <BlockExplorerView />;
      case 'ml':
        return <MLYieldSoilView />;
      case 'cashflow':
        return <CashflowStressView />;
      case 'data':
        return <DataCleaningView />;
    }
  };

  return (
    <>
      <a
        href="#main-content"
        className="sr-only fixed left-3 top-3 z-[100] rounded-lg bg-[#3085D2] px-4 py-2 text-xs font-semibold text-white shadow-lg focus:not-sr-only"
      >
        {t('app.skipToMain')}
      </a>
      <div
        className={`platform-shell animate-view-enter flex h-screen w-screen overflow-hidden bg-slate-50 text-slate-900 dark:bg-[#0B1120] dark:text-slate-100 ${
          executiveBriefOpen ? 'no-print' : ''
        }`}
      >
        <Sidebar
          onReturnToHero={handleReturnToHero}
          onReplayIntro={handleReplayIntro}
          onEnterFieldMode={handleToggleFieldMode}
        />

        <div className="relative flex h-screen min-w-0 flex-1 flex-col overflow-hidden">
          <TopBar
            onReturnToHero={handleReturnToHero}
            onReplayIntro={handleReplayIntro}
            onToggleFieldMode={handleToggleFieldMode}
          />

          <div
            aria-hidden="true"
            className="ambient-sky-wash pointer-events-none absolute inset-x-0 top-14 z-0 h-52"
          />

          <main
            id="main-content"
            tabIndex={-1}
            ref={mainScrollRef}
            style={{ scrollbarGutter: 'stable' }}
            className="relative z-10 flex-1 overflow-y-auto overflow-x-hidden scroll-smooth outline-none"
          >
            <div className="mx-auto w-full max-w-[1440px] p-5 sm:p-6 lg:p-7">
              <ErrorBoundary>
                <Suspense fallback={<ViewSkeleton />}>
                  <div key={activeWorkspace} className="animate-view-enter">
                    {renderActiveWorkspace()}
                  </div>
                </Suspense>
              </ErrorBoundary>
            </div>
          </main>
        </div>

        {/* Lazy-loaded Interactive Drawers & Modals (mounted when open) */}
        <Suspense fallback={null}>
          {searchOpen && <QuickSearchModal />}
          {architectureModalOpen && <ArchitectureModal />}
          {(selectedBlockDrawerId || selectedZoneNum !== null) && <InspectorDrawer />}
          {editingBlockId && <BlockOverrideModal />}
          {dailyInputModalOpen && <DailyDataInputModal />}
          {dbModalOpen && <DatabaseSettingsModal />}
          {copilotOpen && <CopilotDrawer />}
          {teacherGuideOpen && <TeacherReviewDrawer />}
        </Suspense>
        <ToastContainer />
      </div>

      <Suspense fallback={null}>
        {executiveBriefOpen && <ExecutiveBriefModal />}
      </Suspense>
      <OfflineIndicator />
    </>
  );
};

export function App() {
  return (
    <TruthProvider>
      <FarmStateProvider>
        <WorkspaceShell />
      </FarmStateProvider>
    </TruthProvider>
  );
}

export default App;
