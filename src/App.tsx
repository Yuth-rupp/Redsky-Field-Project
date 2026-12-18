import React from 'react';
import { ArchitectureModal } from './components/ArchitectureModal';
import { BlockOverrideModal } from './components/BlockOverrideModal';
import { CopilotDrawer } from './components/CopilotDrawer';
import { DatabaseSettingsModal } from './components/DatabaseSettingsModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExecutiveBriefModal } from './components/ExecutiveBriefModal';
import { InspectorDrawer } from './components/InspectorDrawer';
import { QuickSearchModal } from './components/QuickSearchModal';
import { Sidebar } from './components/Sidebar';
import { ToastContainer } from './components/ToastContainer';
import { TopBar } from './components/TopBar';
import { FarmStateProvider, useFarmState } from './hooks/useFarmState';
import { BlockExplorerView } from './views/BlockExplorerView';
import { CashflowStressView } from './views/CashflowStressView';
import { DataCleaningView } from './views/DataCleaningView';
import { ExecutiveCommandView } from './views/ExecutiveCommandView';
import { MLYieldSoilView } from './views/MLYieldSoilView';

const WorkspaceShell: React.FC = () => {
  const { activeWorkspace, executiveBriefOpen } = useFarmState();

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
        className={`flex min-h-screen bg-[#F8FAFC] text-slate-900 dark:bg-[#0B1120] dark:text-slate-100 ${
          executiveBriefOpen ? 'no-print' : ''
        }`}
      >
        <Sidebar />

        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar />

          <main className="mx-auto w-full max-w-[1440px] flex-1 p-5 sm:p-6 lg:p-7">
            <ErrorBoundary>{renderActiveWorkspace()}</ErrorBoundary>
          </main>
        </div>

        {/* Global Interactive Drawers, Modals & Notifications */}
        <QuickSearchModal />
        <ArchitectureModal />
        <InspectorDrawer />
        <BlockOverrideModal />
        <DatabaseSettingsModal />
        <CopilotDrawer />
        <ToastContainer />
      </div>

      <ExecutiveBriefModal />
    </>
  );
};

export function App() {
  return (
    <FarmStateProvider>
      <WorkspaceShell />
    </FarmStateProvider>
  );
}

export default App;
