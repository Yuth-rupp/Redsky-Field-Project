import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CloudRain,
  Compass,
  Droplets,
  Menu,
  Moon,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Sun,
  Thermometer,
  Wind,
} from 'lucide-react';
import { WORKSPACE_META } from '../data/farmData';
import { useFarmState } from '../hooks/useFarmState';

export const TopBar: React.FC = () => {
  const {
    activeWorkspace,
    navigateTo,
    setMobileMenuOpen,
    darkMode,
    toggleDarkMode,
    setSearchOpen,
    setCopilotOpen,
    setArchitectureModalOpen,
    isLiveConnected,
    telemetry,
    weather,
    refreshWeather,
    enrichedBlocks,
    alertsRead,
    markAlertsRead,
    hasSessionModifications,
    sessionModCount,
    resetToBaseline,
  } = useFarmState();

  const [now, setNow] = useState<Date>(() => new Date());
  const [statusOpen, setStatusOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const statusRef = useRef<HTMLDivElement>(null);
  const alertsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 10000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (statusRef.current && !statusRef.current.contains(e.target as Node)) {
        setStatusOpen(false);
      }
      if (alertsRef.current && !alertsRef.current.contains(e.target as Node)) {
        setAlertsOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const currentMeta =
    WORKSPACE_META.find((m) => m.id === activeWorkspace) ?? WORKSPACE_META[0];

  const ictTime = now.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Phnom_Penh',
  });

  const highPestBlocks = enrichedBlocks.filter(
    (b) => b.effectiveStatus === 'planted' && b.pestRiskLevel === 'High'
  );

  const rain7dMm =
    Math.round(weather.daily.reduce((sum, d) => sum + d.precipMm, 0) * 10) / 10;

  const notifications = [
    {
      id: 'n-weather',
      title: `Harvest & Fungal Risk: ${weather.current.harvestRiskLevel}`,
      detail: `${rain7dMm} mm forecast over 7d · ${weather.current.humidityPct}% RH · ${weather.current.harvestWindowStatus}`,
      tone: weather.current.harvestRiskLevel === 'High' ? 'rose' : 'amber',
      target: 'executive' as const,
      subTab: 'spatial',
      icon: CloudRain,
    },
    ...(highPestBlocks.length > 0
      ? [
          {
            id: 'n-pest',
            title: `${highPestBlocks.length} High-Pest Blocks Flagged`,
            detail: `Leading blocks: ${highPestBlocks
              .slice(0, 3)
              .map((b) => b.id)
              .join(', ')} — inspect canopy & trap logs.`,
            tone: 'rose' as const,
            target: 'blocks' as const,
            subTab: 'explorer',
            icon: AlertTriangle,
          },
        ]
      : []),
    {
      id: 'n-qaqc',
      title: '1,597 QA/QC Repairs Verified',
      detail: '100.0% post-clean completeness across 113 estate blocks with 0 duplicate rows.',
      tone: 'emerald' as const,
      target: 'data' as const,
      subTab: 'pipeline',
      icon: ShieldAlert,
    },
  ];

  const unreadDot = !alertsRead && notifications.length > 0;

  const weatherSyncedLive = weather.source === 'open-meteo';

  return (
    <header className="no-print sticky top-0 z-30 h-14 border-b border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-[#0B1120]/95">
      <div className="flex h-full items-center justify-between gap-3 px-4 sm:px-6">
        {/* LEFT ZONE: Breadcrumb + Honest Weather & Baseline Integrity Status Pill */}
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
            aria-label="Open navigation"
          >
            <Menu className="h-4 w-4" />
          </button>

          <div className="flex min-w-0 items-center gap-1.5 text-xs">
            <span className="hidden font-medium text-slate-400 dark:text-slate-500 sm:inline">
              {currentMeta.group}
            </span>
            <span className="hidden text-slate-300 dark:text-slate-700 sm:inline">/</span>
            <span className="truncate font-semibold text-slate-900 dark:text-white">
              {currentMeta.label}
            </span>
          </div>

          <div ref={statusRef} className="relative hidden md:block">
            <button
              type="button"
              onClick={() => setStatusOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-300 dark:hover:border-slate-700"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  weatherSyncedLive ? 'bg-emerald-500' : 'bg-sky-500'
                }`}
              />
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                {weatherSyncedLive ? 'Open-Meteo' : 'Climatology'} {weather.current.tempC}°C
              </span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span
                className={`font-semibold ${
                  hasSessionModifications
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {hasSessionModifications
                  ? `Modified Session (${sessionModCount})`
                  : 'Verified DNTY Baseline'}
              </span>
            </button>

            {statusOpen && (
              <div className="absolute left-0 top-full z-40 mt-2 w-84 rounded-xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-700 dark:bg-[#111827]">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 dark:border-slate-800">
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      Weather Sync &amp; Session Integrity
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {weatherSyncedLive
                        ? 'Open-Meteo Live Feed (Pursat / DNTY)'
                        : 'Verified Pursat Climatology Fallback'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => refreshWeather()}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <RefreshCw className={`h-3 w-3 ${weather.loading ? 'animate-spin' : ''}`} />
                    Sync
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800/60">
                    <div className="flex items-center gap-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      <Thermometer className="h-3 w-3 text-amber-500" />
                      Ambient Temp
                    </div>
                    <div className="mt-1 text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {weather.current.tempC}°C
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800/60">
                    <div className="flex items-center gap-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      <Droplets className="h-3 w-3 text-sky-500" />
                      Relative Humidity
                    </div>
                    <div className="mt-1 text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {weather.current.humidityPct}%
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800/60">
                    <div className="flex items-center gap-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      <Wind className="h-3 w-3 text-emerald-500" />
                      Computed VPD
                    </div>
                    <div className="mt-1 text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {telemetry.vpdKpa} kPa
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800/60">
                    <div className="flex items-center gap-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      <CloudRain className="h-3 w-3 text-rose-500" />
                      Open-Meteo 7d
                    </div>
                    <div className="mt-1 text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {rain7dMm} mm
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <span>
                    {isLiveConnected ? 'PostgreSQL API Connected' : 'Local Verified Baseline'}
                  </span>
                  <span className="font-mono text-[10px] tabular-nums">
                    {ictTime} ICT
                  </span>
                </div>

                {hasSessionModifications && (
                  <button
                    type="button"
                    onClick={() => {
                      resetToBaseline();
                      setStatusOpen(false);
                    }}
                    className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Restore Verified DNTY Baseline ({sessionModCount})
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Quick Reset Pill when Session Has Active Edits */}
          {hasSessionModifications && (
            <button
              type="button"
              onClick={resetToBaseline}
              title="Click to restore verified DNTY baseline"
              className="hidden items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 transition-colors hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300 dark:hover:bg-amber-500/20 xl:inline-flex"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset</span>
            </button>
          )}
        </div>

        {/* CENTER ZONE: Command Search Bar */}
        <div className="hidden flex-1 justify-center lg:flex">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="flex w-full max-w-sm items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50/90 px-3 py-1.5 text-xs text-slate-500 transition-colors hover:border-slate-300 hover:bg-white dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:bg-slate-900"
          >
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className="flex-1 truncate text-left">
              Search blocks, zones, models...
            </span>
            <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
              ⌘K
            </kbd>
          </button>
        </div>

        {/* RIGHT ZONE: How This System Works, Bell, Theme, Red Sky AI */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
            aria-label="Search"
          >
            <Search className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setArchitectureModalOpen(true)}
            className="hidden h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 sm:inline-flex"
          >
            <Compass className="h-3.5 w-3.5 text-slate-400" />
            <span>How This System Works</span>
          </button>

          <div ref={alertsRef} className="relative">
            <button
              type="button"
              onClick={() => setAlertsOpen((o) => !o)}
              className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Operational alerts"
            >
              <Bell className="h-4 w-4" />
              {unreadDot && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-600 ring-2 ring-white dark:ring-[#0B1120]" />
              )}
            </button>

            {alertsOpen && (
              <div className="absolute right-0 top-full z-40 mt-2 w-80 rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#111827]">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    Operational Alerts ({notifications.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => markAlertsRead()}
                    className="text-[11px] font-medium text-rose-600 hover:underline dark:text-rose-400"
                  >
                    Mark all read
                  </button>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {notifications.map((n) => {
                    const Icon = n.icon;
                    return (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          markAlertsRead();
                          setAlertsOpen(false);
                          navigateTo(n.target, n.subTab);
                        }}
                        className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60"
                      >
                        <div
                          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                            n.tone === 'rose'
                              ? 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400'
                              : n.tone === 'amber'
                              ? 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400'
                              : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white">
                            {n.title}
                          </div>
                          <p className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                            {n.detail}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={toggleDarkMode}
            title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setCopilotOpen(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-rose-700"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Red Sky AI</span>
          </button>
        </div>
      </div>
    </header>
  );
};
