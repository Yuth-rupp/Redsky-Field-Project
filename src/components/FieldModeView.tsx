import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CloudRain,
  Droplets,
  Sprout,
  Thermometer,
  WifiOff,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useFarmState } from '../hooks/useFarmState';
import { QuickWeighInForm } from './QuickWeighInForm';

interface FieldModeViewProps {
  onExit: () => void;
}

/**
 * Simplified mobile-first (360px+) Field Mode for Pursat harvest crews:
 * today's harvest-ready blocks, one-handed weigh-in entry, alerts, and weather.
 */
export const FieldModeView: React.FC<FieldModeViewProps> = ({ onExit }) => {
  const { t } = useTranslation();
  const { enrichedBlocks, weather, upsertStage8WeighIn } = useFarmState();
  const [isOffline, setIsOffline] = React.useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false
  );

  React.useEffect(() => {
    const goOffline = () => setIsOffline(true);
    const goOnline = () => setIsOffline(false);
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, []);

  const plantedBlocks = useMemo(
    () => enrichedBlocks.filter((b) => b.effectiveStatus === 'planted'),
    [enrichedBlocks]
  );

  const harvestReady = useMemo(
    () =>
      plantedBlocks
        .filter((b) => b.growthStage === 'Harvest-Ready' || b.estimatedDat >= 70)
        .sort((a, b) => b.estimatedDat - a.estimatedDat)
        .slice(0, 12),
    [plantedBlocks]
  );

  const highRiskAlerts = useMemo(
    () =>
      plantedBlocks
        .filter((b) => b.pestRiskLevel === 'High' || b.pestRiskScore >= 55)
        .sort((a, b) => b.pestRiskScore - a.pestRiskScore)
        .slice(0, 8),
    [plantedBlocks]
  );

  const validBlockIds = useMemo(() => plantedBlocks.map((b) => b.id), [plantedBlocks]);
  const rain7dMm = useMemo(
    () => Number(weather.daily.reduce((sum, d) => sum + d.precipMm, 0).toFixed(1)),
    [weather.daily]
  );

  return (
    <div className="mx-auto w-full max-w-[540px] space-y-4 px-3 pb-12 pt-3">
      {/* Compact Sticky Mobile Header */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
        <div className="min-w-0">
          <h1 className="truncate text-sm font-bold text-slate-900 dark:text-white">
            {t('field.title')}
          </h1>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {t('field.subtitle')}
          </p>
        </div>
        <button
          type="button"
          onClick={onExit}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        >
          <ArrowLeft className="h-4 w-4" />
          {t('app.exitFieldMode')}
        </button>
      </div>

      {isOffline && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-900 dark:border-amber-600/40 dark:bg-amber-950/30 dark:text-amber-200"
        >
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>{t('field.offlineNote')}</span>
        </div>
      )}

      {/* Weather Summary */}
      <section
        aria-label={t('field.weather')}
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#111827]"
      >
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
            <CloudRain className="h-4 w-4 text-[#3085D2]" />
            {t('field.weather')}
          </h2>
          <span
            className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
              weather.current.harvestRiskLevel === 'High'
                ? 'bg-orange-100 text-orange-950 dark:bg-orange-500/25 dark:text-orange-200'
                : 'bg-sky-50 text-sky-900 dark:bg-sky-500/20 dark:text-sky-200'
            }`}
          >
            {weather.current.harvestRiskLevel} ({weather.current.harvestRiskScore}/100)
          </span>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-900/60">
            <Thermometer className="mx-auto h-4 w-4 text-slate-500" />
            <div className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-white">
              {weather.current.tempC}°C
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-900/60">
            <Droplets className="mx-auto h-4 w-4 text-sky-500" />
            <div className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-white">
              {weather.current.humidityPct}% RH
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-900/60">
            <CloudRain className="mx-auto h-4 w-4 text-indigo-500" />
            <div className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-white">
              {rain7dMm} mm
            </div>
          </div>
        </div>
        <p className="mt-2 text-[11px] text-slate-600 dark:text-slate-300">
          {weather.current.harvestWindowStatus}
        </p>
      </section>

      {/* One-Handed Quick Weigh-In Form */}
      <section
        aria-label={t('field.quickWeighIn')}
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#111827]"
      >
        <h2 className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
          {t('field.quickWeighIn')}
        </h2>
        <QuickWeighInForm
          validBlockIds={validBlockIds}
          compact
          onSubmit={(entry) => {
            upsertStage8WeighIn(entry, 'manual');
          }}
        />
      </section>

      {/* Today's Harvest-Ready Blocks */}
      <section
        aria-label={t('field.harvestReady')}
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#111827]"
      >
        <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
          <Sprout className="h-4 w-4 text-emerald-600" />
          {t('field.harvestReady')} ({harvestReady.length})
        </h2>
        <ul className="mt-2.5 divide-y divide-slate-100 dark:divide-slate-800">
          {harvestReady.map((b) => (
            <li key={b.id} className="flex min-h-[44px] items-center justify-between py-2 text-xs">
              <div>
                <span className="font-mono font-bold text-slate-900 dark:text-white">{b.id}</span>
                <span className="ml-2 text-slate-500">Z{String(b.zone).padStart(2, '0')} · {b.estimatedDat} DAT</span>
              </div>
              <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                {(b.effectiveHarvestKg / 1000).toFixed(2)} t
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* High-Risk Alerts */}
      <section
        aria-label={t('field.alerts')}
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#111827]"
      >
        <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
          <AlertTriangle className="h-4 w-4 text-amber-600" />
          {t('field.alerts')} ({highRiskAlerts.length})
        </h2>
        {highRiskAlerts.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">{t('field.noAlerts')}</p>
        ) : (
          <ul className="mt-2.5 divide-y divide-slate-100 dark:divide-slate-800">
            {highRiskAlerts.map((b) => (
              <li key={b.id} className="flex min-h-[44px] items-center justify-between py-2 text-xs">
                <div>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">{b.id}</span>
                  <span className="ml-2 text-slate-500">Z{String(b.zone).padStart(2, '0')} · Surv {b.effectiveSurvivalPct}%</span>
                </div>
                <span className="rounded-md bg-orange-100 px-2 py-0.5 font-mono text-[11px] font-bold text-orange-950 dark:bg-orange-500/25 dark:text-orange-200">
                  {b.pestRiskScore}/100
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
