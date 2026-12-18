import React, { useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CheckCircle2,
  Download,
  FlaskConical,
  RotateCcw,
  Save,
  Scale,
  Search,
  Sparkles,
  Target,
  Trash2,
  Upload,
} from 'lucide-react';
import { KpiCard } from '../KpiCard';
import { useFarmState } from '../../hooks/useFarmState';
import { downloadCsvFile } from '../../utils/calculations';
import { parseAndValidateFieldFile } from '../../utils/xlsxExport';

export const Stage8VerificationTab: React.FC = () => {
  const {
    frozenBlockForecasts,
    stage8WeighIns,
    upsertStage8WeighIn,
    clearStage8WeighIn,
    loadSampleStage8Batch,
    clearAllStage8WeighIns,
    stage8Metrics,
    addToast,
    darkMode,
  } = useFarmState();

  const [mode, setMode] = useState<'ledger' | 'calibration'>('ledger');
  const [search, setSearch] = useState('');
  const [zoneFilter, setZoneFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'WEIGHED' | 'UNWEIGHED'>('ALL');
  const [drafts, setDrafts] = useState<Record<string, { kg: string; date: string }>>({});
  const fileRef = useRef<HTMLInputElement>(null);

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
    upsertStage8WeighIn({ blockId, actualHarvestKg: Math.round(kg), harvestDate: dateStr });
  };

  const handleExportActualCsv = () => {
    downloadCsvFile(
      'actual_harvest_input.csv',
      [
        'block_id',
        'zone',
        'area_ha',
        'frozen_p10_kg',
        'frozen_p50_kg',
        'frozen_p90_kg',
        'actual_harvest_kg',
        'harvest_date',
        'coverage_status',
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
          status,
        ];
      })
    );
    addToast(
      'Exported actual_harvest_input.csv',
      `Included ${stage8Metrics.weighedCount} verified weigh-ins alongside 98 frozen P10–P90 forecasts.`,
      'info'
    );
  };

  const handleImportCsv = async (file: File) => {
    try {
      const parsed = await parseAndValidateFieldFile(file);
      let imported = 0;
      const validIds = new Set(frozenBlockForecasts.map((f) => f.blockId));
      for (const row of parsed.previewRows) {
        if (validIds.has(row.blockId) && row.actualHarvestKg && row.actualHarvestKg > 0) {
          upsertStage8WeighIn({
            blockId: row.blockId,
            actualHarvestKg: Math.round(row.actualHarvestKg),
            harvestDate: new Date().toISOString().slice(0, 10),
            notes: `Imported from ${file.name}`,
          });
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

  return (
    <div className="space-y-6">
      {/* 4 Clean KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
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
          contextLine="WorldVeg holdout MAE: 1,110 kg/ha"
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
          label="Within ±15% Hit Rate"
          value={
            stage8Metrics.within15PctRate !== null ? `${stage8Metrics.within15PctRate}%` : '—'
          }
          statusLabel="Trial: 50.3%"
          contextLine="Share of weighed blocks within ±15%"
          tone={
            stage8Metrics.within15PctRate === null
              ? 'neutral'
              : stage8Metrics.within15PctRate >= 50
              ? 'emerald'
              : 'amber'
          }
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <KpiCard
          label="P10–P90 Band Coverage"
          value={
            stage8Metrics.bandCoveragePct !== null ? `${stage8Metrics.bandCoveragePct}%` : '—'
          }
          statusLabel="Target ≥ 80%"
          contextLine="Actual weights inside frozen P10–P90"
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
      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Upload className="h-3.5 w-3.5" />
              Import CSV
            </button>
            <button
              type="button"
              onClick={handleExportActualCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5" />
              actual_harvest_input.csv
            </button>
            {stage8Metrics.weighedCount > 0 && (
              <button
                type="button"
                onClick={clearAllStage8WeighIns}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            )}
            <button
              type="button"
              onClick={loadSampleStage8Batch}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Load Sample Weigh-In Batch (12 Blocks)
            </button>
          </div>
        </div>
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-rose-600 to-emerald-500 transition-all duration-300"
            style={{ width: `${stage8Metrics.retrainingReadinessPct}%` }}
          />
        </div>
      </div>

      {/* View Toggle + Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setMode('ledger')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              mode === 'ledger'
                ? 'bg-slate-900 text-white dark:bg-rose-600'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
            }`}
          >
            Block Weigh-In Ledger ({stage8Metrics.weighedCount}/98)
          </button>
          <button
            type="button"
            onClick={() => setMode('calibration')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              mode === 'calibration'
                ? 'bg-slate-900 text-white dark:bg-rose-600'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
            }`}
          >
            Forecast vs. Actual Chart ({calibrationSeries.length})
          </button>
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
                className="w-40 rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-white"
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
              <option value="ALL">All 98 Blocks</option>
              <option value="WEIGHED">Weighed Only</option>
              <option value="UNWEIGHED">Unverified Only</option>
            </select>
          </div>
        )}
      </div>

      {mode === 'ledger' ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
          <div className="max-h-[520px] overflow-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50/95 backdrop-blur-xs dark:border-slate-800 dark:bg-[#0F172A]/95">
                <tr className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="px-4 py-3">Block / Zone</th>
                  <th className="px-3 py-3 text-right">Frozen P10</th>
                  <th className="px-3 py-3 text-right">Frozen P50</th>
                  <th className="px-3 py-3 text-right">Frozen P90</th>
                  <th className="px-3 py-3">Actual Weighed (kg)</th>
                  <th className="px-3 py-3">Date</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Save</th>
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
                          className="w-28 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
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
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono text-[11px] text-slate-700 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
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
                            className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 dark:bg-rose-600 dark:hover:bg-rose-700"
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
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          {calibrationSeries.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Scale className="h-8 w-8 text-slate-300 dark:text-slate-600" />
              <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                No Local Weigh-Ins Logged Yet (0 / 98)
              </h3>
              <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                Enter actual scale weights in the ledger or load the 12-block sample weigh-in batch to inspect live Frozen Forecast vs. Actual residuals.
              </p>
              <button
                type="button"
                onClick={loadSampleStage8Batch}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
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
                      fill="#E11D48"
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
    </div>
  );
};
