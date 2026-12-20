import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArchitectureModal } from './components/ArchitectureModal';
import { BlockOverrideModal } from './components/BlockOverrideModal';
import { CopilotDrawer } from './components/CopilotDrawer';
import { DailyDataInputModal } from './components/DailyDataInputModal';
import { DatabaseSettingsModal } from './components/DatabaseSettingsModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExecutiveBriefModal } from './components/ExecutiveBriefModal';
import { Cursor } from './components/hero/Cursor';
import { Hero } from './components/hero/Hero';
import type { HeroNavigationTarget } from './components/hero/HeroNav';
import { InspectorDrawer } from './components/InspectorDrawer';
import { OfflineIndicator } from './components/OfflineIndicator';
import { QuickSearchModal } from './components/QuickSearchModal';
import { Sidebar } from './components/Sidebar';
import { TeacherReviewDrawer } from './components/TeacherReviewDrawer';
import { ToastContainer } from './components/ToastContainer';
import { TopBar } from './components/TopBar';
import { FarmStateProvider, useFarmState } from './hooks/useFarmState';
import { TruthProvider } from './lib/useTruth';
import { BlockExplorerView } from './views/BlockExplorerView';
import { CashflowStressView } from './views/CashflowStressView';
import { DataCleaningView } from './views/DataCleaningView';
import { ExecutiveCommandView } from './views/ExecutiveCommandView';
import { MLYieldSoilView } from './views/MLYieldSoilView';

type AppViewMode = 'hero' | 'platform';

const WorkspaceShell: React.FC = () => {
  const {
    activeWorkspace,
    activeSubTab,
    executiveBriefOpen,
    setExecutiveBriefOpen,
    setTeacherGuideOpen,
    navigateTo,
  } = useFarmState();

  const [viewMode, setViewMode] = useState<AppViewMode>('hero');
  const [heroReplayKey, setHeroReplayKey] = useState(0);
  const mainScrollRef = useRef<HTMLDivElement>(null);

  // Lock outer html/body scroll strictly while in platform mode (leaves Hero 100svh untouched)
  useEffect(() => {
    const locked = viewMode === 'platform';
    document.documentElement.classList.toggle('platform-locked', locked);
    document.body.classList.toggle('platform-locked', locked);
    return () => {
      document.documentElement.classList.remove('platform-locked');
      document.body.classList.remove('platform-locked');
    };
  }, [viewMode]);

  // Reset the single right-pane scroll container whenever workspace or sub-tab changes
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
      <div
        className={`platform-shell animate-view-enter flex h-screen w-screen overflow-hidden bg-slate-50 text-slate-900 dark:bg-[#0B1120] dark:text-slate-100 ${
          executiveBriefOpen ? 'no-print' : ''
        }`}
      >
        <Sidebar onReturnToHero={handleReturnToHero} onReplayIntro={handleReplayIntro} />

        <div className="relative flex h-screen min-w-0 flex-1 flex-col overflow-hidden">
          <TopBar onReturnToHero={handleReturnToHero} onReplayIntro={handleReplayIntro} />

          <div
            aria-hidden="true"
            className="ambient-sky-wash pointer-events-none absolute inset-x-0 top-14 z-0 h-52"
          />

          <main
            ref={mainScrollRef}
            style={{ scrollbarGutter: 'stable' }}
            className="relative z-10 flex-1 overflow-y-auto overflow-x-hidden scroll-smooth"
          >
            <div className="mx-auto w-full max-w-[1440px] p-5 sm:p-6 lg:p-7">
              <ErrorBoundary>
                <div key={activeWorkspace} className="animate-view-enter">
                  {renderActiveWorkspace()}
                </div>
              </ErrorBoundary>
            </div>
          </main>
        </div>

        {/* Global Interactive Drawers, Modals & Notifications */}
        <QuickSearchModal />
        <ArchitectureModal />
        <InspectorDrawer />
        <BlockOverrideModal />
        <DailyDataInputModal />
        <DatabaseSettingsModal />
        <CopilotDrawer />
        <TeacherReviewDrawer />
        <ToastContainer />
      </div>

      <ExecutiveBriefModal />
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
