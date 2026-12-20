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
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FlaskConical, Layers, Sprout } from 'lucide-react';
import { GROWTH_STANDARD_CURVE, SOIL_LAB_FULL_PROFILES } from '../../data/farmData';
import {
  DNTY_FRUIT_HISTOGRAM,
  FEATURE_CORRELATIONS,
  PERMUTATION_IMPORTANCE,
  SOILGRIDS_DNTY_PROFILE,
  WORLDVEG_SCATTER_POINTS,
  WORLDVEG_STRESS_YIELD,
} from '../../data/scientificData';
import { useTruth } from '../../lib/useTruth';
import { useFarmState } from '../../hooks/useFarmState';

export const DiagnosticsSoilTab: React.FC = () => {
  const { truth } = useTruth();
  const { darkMode } = useFarmState();
  const m2 = truth.external_benchmarks.model2_early_fruits;
  const m3 = truth.external_benchmarks.model3_tuned_extra_trees;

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
      {/* Row 0 (Featured): DSSA RUPP Soil Lab Horizontal Threshold Range Gauges + SoilGrids */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] dark:shadow-none xl:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#256DB0] dark:text-sky-400">
                <FlaskConical className="h-3.5 w-3.5" />
                MAFF / DSSA Laboratory Chemistry · Visual Threshold Gauges
              </div>
              <h2 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                DSSA RUPP Soil Profile vs. Optimal Chili Bands (Fields A1 &amp; A2)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {SOIL_LAB_FULL_PROFILES.source} · Lab ID {SOIL_LAB_FULL_PROFILES.labId} · Received {SOIL_LAB_FULL_PROFILES.receivedDate}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[10px]">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                {truth.data_quality.soil_avoided_tonnes.toFixed(1)} t Avoided Input Waste
              </span>
            </div>
          </div>

          {/* Gauge Legend */}
          <div className="mt-3 flex flex-wrap items-center gap-4 border-b border-slate-100 pb-3 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-5 rounded-sm bg-emerald-200 dark:bg-emerald-500/30" />
              Optimal Range
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#3085D2] ring-2 ring-white dark:ring-slate-900" />
              Field A1 Pin
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rotate-45 bg-[#0F172A] dark:bg-[#D0F24B]" />
              Field A2 Pin
            </span>
          </div>

          {/* Horizontal Threshold Range Gauges */}
          <div className="mt-4 space-y-4">
            {SOIL_LAB_FULL_PROFILES.metrics.map((row) => {
              const allVals = [row.optMin, row.optMax, row.fieldA1, row.fieldA2];
              const rawMin = Math.min(...allVals);
              const rawMax = Math.max(...allVals);
              const domainMin = Math.max(0, rawMin * 0.72);
              const domainMax = Math.max(rawMax * 1.16, row.optMax * 1.35);
              const span = Math.max(0.001, domainMax - domainMin);

              const toPct = (v: number) =>
                Math.min(97, Math.max(3, ((v - domainMin) / span) * 100));

              const optLeft = toPct(row.optMin);
              const optWidth = Math.max(8, toPct(row.optMax) - optLeft);
              const a1Pct = toPct(row.fieldA1);
              const a2Pct = toPct(row.fieldA2);

              const statusLabel =
                row.status === 'optimal'
                  ? 'Optimal'
                  : row.status === 'watch'
                  ? 'Watch'
                  : 'Action Needed';

              const statusClass =
                row.status === 'optimal'
                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/15 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : row.status === 'watch'
                  ? 'bg-amber-50 text-amber-700 ring-1 ring-amber-600/15 dark:bg-amber-500/15 dark:text-amber-300'
                  : 'bg-rose-50 text-rose-700 ring-1 ring-rose-600/15 dark:bg-rose-500/15 dark:text-rose-300';

              return (
                <div
                  key={row.metric}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800/80 dark:bg-slate-900/50"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        {row.metric}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        ({row.unit})
                      </span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusClass}`}>
                        {statusLabel}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
                      <span className="text-[#256DB0] dark:text-sky-300">
                        A1: <strong>{row.fieldA1}</strong>
                      </span>
                      <span className="text-slate-800 dark:text-[#D0F24B]">
                        A2: <strong>{row.fieldA2}</strong>
                      </span>
                      <span className="text-slate-400">
                        Opt {row.optMin}–{row.optMax}
                      </span>
                    </div>
                  </div>

                  {/* Gauge Track */}
                  <div className="relative mt-3 h-3 w-full rounded-full bg-gradient-to-r from-amber-100/90 via-slate-200/70 to-rose-100/90 dark:from-amber-950/50 dark:via-slate-800 dark:to-rose-950/50">
                    {/* Optimal Shaded Band */}
                    <div
                      className="absolute bottom-0 top-0 rounded-full bg-emerald-400/55 ring-1 ring-emerald-500/40 dark:bg-emerald-500/35"
                      style={{ left: `${optLeft}%`, width: `${optWidth}%` }}
                      title={`Optimal Band: ${row.optMin}–${row.optMax} ${row.unit}`}
                    />
                    {/* Field A1 Pin */}
                    <div
                      className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#3085D2] shadow-sm dark:border-slate-900"
                      style={{ left: `${a1Pct}%` }}
                      title={`Field A1: ${row.fieldA1} ${row.unit}`}
                    />
                    {/* Field A2 Pin */}
                    <div
                      className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border-2 border-white bg-[#0F172A] shadow-sm dark:border-slate-900 dark:bg-[#D0F24B]"
                      style={{ left: `${a2Pct}%` }}
                      title={`Field A2: ${row.fieldA2} ${row.unit}`}
                    />
                  </div>

                  <p className="mt-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                    {row.recommendation}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* SoilGrids Damnak Troyoeung Profile */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] dark:shadow-none xl:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                SoilGrids Damnak Troyoeung Profile (0–30 cm)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Geospatial soil grid flags outer-zone acidity (pH 5.7–5.8) &amp; 31–36% clay drainage constraints.
              </p>
            </div>
            <Layers className="h-4 w-4 shrink-0 text-[#3085D2]" />
          </div>

          <div className="mt-4 space-y-3">
            {SOILGRIDS_DNTY_PROFILE.map((row) => (
              <div
                key={row.metric}
                className="rounded-xl border border-slate-100 bg-slate-50/80 p-3.5 dark:border-slate-800/80 dark:bg-slate-900/60"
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
                    <span className="font-mono font-semibold text-[#256DB0] dark:text-sky-300">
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
      </div>

      {/* Row 1 (New Featured): 0–150 DAT Growth Standard vs Observed Farm with Shaded Phase Zones */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] dark:shadow-none">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              <Sprout className="h-3.5 w-3.5" />
              Red Sky 86 Agronomic Phenology · 0–150 DAT
            </div>
            <h2 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
              0–150 DAT Growth Standard vs. Observed Farm Canopy Height (cm)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Shaded phenology windows track Vegetative (0–30d), Flowering (30–60d), Fruit-Set (60–90d), and Harvest (90–150d) stages across Cat A &amp; Cat B blocks.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              0–30d Vegetative
            </span>
            <span className="rounded-full bg-[#EFF6FF] px-2 py-0.5 text-[#256DB0] dark:bg-sky-500/15 dark:text-sky-300">
              30–60d Flowering
            </span>
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
              60–90d Fruit-Set
            </span>
            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
              90–150d Harvest
            </span>
          </div>
        </div>

        <div className="mt-4 h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={GROWTH_STANDARD_CURVE}
              margin={{ top: 18, right: 20, left: -6, bottom: 4 }}
            >
              <CartesianGrid vertical={false} strokeDasharray="3 3" stroke={gridStroke} />
              <ReferenceArea
                x1={0}
                x2={30}
                fill={darkMode ? '#059669' : '#10B981'}
                fillOpacity={darkMode ? 0.08 : 0.09}
                label={{
                  value: 'Vegetative',
                  position: 'insideTop',
                  fill: darkMode ? '#6ee7b7' : '#047857',
                  fontSize: 10,
                  fontWeight: 600,
                }}
              />
              <ReferenceArea
                x1={30}
                x2={60}
                fill="#3085D2"
                fillOpacity={darkMode ? 0.1 : 0.09}
                label={{
                  value: 'Flowering',
                  position: 'insideTop',
                  fill: darkMode ? '#7dd3fc' : '#1d5fa7',
                  fontSize: 10,
                  fontWeight: 600,
                }}
              />
              <ReferenceArea
                x1={60}
                x2={90}
                fill="#F59E0B"
                fillOpacity={darkMode ? 0.09 : 0.09}
                label={{
                  value: 'Fruit-Set',
                  position: 'insideTop',
                  fill: darkMode ? '#fcd34d' : '#b45309',
                  fontSize: 10,
                  fontWeight: 600,
                }}
              />
              <ReferenceArea
                x1={90}
                x2={150}
                fill="#6366F1"
                fillOpacity={darkMode ? 0.09 : 0.07}
                label={{
                  value: 'Harvest Picks 1–5',
                  position: 'insideTop',
                  fill: darkMode ? '#a5b4fc' : '#4338ca',
                  fontSize: 10,
                  fontWeight: 600,
                }}
              />
              <XAxis
                dataKey="dat"
                type="number"
                domain={[0, 150]}
                ticks={[0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150]}
                tickFormatter={(v: number) => `${v}d`}
                tick={{ fontSize: 11, fill: '#94a3b8' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                domain={[0, 108]}
                unit=" cm"
                tick={{ fontSize: 11, fill: '#94a3b8' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                labelFormatter={(v) => `${v} Days After Transplant (DAT)`}
                formatter={(val: number, name: string) => [`${val} cm`, name]}
              />
              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
              <Line
                type="monotone"
                dataKey="standardHeightCm"
                name="Red Sky 86 Standard (cm)"
                stroke="#0F172A"
                strokeDasharray="5 4"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="observedCatBCm"
                name="Observed Cat B · High Maturity (cm)"
                stroke="#059669"
                strokeWidth={2.5}
                dot={{ r: 3 }}
              />
              <Line
                type="monotone"
                dataKey="observedCatACm"
                name="Observed Cat A · Standard Cohort (cm)"
                stroke="#3085D2"
                strokeWidth={2.5}
                dot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Row 2: WorldVeg Scatter + Holdout Permutation Importance */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] dark:shadow-none xl:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Actual vs. Predicted Harvest Yield (t/ha · WorldVeg N={m3.sample_n}, ext. benchmark)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Train Split (Acc {m3.train_acc_pct}% · R² {m3.train_r2}) vs. Unseen Genotype Holdout (Acc {m3.within_1_5_t_ha_pct}% · R² {m3.test_r2}, external benchmark — not reproduced here).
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
                  stroke="#059669"
                  strokeDasharray="2 3"
                  dot={false}
                  strokeWidth={1}
                />
                <Line
                  data={idealBandLines}
                  dataKey="lowerBand"
                  name="-1.5 t/ha Band"
                  stroke="#059669"
                  strokeDasharray="2 3"
                  dot={false}
                  strokeWidth={1}
                />
                <Scatter
                  data={trainScatter}
                  dataKey="predicted"
                  name={`Train (R² ${m3.train_r2} · ${m3.train_acc_pct}%)`}
                  fill="#3085D2"
                  fillOpacity={0.65}
                />
                <Scatter
                  data={holdoutScatter}
                  dataKey="predicted"
                  name={`Genotype Holdout (R² ${m3.test_r2} · ${m3.within_1_5_t_ha_pct}%)`}
                  fill="#D97706"
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] dark:shadow-none xl:col-span-5">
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
                          ? '#3085D2'
                          : '#059669'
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

      {/* Row 3: Pearson Feature Correlations */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] dark:shadow-none">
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

      {/* Row 4: DNTY Fruit Histogram + WorldVeg Stress Drop */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] dark:shadow-none xl:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                DNTY 60-DAT Fruit Load Distribution (N = {m2.sample_n} Observed Blocks)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Right-skewed local fruiting distribution: Mean 20.6 · Median 18.8 · Range 6.7–50.7 fruits/plant.
              </p>
            </div>
            <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                Mean 20.6
              </span>
              <span className="rounded-md bg-[#EFF6FF] px-2 py-0.5 font-semibold text-[#256DB0] dark:bg-sky-500/15 dark:text-sky-300">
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
                  fill="#3085D2"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={42}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] dark:shadow-none xl:col-span-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                WorldVeg Yield by Stress Treatment (N = {m3.sample_n}, ext. benchmark)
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
    </div>
  );
};
