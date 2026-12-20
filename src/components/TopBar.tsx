import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  CloudRain,
  Compass,
  Droplets,
  Globe,
  GraduationCap,
  History,
  Menu,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Sun,
  Thermometer,
  Wind,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { WORKSPACE_META } from '../data/farmData';
import { setAppLanguage } from '../i18n';
import { useTruth } from '../lib/useTruth';
import { useFarmState } from '../hooks/useFarmState';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  onReturnToHero?: () => void;
  onReplayIntro?: () => void;
  onToggleFieldMode?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({ onReturnToHero, onToggleFieldMode }) => {
  const { t, i18n } = useTranslation();
  const { truth } = useTruth();
  const {
    activeWorkspace,
    navigateTo,
    setMobileMenuOpen,
    darkMode,
    toggleDarkMode,
    setSearchOpen,
    setCopilotOpen,
    setArchitectureModalOpen,
    setTeacherGuideOpen,
    openDailyDataInput,
    isLiveConnected,
    telemetry,
    weather,
    refreshWeather,
    enrichedBlocks,
    alertsRead,
    markAlertsRead,
    hasSessionModifications,
    sessionModCount,
    dailyUpdateLog,
    lastDataUpdateDate,
    resetToVerifiedBaseline,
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
      title: `${truth.data_quality.anomalies_repaired.toLocaleString('en-US')} QA/QC Repairs Verified`,
      detail: `${truth.data_quality.post_clean_completeness_pct.toFixed(1)}% post-clean completeness across ${truth.farm.mapped_blocks} estate blocks with ${truth.data_quality.duplicate_records} duplicate rows.`,
      tone: 'emerald' as const,
      target: 'data' as const,
      subTab: 'pipeline',
      icon: ShieldAlert,
    },
  ];

  const unreadDot = !alertsRead && notifications.length > 0;
  const weatherSyncedLive = weather.source === 'open-meteo';

  return (
    <header className="no-print z-20 h-14 shrink-0 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-[#0B1120]/95">
      <div className="flex h-full items-center justify-between gap-3 px-4 sm:px-6">
        {/* LEFT GROUP: Mobile toggle + compact Hero pill + Breadcrumb */}
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-slate-600 transition-colors hover:border-sky-300 hover:bg-[#EFF6FF] hover:text-[#256DB0] dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
            aria-label="Open navigation"
          >
            <Menu className="h-4 w-4" />
          </button>

          {onReturnToHero && (
            <button
              type="button"
              onClick={onReturnToHero}
              title="Return to Editorial Hero landing"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 whitespace-nowrap shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all hover:border-[#3085D2]/40 hover:bg-[#EFF6FF] hover:text-[#256DB0] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-sky-500/40 dark:hover:bg-sky-500/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Hero</span>
            </button>
          )}

          <div className="flex min-w-0 items-center gap-1.5 text-xs">
            <span className="hidden font-medium text-slate-400 dark:text-slate-500 sm:inline">
              {currentMeta.group}
            </span>
            <span className="hidden text-slate-300 dark:text-slate-700 sm:inline">/</span>
            <span className="truncate font-semibold text-slate-900 dark:text-white">
              {currentMeta.label}
            </span>
          </div>
        </div>

        {/* RIGHT / CENTER-RIGHT GROUP: Balanced 36px (h-9) pill controls */}
        <div className="flex items-center gap-2">
          {/* Compact Weather & Baseline Integrity Status Pill */}
          <div ref={statusRef} className="relative hidden md:block">
            <button
              type="button"
              onClick={() => setStatusOpen((o) => !o)}
              className={`inline-flex h-9 items-center gap-2 rounded-full border px-3 text-[11px] font-medium whitespace-nowrap transition-colors ${
                dailyUpdateLog.length > 0
                  ? 'border-[#3085D2]/35 bg-[#EFF6FF]/90 text-[#1E3A5F] hover:border-[#3085D2]/60 dark:border-sky-500/35 dark:bg-sky-950/40 dark:text-sky-200'
                  : 'border-slate-200 bg-slate-50/90 text-slate-700 hover:border-sky-300 hover:bg-[#EFF6FF]/60 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  dailyUpdateLog.length > 0
                    ? 'bg-[#3085D2]'
                    : weatherSyncedLive
                    ? 'bg-emerald-500'
                    : 'bg-[#3085D2]'
                }`}
              />
              <span className="hidden font-semibold tabular-nums text-slate-800 dark:text-slate-100 xl:inline">
                {weather.current.tempC}°C
              </span>
              <span className="hidden text-slate-300 dark:text-slate-700 xl:inline">·</span>
              <span
                className={`font-semibold whitespace-nowrap ${
                  dailyUpdateLog.length > 0
                    ? 'text-[#256DB0] dark:text-sky-300'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {dailyUpdateLog.length > 0
                  ? `Live Updated · ${lastDataUpdateDate} (${dailyUpdateLog.length} ${
                      dailyUpdateLog.length === 1 ? 'update' : 'updates'
                    })`
                  : 'Verified DNTY Baseline'}
              </span>
            </button>

            {statusOpen && (
              <div className="absolute right-0 top-full z-40 mt-2 w-84 rounded-xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-700 dark:bg-[#111827]">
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
                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-sky-300 hover:bg-[#EFF6FF] hover:text-[#256DB0] dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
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
                      <Droplets className="h-3 w-3 text-[#3085D2]" />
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
                      <CloudRain className="h-3 w-3 text-[#3085D2]" />
                      Open-Meteo 7d
                    </div>
                    <div className="mt-1 text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {rain7dMm} mm
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <span>
                    {dailyUpdateLog.length > 0
                      ? `Latest: ${dailyUpdateLog[0].date} (${dailyUpdateLog.length} logged)`
                      : isLiveConnected
                      ? 'PostgreSQL API Connected'
                      : 'Verified DNTY Baseline'}
                  </span>
                  <span className="font-mono text-[10px] tabular-nums">
                    {ictTime} ICT
                  </span>
                </div>

                {dailyUpdateLog.length > 0 && (
                  <div className="mt-2.5 rounded-lg border border-[#3085D2]/20 bg-[#EFF6FF]/60 px-2.5 py-2 text-[11px] text-[#1E3A5F] dark:border-sky-500/25 dark:bg-sky-950/30 dark:text-sky-200">
                    <div className="font-semibold">Most Recent Update</div>
                    <div className="mt-0.5 line-clamp-2 text-[10px] text-slate-600 dark:text-slate-300">
                      {dailyUpdateLog[0].summary}
                    </div>
                  </div>
                )}

                <div className="mt-2.5 flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      navigateTo('data', 'import');
                      setStatusOpen(false);
                    }}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:border-[#3085D2]/40 hover:bg-[#EFF6FF] hover:text-[#256DB0] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <History className="h-3 w-3 text-[#3085D2]" />
                    View Update Log ({dailyUpdateLog.length})
                  </button>

                  {(hasSessionModifications || dailyUpdateLog.length > 0) && (
                    <button
                      type="button"
                      onClick={() => {
                        resetToVerifiedBaseline();
                        setStatusOpen(false);
                      }}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 transition-colors hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reset to Verified DNTY Baseline ({Math.max(sessionModCount, dailyUpdateLog.length)})
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Command Search Pill */}
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="inline-flex h-9 items-center gap-2 rounded-full border border-slate-200 bg-slate-50/90 px-3 text-xs text-slate-500 transition-colors hover:border-sky-300 hover:bg-white dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:bg-slate-900"
            aria-label="Search blocks, zones, models"
          >
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className="hidden xl:inline">Search</span>
            <kbd className="hidden rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 sm:inline">
              ⌘K
            </kbd>
          </button>

          {/* + Log Today's Data — Hero Sky Blue Primary Action */}
          <button
            type="button"
            onClick={() => openDailyDataInput()}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#3085D2] px-3.5 text-xs font-semibold text-white whitespace-nowrap shadow-xs transition-colors hover:bg-[#256DB0]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Log Today&apos;s Data</span>
            <span className="lg:hidden">Log Data</span>
          </button>

          {/* Teacher Review Guide — Hero Lime CTA Pill */}
          <button
            type="button"
            onClick={() => setTeacherGuideOpen(true)}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-[#bce032] bg-[#D0F24B] px-3.5 text-xs font-semibold text-[#17242B] whitespace-nowrap shadow-[0_1px_2px_rgba(23,36,43,0.08)] transition-all hover:bg-[#c5e83d] hover:shadow-[0_4px_12px_rgba(208,242,75,0.35)]"
          >
            <GraduationCap className="h-3.5 w-3.5 text-[#17242B]" />
            <span className="hidden xl:inline">Teacher Review Guide</span>
            <span className="xl:hidden">Guide</span>
          </button>

          {/* How This System Works — Compact Utility Pill */}
          <button
            type="button"
            onClick={() => setArchitectureModalOpen(true)}
            title="How This System Works — Platform Architecture"
            className="hidden h-9 shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 whitespace-nowrap transition-colors hover:border-sky-300 hover:bg-[#EFF6FF] hover:text-[#256DB0] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 xl:inline-flex"
          >
            <Compass className="h-3.5 w-3.5 text-[#3085D2]" />
            <span className="hidden 2xl:inline">Architecture</span>
          </button>

          {/* PWA Install Prompt (hidden when installed) */}
          <PWAInstallButton />

          {/* Alerts Bell */}
          <div ref={alertsRef} className="relative">
            <button
              type="button"
              onClick={() => setAlertsOpen((o) => !o)}
              className="relative flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-slate-600 transition-colors hover:border-sky-300 hover:bg-[#EFF6FF] hover:text-[#256DB0] dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Operational alerts"
            >
              <Bell className="h-4 w-4" />
              {unreadDot && (
                <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-[#0B1120]" />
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
                    className="text-[11px] font-medium text-[#3085D2] hover:underline dark:text-sky-400"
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

          {/* Field Mode Toggle (Mobile 360px ops view) */}
          {onToggleFieldMode && (
            <button
              type="button"
              onClick={onToggleFieldMode}
              title={t('app.fieldMode')}
              aria-label={t('app.fieldMode')}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 whitespace-nowrap transition-colors hover:border-[#3085D2]/40 hover:bg-[#EFF6FF] hover:text-[#256DB0] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Smartphone className="h-3.5 w-3.5 text-[#3085D2]" />
              <span className="hidden lg:inline">{t('app.fieldMode')}</span>
            </button>
          )}

          {/* EN / ខ្មែរ Language Toggle */}
          <button
            type="button"
            onClick={() => setAppLanguage(i18n.language === 'km' ? 'en' : 'km')}
            title={t('app.languageToggle')}
            aria-label={t('app.languageToggle')}
            data-testid="lang-toggle"
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 whitespace-nowrap transition-colors hover:border-[#3085D2]/40 hover:bg-[#EFF6FF] hover:text-[#256DB0] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Globe className="h-3.5 w-3.5 text-[#3085D2]" />
            <span>{i18n.language === 'km' ? 'ខ្មែរ' : 'EN'}</span>
          </button>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={toggleDarkMode}
            title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label={t('app.darkMode')}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-slate-600 transition-colors hover:border-sky-300 hover:bg-[#EFF6FF] hover:text-[#256DB0] dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </button>

          {/* Red Sky AI — Sleek Dark Slate Pill with Sky-Blue Sparkle */}
          <button
            type="button"
            onClick={() => setCopilotOpen(true)}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#0F172A] px-3.5 text-xs font-semibold text-white whitespace-nowrap shadow-xs transition-all hover:bg-[#1E293B] dark:bg-sky-500/20 dark:text-sky-100 dark:ring-1 dark:ring-sky-400/35 dark:hover:bg-sky-500/30"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#38BDF8]" />
            <span className="hidden sm:inline">{t('app.copilot')}</span>
          </button>
        </div>
      </div>
    </header>
  );
};
