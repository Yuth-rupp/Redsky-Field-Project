import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BrainCircuit,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Database,
  DollarSign,
  Flame,
  GraduationCap,
  LayoutDashboard,
  MapPin,
  Play,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Sprout,
  TableProperties,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { WORKSPACE_META } from '../data/farmData';
import type { WorkspaceId } from '../data/farmTypes';
import { useFarmState } from '../hooks/useFarmState';
import { BUNDLED_MANIFEST } from '../lib/mlArtifactsLoader';
import { useTruth } from '../lib/useTruth';

const ICON_MAP: Record<WorkspaceId, React.FC<{ className?: string }>> = {
  executive: LayoutDashboard,
  blocks: TableProperties,
  ml: BrainCircuit,
  cashflow: DollarSign,
  data: Database,
};

interface SidebarProps {
  onReturnToHero?: () => void;
  onReplayIntro?: () => void;
  onEnterFieldMode?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  onReturnToHero,
  onReplayIntro,
  onEnterFieldMode,
}) => {
  const { t } = useTranslation();
  const { truth } = useTruth();
  const {
    activeWorkspace,
    setActiveWorkspace,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileMenuOpen,
    setMobileMenuOpen,
    weather,
    refreshWeather,
    enrichedBlocks,
    isLiveConnected,
    setDbModalOpen,
    setTeacherGuideOpen,
    resetToBaseline,
    hasSessionModifications,
    sessionModCount,
    estateHeadlines,
  } = useFarmState();

  const [orgMenuOpen, setOrgMenuOpen] = useState(false);
  const [operatorMenuOpen, setOperatorMenuOpen] = useState(false);
  const orgRef = useRef<HTMLDivElement>(null);
  const operatorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (orgRef.current && !orgRef.current.contains(e.target as Node)) {
        setOrgMenuOpen(false);
      }
      if (operatorRef.current && !operatorRef.current.contains(e.target as Node)) {
        setOperatorMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const highPestCount = enrichedBlocks.filter(
    (b) => b.effectiveStatus === 'planted' && b.pestRiskLevel === 'High'
  ).length;
  const activeAlertsCount =
    (weather.current.harvestRiskLevel === 'High' ? 1 : 0) + (highPestCount > 0 ? 1 : 0);

  const getAttentionBadge = (
    id: WorkspaceId
  ): { text: string; tone: 'rose' | 'emerald' } | null => {
    if (id === 'executive' && activeAlertsCount > 0) {
      return { text: String(activeAlertsCount), tone: 'rose' };
    }
    if (id === 'blocks' && estateHeadlines.weighedBlocksCount > 0) {
      return {
        text: `${estateHeadlines.weighedBlocksCount}/${truth.farm.planted_blocks}`,
        tone: 'emerald',
      };
    }
    return null;
  };

  const handleSelect = (id: WorkspaceId) => {
    setActiveWorkspace(id);
    setMobileMenuOpen(false);
  };

  const weatherSyncedLive = weather.source === 'open-meteo';

  const renderContent = (isMobileDrawer: boolean) => {
    const collapsed = !isMobileDrawer && sidebarCollapsed;

    return (
      <div className="flex h-full flex-col overflow-hidden bg-white dark:bg-[#0D1422]">
        {/* Top Organization Switcher */}
        <div
          ref={orgRef}
          className={`relative shrink-0 border-b border-slate-200 dark:border-slate-800 ${
            collapsed ? 'px-2.5 py-3' : 'px-3.5 py-3'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => !collapsed && setOrgMenuOpen((o) => !o)}
              title={collapsed ? 'Red Sky 86 — Damnak Troyoeung (DNTY), Pursat' : undefined}
              className={`group flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1 text-left transition-colors ${
                collapsed ? 'justify-center' : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
              }`}
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#17242B] via-[#1f3b4d] to-[#3085D2] text-[#D0F24B] shadow-sm shadow-sky-900/15">
                <Flame className="h-4 w-4" />
              </div>
              {!collapsed && (
                <>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-bold tracking-tight text-slate-900 dark:text-white">
                      Red Sky 86
                    </div>
                    <div className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Damnak Troyoeung · Pursat
                    </div>
                  </div>
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${
                      orgMenuOpen ? 'rotate-180 text-slate-600 dark:text-slate-200' : ''
                    }`}
                  />
                </>
              )}
            </button>

            {isMobileDrawer && (
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close navigation"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Organization Metadata Popover */}
          {orgMenuOpen && !collapsed && (
            <div className="absolute left-3.5 right-3.5 top-full z-40 mt-1.5 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xl dark:border-slate-700 dark:bg-[#111827]">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#EFF6FF] text-[#3085D2] dark:bg-sky-500/15 dark:text-sky-400">
                    <Sprout className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      Red Sky 86 F1 Estate
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      DNTY-UKMAC · Pursat Province
                    </div>
                  </div>
                </div>
                <Check className="h-4 w-4 text-emerald-500" />
              </div>
              <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center">
                <div className="rounded-lg bg-slate-50 px-2 py-1.5 dark:bg-slate-800/70">
                  <div className="text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                    {truth.farm.zones_count}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Zones</div>
                </div>
                <div className="rounded-lg bg-slate-50 px-2 py-1.5 dark:bg-slate-800/70">
                  <div className="text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                    {estateHeadlines.plantedBlocks} / {estateHeadlines.mappedBlocks}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Blocks</div>
                </div>
                <div className="rounded-lg bg-slate-50 px-2 py-1.5 dark:bg-slate-800/70">
                  <div className="text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                    {estateHeadlines.plantedAreaHa} ha
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Planted</div>
                </div>
              </div>
              <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <MapPin className="h-3 w-3 shrink-0 text-[#3085D2]" />
                <span className="truncate">12.185°N, 104.342°E · Red Sky 86 F1</span>
              </div>
            </div>
          )}
        </div>

        {/* 5 Crystal-Clear Navigation Pillars */}
        <nav className="flex-1 overflow-y-auto overscroll-contain px-2.5 py-5" aria-label="Primary">
          {!collapsed && (
            <div className="mb-2.5 px-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
              Platform
            </div>
          )}
          <div className="space-y-1">
            {WORKSPACE_META.map((item) => {
              const Icon = ICON_MAP[item.id];
              const active = activeWorkspace === item.id;
              const badge = getAttentionBadge(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  title={collapsed ? item.label : undefined}
                  className={`group relative flex w-full items-center gap-2.5 rounded-lg py-2.5 text-left text-[13px] transition-colors ${
                    collapsed ? 'justify-center px-2' : 'pl-3.5 pr-2.5'
                  } ${
                    active
                      ? 'bg-[#EFF6FF] font-semibold text-[#1E5FA3] dark:bg-sky-500/15 dark:text-sky-200'
                      : 'font-medium text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-2 left-0 top-2 w-[3px] rounded-r-full bg-[#3085D2] dark:bg-sky-400"
                    />
                  )}
                  <Icon
                    className={`h-4 w-4 shrink-0 transition-colors ${
                      active
                        ? 'text-[#3085D2] dark:text-sky-400'
                        : 'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300'
                    }`}
                  />
                  {!collapsed && (
                    <>
                      <span className="flex-1 whitespace-nowrap">{t(`nav.${item.id}`, item.label)}</span>
                      {badge && (
                        <span
                          className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                            badge.tone === 'rose'
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                              : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                          }`}
                        >
                          {badge.text}
                        </span>
                      )}
                    </>
                  )}
                  {collapsed && badge && (
                    <span
                      className={`absolute right-2 top-2 h-1.5 w-1.5 rounded-full ${
                        badge.tone === 'rose' ? 'bg-rose-500' : 'bg-emerald-500'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
          {onEnterFieldMode && (
            <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onEnterFieldMode();
                }}
                title={collapsed ? t('app.fieldMode') : undefined}
                className={`flex w-full items-center gap-2.5 rounded-lg py-2 text-left text-[13px] font-medium text-emerald-700 transition-colors hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-500/10 ${
                  collapsed ? 'justify-center px-2' : 'pl-3.5 pr-2.5'
                }`}
              >
                <Smartphone className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{t('app.fieldMode')}</span>}
              </button>
            </div>
          )}
        </nav>

        {/* Bottom Operator Profile & System Controls Card */}
        <div
          ref={operatorRef}
          className="relative mt-auto shrink-0 border-t border-slate-200 p-2.5 dark:border-slate-800"
        >
          {operatorMenuOpen && (
            <div
              className={`absolute bottom-full z-40 mb-2 w-64 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xl dark:border-slate-700 dark:bg-[#111827] ${
                collapsed ? 'left-2' : 'left-2.5 right-2.5 w-auto'
              }`}
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 dark:border-slate-800">
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    Session &amp; Data Integrity
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    Lead Agronomist · DNTY Site
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    hasSessionModifications
                      ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                      : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      hasSessionModifications ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                  />
                  {hasSessionModifications ? 'Modified' : 'Verified'}
                </span>
              </div>

              <div className="mt-3 flex items-center justify-between rounded-lg border border-slate-200 px-2.5 py-2 dark:border-slate-800">
                <div>
                  <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                    Weather Sync
                  </div>
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {weatherSyncedLive ? 'Open-Meteo Live' : 'Climatology'} ({weather.current.tempC}°C)
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => refreshWeather()}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <RefreshCw className={`h-3 w-3 ${weather.loading ? 'animate-spin' : ''}`} />
                  Sync
                </button>
              </div>

              <div className="mt-2.5 flex items-center justify-between rounded-lg border border-slate-200 px-2.5 py-2 dark:border-slate-800">
                <div>
                  <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                    Data Source
                  </div>
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {isLiveConnected ? 'API /api/v1' : 'Verified Baseline'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setOperatorMenuOpen(false);
                    setDbModalOpen(true);
                  }}
                  className="rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Configure
                </button>
              </div>

              <div className="mt-3 space-y-1 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setOperatorMenuOpen(false);
                    setTeacherGuideOpen(true);
                  }}
                  className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <GraduationCap className="h-3.5 w-3.5 text-rose-500" />
                  Teacher Review Guide
                </button>
                {onReturnToHero && (
                  <button
                    type="button"
                    onClick={() => {
                      setOperatorMenuOpen(false);
                      onReturnToHero();
                    }}
                    className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <ArrowLeft className="h-3.5 w-3.5 text-slate-400" />
                    Return to Hero
                  </button>
                )}
                {onReplayIntro && (
                  <button
                    type="button"
                    onClick={() => {
                      setOperatorMenuOpen(false);
                      onReplayIntro();
                    }}
                    className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Play className="h-3.5 w-3.5 text-slate-400" />
                    Replay Intro
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    resetToBaseline();
                    setOperatorMenuOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset Session Overrides
                  </span>
                  {sessionModCount > 0 && (
                    <span className="rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums dark:bg-rose-500/20">
                      {sessionModCount}
                    </span>
                  )}
                </button>
              </div>
            </div>
          )}

          <div className={`flex items-center gap-1.5 ${collapsed ? 'flex-col' : ''}`}>
            <button
              type="button"
              onClick={() => setOperatorMenuOpen((o) => !o)}
              title={collapsed ? 'Lead Agronomist · DNTY Site (Controls)' : undefined}
              className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800/70 ${
                collapsed ? 'w-full justify-center' : ''
              }`}
            >
              <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white dark:bg-slate-700">
                LA
                <span
                  className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white dark:border-[#0D1422] ${
                    weatherSyncedLive ? 'bg-emerald-500' : 'bg-sky-500'
                  }`}
                />
              </div>
              {!collapsed && (
                <>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                      Lead Agronomist
                    </div>
                    <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      DNTY Site · {hasSessionModifications ? 'Modified' : 'Verified'}
                    </div>
                  </div>
                  <ChevronUp
                    className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${
                      operatorMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </>
              )}
            </button>

            {!isMobileDrawer && (
              <button
                type="button"
                onClick={() => setSidebarCollapsed((c) => !c)}
                title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                {collapsed ? (
                  <ChevronRight className="h-4 w-4" />
                ) : (
                  <ChevronLeft className="h-4 w-4" />
                )}
              </button>
            )}
          </div>
          {!collapsed && (
            <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-1.5 font-mono text-[10px] text-slate-400 dark:border-slate-800/80 dark:text-slate-500">
              <span>Manifest</span>
              <span title={`Manifest: ${BUNDLED_MANIFEST.manifest_hash} | Truth: ${truth.data_hash}`}>
                {BUNDLED_MANIFEST.manifest_hash.slice(0, 8)}
              </span>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <aside
        className={`no-print hidden h-screen shrink-0 flex-col overflow-hidden overscroll-contain border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0D1422] lg:flex ${
          sidebarCollapsed
            ? 'w-[72px] min-w-[72px] max-w-[72px]'
            : 'w-[252px] min-w-[252px] max-w-[252px]'
        }`}
      >
        {renderContent(false)}
      </aside>

      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 h-full w-[252px] min-w-[252px] max-w-[252px] border-r border-slate-200 shadow-2xl dark:border-slate-800">
            {renderContent(true)}
          </div>
        </div>
      )}
    </>
  );
};
