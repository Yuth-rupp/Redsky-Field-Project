import React, { useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  Database,
  Download,
  FileJson,
  FlaskConical,
  Lock,
  RotateCcw,
  Save,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import { KpiCard } from '../KpiCard';
import { QuickWeighInForm } from '../QuickWeighInForm';
import { DEFAULT_CALIBRATION_PARAMS } from '../../lib/calibration';
import { BUNDLED_LEARNING_CURVE } from '../../lib/mlArtifactsLoader';
import { useTruth } from '../../lib/useTruth';
import { useFarmState } from '../../hooks/useFarmState';
import { downloadCsvFile } from '../../utils/calculations';

type Stage8Mode = 'ledger' | 'calibration' | 'bayes_ewma' | 'snapshots';

export const Stage8VerificationTab: React.FC = () => {
  const { truth } = useTruth();
  const {
    frozenBlockForecasts,
    stage8WeighIns,
    upsertStage8WeighIn,
    clearStage8WeighIn,
    loadSampleStage8Batch,
    clearAllStage8WeighIns,
    stage8Metrics,
    stage8StorageMode,
    pendingOfflineCount,
    frozenSnapshots,
    activeFrozenSnapshot,
    freezeCurrentForecast,
    activateFrozenSnapshot,
    deleteFrozenSnapshot,
    calibrationParams,
    setCalibrationParams,
    calibrationSummary,
    exportStage8JsonBackup,
    importStage8JsonBackup,
    addToast,
    darkMode,
  } = useFarmState();

  const [mode, setMode] = useState<Stage8Mode>('ledger');
  const [search, setSearch] = useState('');
  const [zoneFilter, setZoneFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'WEIGHED' | 'UNWEIGHED'>('ALL');
  const [drafts, setDrafts] = useState<Record<string, { kg: string; date: string }>>({});
  const [snapLabel, setSnapLabel] = useState('');
  const [snapNote, setSnapNote] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const jsonBackupRef = useRef<HTMLInputElement>(null);

  const filteredBlocks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return frozenBlockForecasts.filter((f) => {
      const weighed = Boolean(stage8WeighIns[f.blockId]?.actualHarvestKg);
      if (statusFilter === 'WEIGHED' && !weighed) return false;
      if (statusFilter === 'UNWEIGHED' && weighed) return false;
      if (zoneFilter !== 'ALL' && String(f.zone) !== zoneFilter) return false;
      if (q && !f.blockId.toLowerCase().includes(q) && !`z${f.zone}`.includes(q)) return false;
      return true;
    });
  }, [frozenBlockForecasts, stage8WeighIns, search, zoneFilter, statusFilter]);

  const calibrationSeries = useMemo(
    () =>
      frozenBlockForecasts
        .filter((f) => stage8WeighIns[f.blockId]?.actualHarvestKg > 0)
        .map((f) => {
          const w = stage8WeighIns[f.blockId];
          return {
            blockId: f.blockId,
            p50THa: f.p50THa,
            actualTHa: Number((w.actualHarvestKg / f.areaHa / 1000).toFixed(2)),
          };
        }),
    [frozenBlockForecasts, stage8WeighIns]
  );

  const zoneChartData = useMemo(
    () =>
      calibrationSummary.zoneEstimates.map((z) => ({
        zoneCode: z.zoneCode,
        n: z.n,
        rawRatio: z.rawMeanRatio ?? z.posteriorMultiplier,
        posteriorMultiplier: z.posteriorMultiplier,
        hasSamples: z.n > 0,
      })),
    [calibrationSummary.zoneEstimates]
  );

  const handleSaveRow = (blockId: string) => {
    const existing = stage8WeighIns[blockId];
    const draft = drafts[blockId];
    const kgStr = draft?.kg ?? (existing ? String(existing.actualHarvestKg) : '');
    const dateStr = draft?.date ?? existing?.harvestDate ?? new Date().toISOString().slice(0, 10);
    const kg = Number(kgStr);
    if (!Number.isFinite(kg) || kg <= 0) {
      addToast('Enter Valid Weight', 'Please enter a positive harvest weight in kg.', 'error');
      return;
    }
    upsertStage8WeighIn(
      { blockId, actualHarvestKg: Math.round(kg), harvestDate: dateStr },
      'manual'
    );
  };

  const retrainThreshold = BUNDLED_LEARNING_CURVE.retraining_threshold_blocks;
  const retrainingReady = stage8Metrics.weighedCount >= retrainThreshold;

  const handleExportActualCsv = () => {
    downloadCsvFile(
      'weighins_for_retraining.csv',
      [
        'block_id',
        'zone',
        'area_ha',
        'frozen_p10_kg',
        'frozen_p50_kg',
        'frozen_p90_kg',
        'actual_harvest_kg',
        'harvest_date',
        'picker_crew',
        'grade',
        'coverage_status',
        'snapshot_id',
      ],
      frozenBlockForecasts.map((f) => {
        const w = stage8WeighIns[f.blockId];
        const status = !w
          ? 'Unverified'
          : w.actualHarvestKg >= f.p10Kg && w.actualHarvestKg <= f.p90Kg
          ? 'Inside P10-P90'
          : w.actualHarvestKg > f.p90Kg
          ? 'Under-predicted'
          : 'Over-predicted';
        return [
          f.blockId,
          f.zone,
          f.areaHa,
          f.p10Kg,
          f.p50Kg,
          f.p90Kg,
          w ? w.actualHarvestKg : '',
          w ? w.harvestDate : '',
          w?.pickerCrew ?? '',
          w?.grade ?? '',
          status,
          activeFrozenSnapshot?.snapshotId ?? 'LIVE_BASELINE',
        ];
      })
    );
    addToast(
      'Exported weighins_for_retraining.csv',
      `Included ${stage8Metrics.weighedCount} verified weigh-ins alongside ${frozenBlockForecasts.length} frozen P10–P90 forecasts.`,
      'info'
    );
  };

  const handleImportCsv = async (file: File) => {
    try {
      const { parseAndValidateFieldFile } = await import('../../utils/xlsxExport');
      const parsed = await parseAndValidateFieldFile(file);
      let imported = 0;
      const validIds = new Set(frozenBlockForecasts.map((f) => f.blockId));
      for (const row of parsed.previewRows) {
        if (validIds.has(row.blockId) && row.actualHarvestKg && row.actualHarvestKg > 0) {
          upsertStage8WeighIn(
            {
              blockId: row.blockId,
              actualHarvestKg: Math.round(row.actualHarvestKg),
              harvestDate: new Date().toISOString().slice(0, 10),
              notes: `Imported from ${file.name}`,
            },
            'csv'
          );
          imported += 1;
        }
      }
      addToast(
        'Harvest Weigh-Ins Imported',
        `Loaded ${imported} scale weights from ${file.name}.`,
        imported > 0 ? 'local' : 'error'
      );
    } catch {
      addToast('Import Failed', 'Provide a CSV/Excel file with block_id and actual_harvest_kg.', 'error');
    }
  };

  const handleImportBackupJson = async (file: File) => {
    const raw = await file.text();
    importStage8JsonBackup(raw);
  };

  const handleLockForecast = (e: React.FormEvent) => {
    e.preventDefault();
    freezeCurrentForecast(snapLabel, snapNote);
    setSnapLabel('');
    setSnapNote('');
  };

  const ewmaBadge =
    calibrationSummary.ewmaStatus === 'insufficient_data'
      ? {
          label: 'Need ≥ 3 Weigh-Ins',
          classes: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
        }
      : calibrationSummary.ewmaStatus === 'in_control'
      ? {
          label: 'EWMA In Control',
          classes: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
        }
      : calibrationSummary.ewmaStatus === 'under_predicting_drift'
      ? {
          label: 'Drift: Under-Predicting',
          classes: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
        }
      : {
          label: 'Drift: Over-Predicting',
          classes: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
        };

  return (
    <div className="space-y-4">
      {retrainingReady && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/35 dark:text-emerald-100">
          <div>
            <strong>Retraining Ready ({stage8Metrics.weighedCount}/{retrainThreshold}+ blocks verified):</strong>{' '}
            Export verified packhouse weights to re-run <span className="font-mono">python3 ml/run_all.py</span>.
          </div>
          <button
            type="button"
            onClick={handleExportActualCsv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800"
          >
            <Download className="h-3.5 w-3.5" />
            Export for next ML run
          </button>
        </div>
      )}

      {/* Forecast-Before vs Forecast-After Summary Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Forecast Before Calibration</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
            {calibrationSummary.uncalibratedP50TotalTonnes.toLocaleString()} t
          </div>
        </div>
        <div className="rounded-xl border border-[#0072B2]/30 bg-sky-50/40 p-3.5 dark:border-sky-800 dark:bg-sky-950/20">
          <div className="text-[11px] font-medium text-sky-900 dark:text-sky-200">Forecast After Bayesian Update</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
            {calibrationSummary.calibratedP50TotalTonnes.toLocaleString()} t{' '}
            <span className="text-xs font-medium text-[#0072B2] dark:text-sky-300">
              (×{calibrationSummary.farmPosteriorMultiplier.toFixed(3)})
            </span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Progress to Retrain Threshold ({retrainThreshold} blocks)
          </div>
          <div className="mt-1 flex items-center justify-between font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
            <span>{stage8Metrics.weighedCount} / {retrainThreshold}</span>
            <span>{Math.min(100, Math.round((stage8Metrics.weighedCount / Math.max(1, retrainThreshold)) * 100))}%</span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-[#0072B2] transition-all"
              style={{ width: `${Math.min(100, (stage8Metrics.weighedCount / Math.max(1, retrainThreshold)) * 100)}%` }}
            />
          </div>
        </div>
      </div>

      <QuickWeighInForm
        validBlockIds={frozenBlockForecasts.map((f) => f.blockId)}
        onSubmit={(entry) => upsertStage8WeighIn(entry, 'manual')}
      />

      {/* Offline-First Storage & Benchmark Lock Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
            <Database className="h-3.5 w-3.5 text-[#3085D2]" />
            Store:{' '}
            <span className="font-mono uppercase text-[11px] text-[#3085D2]">
              {stage8StorageMode === 'firestore'
                ? 'Firestore + IndexedDB'
                : stage8StorageMode === 'indexeddb'
                ? 'IndexedDB (Offline-First)'
                : 'LocalStorage Fallback'}
            </span>
          </span>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            {activeFrozenSnapshot ? (
              <>
                <Lock className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Locked Benchmark:{' '}
                <span className="font-mono font-semibold text-slate-900 dark:text-white">
                  {activeFrozenSnapshot.snapshotId}
                </span>
                <span className="font-mono text-[10px] text-slate-400">
                  #{activeFrozenSnapshot.integrityHash.slice(0, 8)}
                </span>
              </>
            ) : (
              <>
                <Unlock className="h-3.5 w-3.5 text-amber-500" />
                Dynamic Baseline (not yet frozen)
              </>
            )}
          </span>
          {pendingOfflineCount > 0 && (
            <>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <span className="font-mono text-[11px] font-medium text-amber-700 dark:text-amber-300">
                {pendingOfflineCount} local record{pendingOfflineCount === 1 ? '' : 's'} queued
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={jsonBackupRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleImportBackupJson(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => jsonBackupRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Upload className="h-3 w-3" />
            Restore JSON
          </button>
          <button
            type="button"
            onClick={exportStage8JsonBackup}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <FileJson className="h-3 w-3 text-[#3085D2]" />
            Backup JSON
          </button>
          {!activeFrozenSnapshot && (
            <button
              type="button"
              onClick={() => freezeCurrentForecast()}
              className="inline-flex items-center gap-1 rounded-lg bg-[#D0F24B] px-2.5 py-1 text-[11px] font-semibold text-[#17242B] transition-colors hover:bg-[#c5e83d]"
            >
              <Lock className="h-3 w-3" />
              Freeze Pre-Harvest Forecast
            </button>
          )}
        </div>
      </div>

      {/* 4 Clean KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          compact
          label="Weighed Local Blocks"
          value={`${stage8Metrics.weighedCount} / ${stage8Metrics.totalPlanted}`}
          statusLabel={stage8Metrics.weighedCount === 0 ? 'Pre-Harvest' : 'Active Verification'}
          contextLine={
            stage8Metrics.weighedCount > 0
              ? `${stage8Metrics.totalActualTonnes} t weighed vs ${stage8Metrics.totalForecastForWeighedTonnes} t P50`
              : 'Log weights below or load sample batch'
          }
          tone={stage8Metrics.weighedCount > 0 ? 'emerald' : 'amber'}
          icon={<Scale className="h-4 w-4" />}
        />
        <KpiCard
          compact
          label="Live Calibration MAE"
          value={
            stage8Metrics.maeKgHa !== null
              ? `${stage8Metrics.maeKgHa.toLocaleString()} kg/ha`
              : '—'
          }
          statusLabel={
            stage8Metrics.biasKgHa !== null
              ? `Bias ${stage8Metrics.biasKgHa >= 0 ? '+' : ''}${stage8Metrics.biasKgHa}`
              : 'Awaiting Scale Data'
          }
          contextLine={
            calibrationSummary.pinballLossAvgKgHa !== null
              ? `Pinball loss: ${calibrationSummary.pinballLossAvgKgHa.toLocaleString()} kg/ha`
              : `External ref MAE: ${truth.external_benchmarks.model3_tuned_extra_trees.mae_kg_ha.toLocaleString('en-US')} kg/ha`
          }
          tone={
            stage8Metrics.maeKgHa === null
              ? 'neutral'
              : stage8Metrics.maeKgHa <= 1200
              ? 'emerald'
              : 'amber'
          }
          icon={<Target className="h-4 w-4" />}
        />
        <KpiCard
          compact
          label="EB Posterior Multiplier"
          value={`${calibrationSummary.farmPosteriorMultiplier.toFixed(3)}×`}
          statusLabel={
            calibrationSummary.weighedCount > 0
              ? `Shrink w=${calibrationSummary.farmShrinkageWeight.toFixed(2)}`
              : 'Prior 1.000×'
          }
          contextLine={`Calibrated total: ${calibrationSummary.calibratedP50TotalTonnes} t (vs ${calibrationSummary.uncalibratedP50TotalTonnes} t)`}
          tone={
            calibrationSummary.weighedCount === 0
              ? 'neutral'
              : Math.abs(calibrationSummary.farmPosteriorMultiplier - 1) <= 0.12
              ? 'emerald'
              : 'amber'
          }
          icon={<Activity className="h-4 w-4" />}
        />
        <KpiCard
          compact
          label="P10–P90 Band Coverage"
          value={
            stage8Metrics.bandCoveragePct !== null ? `${stage8Metrics.bandCoveragePct}%` : '—'
          }
          statusLabel="Target ≥ 80%"
          contextLine={
            calibrationSummary.coverageGapPct !== null
              ? `Gap ${calibrationSummary.coverageGapPct >= 0 ? '+' : ''}${calibrationSummary.coverageGapPct}% vs nominal 80%`
              : 'Actual weights inside frozen P10–P90'
          }
          tone={
            stage8Metrics.bandCoveragePct === null
              ? 'neutral'
              : stage8Metrics.bandCoveragePct >= 80
              ? 'emerald'
              : 'rose'
          }
          icon={<FlaskConical className="h-4 w-4" />}
        />
      </div>

      {/* Action Toolbar + Retraining Readiness */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-slate-900 dark:text-white">
              Local Red Sky 86 Retraining Readiness ({stage8Metrics.weighedCount} / 30 Minimum ·{' '}
              {stage8Metrics.retrainingReadinessPct}%)
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Minimum 30 verified packhouse weigh-ins unlock local residual calibration and Extra Trees fine-tuning.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.xlsx,.xls"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleImportCsv(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Upload className="h-3.5 w-3.5" />
              Import CSV
            </button>
            <button
              type="button"
              onClick={handleExportActualCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              actual_harvest_input.csv
            </button>
            {stage8Metrics.weighedCount > 0 && (
              <button
                type="button"
                onClick={clearAllStage8WeighIns}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            )}
            <button
              type="button"
              onClick={loadSampleStage8Batch}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#3085D2] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#256DB0]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Load Sample Weigh-In Batch (12 Blocks)
            </button>
          </div>
        </div>
        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#3085D2] to-emerald-500 transition-all duration-300"
            style={{ width: `${stage8Metrics.retrainingReadinessPct}%` }}
          />
        </div>
      </div>

      {/* View Toggle + Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-800 dark:bg-slate-900">
          {(
            [
              { id: 'ledger', label: `Block Weigh-In Ledger (${stage8Metrics.weighedCount}/${stage8Metrics.totalPlanted})` },
              { id: 'calibration', label: `Forecast vs. Actual (${calibrationSeries.length})` },
              { id: 'bayes_ewma', label: 'Bayesian Shrinkage & EWMA' },
              { id: 'snapshots', label: `Frozen Snapshots (${frozenSnapshots.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMode(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === tab.id
                  ? 'bg-[#3085D2] text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {mode === 'ledger' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Block ID (e.g., A01)..."
                className="w-40 rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900 focus:border-[#3085D2] focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <select
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value)}
              aria-label="Zone filter"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="ALL">All Zones</option>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((z) => (
                <option key={z} value={String(z)}>
                  Zone {z}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'WEIGHED' | 'UNWEIGHED')}
              aria-label="Status filter"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="ALL">All {stage8Metrics.totalPlanted} Blocks</option>
              <option value="WEIGHED">Weighed Only</option>
              <option value="UNWEIGHED">Unverified Only</option>
            </select>
          </div>
        )}
      </div>

      {/* Mode 1: Block Weigh-In Ledger */}
      {mode === 'ledger' && (
        <div className="rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827]">
          <div className="overflow-x-auto lg:overflow-x-visible">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-[#0F172A]">
                <tr className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="rounded-tl-xl px-4 py-3">Block / Zone</th>
                  <th className="px-3 py-3 text-right">Frozen P10</th>
                  <th className="px-3 py-3 text-right">Frozen P50</th>
                  <th className="px-3 py-3 text-right">Frozen P90</th>
                  <th className="px-3 py-3">Actual Weighed (kg)</th>
                  <th className="px-3 py-3">Date</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="rounded-tr-xl px-4 py-3 text-right">Save</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredBlocks.map((f) => {
                  const saved = stage8WeighIns[f.blockId];
                  const draft = drafts[f.blockId];
                  const kgVal = draft?.kg ?? (saved ? String(saved.actualHarvestKg) : '');
                  const dateVal =
                    draft?.date ?? saved?.harvestDate ?? new Date().toISOString().slice(0, 10);
                  const status = !saved
                    ? 'Unverified'
                    : saved.actualHarvestKg >= f.p10Kg && saved.actualHarvestKg <= f.p90Kg
                    ? 'Inside P10–P90'
                    : saved.actualHarvestKg > f.p90Kg
                    ? 'Under-predicted'
                    : 'Over-predicted';

                  return (
                    <tr key={f.blockId} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5">
                        <div className="font-mono font-bold text-slate-900 dark:text-white">
                          {f.blockId}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Zone {f.zone} · {f.areaHa} ha
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                        {f.p10Kg.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                        {f.p50Kg.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                        {f.p90Kg.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="number"
                          min={0}
                          step={50}
                          value={kgVal}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [f.blockId]: { kg: e.target.value, date: dateVal },
                            }))
                          }
                          placeholder={`${f.p50Kg} kg`}
                          className="w-28 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-[#3085D2] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="date"
                          value={dateVal}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [f.blockId]: { kg: kgVal, date: e.target.value },
                            }))
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono text-[11px] text-slate-700 focus:border-[#3085D2] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                            status === 'Inside P10–P90'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                              : status === 'Unverified'
                              ? 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                              : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                          }`}
                        >
                          {status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleSaveRow(f.blockId)}
                            className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-[#3085D2] dark:hover:bg-[#256DB0]"
                          >
                            <Save className="h-3 w-3" />
                            Save
                          </button>
                          {saved && (
                            <button
                              type="button"
                              onClick={() => {
                                clearStage8WeighIn(f.blockId);
                                setDrafts((prev) => {
                                  const next = { ...prev };
                                  delete next[f.blockId];
                                  return next;
                                });
                              }}
                              aria-label={`Clear ${f.blockId}`}
                              className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Mode 2: Forecast vs Actual Chart */}
      {mode === 'calibration' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827]">
          {calibrationSeries.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Scale className="h-8 w-8 text-slate-300 dark:text-slate-600" />
              <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                No Local Weigh-Ins Logged Yet (0 / {stage8Metrics.totalPlanted})
              </h3>
              <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                Enter actual scale weights in the ledger or load the 12-block sample weigh-in batch to inspect live Frozen Forecast vs. Actual residuals.
              </p>
              <button
                type="button"
                onClick={loadSampleStage8Batch}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#3085D2] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#256DB0]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Load Sample Weigh-In Batch (12 Blocks)
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Frozen P50 Pre-Harvest Forecast vs. Actual Weighed Harvest (t/ha)
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Evaluating {calibrationSeries.length} weighed blocks · Live MAE{' '}
                  {stage8Metrics.maeKgHa?.toLocaleString()} kg/ha · P10–P90 Coverage{' '}
                  {stage8Metrics.bandCoveragePct}%.
                </p>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={calibrationSeries}
                    margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid
                      vertical={false}
                      strokeDasharray="3 3"
                      stroke={darkMode ? '#1e293b' : '#e2e8f0'}
                    />
                    <XAxis
                      dataKey="blockId"
                      tick={{ fontSize: 11, fill: '#94a3b8' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#94a3b8' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) => `${v}t`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: darkMode ? '#0f172a' : '#ffffff',
                        borderColor: darkMode ? '#334155' : '#e2e8f0',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar
                      dataKey="p50THa"
                      name="Frozen P50 Forecast (t/ha)"
                      fill="#94A3B8"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={24}
                    />
                    <Bar
                      dataKey="actualTHa"
                      name="Actual Weighed (t/ha)"
                      fill="#3085D2"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={24}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Mode 3: Empirical Bayes Shrinkage & EWMA Drift Control */}
      {mode === 'bayes_ewma' && (
        <div className="space-y-4">
          {/* Interactive Shrinkage & EWMA Parameter Controls */}
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] lg:grid-cols-4">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Farm Prior κ<sub>farm</sub>
                </span>
                <span className="font-mono font-bold tabular-nums text-[#3085D2]">
                  {calibrationParams.priorKappa} blocks
                </span>
              </div>
              <input
                type="range"
                min={2}
                max={25}
                step={1}
                value={calibrationParams.priorKappa}
                onChange={(e) =>
                  setCalibrationParams((p) => ({ ...p, priorKappa: Number(e.target.value) }))
                }
                className="w-full accent-[#3085D2]"
              />
              <p className="text-[10px] text-slate-500">
                Higher κ pulls small-sample ratio closer to 1.00 prior.
              </p>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Zone Prior κ<sub>zone</sub>
                </span>
                <span className="font-mono font-bold tabular-nums text-[#3085D2]">
                  {calibrationParams.zoneKappa} blocks
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={15}
                step={1}
                value={calibrationParams.zoneKappa}
                onChange={(e) =>
                  setCalibrationParams((p) => ({ ...p, zoneKappa: Number(e.target.value) }))
                }
                className="w-full accent-[#3085D2]"
              />
              <p className="text-[10px] text-slate-500">
                Shrinks sparse zone ratios toward farm posterior.
              </p>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  EWMA Smoothing λ
                </span>
                <span className="font-mono font-bold tabular-nums text-[#3085D2]">
                  {calibrationParams.ewmaLambda.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0.1}
                max={0.7}
                step={0.05}
                value={calibrationParams.ewmaLambda}
                onChange={(e) =>
                  setCalibrationParams((p) => ({ ...p, ewmaLambda: Number(e.target.value) }))
                }
                className="w-full accent-[#3085D2]"
              />
              <p className="text-[10px] text-slate-500">
                Lower λ emphasizes sustained bias; higher λ reacts faster.
              </p>
            </div>

            <div className="flex flex-col justify-between gap-2 rounded-lg bg-slate-50 p-3 dark:bg-slate-900">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Monitor Status
                </span>
                <span className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${ewmaBadge.classes}`}>
                  {ewmaBadge.label}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-500">σ<sub>blended</sub></span>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  ±{calibrationSummary.ewmaSigmaKgHa.toLocaleString()} kg/ha
                </span>
              </div>
              <button
                type="button"
                onClick={() => setCalibrationParams(DEFAULT_CALIBRATION_PARAMS)}
                className="text-left text-[10px] font-semibold text-[#3085D2] hover:underline"
              >
                Reset hyperparameters
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {/* Hierarchical Zone Shrinkage Chart */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827]">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Hierarchical Empirical Bayes Zone Multipliers (Z01–Z10)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Raw sample actual/forecast ratio vs. shrunken posterior multiplier (farm posterior:{' '}
                <strong className="font-mono text-slate-800 dark:text-slate-100">
                  {calibrationSummary.farmPosteriorMultiplier.toFixed(3)}×
                </strong>
                ).
              </p>
              <div className="mt-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={zoneChartData} margin={{ top: 8, right: 10, left: -16, bottom: 0 }}>
                    <CartesianGrid
                      vertical={false}
                      strokeDasharray="3 3"
                      stroke={darkMode ? '#1e293b' : '#e2e8f0'}
                    />
                    <XAxis
                      dataKey="zoneCode"
                      tick={{ fontSize: 11, fill: '#94a3b8' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0.6, 1.4]}
                      tick={{ fontSize: 11, fill: '#94a3b8' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) => `${v.toFixed(1)}×`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: darkMode ? '#0f172a' : '#ffffff',
                        borderColor: darkMode ? '#334155' : '#e2e8f0',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <ReferenceLine y={1} stroke="#64748b" strokeDasharray="4 4" />
                    <Bar
                      dataKey="rawRatio"
                      name="Raw Zone Ratio"
                      fill="#94A3B8"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={18}
                    />
                    <Bar
                      dataKey="posteriorMultiplier"
                      name="EB Posterior Multiplier"
                      fill="#3085D2"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={18}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* EWMA Residual Bias Control Chart */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827]">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                EWMA Bias Control Chart (Actual − Frozen P50, kg/ha)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Time-ordered scale weigh-ins vs. ±{calibrationParams.ewmaControlL}σ dynamic control bounds.
              </p>

              {calibrationSummary.ewmaSeries.length === 0 ? (
                <div className="flex h-64 flex-col items-center justify-center text-center">
                  <Activity className="h-7 w-7 text-slate-300 dark:text-slate-600" />
                  <p className="mt-2 max-w-xs text-xs text-slate-500">
                    Load the 12-block sample batch or enter packhouse scale weights to run live EWMA drift monitoring.
                  </p>
                  <button
                    type="button"
                    onClick={loadSampleStage8Batch}
                    className="mt-3 rounded-lg bg-[#3085D2] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#256DB0]"
                  >
                    Load 12-Block Sample Batch
                  </button>
                </div>
              ) : (
                <div className="mt-4 h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={calibrationSummary.ewmaSeries}
                      margin={{ top: 8, right: 12, left: -6, bottom: 0 }}
                    >
                      <CartesianGrid
                        vertical={false}
                        strokeDasharray="3 3"
                        stroke={darkMode ? '#1e293b' : '#e2e8f0'}
                      />
                      <XAxis
                        dataKey="blockId"
                        tick={{ fontSize: 10, fill: '#94a3b8' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 10, fill: '#94a3b8' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: darkMode ? '#0f172a' : '#ffffff',
                          borderColor: darkMode ? '#334155' : '#e2e8f0',
                          borderRadius: '10px',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <ReferenceLine y={0} stroke="#64748b" />
                      <Line
                        type="monotone"
                        dataKey="uclKgHa"
                        name="Upper Control Limit"
                        stroke="#E11D48"
                        strokeDasharray="4 4"
                        dot={false}
                        strokeWidth={1.5}
                      />
                      <Line
                        type="monotone"
                        dataKey="lclKgHa"
                        name="Lower Control Limit"
                        stroke="#E11D48"
                        strokeDasharray="4 4"
                        dot={false}
                        strokeWidth={1.5}
                      />
                      <Line
                        type="monotone"
                        dataKey="ewmaKgHa"
                        name="EWMA Bias"
                        stroke="#3085D2"
                        strokeWidth={2.5}
                        dot={{ r: 3.5, fill: '#3085D2' }}
                      />
                      <Scatter
                        dataKey="residualKgHa"
                        name="Raw Block Residual"
                        fill="#94A3B8"
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Per-Zone Shrinkage Breakdown Table */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827]">
            <div className="border-b border-slate-100 px-4 py-3 dark:border-slate-800">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                Zone-Level Posterior Calibration Table (Z01–Z10)
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:bg-[#0F172A] dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5">Zone</th>
                    <th className="px-3 py-2.5 text-right">n Weighed</th>
                    <th className="px-3 py-2.5 text-right">Raw Ratio</th>
                    <th className="px-3 py-2.5 text-right">Shrinkage w<sub>z</sub></th>
                    <th className="px-3 py-2.5 text-right">Posterior ×</th>
                    <th className="px-3 py-2.5 text-right">Post Bias (kg/ha)</th>
                    <th className="px-3 py-2.5 text-right">Zone MAE</th>
                    <th className="px-4 py-2.5 text-right">P10–P90 Cov.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums dark:divide-slate-800/80">
                  {calibrationSummary.zoneEstimates.map((z) => (
                    <tr key={z.zoneCode} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2 font-semibold text-slate-900 dark:text-white">
                        {z.zoneCode}
                      </td>
                      <td className="px-3 py-2 text-right text-slate-600 dark:text-slate-300">
                        {z.n}
                      </td>
                      <td className="px-3 py-2 text-right text-slate-500">
                        {z.rawMeanRatio !== null ? `${z.rawMeanRatio.toFixed(3)}×` : '—'}
                      </td>
                      <td className="px-3 py-2 text-right text-slate-500">
                        {z.shrinkageWeight.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold text-[#3085D2]">
                        {z.posteriorMultiplier.toFixed(3)}×
                      </td>
                      <td className="px-3 py-2 text-right text-slate-600 dark:text-slate-300">
                        {z.posteriorBiasKgHa >= 0 ? `+${z.posteriorBiasKgHa}` : z.posteriorBiasKgHa}
                      </td>
                      <td className="px-3 py-2 text-right text-slate-500">
                        {z.maeKgHa !== null ? `${z.maeKgHa.toLocaleString()}` : '—'}
                      </td>
                      <td className="px-4 py-2 text-right text-slate-600 dark:text-slate-300">
                        {z.coveragePct !== null ? `${z.coveragePct}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Mode 4: Immutable Frozen Forecast Snapshots */}
      {mode === 'snapshots' && (
        <div className="space-y-4">
          <form
            onSubmit={handleLockForecast}
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827]"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                  <ShieldCheck className="h-4 w-4 text-[#3085D2]" />
                  Lock Immutable Pre-Harvest Forecast Snapshot
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Stores all {frozenBlockForecasts.length} block P10/P50/P90 forecasts with a deterministic integrity hash in IndexedDB so later stress-test changes cannot alter your Stage 8 evaluation target.
                </p>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <input
                type="text"
                value={snapLabel}
                onChange={(e) => setSnapLabel(e.target.value)}
                placeholder="Snapshot label (e.g., Pre-Harvest Lock v1)"
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#3085D2] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={snapNote}
                onChange={(e) => setSnapNote(e.target.value)}
                placeholder="Optional audit note..."
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-[#3085D2] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#D0F24B] px-3.5 py-1.5 text-xs font-semibold text-[#17242B] transition-colors hover:bg-[#c5e83d]"
              >
                <Lock className="h-3.5 w-3.5" />
                Freeze Current Forecast
              </button>
            </div>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827]">
            {frozenSnapshots.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <Lock className="h-7 w-7 text-slate-300 dark:text-slate-600" />
                <h4 className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-white">
                  No Frozen Forecast Snapshots Yet
                </h4>
                <p className="mt-1 max-w-md text-xs text-slate-500">
                  Lock your first pre-harvest forecast above before entering packhouse weigh-ins to prevent hindsight drift.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {frozenSnapshots.map((snap) => {
                  const isActive = activeFrozenSnapshot?.snapshotId === snap.snapshotId;
                  return (
                    <div
                      key={snap.snapshotId}
                      className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 ${
                        isActive ? 'bg-[#EFF6FF]/60 dark:bg-sky-950/25' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                            {snap.snapshotId}
                          </span>
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            {snap.label}
                          </span>
                          {isActive && (
                            <span className="rounded-md bg-[#3085D2] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                              ACTIVE BENCHMARK
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[11px] text-slate-500">
                          <span>{snap.blockCount} blocks</span>
                          <span>P10 {snap.totalP10Tonnes} t</span>
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            P50 {snap.totalP50Tonnes} t
                          </span>
                          <span>P90 {snap.totalP90Tonnes} t</span>
                          <span>hash #{snap.integrityHash.slice(0, 8)}</span>
                          <span>{new Date(snap.frozenAt).toLocaleString()}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {!isActive ? (
                          <button
                            type="button"
                            onClick={() => activateFrozenSnapshot(snap.snapshotId)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          >
                            Use as Benchmark
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => activateFrozenSnapshot(null)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                          >
                            Unlock to Live
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => deleteFrozenSnapshot(snap.snapshotId)}
                          aria-label={`Delete ${snap.snapshotId}`}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
