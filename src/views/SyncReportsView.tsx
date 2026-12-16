import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Database,
  Download,
  FileSpreadsheet,
  Printer,
  RefreshCw,
  Server,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { HelpPopover } from '../components/HelpPopover';
import { PROJECT_PHASES } from '../data/farmData';
import type {
  BlockOverride,
  CashflowResult,
  FarmBlock,
  ViewMode,
  ZoneMetrics,
} from '../data/farmTypes';
import { downloadCsvFile, formatUsd } from '../utils/calculations';

interface SyncReportsViewProps {
  backendUrl: string;
  onChangeBackendUrl: (url: string) => void;
  isLiveConnected: boolean;
  onTestConnection: (overrideUrl?: string) => Promise<boolean>;
  onOpenDbModal: () => void;
  onDownloadMasterWorkbook: () => Promise<void>;
  lastSyncMessage: string;
  blocks: FarmBlock[];
  overrides: Record<string, BlockOverride>;
  zones: ZoneMetrics[];
  cashflow: CashflowResult;
  viewMode: ViewMode;
}

export const SyncReportsView: React.FC<SyncReportsViewProps> = ({
  backendUrl,
  onChangeBackendUrl,
  isLiveConnected,
  onTestConnection,
  onOpenDbModal,
  onDownloadMasterWorkbook,
  lastSyncMessage,
  blocks,
  overrides,
  zones,
  cashflow,
  viewMode,
}) => {
  const [testing, setTesting] = useState(false);
  const [downloadingMaster, setDownloadingMaster] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const handleTest = async () => {
    setTesting(true);
    await onTestConnection(backendUrl);
    setTesting(false);
  };

  const handleMasterExport = async () => {
    setDownloadingMaster(true);
    await onDownloadMasterWorkbook();
    setExportNotice(
      isLiveConnected
        ? 'Downloaded 6-Tab Master Excel Workbook from PostgreSQL (GET /exports/workbook).'
        : 'Downloaded 6-Tab Master Workbook generated from your active local session (offline fallback).'
    );
    setDownloadingMaster(false);
  };

  const handleExportBlocksCsv = () => {
    const headers = [
      'block_id',
      'zone',
      'category',
      'status',
      'planting_date',
      'area_ha',
      'survival_pct',
      'mkt_fruits_per_plant',
      'sfv_cm3',
      'yri_pct',
      'forecast_tier',
      'base_harvest_kg',
      'logged_actual_kg',
      'simulated_idle',
    ];
    const rows = blocks.map((b) => {
      const ov = overrides[b.id];
      return [
        b.id,
        b.zone,
        `Category_${b.category}`,
        b.status,
        b.plantingDate,
        b.areaHa,
        b.survivalPct,
        b.mktFruits,
        b.sfvCm3,
        b.yriPct,
        b.forecastTier,
        b.harvestKgBase,
        ov?.actualHarvestKg ?? '',
        ov?.simulatePlanting ? 'YES' : 'NO',
      ];
    });
    downloadCsvFile('RedSky86_113_Blocks_Forecast.csv', headers, rows);
    setExportNotice('Downloaded RedSky86_113_Blocks_Forecast.csv (113 blocks with your live logs).');
  };

  const handleExportCashflowCsv = () => {
    const headers = [
      'month',
      'blocks_planted',
      'ha_planted',
      'gross_harvest_tonnes',
      'salable_harvest_tonnes',
      'accrued_revenue_usd',
      'cash_inflow_usd',
      'total_outflow_usd',
      'net_cashflow_usd',
      'cumulative_treasury_usd',
      'soil_savings_usd',
    ];
    const rows = cashflow.monthlyRows.map((r) => [
      r.month,
      r.blocksPlanted,
      r.haPlanted,
      r.grossHarvestTonnes,
      r.salableHarvestTonnes,
      r.accruedRevenueUsd,
      r.cashInflowUsd,
      r.totalOutflowUsd,
      r.netCashflowUsd,
      r.cumulativeCashUsd,
      r.soilSavingsUsd,
    ]);
    downloadCsvFile('RedSky86_Monthly_Cashflow_Schedule.csv', headers, rows);
    setExportNotice('Downloaded RedSky86_Monthly_Cashflow_Schedule.csv (reconciled to active scenario).');
  };

  const handleExportZonesCsv = () => {
    const headers = [
      'zone',
      'category',
      'planted_blocks',
      'idle_blocks',
      'active_area_ha',
      'avg_survival_pct',
      'avg_mkt_fruits',
      'active_harvest_tonnes',
      'idle_potential_tonnes',
      'gross_revenue_usd',
      'status',
    ];
    const rows = zones.map((z) => [
      z.zone,
      `Category_${z.category}`,
      z.plantedBlocks,
      z.idleBlocks,
      z.activeAreaHa,
      z.avgSurvivalPct,
      z.avgMktFruits,
      z.activeHarvestTonnes,
      z.idlePotentialTonnes,
      z.grossRevenueUsd,
      z.statusLabel,
    ]);
    downloadCsvFile('RedSky86_Zone_Summary.csv', headers, rows);
    setExportNotice('Downloaded RedSky86_Zone_Summary.csv (Zones 1–10 performance table).');
  };

  const handlePrintExecutive = () => {
    setExportNotice('Opening print-friendly Executive Summary layout...');
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Dual-Mode Backend Sync Status Bar */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                isLiveConnected
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-400'
              }`}
            >
              {isLiveConnected ? <Wifi className="h-5 w-5" /> : <WifiOff className="h-5 w-5" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {isLiveConnected ? 'PostgreSQL Connected (FastAPI + SSE Stream)' : 'Offline Snapshot Mode (Browser Live Engine)'}
                  </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                {lastSyncMessage}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenDbModal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Database className="h-3.5 w-3.5 text-[#0F3D2E] dark:text-emerald-400" />
              <span>6 PostgreSQL Tables</span>
            </button>
            <HelpPopover
              viewMode={viewMode}
              guide={{
                title: 'PostgreSQL + FastAPI Sync vs. Offline Snapshot',
                what: 'Connects to your PostgreSQL + FastAPI backend (VITE_API_URL, default http://127.0.0.1:8050/api/v1) for live database persistence and SSE updates, or runs 100% offline in the browser.',
                why: 'Ensures farm managers and investors can present or test scenarios anywhere—even without a backend server running—with zero broken screens.',
                action: 'Click "6 PostgreSQL Tables" to inspect schema row counts or enter your API URL and click "Test & Sync Backend".',
              }}
            />
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-end dark:border-slate-800">
          <div className="flex-1">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <Server className="h-3.5 w-3.5 text-slate-400" />
              <span>PostgreSQL + FastAPI Endpoint (VITE_API_URL)</span>
            </label>
            <input
              type="url"
              value={backendUrl}
              onChange={(e) => onChangeBackendUrl(e.target.value)}
              placeholder="http://127.0.0.1:8050/api/v1"
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#0F3D2E] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <button
            type="button"
            onClick={handleTest}
            disabled={testing}
            className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#0F3D2E] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#14533E] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${testing ? 'animate-spin' : ''}`} />
            <span>{testing ? 'Checking Endpoint...' : 'Test & Sync Backend'}</span>
          </button>
        </div>
      </section>

      {/* 1-Click Export Center */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              1-Click Export Center (6-Tab Excel &amp; CSV Schedules)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Export the 6-tab Master Excel workbook via <code className="font-mono">GET /exports/workbook</code> (with offline 6-tab fallback) or clean CSV schedules
            </p>
          </div>
          <HelpPopover
            viewMode={viewMode}
            guide={{
              title: '1-Click Export Center',
              what: 'Downloads the full 6-tab Master Excel Workbook directly from PostgreSQL when connected—or builds a 6-tab Excel workbook right in your browser offline.',
              why: 'Makes it effortless to drop updated forecasts, cashflow tables, stress tests, and ledger entries into board decks or bank credit memos.',
              action: 'Click "6-Tab Master Workbook" for the full multi-sheet package, or pick an individual CSV schedule.',
            }}
          />
        </div>

        {/* Featured 6-Tab Master Excel Workbook Banner */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#0F3D2E]/25 bg-emerald-50/50 p-4 dark:border-emerald-800 dark:bg-emerald-950/30">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0F3D2E] text-white dark:bg-emerald-600">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                6-Tab Master Excel Workbook (GET /exports/workbook)
              </div>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                Includes Executive KPIs, 10-Zone Summary, 113-Block Forecasts, 10-Month Cashflow, 5×5 Stress Matrix, and Actual Cash Ledger.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleMasterExport}
            disabled={downloadingMaster}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F3D2E] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#14533E] disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            <span>
              {downloadingMaster
                ? 'Generating Workbook...'
                : isLiveConnected
                ? 'Download from PostgreSQL (.xlsx)'
                : 'Download 6-Tab Workbook (Offline)'}
            </span>
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <button
            type="button"
            onClick={handleExportBlocksCsv}
            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-left transition-colors hover:border-[#0F3D2E] hover:bg-white dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-emerald-500"
          >
            <div>
              <FileSpreadsheet className="h-5 w-5 text-[#0F3D2E] dark:text-emerald-400" />
              <div className="mt-2.5 text-sm font-bold text-slate-900 dark:text-white">
                113-Block Forecasts (.csv)
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                All 98 planted + 15 idle blocks, survival %, ML tiers, and your actual harvest logs.
              </p>
            </div>
            <div className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#0F3D2E] dark:text-emerald-400">
              <Download className="h-3.5 w-3.5" />
              <span>Download CSV</span>
            </div>
          </button>

          <button
            type="button"
            onClick={handleExportCashflowCsv}
            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-left transition-colors hover:border-[#0F3D2E] hover:bg-white dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-emerald-500"
          >
            <div>
              <FileSpreadsheet className="h-5 w-5 text-[#0D9488]" />
              <div className="mt-2.5 text-sm font-bold text-slate-900 dark:text-white">
                Monthly Cashflow (.csv)
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                10-month inflows, OPEX outflows, treasury balance ({formatUsd(cashflow.totals.endingCashUsd, true)} end).
              </p>
            </div>
            <div className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488]">
              <Download className="h-3.5 w-3.5" />
              <span>Download CSV</span>
            </div>
          </button>

          <button
            type="button"
            onClick={handleExportZonesCsv}
            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-left transition-colors hover:border-[#0F3D2E] hover:bg-white dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-emerald-500"
          >
            <div>
              <FileSpreadsheet className="h-5 w-5 text-amber-600 dark:text-amber-400" />
              <div className="mt-2.5 text-sm font-bold text-slate-900 dark:text-white">
                10-Zone Rollup (.csv)
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Zone-by-zone survival, fruit set, active tonnage, idle capacity, and revenue.
              </p>
            </div>
            <div className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
              <Download className="h-3.5 w-3.5" />
              <span>Download CSV</span>
            </div>
          </button>

          <button
            type="button"
            onClick={handlePrintExecutive}
            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-left transition-colors hover:border-[#0F3D2E] hover:bg-white dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-emerald-500"
          >
            <div>
              <Printer className="h-5 w-5 text-[#C84B31]" />
              <div className="mt-2.5 text-sm font-bold text-slate-900 dark:text-white">
                Executive Summary (Print / PDF)
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Print or Save as PDF for investor briefings and academic defense handouts.
              </p>
            </div>
            <div className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#C84B31]">
              <Printer className="h-3.5 w-3.5" />
              <span>Open Print View</span>
            </div>
          </button>
        </div>

        {exportNotice && (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
            {exportNotice}
          </div>
        )}
      </section>

      {/* Project Progress Tracker (Phases 1–6) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Enterprise Rollout &amp; Project Progress Tracker
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Phases 1–5 are 100% verified complete · Phase 6 field harvest calibration &amp; 15-block expansion currently at 35% weighted
            </p>
          </div>
          <div className="font-mono text-xs font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
            5 / 6 Complete · Phase 6 Active
          </div>
        </div>

        <div className="mt-4 space-y-4">
          {PROJECT_PHASES.map((phase) => (
            <div key={phase.id} className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  {phase.status === 'complete' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Clock className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  )}
                  <span className="font-bold text-slate-900 dark:text-white">{phase.name}</span>
                </div>
                <span
                  className={`font-mono font-bold tabular-nums ${
                    phase.status === 'complete'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {phase.progressPct}% {phase.status === 'complete' ? 'Complete' : 'Weighted Active'}
                </span>
              </div>

              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    phase.status === 'complete'
                      ? 'bg-[#0F3D2E] dark:bg-emerald-500'
                      : 'bg-amber-500'
                  }`}
                  style={{ width: `${phase.progressPct}%` }}
                />
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-400">{phase.summary}</p>

              {/* Phase 6 Subtasks */}
              {phase.subtasks && (
                <div className="mt-3 grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                  {phase.subtasks.map((sub) => (
                    <div
                      key={sub.label}
                      className="rounded-lg border border-amber-200/80 bg-amber-50/40 p-3.5 dark:border-amber-900/60 dark:bg-amber-950/20"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-900 dark:text-white">{sub.label}</span>
                        <span className="font-mono font-bold text-amber-800 tabular-nums dark:text-amber-300">
                          {sub.pct}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-amber-100 dark:bg-amber-950">
                        <div
                          className="h-full rounded-full bg-amber-500"
                          style={{ width: `${sub.pct}%` }}
                        />
                      </div>
                      <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                        {sub.detail}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
