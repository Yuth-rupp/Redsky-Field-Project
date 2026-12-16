import React from 'react';
import { Database, Menu, Moon, Sun, WifiOff } from 'lucide-react';
import { WORKSPACE_META } from '../data/farmData';
import type { HelpGuideContent, ViewMode, WorkspaceId } from '../data/farmTypes';
import { HelpPopover } from './HelpPopover';

interface TopBarProps {
  activeWorkspace: WorkspaceId;
  workspaceGuide: HelpGuideContent;
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  isLiveConnected: boolean;
  onOpenMobileMenu: () => void;
  onOpenDbModal: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeWorkspace,
  workspaceGuide,
  viewMode,
  onChangeViewMode,
  darkMode,
  onToggleDarkMode,
  isLiveConnected,
  onOpenMobileMenu,
  onOpenDbModal,
}) => {
  const currentWs = WORKSPACE_META.find((w) => w.id === activeWorkspace) ?? WORKSPACE_META[0];

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-950/95">
      <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        {/* Left: Mobile drawer trigger + Workspace title & contextual guide */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="inline-flex lg:hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                {currentWs.label}
              </h1>
              <HelpPopover
                guide={workspaceGuide}
                viewMode={viewMode}
                align="left"
                label="How this works"
              />
            </div>
            <p className="hidden sm:block truncate text-xs text-slate-500 dark:text-slate-400">
              {currentWs.subtitle}
            </p>
          </div>
        </div>

        {/* Right: Simple vs Technical Mode Toggle, PostgreSQL Connection Pill, Light/Dark Switch */}
        <div className="flex items-center gap-2.5 shrink-0">
          {/* Simple vs Technical Mode Segmented Control */}
          <div
            className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-900"
            role="group"
            aria-label="Complexity view mode"
          >
            <button
              type="button"
              onClick={() => onChangeViewMode('executive')}
              className={`whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'executive'
                  ? 'bg-white text-[#0F3D2E] shadow-xs dark:bg-slate-800 dark:text-emerald-300'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Executive View
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('technical')}
              className={`whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'technical'
                  ? 'bg-white text-[#0F3D2E] shadow-xs dark:bg-slate-800 dark:text-emerald-300'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Data Science View
            </button>
          </div>

          {/* PostgreSQL Connection Status Pill -> Opens Database Settings Modal */}
          <button
            type="button"
            onClick={onOpenDbModal}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              isLiveConnected
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
            }`}
            title="Click to inspect PostgreSQL tables and configure FastAPI API URL"
          >
            {isLiveConnected ? (
              <Database className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <WifiOff className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            )}
            <span>{isLiveConnected ? 'PostgreSQL Connected' : 'Offline Snapshot'}</span>
          </button>

          {/* Theme toggle */}
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  );
};
