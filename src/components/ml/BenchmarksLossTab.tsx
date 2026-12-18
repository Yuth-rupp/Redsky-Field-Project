import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpDown, ChevronDown } from 'lucide-react';
import { PRODUCTION_MODELS } from '../../data/farmData';
import {
  EIGHT_MODEL_BENCHMARKS,
  MODEL2_LOSS_CURVE,
  MODEL3_LOSS_CURVE,
} from '../../data/scientificData';
import { useFarmState } from '../../hooks/useFarmState';

type BenchSortKey = 'maeKgHa' | 'rmseKgHa' | 'testR2' | 'cvR2' | 'within15Pct' | 'cvAccPct';

export const BenchmarksLossTab: React.FC = () => {
  const { darkMode } = useFarmState();
  const [sortKey, setSortKey] = useState<BenchSortKey>('cvR2');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [specsOpen, setSpecsOpen] = useState(false);

  const sortedBenchmarks = useMemo(() => {
    const copy = [...EIGHT_MODEL_BENCHMARKS];
    copy.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      return sortDir === 'asc' ? av - bv : bv - av;
    });
    return copy;
  }, [sortDir, sortKey]);

  const handleSort = (key: BenchSortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'maeKgHa' || key === 'rmseKgHa' ? 'asc' : 'desc');
    }
  };

  const tooltipStyle = {
    backgroundColor: darkMode ? '#0f172a' : '#ffffff',
    borderColor: darkMode ? '#334155' : '#e2e8f0',
    borderRadius: '10px',
    fontSize: '12px',
    color: darkMode ? '#f8fafc' : '#0f172a',
    boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.25)',
  };

  const gridStroke = darkMode ? '#1e293b' : '#e2e8f0';

  return (
    <div className="space-y-6">
      {/* 3-Model Chain Summary Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {[
          {
            step: 'Model 1',
            title: 'Pod Weight Estimator',
            metric: 'R² = 0.97',
            dataset: 'WorldVeg Trials · N = 899 plots',
            role: 'Converts canopy vigor, pod length/diameter, and stress state into single fresh pod mass (g) for 7-day harvest weight & Model 3 fruit volume.',
            badge: 'High Precision',
            tone: 'emerald',
          },
          {
            step: 'Model 2',
            title: 'Early 60-DAT Fruits / Plant',
            metric: 'R² = 0.69',
            dataset: 'DNTY Field + NASA POWER · N = 66 blocks',
            role: 'Predicts 60-DAT fruit set from 30-DAT vigor, canopy, height, survival, and flowering weather. Main contributor to P10–P90 forecast width.',
            badge: 'Small-Sample Bottleneck',
            tone: 'amber',
          },
          {
            step: 'Model 3',
            title: 'Harvest Yield (Tuned Extra Trees)',
            metric: 'R² = 0.948',
            dataset: 'WorldVeg Nested 5-Fold GroupKFold · N = 899',
            role: 'Selected over 8 candidates: MAE 1,110 kg/ha (-82% vs 6,265 kg/ha baseline), RMSE 1,688 kg/ha, 86.2% within ±1.5 t/ha, 50.3% within ±15%.',
            badge: 'Headline Production Model',
            tone: 'rose',
          },
        ].map((card) => (
          <div
            key={card.step}
            className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {card.step}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  card.tone === 'emerald'
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : card.tone === 'amber'
                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                    : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                }`}
              >
                {card.badge}
              </span>
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {card.title}
              </h3>
              <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                {card.metric}
              </span>
            </div>
            <div className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {card.dataset}
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {card.role}
            </p>
          </div>
        ))}
      </div>

      {/* Sortable 8-Model Comparison Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              8-Model Benchmark Comparison (Nested 5-Fold GroupKFold)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Click any numeric column header to sort candidates. Tuned Extra Trees achieved top CV R² (0.9344) and MAE 1,110 kg/ha (-82% vs 6,265 kg/ha baseline).
            </p>
          </div>
          <span className="rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
            -82.3% MAE vs Baseline Mean
          </span>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <tr>
                <th className="py-2.5 pr-3">Model Candidate</th>
                <th className="px-3 py-2.5">Family</th>
                {(
                  [
                    { key: 'maeKgHa', label: 'MAE (kg/ha)' },
                    { key: 'rmseKgHa', label: 'RMSE (kg/ha)' },
                    { key: 'testR2', label: 'Test R²' },
                    { key: 'cvR2', label: 'CV R²' },
                    { key: 'within15Pct', label: 'Within ±15%' },
                    { key: 'cvAccPct', label: 'CV Acc' },
                  ] as { key: BenchSortKey; label: string }[]
                ).map((col) => (
                  <th key={col.key} className="px-3 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort(col.key)}
                      className={`inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white ${
                        sortKey === col.key ? 'text-rose-600 dark:text-rose-400' : ''
                      }`}
                    >
                      {col.label}
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {sortedBenchmarks.map((m) => (
                <tr
                  key={m.name}
                  className={
                    m.selected
                      ? 'bg-rose-50/60 dark:bg-rose-950/25'
                      : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                  }
                >
                  <td className="py-3 pr-3 font-semibold text-slate-900 dark:text-white">
                    <div className="flex items-center gap-2">
                      <span>{m.name}</span>
                      {m.selected && (
                        <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                          Selected
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-slate-500 dark:text-slate-400">{m.family}</td>
                  <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                    {m.maeKgHa.toLocaleString()}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {m.rmseKgHa.toLocaleString()}
                  </td>
                  <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                    {m.testR2.toFixed(3)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {m.cvR2.toFixed(4)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    {m.within15Pct.toFixed(1)}%
                  </td>
                  <td className="py-3 pl-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                    {m.cvAccPct.toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Collapsible Internal QA/QC Feature-Stage Artifacts (Category A/B) */}
        <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSpecsOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
          >
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${specsOpen ? 'rotate-180' : ''}`}
            />
            Internal QA/QC Feature-Stage Artifacts (Category A/B · {PRODUCTION_MODELS.length} Auxiliary Models)
          </button>
          {specsOpen && (
            <div className="mt-3 space-y-2.5 rounded-xl bg-slate-50 p-3.5 dark:bg-slate-900/60">
              <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                Note: These auxiliary <span className="font-mono">catA_*</span> and{' '}
                <span className="font-mono">catB_*</span> scikit-learn artifacts score internal field QA/QC feature stages (SFV &amp; early fruit index) and are separate from the headline 3-Model WorldVeg Production Harvest Forecast (Test R² = 0.948).
              </p>
              <div className="grid grid-cols-1 gap-2 text-[11px] sm:grid-cols-2 lg:grid-cols-3">
                {PRODUCTION_MODELS.map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-col gap-1 rounded-lg bg-white px-3 py-2.5 dark:bg-slate-900"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        Cat {m.category} · {m.horizon}
                      </span>
                      <span className="font-mono font-semibold text-slate-600 dark:text-slate-300">
                        QA/QC R² {m.cvR2.toFixed(3)}
                      </span>
                    </div>
                    <div className="font-mono text-[10px] text-slate-500">
                      {m.artifactName} · {m.family}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Side-by-Side Normalized MSE Loss Curves (0–120 Iterations) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Model 2 Loss Curve */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Model 2 Learning Curve — Normalized MSE (0–120 Iterations)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                DNTY 60-DAT Early Fruits (N=66): wide generalization gap (Train 0.046 vs Holdout 0.510) reflects small-sample variance.
              </p>
            </div>
            <span className="rounded-full bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
              Winner ET: 0.526
            </span>
          </div>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={MODEL2_LOSS_CURVE}
                margin={{ top: 8, right: 16, left: -12, bottom: 0 }}
              >
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis
                  dataKey="iteration"
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 1.1]}
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <ReferenceLine
                  y={0.526}
                  stroke="#E11D48"
                  strokeDasharray="5 4"
                  label={{
                    value: 'Winner ET 0.526',
                    position: 'insideTopRight',
                    fill: '#E11D48',
                    fontSize: 10,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="trainMse"
                  name="Train MSE (0.046)"
                  stroke="#0EA5E9"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="holdoutMse"
                  name="Holdout MSE (0.510)"
                  stroke="#F59E0B"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Model 3 Loss Curve */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Model 3 Learning Curve — Normalized MSE (0–120 Iterations)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                WorldVeg Harvest Yield (N=899): tight convergence (Train 0.047 vs Holdout 0.059) with Tuned Extra Trees reaching 0.054.
              </p>
            </div>
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              Winner ET: 0.054
            </span>
          </div>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={MODEL3_LOSS_CURVE}
                margin={{ top: 8, right: 16, left: -12, bottom: 0 }}
              >
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis
                  dataKey="iteration"
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 1.1]}
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <ReferenceLine
                  y={0.054}
                  stroke="#10B981"
                  strokeDasharray="5 4"
                  label={{
                    value: 'Winner ET 0.054',
                    position: 'insideTopRight',
                    fill: '#10B981',
                    fontSize: 10,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="trainMse"
                  name="Train MSE (0.047)"
                  stroke="#0EA5E9"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="holdoutMse"
                  name="Holdout MSE (0.059)"
                  stroke="#10B981"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
