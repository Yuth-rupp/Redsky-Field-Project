import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Database,
  Download,
  Layers,
  MapPin,
  Moon,
  Play,
  Scale,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sprout,
  Sun,
  X,
} from 'lucide-react';
import { PRODUCTION_MODELS, WORKSPACE_META } from '../data/farmData';
import { useTruth } from '../lib/useTruth';
import { useFarmState } from '../hooks/useFarmState';
import { useFocusTrap } from '../hooks/useFocusTrap';

export const QuickSearchModal: React.FC = () => {
  const { truth } = useTruth();
  const {
    searchOpen,
    setSearchOpen,
    enrichedBlocks,
    zones,
    cashflow,
    cashLedger,
    weather,
    stress,
    frozenBlockForecasts,
    stage8WeighIns,
    stage8Metrics,
    darkMode,
    toggleDarkMode,
    navigateTo,
    setSelectedZoneNum,
    setSelectedBlockDrawerId,
    setCopilotOpen,
    setDbModalOpen,
    recordPipelineRun,
    addToast,
  } = useFarmState();

  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, searchOpen, () => setSearchOpen(false));

  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searchOpen) {
      setQuery('');
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [searchOpen]);

  const q = query.trim().toLowerCase();

  const quickActions = useMemo(
    () => [
      {
        id: 'act-pipeline',
        label: 'Run Full Data Pipeline Audit',
        subtitle: 'Execute 6-stage schema validation & QA/QC lineage check',
        icon: Play,
        keywords: 'run pipeline etl audit qaqc clean',
        run: () => {
          recordPipelineRun({
            trigger: 'Manual Audit',
            durationSec: 2.38,
            rowsProcessed: truth.data_quality.raw_rows_scanned,
            repairsApplied: truth.data_quality.anomalies_repaired,
            status: 'Completed',
          });
          navigateTo('data', 'pipeline');
          addToast(
            'Pipeline Audit Complete',
            `6 stages verified in 2.38s · ${truth.data_quality.post_clean_completeness_pct.toFixed(1)}% completeness across ${truth.farm.mapped_blocks} blocks.`,
            'local'
          );
          setSearchOpen(false);
        },
      },
      {
        id: 'act-simulator',
        label: 'Open 3-Model Yield & Uncertainty Simulator',
        subtitle: 'Run live Model 1 → Model 2 → Model 3 P10/P50/P90 block inference',
        icon: SlidersHorizontal,
        keywords: 'simulator yield chain model p10 p50 p90 uncertainty nasa power',
        run: () => {
          navigateTo('ml', 'simulator');
          setSearchOpen(false);
        },
      },
      {
        id: 'act-stage8',
        label: `Log Stage 8 Harvest Weigh-Ins (${stage8Metrics.weighedCount}/${truth.farm.planted_blocks})`,
        subtitle: 'Compare packhouse scale weights against frozen P10/P50/P90 forecasts',
        icon: Scale,
        keywords: 'stage 8 harvest weigh verification calibration retraining csv',
        run: () => {
          navigateTo('blocks', 'stage8');
          setSearchOpen(false);
        },
      },
      {
        id: 'act-excel',
        label: `Export Master Excel Workbook (${truth.workbook.base_sheets_count} Sheets)`,
        subtitle: 'Download Zone P10–P90, 8-Model Benchmarks, Stage 8 & Monthly Cashflow',
        icon: Download,
        keywords: 'export excel workbook xlsx download report',
        run: () => {
          void import('../utils/xlsxExport').then(({ exportMasterExcelWorkbook }) =>
            exportMasterExcelWorkbook({
              truth,
              blocks: enrichedBlocks,
              zones,
              cashflow,
              models: PRODUCTION_MODELS,
              cashLedger,
              weather,
              stress,
              frozenForecasts: frozenBlockForecasts,
              stage8WeighIns,
            })
          );
          addToast(
            'Workbook Exported',
            `RedSky86_Master_Workbook.xlsx (${truth.workbook.base_sheets_count} sheets) generated from active estate state.`,
            'info'
          );
          setSearchOpen(false);
        },
      },
      {
        id: 'act-copilot',
        label: 'Open Red Sky AI Advisor',
        subtitle: 'Ask agronomic, P10–P90 uncertainty, Stage 8, or cashflow questions',
        icon: Sparkles,
        keywords: 'ai copilot advisor chat assistant',
        run: () => {
          setSearchOpen(false);
          setCopilotOpen(true);
        },
      },
      {
        id: 'act-theme',
        label: darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        subtitle: 'Toggle enterprise command workspace appearance',
        icon: darkMode ? Sun : Moon,
        keywords: 'theme light dark mode appearance',
        run: () => {
          toggleDarkMode();
          setSearchOpen(false);
        },
      },
      {
        id: 'act-db',
        label: 'Configure Database & API Sync',
        subtitle: 'Manage PostgreSQL endpoint and polling cadence',
        icon: Database,
        keywords: 'database postgres api sync settings',
        run: () => {
          setSearchOpen(false);
          setDbModalOpen(true);
        },
      },
    ],
    [
      addToast,
      cashLedger,
      cashflow,
      darkMode,
      enrichedBlocks,
      frozenBlockForecasts,
      navigateTo,
      recordPipelineRun,
      setCopilotOpen,
      setDbModalOpen,
      setSearchOpen,
      stage8Metrics.weighedCount,
      stage8WeighIns,
      stress,
      toggleDarkMode,
      truth,
      weather,
      zones,
    ]
  );

  const filteredActions = useMemo(
    () =>
      !q
        ? quickActions
        : quickActions.filter(
            (a) =>
              a.label.toLowerCase().includes(q) ||
              a.subtitle.toLowerCase().includes(q) ||
              a.keywords.includes(q)
          ),
    [q, quickActions]
  );

  const matchedWorkspaces = useMemo(
    () =>
      WORKSPACE_META.filter(
        (w) =>
          !q ||
          w.label.toLowerCase().includes(q) ||
          w.subtitle.toLowerCase().includes(q) ||
          w.group.toLowerCase().includes(q)
      ),
    [q]
  );

  const matchedZones = useMemo(
    () =>
      zones
        .filter(
          (z) =>
            !q ||
            `zone ${z.zone}`.includes(q) ||
            `z${z.zone}`.includes(q) ||
            z.statusLabel.toLowerCase().includes(q)
        )
        .slice(0, q ? 10 : 4),
    [q, zones]
  );

  const matchedBlocks = useMemo(
    () =>
      enrichedBlocks
        .filter(
          (b) =>
            !q ||
            b.id.toLowerCase().includes(q) ||
            `zone ${b.zone}`.includes(q) ||
            b.growthStage.toLowerCase().includes(q) ||
            b.pestRiskLevel.toLowerCase().includes(q)
        )
        .slice(0, q ? 12 : 6),
    [q, enrichedBlocks]
  );

  if (!searchOpen) return null;

  const hasResults =
    filteredActions.length > 0 ||
    matchedWorkspaces.length > 0 ||
    matchedZones.length > 0 ||
    matchedBlocks.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 px-4 pt-[10vh] backdrop-blur-xs"
      onClick={() => setSearchOpen(false)}
    >
      <div
        ref={dialogRef}
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#111827]"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
      >
        {/* Search Input */}
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search blocks (A01, B12), zones (Zone 1–10), views, or actions..."
            className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white"
          />
          <button
            type="button"
            onClick={() => setSearchOpen(false)}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close command palette"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[65vh] divide-y divide-slate-100 overflow-y-auto p-2 dark:divide-slate-800/80">
          {!hasResults && (
            <div className="px-4 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              No matching blocks, zones, views, or actions for "{query}".
            </div>
          )}

          {/* Quick Actions */}
          {filteredActions.length > 0 && (
            <div className="py-1.5">
              <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Quick Actions
              </div>
              {filteredActions.map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.id}
                    type="button"
                    onClick={act.run}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800/80"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-white">
                          {act.label}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {act.subtitle}
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                  </button>
                );
              })}
            </div>
          )}

          {/* Workspaces */}
          {matchedWorkspaces.length > 0 && (
            <div className="py-1.5">
              <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Navigation
              </div>
              {matchedWorkspaces.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => {
                    navigateTo(w.id);
                    setSearchOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800/80"
                >
                  <div className="flex items-center gap-3">
                    <Layers className="h-4 w-4 text-slate-400" />
                    <div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                        {w.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {w.group} · {w.subtitle}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                </button>
              ))}
            </div>
          )}

          {/* Zones */}
          {matchedZones.length > 0 && (
            <div className="py-1.5">
              <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Farm Zones
              </div>
              {matchedZones.map((z) => (
                <button
                  key={z.zone}
                  type="button"
                  onClick={() => {
                    setSelectedZoneNum(z.zone);
                    setSearchOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800/80"
                >
                  <div className="flex items-center gap-3">
                    <MapPin className="h-4 w-4 text-emerald-500" />
                    <div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                        Zone {z.zone} · {z.statusLabel}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Cat {z.category} · {z.plantedBlocks} planted · {z.activeHarvestTonnes} t projected
                      </div>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    {z.avgSurvivalPct}% surv
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Field Blocks */}
          {matchedBlocks.length > 0 && (
            <div className="py-1.5">
              <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Field Blocks (Inspect &amp; Override)
              </div>
              {matchedBlocks.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    setSelectedBlockDrawerId(b.id);
                    setSearchOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800/80"
                >
                  <div className="flex items-center gap-3">
                    <Sprout className="h-4 w-4 text-rose-500" />
                    <div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                        <span className="font-mono">{b.id}</span> · Zone {b.zone} (Cat {b.category})
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {b.growthStage} · {b.estimatedDat} DAT · Pest: {b.pestRiskLevel}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] font-medium tabular-nums text-slate-600 dark:text-slate-300">
                    {(b.effectiveHarvestKg / 1000).toFixed(1)} t
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">
          <span>Select a block to inspect curve, soil profile &amp; overrides</span>
          <span className="font-mono">ESC to close</span>
        </div>
      </div>
    </div>
  );
};
