import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  ErrorBar,
  Legend,
  Line,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Layers } from 'lucide-react';
import { SOIL_LAB_FULL_PROFILES } from '../../data/farmData';
import {
  DNTY_FRUIT_HISTOGRAM,
  FEATURE_CORRELATIONS,
  PERMUTATION_IMPORTANCE,
  SOILGRIDS_DNTY_PROFILE,
  WORLDVEG_SCATTER_POINTS,
  WORLDVEG_STRESS_YIELD,
} from '../../data/scientificData';
import { useFarmState } from '../../hooks/useFarmState';

export const DiagnosticsSoilTab: React.FC = () => {
  const { darkMode } = useFarmState();

  const trainScatter = useMemo(
    () =>
      WORLDVEG_SCATTER_POINTS.filter((p) => p.split === 'Train').map((p) => ({
        actual: p.actualTHa,
        predicted: p.predictedTHa,
        id: p.id,
      })),
    []
  );

  const holdoutScatter = useMemo(
    () =>
      WORLDVEG_SCATTER_POINTS.filter((p) => p.split === 'Holdout').map((p) => ({
        actual: p.actualTHa,
        predicted: p.predictedTHa,
        id: p.id,
      })),
    []
  );

  const idealBandLines = useMemo(
    () =>
      [0, 5, 10, 15, 20, 26].map((v) => ({
        actual: v,
        ideal: v,
        upperBand: Number((v + 1.5).toFixed(2)),
        lowerBand: Number(Math.max(0, v - 1.5).toFixed(2)),
      })),
    []
  );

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
      {/* Row 1: WorldVeg Scatter + Holdout Permutation Importance */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] xl:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Actual vs. Predicted Harvest Yield (t/ha · WorldVeg N=899)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Train Split (Acc 94.1% · R² 0.989) vs. Unseen Genotype Holdout (Acc 86.2% · R² 0.948) with ±1.5 t/ha accuracy band.
              </p>
            </div>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              ±1.5 t/ha Band
            </span>
          </div>
          <div className="mt-4 h-76">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart margin={{ top: 10, right: 16, left: -6, bottom: 4 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis
                  type="number"
                  dataKey="actual"
                  name="Actual Yield"
                  domain={[0, 27]}
                  unit=" t"
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="number"
                  domain={[0, 27]}
                  unit=" t"
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line
                  data={idealBandLines}
                  dataKey="ideal"
                  name="1:1 Perfect Fit"
                  stroke="#64748b"
                  strokeDasharray="4 4"
                  dot={false}
                  strokeWidth={1.5}
                />
                <Line
                  data={idealBandLines}
                  dataKey="upperBand"
                  name="+1.5 t/ha Band"
                  stroke="#10B981"
                  strokeDasharray="2 3"
                  dot={false}
                  strokeWidth={1}
                />
                <Line
                  data={idealBandLines}
                  dataKey="lowerBand"
                  name="-1.5 t/ha Band"
                  stroke="#10B981"
                  strokeDasharray="2 3"
                  dot={false}
                  strokeWidth={1}
                />
                <Scatter
                  data={trainScatter}
                  dataKey="predicted"
                  name="Train (R² 0.989 · 94.1%)"
                  fill="#0EA5E9"
                  fillOpacity={0.65}
                />
                <Scatter
                  data={holdoutScatter}
                  dataKey="predicted"
                  name="Genotype Holdout (R² 0.948 · 86.2%)"
                  fill="#E11D48"
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] xl:col-span-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Holdout Permutation Importance (Δ MAE kg/ha)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Mean increase in holdout MAE (±1 SD whiskers) when each feature is randomly shuffled across genotype folds.
          </p>
          <div className="mt-4 h-76">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={PERMUTATION_IMPORTANCE}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 8, bottom: 0 }}
              >
                <CartesianGrid horizontal={false} strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => `${(v / 1000).toFixed(1)}k`}
                />
                <YAxis
                  dataKey="feature"
                  type="category"
                  width={145}
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(val: number) => [`+${val.toLocaleString()} kg/ha MAE`, 'Importance']}
                />
                <Bar
                  dataKey="maeIncreaseKgHa"
                  name="MAE Increase (kg/ha)"
                  radius={[0, 5, 5, 0]}
                  barSize={18}
                >
                  {PERMUTATION_IMPORTANCE.map((row) => (
                    <Cell
                      key={row.feature}
                      fill={
                        row.category === 'Stress'
                          ? '#E11D48'
                          : row.category === 'Fruit'
                          ? '#0EA5E9'
                          : '#10B981'
                      }
                    />
                  ))}
                  <ErrorBar
                    dataKey="stdKgHa"
                    width={4}
                    strokeWidth={1.5}
                    stroke={darkMode ? '#cbd5e1' : '#334155'}
                    direction="x"
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 2: Pearson Feature Correlations */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Pearson Feature Correlation Matrix with Harvest Yield (r = -0.81 to +0.80)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Stress treatment and cumulative fruit volume dominate linear correlation; fruit count alone (r = 0.00) requires pod weight scaling.
          </p>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
          {FEATURE_CORRELATIONS.map((fc) => {
            const absWidth = Math.min(100, Math.round(Math.abs(fc.r) * 100));
            const isNeg = fc.r < 0;
            const isZero = fc.r === 0;
            return (
              <div
                key={fc.feature}
                className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-900/60"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    {fc.feature}
                  </span>
                  <span
                    className={`font-mono text-xs font-bold tabular-nums ${
                      isNeg
                        ? 'text-rose-600 dark:text-rose-400'
                        : isZero
                        ? 'text-slate-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    r = {fc.r > 0 ? `+${fc.r.toFixed(2)}` : fc.r.toFixed(2)}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full ${
                      isNeg ? 'bg-rose-500' : isZero ? 'bg-slate-400' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.max(4, absWidth)}%` }}
                  />
                </div>
                <p className="mt-2 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                  {fc.note}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Row 3: DNTY Fruit Histogram + WorldVeg Stress Drop */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] xl:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                DNTY 60-DAT Fruit Load Distribution (N = 66 Observed Blocks)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Right-skewed local fruiting distribution: Mean 20.6 · Median 18.8 · Range 6.7–50.7 fruits/plant.
              </p>
            </div>
            <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                Mean 20.6
              </span>
              <span className="rounded-md bg-rose-50 px-2 py-0.5 font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                Med 18.8
              </span>
            </div>
          </div>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={DNTY_FRUIT_HISTOGRAM}
                margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
              >
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis
                  dataKey="range"
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(val: number) => [`${val} blocks`, 'Frequency']}
                />
                <Bar
                  dataKey="count"
                  name="DNTY Blocks"
                  fill="#0EA5E9"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={42}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] xl:col-span-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                WorldVeg Yield by Stress Treatment (N = 899)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Severe stress collapses chili yield by -87% (16.7 → 2.2 t/ha).
              </p>
            </div>
            <span className="rounded-full bg-rose-50 px-2.5 py-0.5 font-mono text-[10px] font-bold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
              -87% Severe Drop
            </span>
          </div>
          <div className="mt-4 h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={WORLDVEG_STRESS_YIELD}
                margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
              >
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis
                  dataKey="treatment"
                  tick={{ fontSize: 10, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  unit=" t"
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(val: number) => [`${val} t/ha`, 'Mean Yield']}
                />
                <Bar dataKey="yieldTHa" radius={[6, 6, 0, 0]} maxBarSize={48}>
                  {WORLDVEG_STRESS_YIELD.map((s) => (
                    <Cell key={s.treatment} fill={s.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            {WORLDVEG_STRESS_YIELD.map((s) => (
              <div
                key={s.treatment}
                className="rounded-lg bg-slate-50 p-2 dark:bg-slate-900/60"
              >
                <div className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                  {s.yieldTHa} t/ha
                </div>
                <div className="text-[10px] text-slate-500">
                  {s.dropVsControl} · n={s.nPlots}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 4: SoilGrids Regional vs MAFF/DSSA Soil Lab */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] xl:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                SoilGrids Damnak Troyoeung Profile (0–30 cm)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Geospatial soil grid flags acidity (pH 5.7–5.8) &amp; 31–36% clay drainage constraints.
              </p>
            </div>
            <Layers className="h-4 w-4 shrink-0 text-amber-500" />
          </div>

          <div className="mt-4 space-y-3">
            {SOILGRIDS_DNTY_PROFILE.map((row) => (
              <div
                key={row.metric}
                className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-900/60"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    {row.metric}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                      row.status === 'high'
                        ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                        : row.status === 'watch'
                        ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                        : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                    }`}
                  >
                    {row.status}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
                  <div>
                    <span className="block text-[10px] text-slate-400">SoilGrids</span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">
                      {row.soilGrids}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-400">DSSA Lab</span>
                    <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                      {row.dssaLab}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-400">Optimal</span>
                    <span className="font-mono text-slate-500">{row.optimal}</span>
                  </div>
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                  {row.note}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                MAFF / DSSA Laboratory Soil Chemistry (Fields A1 &amp; A2)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {SOIL_LAB_FULL_PROFILES.source} · Lab ID {SOIL_LAB_FULL_PROFILES.labId} · Received {SOIL_LAB_FULL_PROFILES.receivedDate}
              </p>
            </div>
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              130.1 t Avoided Input Waste
            </span>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 pr-3">Parameter</th>
                  <th className="px-2.5 py-2.5 text-right">Field A1</th>
                  <th className="px-2.5 py-2.5 text-right">Field A2</th>
                  <th className="px-2.5 py-2.5 text-right">Optimal</th>
                  <th className="px-2.5 py-2.5">Status</th>
                  <th className="py-2.5 pl-2.5">Agronomic Protocol</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {SOIL_LAB_FULL_PROFILES.metrics.map((row) => (
                  <tr key={row.metric} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">
                      {row.metric}{' '}
                      <span className="font-normal text-slate-400">({row.unit})</span>
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {row.fieldA1}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {row.fieldA2}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-500">
                      {row.optMin}–{row.optMax}
                    </td>
                    <td className="px-2.5 py-2.5">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${
                          row.status === 'excess'
                            ? 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
                            : row.status === 'watch'
                            ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                            : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                        }`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="py-2.5 pl-2.5 text-[11px] text-slate-600 dark:text-slate-300">
                      {row.recommendation}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
