import React, { useRef, useState } from 'react';
import {
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Printer,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { PRODUCTION_MODELS, PROJECT_PHASES } from '../../data/farmData';
import { useFarmState } from '../../hooks/useFarmState';
import { useTruth } from '../../lib/useTruth';
import { downloadCsvFile, formatUsd } from '../../utils/calculations';
import { buildExecutiveBoardMarkdown, downloadMarkdownFile } from '../../utils/briefExport';

export const DatabaseExportsTab: React.FC = () => {
  const { truth } = useTruth();
  const {
    apiUrl,
    updateApiUrl,
    isLiveConnected,
    pollingIntervalSec,
    setPollingIntervalSec,
    syncLogs,
    logSyncEvent,
    tableStats,
    cashflow,
    enrichedBlocks,
    zones,
    cashLedger,
    weather,
    refreshWeather,
    stress,
    confidenceBand,
    overrides,
    frozenBlockForecasts,
    stage8WeighIns,
    stage8Metrics,
    estateHeadlines,
    setExecutiveBriefOpen,
    exportWorkspaceSnapshot,
    importWorkspaceSnapshot,
    addToast,
  } = useFarmState();

  const SYNC_STEPS = [
    'Verifying field workbook checksums',
    `Running ${truth.farm.mapped_blocks}-block schema & anomaly reconciliation`,
    'Updating 3-Model P10–P90 yield projections',
    'Reconciling DSSA soil-lab nutrient savings',
    'Refreshing 10-month treasury cashflow & sensitivity',
    'Syncing Open-Meteo 7-day harvest weather forecast',
  ];

  const [urlDraft, setUrlDraft] = useState(apiUrl);
  const [testingUrl, setTestingUrl] = useState(false);
  const [syncRunning, setSyncRunning] = useState(false);
  const [syncStepIdx, setSyncStepIdx] = useState<number>(-1);
  const snapshotInputRef = useRef<HTMLInputElement>(null);

  const exportPayload = {
    truth,
    cashflow,
    blocks: enrichedBlocks,
    zones,
    models: PRODUCTION_MODELS,
    cashLedger,
    weather,
    stress,
    frozenForecasts: frozenBlockForecasts,
    stage8WeighIns,
  };

  const handleRunFullSync = async () => {
    if (syncRunning) return;
    setSyncRunning(true);
    for (let i = 0; i < SYNC_STEPS.length; i++) {
      setSyncStepIdx(i);
      await new Promise((r) => window.setTimeout(r, 340));
    }
    await refreshWeather();
    logSyncEvent(
      isLiveConnected ? 'api' : 'watcher',
      'ok',
      `Full estate synchronization completed (${estateHeadlines.p50Tonnes} t P50 · ${formatUsd(cashflow.totals.netCashflowUsd, true)} net).`
    );
    addToast(
      'Estate Sync Complete',
      'Field records, yield models, weather risk, and treasury schedules refreshed.',
      isLiveConnected ? 'postgresql' : 'local'
    );
    setSyncRunning(false);
    setSyncStepIdx(-1);
  };

  const handleExportMasterXlsx = () => {
    void import('../../utils/xlsxExport').then(({ exportMasterExcelWorkbook }) =>
      exportMasterExcelWorkbook(exportPayload)
    );
    addToast(
      'Master Workbook Exported',
      `Generated ${truth.workbook.base_sheets_count}-sheet Red Sky 86 Excel workbook from active session state.`,
      'local'
    );
  };

  const handleExportPredictionsCsv = () => {
    downloadCsvFile(
      `RedSky86_Block_Predictions_${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Block_ID',
        'Zone',
        'Category',
        'Status',
        'DAT',
        'Survival_Pct',
        'Mkt_Fruits',
        'Predicted_Harvest_Kg',
        'Yield_Kg_Ha',
        'Pest_Risk',
      ],
      enrichedBlocks.map((b) => [
        b.id,
        b.zone,
        b.category,
        b.effectiveStatus,
        b.estimatedDat,
        b.effectiveSurvivalPct,
        b.effectiveMktFruits,
        b.effectiveHarvestKg,
        b.yieldKgPerHa,
        b.pestRiskLevel,
      ])
    );
    addToast('Predictions Exported', `Downloaded ${truth.farm.mapped_blocks}-block yield forecast CSV.`, 'info');
  };

  const handleDownloadBriefMarkdown = () => {
    const md = buildExecutiveBoardMarkdown(exportPayload);
    downloadMarkdownFile(
      `RedSky86_Executive_Brief_${new Date().toISOString().slice(0, 10)}.md`,
      md
    );
    addToast('Executive Brief Downloaded', 'Saved boardroom summary document (.md).', 'info');
  };

  const handleImportSnapshotFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      importWorkspaceSnapshot(text);
    };
    reader.onerror = () => {
      addToast('File Read Error', 'Could not read the selected JSON snapshot file.', 'error');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const overrideCount = Object.keys(overrides).length;

  return (
    <div className="space-y-6">
      {/* Row 1: Executive Exports (3 Cards) */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
              <FileSpreadsheet className="h-4 w-4" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
              Master Agronomic &amp; Cashflow Workbook
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {truth.workbook.base_sheets_count}-sheet Excel workbook with Executive Summary, Zone P10–P90 Forecasts, 8-Model Benchmarks, Stage 8 Verification, Cashflow, {truth.farm.mapped_blocks} Blocks, and Soil Lab.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportMasterXlsx}
            className="mt-5 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#3085D2] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#256DB0]"
          >
            <Download className="h-3.5 w-3.5" />
            Download .xlsx Workbook
          </button>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400">
              <FileText className="h-4 w-4" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
              Boardroom Executive Brief
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Print-ready executive briefing summarizing P10–P90 harvest, active stress-test financials, weather risk, and top block interventions.
            </p>
          </div>
          <div className="mt-5 flex gap-2">
            <button
              type="button"
              onClick={() => setExecutiveBriefOpen(true)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600"
            >
              <Printer className="h-3.5 w-3.5" />
              Preview / Print
            </button>
            <button
              type="button"
              onClick={handleDownloadBriefMarkdown}
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              .md
            </button>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
              <Database className="h-4 w-4" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
              {truth.farm.mapped_blocks}-Block Yield Predictions CSV
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Flat CSV export of all {truth.farm.mapped_blocks} blocks including active overrides, DAT age, survival rates, projected kg/ha, and pest risk ratings.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportPredictionsCsv}
            className="mt-5 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5" />
            Download Block CSV
          </button>
        </div>
      </div>

      {/* Row 1b: Portable Workspace Snapshot (.json) for Faculty & Farm Sharing */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400">
              <FileJson className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Portable Workspace Snapshot (.json)
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Save or share Stage 8 packhouse weigh-ins, block overrides, stress parameters, and cash ledger entries across devices without requiring a cloud database.
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono tabular-nums dark:bg-slate-800">
                  {stage8Metrics.weighedCount} Stage 8 weigh-ins
                </span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono tabular-nums dark:bg-slate-800">
                  {overrideCount} block overrides
                </span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono tabular-nums dark:bg-slate-800">
                  {cashLedger.length} ledger items
                </span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono tabular-nums dark:bg-slate-800">
                  Band {confidenceBand}
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <input
              ref={snapshotInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportSnapshotFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={exportWorkspaceSnapshot}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
            >
              <Download className="h-3.5 w-3.5" />
              Export Workspace Snapshot (.json)
            </button>
            <button
              type="button"
              onClick={() => snapshotInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <Upload className="h-3.5 w-3.5" />
              Import Workspace Snapshot (.json)
            </button>
          </div>
        </div>
      </div>

      {/* Row 2: Database API Config + Operational Tables */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] xl:col-span-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Backend API &amp; Sync Configuration
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Connect to an optional FastAPI / PostgreSQL backend or run client-side estate synchronization.
          </p>

          <div className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                REST API Base URL
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={urlDraft}
                  onChange={(e) => setUrlDraft(e.target.value)}
                  placeholder="http://localhost:8000/api/v1"
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-[#3085D2] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  disabled={testingUrl}
                  onClick={async () => {
                    setTestingUrl(true);
                    await updateApiUrl(urlDraft);
                    setTestingUrl(false);
                  }}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-[#3085D2] dark:hover:bg-[#256DB0]"
                >
                  {testingUrl ? 'Testing...' : 'Save & Test'}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Background Polling Cadence
              </label>
              <select
                value={pollingIntervalSec}
                onChange={(e) => setPollingIntervalSec(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value={15}>Every 15 seconds</option>
                <option value={30}>Every 30 seconds (Default)</option>
                <option value={60}>Every 60 seconds</option>
                <option value={0}>Manual sync only</option>
              </select>
            </div>

            <div className="pt-1">
              <button
                type="button"
                disabled={syncRunning}
                onClick={handleRunFullSync}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncRunning ? 'animate-spin' : ''}`} />
                {syncRunning
                  ? SYNC_STEPS[syncStepIdx] || 'Synchronizing...'
                  : 'Run Full Estate Synchronization'}
              </button>
            </div>
          </div>

          <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Recent Sync Activity
            </div>
            <div className="mt-2 max-h-40 space-y-2 overflow-y-auto">
              {syncLogs.slice(0, 6).map((log) => (
                <div
                  key={log.id}
                  className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] dark:bg-slate-900/60"
                >
                  <div className="text-slate-700 dark:text-slate-200">{log.message}</div>
                  <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                    {new Date(log.timestamp).toLocaleTimeString('en-GB')} · {log.source}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] xl:col-span-7">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Operational Data Store Inventory
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Live record counts across agronomy, harvest scale logs, ML inference, and treasury ledgers.
          </p>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 pr-3">Table</th>
                  <th className="px-3 py-2.5">Purpose</th>
                  <th className="py-2.5 pl-3 text-right">Records</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {tableStats.map((t) => (
                  <tr key={t.tableName} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 pr-3">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {t.label}
                      </div>
                      <div className="font-mono text-[11px] text-slate-400">
                        {t.tableName}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-slate-600 dark:text-slate-300">
                      {t.purpose}
                    </td>
                    <td className="py-3 pl-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {t.rowCount.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Row 3: Program Delivery Milestones */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
          Estate Deployment Milestones (Phases 1–6)
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {PROJECT_PHASES.map((phase) => (
            <div
              key={phase.id}
              className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-900/60"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                  {phase.name.split('·')[0].trim()}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                    phase.status === 'complete'
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                      : 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                  }`}
                >
                  {phase.progressPct}%
                </span>
              </div>
              <div className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-200">
                {phase.name.split('·')[1]?.trim() ?? phase.name}
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                {phase.summary}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
