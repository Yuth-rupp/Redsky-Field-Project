import React from 'react';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  DollarSign,
  FlaskConical,
  Grid3X3,
  LayoutDashboard,
  RefreshCw,
  ShieldCheck,
  Sprout,
  X,
} from 'lucide-react';
import { WORKSPACE_META } from '../data/farmData';
import type { WorkspaceId } from '../data/farmTypes';

interface SidebarProps {
  activeWorkspace: WorkspaceId;
  onSelectWorkspace: (id: WorkspaceId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  isLiveConnected: boolean;
  onOpenDbModal: () => void;
}

const ICONS: Record<WorkspaceId, React.ComponentType<{ className?: string }>> = {
  executive: LayoutDashboard,
  cleaning: ShieldCheck,
  blocks: Grid3X3,
  ml: FlaskConical,
  cashflow: DollarSign,
  sync: RefreshCw,
};

export const Sidebar: React.FC<SidebarProps> = ({
  activeWorkspace,
  onSelectWorkspace,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  isLiveConnected,
  onOpenDbModal,
}) => {
  const navContent = (
    <div className="flex h-full flex-col bg-[#0F3D2E] text-white dark:bg-[#081F17]">
      {/* Brand header */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-4">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#C84B31] font-mono text-xs font-bold tracking-tight text-white">
            <Sprout className="h-5 w-5" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="truncate text-sm font-bold tracking-tight text-white">
                Red Sky 86 F1
              </div>
              <div className="truncate text-[11px] text-emerald-200/80">
                100-ha Chili Intelligence
              </div>
            </div>
          )}
        </div>

        {/* Desktop collapse toggle */}
        <button
          type="button"
          onClick={onToggleCollapse}
          className="hidden lg:inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-emerald-200/80 hover:bg-white/10 hover:text-white transition-colors"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>

        {/* Mobile close button */}
        <button
          type="button"
          onClick={onCloseMobile}
          className="inline-flex lg:hidden h-8 w-8 shrink-0 items-center justify-center rounded-md text-emerald-100 hover:bg-white/10"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation items */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-1" aria-label="Workspaces">
        {!collapsed && (
          <div className="px-2.5 pb-2 text-[11px] font-semibold text-emerald-200/70">
            Workspaces
          </div>
        )}
        {WORKSPACE_META.map((ws) => {
          const Icon = ICONS[ws.id];
          const active = activeWorkspace === ws.id;
          return (
            <button
              key={ws.id}
              type="button"
              onClick={() => {
                onSelectWorkspace(ws.id);
                onCloseMobile();
              }}
              title={collapsed ? `${ws.label} — ${ws.subtitle}` : undefined}
              className={`group flex w-full items-start gap-3 rounded-lg px-2.5 py-2.5 text-left transition-colors ${
                active
                  ? 'bg-white/15 text-white'
                  : 'text-emerald-100/80 hover:bg-white/8 hover:text-white'
              }`}
            >
              <Icon
                className={`mt-0.5 h-4.5 w-4.5 shrink-0 ${
                  active ? 'text-teal-300' : 'text-emerald-300/75 group-hover:text-white'
                }`}
              />
              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold leading-tight">{ws.label}</div>
                  <div className="mt-0.5 line-clamp-1 text-[11px] leading-snug text-emerald-200/75">
                    {ws.subtitle}
                  </div>
                </div>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom connection & farm summary */}
      <div className="border-t border-white/10 p-3">
        <button
          type="button"
          onClick={() => {
            onOpenDbModal();
            onCloseMobile();
          }}
          className="flex w-full items-center gap-2.5 rounded-lg bg-white/8 px-3 py-2.5 text-left transition-colors hover:bg-white/14"
        >
          <Activity
            className={`h-4 w-4 shrink-0 ${
              isLiveConnected ? 'text-emerald-400' : 'text-amber-300'
            }`}
          />
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-white">
                {isLiveConnected ? 'PostgreSQL Connected' : 'Offline Snapshot'}
              </div>
              <div className="truncate text-[11px] text-emerald-200/75">
                {isLiveConnected ? 'Click for 6 DB tables' : 'Click to configure API'}
              </div>
            </div>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside
        className={`hidden lg:block shrink-0 border-r border-slate-200 dark:border-slate-800 transition-all duration-200 sticky top-0 h-screen ${
          collapsed ? 'w-[72px]' : 'w-[268px]'
        }`}
      >
        {navContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[280px] max-w-[85vw] h-full shadow-2xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
};
