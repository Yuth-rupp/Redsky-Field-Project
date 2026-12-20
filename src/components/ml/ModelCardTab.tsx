import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Cpu,
  RotateCcw,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { predictForest } from '../../lib/forest';
import { BUNDLED_FOREST, BUNDLED_MODEL_CARD } from '../../lib/forestLoader';
import {
  BUNDLED_CALIBRATION,
  BUNDLED_FEATURE_IMPORTANCE,
  BUNDLED_LEARNING_CURVE,
  BUNDLED_MANIFEST,
} from '../../lib/mlArtifactsLoader';
import { useTruth } from '../../lib/useTruth';
import { useFarmState } from '../../hooks/useFarmState';

type HorizonFilter = 'all' | 'forecast' | 'nowcast';

export const ModelCardTab: React.FC = () => {
  const { truth } = useTruth();
  const { darkMode } = useFarmState();
  const card = BUNDLED_MODEL_CARD;
  const forest = BUNDLED_FOREST;
  const calibration = BUNDLED_CALIBRATION;
  const learningCurve = BUNDLED_LEARNING_CURVE;
  const fi = BUNDLED_FEATURE_IMPORTANCE;

  const defaultInputs = useMemo(() => {
    const out: Record<string, number> = {};
    for (const s of forest.feature_stats) out[s.name] = s.median;
    return out;
  }, [forest]);

  const [inputs, setInputs] = useState<Record<string, number>>(defaultInputs);
  const [selectedZone, setSelectedZone] = useState<number>(5);
  const [horizonFilter, setHorizonFilter] = useState<HorizonFilter>('all');

  const prediction = useMemo(
    () => predictForest(forest, inputs, { zone: selectedZone }),
    [forest, inputs, selectedZone]
  );

  const fruitScaleComparisons = useMemo(
    () => card.baseline_comparison.filter((r) => r.unit === 'fruits/plant'),
    [card]
  );

  const filteredComparisons = useMemo(() => {
    if (horizonFilter === 'forecast') {
      return card.baseline_comparison.filter((r) => !r.is_nowcast);
    }
    if (horizonFilter === 'nowcast') {
      return card.baseline_comparison.filter((r) => r.is_nowcast);
    }
    return card.baseline_comparison;
  }, [card, horizonFilter]);

  const axisColor = darkMode ? '#94A3B8' : '#64748B';
  const gridStroke = darkMode ? '#1E293B' : '#E2E8F0';
  const tooltipStyle = {
    backgroundColor: darkMode ? '#0F172A' : '#FFFFFF',
    border: `1px solid ${darkMode ? '#334155' : '#E2E8F0'}`,
    borderRadius: '8px',
    fontSize: '12px',
    color: darkMode ? '#F1F5F9' : '#0F172A',
  };

  return (
    <div className="space-y-6">
      {/* Honest Spatial Validation Callout */}
      <div className="rounded-lg border border-amber-300/80 bg-amber-50/70 p-4 dark:border-amber-700/60 dark:bg-amber-950/25">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-amber-950 dark:text-amber-100">
                Honest Spatial Validation — Leave-One-Zone-Out (LOZO) &amp; Planting-Week CV
              </h2>
              <p className="max-w-4xl text-xs leading-relaxed text-amber-900/90 dark:text-amber-200/90">
                Under strict spatial validation across unseen zones (Z03–Z10, <span className="font-mono">n={card.data_provenance.local_obs_60dat}</span>),
                our ≤45 DAT agronomic ExtraTrees forecast scores{' '}
                <span className="font-mono font-semibold">R² = {card.primary_metrics.r2_lozo.toFixed(3)}</span>{' '}
                (<span className="font-mono">MAE {card.primary_metrics.mae_lozo.toFixed(2)}</span> fruits/plant) —{' '}
                <strong>
                  {card.primary_metrics.mae_lozo < card.primary_metrics.mae_global_mean_baseline
                    ? 'beating'
                    : 'not yet beating'}
                </strong>{' '}
                the Naive Global Mean baseline (
                <span className="font-mono">MAE {card.primary_metrics.mae_global_mean_baseline.toFixed(2)}</span>).
                Adding <span className="font-mono">{card.leakage_audit.shortcut_feature}</span> makes cross-zone generalization worse (
                <span className="font-mono">R² = {card.primary_metrics.r2_with_doy_ablation.toFixed(3)}</span>).
                Conformal <span className="font-mono font-semibold">P10–P90</span> empirical OOF coverage is{' '}
                <strong>{card.primary_metrics.empirical_p10_p90_coverage_pct}%</strong> vs. 80% target{' '}
                {calibration.conformal_residuals.within_8pp_target ? '(within ±8 pp).' : '(outside ±8 pp — interpret cautiously).'}
              </p>
            </div>
          </div>
          <span className="rounded border border-amber-300 bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-900 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-200">
            manifest {BUNDLED_MANIFEST.manifest_hash.slice(0, 8)} · data {card.data_hash.slice(0, 8)}
          </span>
        </div>
      </div>

      {/* Model Card Summary Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{card.title}</h3>
            <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {card.model_id} · v{card.schema_version}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{card.intended_use}</p>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Leakage &amp; Shortcut Audit
              </div>
              <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                {card.leakage_audit.legacy_cv_issue}{' '}
                <span className="font-mono">{card.leakage_audit.shortcut_feature}</span> accounted for{' '}
                <span className="font-mono font-semibold">{card.leakage_audit.shortcut_importance_cat_b_pct}%</span> of Category B importance.
              </p>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Out-of-Scope Limits
              </div>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-slate-700 dark:text-slate-300">
                {card.out_of_scope.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Dataset Coverage</h3>
            <dl className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Observed 60-DAT fruits</dt>
                <dd className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  {card.data_provenance.local_obs_60dat} blocks
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Observed 75-DAT vol</dt>
                <dd className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  {card.data_provenance.local_obs_75dat} blocks
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Actual harvest weighed</dt>
                <dd className="font-mono font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                  {card.data_provenance.local_actual_harvest_weighed} / {truth.farm.planted_blocks}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Zones in training</dt>
                <dd className="font-mono text-slate-800 dark:text-slate-200">
                  Z{card.data_provenance.zones_covered.join(', Z')}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Unobserved zones (OOD)</dt>
                <dd className="font-mono font-semibold text-rose-600 dark:text-rose-400">
                  Z0{card.data_provenance.zones_missing_target.join(', Z0')}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500 dark:text-slate-400">WorldVeg raw CSVs</dt>
                <dd className="font-medium text-amber-700 dark:text-amber-300">
                  {card.data_provenance.worldveg_raw_csv_present ? 'Present' : 'Missing in repo'}
                </dd>
              </div>
            </dl>
          </div>
          <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <Terminal className="h-3 w-3" />
              Offline Python Repro
            </div>
            <code className="mt-1 block break-all font-mono text-[10px] text-slate-700 dark:text-slate-300">
              {card.offline_repro_command}
            </code>
          </div>
        </div>
      </div>

      {/* Charts Row 1: Baseline MAE Comparison + OOF Calibration Scatter */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <BarChart3 className="h-4 w-4 text-[#0072B2]" />
            MAE vs. Naive Baselines (fruits/plant — lower is better)
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            In simple words: a model is only useful if its error bar is shorter than guessing the average.
          </p>
          <div className="mt-4 h-64" role="img" aria-label="MAE comparison against naive mean, median, and zone baselines">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={fruitScaleComparisons}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
              >
                <CartesianGrid horizontal={false} strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis type="number" tick={{ fill: axisColor, fontSize: 11 }} />
                <YAxis type="category" dataKey="label" width={180} tick={{ fill: axisColor, fontSize: 10 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="mae" name="MAE (fruits/plant)" radius={[0, 4, 4, 0]}>
                  {fruitScaleComparisons.map((entry) => (
                    <Cell
                      key={entry.id}
                      fill={
                        entry.is_baseline
                          ? '#94A3B8'
                          : entry.id === 'et_nodate_lozo'
                          ? '#0072B2'
                          : entry.id === 'et_with_doy_ablation'
                          ? '#E69F00'
                          : '#009E73'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                LOZO Out-of-Fold: Actual vs. Predicted (n={card.oof_points.length})
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                In simple words: dots near the dashed line are accurate; green dots fell inside P10–P90.
              </p>
            </div>
            <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200">
              {card.primary_metrics.empirical_p10_p90_coverage_pct}% / 80% target
            </span>
          </div>
          <div className="mt-4 h-64" role="img" aria-label="Scatter plot comparing actual vs predicted fruit count out of fold">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 16, left: -10, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis
                  type="number"
                  dataKey="actual"
                  name="Actual"
                  domain={[0, 'dataMax + 5']}
                  tick={{ fill: axisColor, fontSize: 11 }}
                />
                <YAxis type="number" dataKey="predicted" name="Predicted" domain={[0, 35]} tick={{ fill: axisColor, fontSize: 11 }} />
                <Tooltip contentStyle={tooltipStyle} cursor={{ strokeDasharray: '3 3' }} />
                <ReferenceLine segment={[{ x: 0, y: 0 }, { x: 35, y: 35 }]} stroke="#94A3B8" strokeDasharray="4 4" />
                <Scatter name="Inside P10–P90" data={card.oof_points.filter((p) => p.covered)} fill="#009E73" />
                <Scatter name="Outside P10–P90" data={card.oof_points.filter((p) => !p.covered)} fill="#D55E00" />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2: Conformal Coverage by Zone + Learning Curve */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Conformal P10–P90 Coverage by Zone (Target: 80% ± 8 pp)
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            In simple words: bars near the 80% dashed line mean our uncertainty band is well-calibrated for that zone.
          </p>
          <div className="mt-4 h-60" role="img" aria-label="Per-zone conformal interval empirical coverage vs 80 percent target">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={calibration.zone_coverage} margin={{ top: 10, right: 16, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="zone_code" tick={{ fill: axisColor, fontSize: 11 }} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fill: axisColor, fontSize: 11 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <ReferenceLine y={80} stroke="#0F172A" strokeDasharray="4 4" label={{ value: '80% nominal', position: 'insideTopRight', fontSize: 10 }} />
                <Bar dataKey="empirical_pct" name="Empirical Coverage %" radius={[4, 4, 0, 0]}>
                  {calibration.zone_coverage.map((z) => (
                    <Cell key={z.zone_code} fill={z.within_8pp ? '#009E73' : '#D55E00'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#009E73]" /> Within ±8 pp of 80%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#D55E00]" /> Outside ±8 pp (small zone n)
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Learning Curve (CV MAE vs. Number of Training Blocks)
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            In simple words: shows how prediction error changes as more weighed blocks arrive; retraining unlocks at n={learningCurve.retraining_threshold_blocks}.
          </p>
          <div className="mt-4 h-60" role="img" aria-label="Learning curve showing cross-validation MAE vs number of blocks">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={learningCurve.points} margin={{ top: 10, right: 16, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="n_blocks" tick={{ fill: axisColor, fontSize: 11 }} />
                <YAxis tick={{ fill: axisColor, fontSize: 11 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <ReferenceLine
                  x={learningCurve.retraining_threshold_blocks}
                  stroke="#E69F00"
                  strokeDasharray="4 4"
                  label={{ value: 'Stage 8 threshold (30)', position: 'insideTopRight', fontSize: 10 }}
                />
                <Line type="monotone" dataKey="cv_mae" name="LOZO CV MAE" stroke="#0072B2" strokeWidth={2.5} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Forecast vs. Nowcast Separation Table + Calibration Bins */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900 xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Forecast (≤45 DAT) vs. Nowcast (60 DAT) &amp; Baseline Table
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                In simple words: Forecast uses early traits only; Nowcast peeks at observed 60-DAT fruit counts and is never claimed as forecast skill.
              </p>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-800" role="tablist" aria-label="Filter Forecast vs Nowcast">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'forecast', label: 'Forecast (≤45 DAT)' },
                  { id: 'nowcast', label: 'Nowcast (60 DAT)' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={horizonFilter === opt.id}
                  onClick={() => setHorizonFilter(opt.id)}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    horizonFilter === opt.id
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Model / Horizon</th>
                  <th className="px-4 py-2.5 font-medium">Type</th>
                  <th className="px-4 py-2.5 font-medium">CV Scheme</th>
                  <th className="px-4 py-2.5 text-right font-medium">n</th>
                  <th className="px-4 py-2.5 text-right font-medium">R²</th>
                  <th className="px-4 py-2.5 text-right font-medium">MAE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-mono tabular-nums dark:divide-slate-800">
                {filteredComparisons.map((row) => (
                  <tr key={row.id} className={row.id === 'et_nodate_lozo' ? 'bg-sky-50/60 dark:bg-sky-950/20' : ''}>
                    <td className="px-4 py-2.5 font-sans font-medium text-slate-900 dark:text-slate-100">
                      {row.label}
                      <span className="ml-1 text-[10px] font-normal text-slate-400">({row.unit})</span>
                    </td>
                    <td className="px-4 py-2.5 font-sans">
                      {row.is_nowcast ? (
                        <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-800 dark:border-sky-800/50 dark:bg-sky-950/40 dark:text-sky-200">
                          Nowcast
                        </span>
                      ) : row.is_baseline ? (
                        <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          Baseline
                        </span>
                      ) : (
                        <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-200">
                          Forecast
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-sans text-[11px] text-slate-500 dark:text-slate-400">
                      {row.validation_scheme}
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-700 dark:text-slate-300">{row.n_samples}</td>
                    <td className="px-4 py-2.5 text-right font-semibold text-slate-900 dark:text-white">
                      {row.r2.toFixed(3)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-700 dark:text-slate-300">{row.mae.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900 xl:col-span-4">
          <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Quartile Calibration Bins
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-2.5 font-medium">Bin</th>
                  <th className="px-3 py-2.5 text-right font-medium">Pred</th>
                  <th className="px-3 py-2.5 text-right font-medium">Actual</th>
                  <th className="px-3 py-2.5 text-right font-medium">Bias</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-mono tabular-nums dark:divide-slate-800">
                {card.calibration_bins.map((b) => (
                  <tr key={b.bin_label}>
                    <td className="px-3 py-2.5 font-sans text-[11px] text-slate-700 dark:text-slate-300">
                      {b.bin_label} <span className="text-slate-400">(n={b.n})</span>
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-700 dark:text-slate-300">
                      {b.pred_mean.toFixed(1)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-slate-900 dark:text-white">
                      {b.actual_mean.toFixed(1)}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right ${
                        Math.abs(b.abs_bias) > 3 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {b.abs_bias >= 0 ? '+' : ''}
                      {b.abs_bias.toFixed(1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-slate-200 px-4 py-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
            Bias = actual mean − predicted mean. Positive bias indicates under-prediction.
          </p>
        </div>
      </div>

      {/* planting_doy Confounding Check: Grouped Permutation Importance + Cross-tab */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Confounding Audit: <span className="font-mono">{fi.shortcut_feature}</span> Grouped Permutation Importance
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              In simple words: if shuffling a feature only hurts accuracy <em>across</em> zones (not <em>within</em> a zone), it is acting as a proxy for zone identity.
            </p>
          </div>
          <span className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
            Cat B {fi.shortcut_feature}: {fi.cat_b_doy_importance_pct}% legacy split importance
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
                <tr>
                  <th className="px-3 py-2">Feature</th>
                  <th className="px-3 py-2 text-right">Global ΔMAE</th>
                  <th className="px-3 py-2 text-right">Within-Zone ΔMAE</th>
                  <th className="px-3 py-2 text-right">Zone Drop</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums dark:divide-slate-800">
                {fi.grouped_permutation_importance.map((row) => (
                  <tr key={row.feature} className={row.feature === 'planting_doy' ? 'bg-amber-50/60 dark:bg-amber-950/20' : ''}>
                    <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">{row.feature}</td>
                    <td className="px-3 py-2 text-right">{row.global_perm_mae_delta.toFixed(3)}</td>
                    <td className="px-3 py-2 text-right">{row.within_zone_perm_mae_delta.toFixed(3)}</td>
                    <td className="px-3 py-2 text-right">{row.confounded_drop_pct.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="overflow-x-auto">
            <div className="mb-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              Planting-Week × Zone Cross-Tab (Observed n={card.data_provenance.local_obs_60dat})
            </div>
            <div className="max-h-56 overflow-y-auto rounded border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-[11px]">
                <thead className="sticky top-0 bg-slate-50 text-slate-500 dark:bg-slate-800">
                  <tr>
                    <th className="px-3 py-1.5">ISO Week</th>
                    <th className="px-3 py-1.5">Zones Planted (block count)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono dark:divide-slate-800">
                  {fi.planting_week_zone_crosstab.map((row) => (
                    <tr key={row.planting_week}>
                      <td className="px-3 py-1.5 font-semibold text-slate-800 dark:text-slate-200">
                        {row.planting_week}
                      </td>
                      <td className="px-3 py-1.5 text-slate-600 dark:text-slate-300">
                        {Object.entries(row.counts)
                          .map(([z, cnt]) => `${z}:${cnt}`)
                          .join(', ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Live Browser JSON Forest Sandbox */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-[#0072B2]" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                In-Browser JSON Forest Sandbox ({forest.trees.length} trees · zero server required)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Executes pure TypeScript tree traversal (<span className="font-mono">src/lib/forest.ts</span>) directly on{' '}
                <span className="font-mono">public/artifacts/forest_model.json</span> (sklearn parity &lt; 1e-6).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setInputs(defaultInputs);
              setSelectedZone(5);
            }}
            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Medians
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-8">
            <div className="rounded-md border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">Zone (OOD check)</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white">
                  Z{String(selectedZone).padStart(2, '0')}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                step={1}
                value={selectedZone}
                aria-label="Zone selector for out-of-domain check"
                onChange={(e) => setSelectedZone(Number(e.target.value))}
                className="mt-2 h-1.5 w-full cursor-pointer accent-[#0072B2]"
              />
              <div className="mt-1 flex justify-between text-[10px] text-slate-500">
                <span>Z01 (unobserved)</span>
                <span>Z03–Z10 (observed)</span>
              </div>
            </div>

            {forest.feature_stats.map((stat) => {
              const span = Math.max(1, stat.max - stat.min);
              const padMin = Math.max(0, Math.floor((stat.min - span * 0.15) * 10) / 10);
              const padMax = Math.ceil((stat.max + span * 0.15) * 10) / 10;
              const val = inputs[stat.name] ?? stat.median;
              const isOod = val < stat.min || val > stat.max;
              return (
                <div
                  key={stat.name}
                  className={`rounded-md border p-3 ${
                    isOod
                      ? 'border-rose-300 bg-rose-50/40 dark:border-rose-800 dark:bg-rose-950/20'
                      : 'border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">{stat.label}</span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {val.toFixed(1)} {stat.unit}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={padMin}
                    max={padMax}
                    step={span > 20 ? 1 : 0.2}
                    value={val}
                    aria-label={stat.label}
                    onChange={(e) =>
                      setInputs((prev) => ({ ...prev, [stat.name]: parseFloat(e.target.value) }))
                    }
                    className="mt-2 h-1.5 w-full cursor-pointer accent-[#0072B2]"
                  />
                  <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-500">
                    <span>train min {stat.min}</span>
                    <span>max {stat.max}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col justify-between rounded-md border border-[#0072B2]/30 bg-sky-50/40 p-4 dark:border-sky-800/50 dark:bg-sky-950/20 lg:col-span-4">
            <div className="space-y-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-900 dark:text-sky-200">
                Predicted 60-DAT Marketable Fruits / Plant
              </div>
              <div className="font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
                {prediction.p50.toFixed(1)}{' '}
                <span className="text-xs font-normal text-slate-500">fruits/plant (P50)</span>
              </div>
              <div className="rounded border border-slate-200 bg-white p-3 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-900">
                <div className="flex justify-between">
                  <span className="text-slate-500">Conformal P10</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{prediction.p10.toFixed(1)}</span>
                </div>
                <div className="mt-1 flex justify-between">
                  <span className="text-slate-500">Conformal P90</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{prediction.p90.toFixed(1)}</span>
                </div>
                <div className="mt-1 flex justify-between border-t border-slate-100 pt-1 dark:border-slate-800">
                  <span className="text-slate-500">Tree spread (σ)</span>
                  <span className="text-slate-700 dark:text-slate-300">±{prediction.treeStd.toFixed(2)}</span>
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              {prediction.zoneWarning && (
                <div className="flex items-start gap-2 rounded border border-rose-300 bg-rose-50 px-2.5 py-2 text-[11px] text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{prediction.zoneWarning}</span>
                </div>
              )}
              {prediction.oodWarnings.length > 0 ? (
                <div className="flex items-start gap-2 rounded border border-amber-300 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    Drift warning on {prediction.oodWarnings.map((w) => w.label).join(', ')} (outside training envelope).
                  </span>
                </div>
              ) : (
                !prediction.zoneWarning && (
                  <div className="flex items-center gap-2 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-[11px] text-emerald-800 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-200">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>All inputs inside observed Z03–Z10 scouting envelope.</span>
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
