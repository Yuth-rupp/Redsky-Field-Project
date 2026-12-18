import React, { useMemo } from 'react';
import {
  Area,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { PaymentTerms } from '../../data/farmTypes';
import { useFarmState } from '../../hooks/useFarmState';
import { formatUsd } from '../../utils/calculations';

const formatAxisUsd = (v: number) => {
  if (Math.abs(v) >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
  if (Math.abs(v) >= 1_000) return `$${Math.round(v / 1_000)}K`;
  return `$${v}`;
};

export const StressSimulatorTab: React.FC = () => {
  const {
    cashflow,
    cashflowBandEnvelope,
    confidenceBand,
    params,
    setParams,
    stress,
    setStress,
    paymentTerms,
    setPaymentTerms,
    darkMode,
  } = useFarmState();

  const t = cashflow.totals;

  const envelopeChartRows = useMemo(() => {
    const p10Rows = cashflowBandEnvelope.P10.monthlyRows;
    const p50Rows = cashflowBandEnvelope.P50.monthlyRows;
    const p90Rows = cashflowBandEnvelope.P90.monthlyRows;
    return cashflow.monthlyRows.map((row, idx) => ({
      monthLabel: row.monthLabel,
      cashInflowUsd: row.cashInflowUsd,
      totalOutflowUsd: row.totalOutflowUsd,
      activeCumUsd: row.cumulativeCashUsd,
      p10CumUsd: p10Rows[idx]?.cumulativeCashUsd ?? row.cumulativeCashUsd,
      p50CumUsd: p50Rows[idx]?.cumulativeCashUsd ?? row.cumulativeCashUsd,
      p90CumUsd: p90Rows[idx]?.cumulativeCashUsd ?? row.cumulativeCashUsd,
    }));
  }, [cashflow.monthlyRows, cashflowBandEnvelope]);

  const tooltipStyle = {
    backgroundColor: darkMode ? '#0f172a' : '#ffffff',
    borderColor: darkMode ? '#334155' : '#e2e8f0',
    borderRadius: '10px',
    fontSize: '12px',
    color: darkMode ? '#f8fafc' : '#0f172a',
    boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.25)',
  };

  return (
    <div className="space-y-6">
      {/* Sliders Panel */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Live Sensitivity Levers
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Every slider dynamically shifts all three P10, P50, and P90 cumulative treasury trajectories in real time.
            </p>
          </div>
          <select
            value={paymentTerms}
            onChange={(e) => setPaymentTerms(e.target.value as PaymentTerms)}
            aria-label="Off-taker payment terms"
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="Spot Cash (0-Day)">Spot Cash (0-Day)</option>
            <option value="15-Day Off-Taker Split">15-Day Off-Taker Split</option>
            <option value="30-Day Credit">30-Day Credit</option>
          </select>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Grade-A Farm-Gate Price
              </span>
              <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                ${params.sellingPriceGradeA.toFixed(2)}/kg
              </span>
            </div>
            <input
              type="range"
              min={0.45}
              max={1.55}
              step={0.05}
              value={params.sellingPriceGradeA}
              onChange={(e) =>
                setParams((prev) => ({
                  ...prev,
                  sellingPriceGradeA: Number(e.target.value),
                }))
              }
              className="w-full"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Estate Yield Shock
              </span>
              <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                {stress.yieldShockPct >= 0 ? '+' : ''}
                {stress.yieldShockPct}%
              </span>
            </div>
            <input
              type="range"
              min={-40}
              max={25}
              step={1}
              value={stress.yieldShockPct}
              onChange={(e) =>
                setStress((s) => ({ ...s, yieldShockPct: Number(e.target.value) }))
              }
              className="w-full"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Extra Pest / Post-Harvest Loss
              </span>
              <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                {stress.pestLossPct}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={25}
              step={1}
              value={stress.pestLossPct}
              onChange={(e) =>
                setStress((s) => ({ ...s, pestLossPct: Number(e.target.value) }))
              }
              className="w-full"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Labor Cost Multiplier
              </span>
              <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                {stress.laborCostMultPct}%
              </span>
            </div>
            <input
              type="range"
              min={75}
              max={150}
              step={5}
              value={stress.laborCostMultPct}
              onChange={(e) =>
                setStress((s) => ({ ...s, laborCostMultPct: Number(e.target.value) }))
              }
              className="w-full"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Fertilizer &amp; Input Inflation
              </span>
              <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                {stress.inputInflationPct >= 0 ? '+' : ''}
                {stress.inputInflationPct}%
              </span>
            </div>
            <input
              type="range"
              min={-15}
              max={40}
              step={5}
              value={stress.inputInflationPct}
              onChange={(e) =>
                setStress((s) => ({ ...s, inputInflationPct: Number(e.target.value) }))
              }
              className="w-full"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Opening Treasury Reserve
              </span>
              <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                {formatUsd(params.openingCashUsd, true)}
              </span>
            </div>
            <input
              type="range"
              min={50000}
              max={500000}
              step={25000}
              value={params.openingCashUsd}
              onChange={(e) =>
                setParams((prev) => ({
                  ...prev,
                  openingCashUsd: Number(e.target.value),
                }))
              }
              className="w-full"
            />
          </div>
        </div>
      </div>

      {/* P10 vs P50 vs P90 Financial Risk Envelope + Cost Structure */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] xl:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                P10 / P50 / P90 Cumulative Cashflow Risk Envelope
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Shaded upside-to-downside treasury envelope with active {confidenceBand} monthly cash inflows and OPEX outflows.
              </p>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              Active: {confidenceBand} · Trough {t.workingCapitalTroughMonth}
            </span>
          </div>

          <div className="mt-4 h-76">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={envelopeChartRows}
                margin={{ top: 10, right: 12, left: -4, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="p90EnvelopeFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="p10EnvelopeFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.14} />
                    <stop offset="95%" stopColor="#F59E0B" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  vertical={false}
                  strokeDasharray="3 3"
                  stroke={darkMode ? '#1e293b' : '#e2e8f0'}
                />
                <XAxis
                  dataKey="monthLabel"
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={formatAxisUsd}
                />
                <ReferenceLine y={0} stroke="#64748b" strokeDasharray="3 3" />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(val: number, name: string) => [formatUsd(val), name]}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Area
                  type="monotone"
                  dataKey="p90CumUsd"
                  name="P90 Optimistic Envelope"
                  stroke="#10B981"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  fill="url(#p90EnvelopeFill)"
                />
                <Area
                  type="monotone"
                  dataKey="p10CumUsd"
                  name="P10 Cautious Floor"
                  stroke="#F59E0B"
                  strokeWidth={1.75}
                  strokeDasharray="4 3"
                  fill="url(#p10EnvelopeFill)"
                />
                <Bar
                  dataKey="cashInflowUsd"
                  name={`Inflow (${confidenceBand})`}
                  fill="#10B981"
                  fillOpacity={0.78}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={18}
                />
                <Bar
                  dataKey="totalOutflowUsd"
                  name="Monthly OPEX"
                  fill="#94A3B8"
                  fillOpacity={0.72}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={18}
                />
                <Line
                  type="monotone"
                  dataKey="p50CumUsd"
                  name="P50 Median Treasury"
                  stroke="#E11D48"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#E11D48' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* OPEX Cost Breakdown */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] xl:col-span-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            OPEX Structure ({formatUsd(t.totalOutflowUsd, true)})
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            ${Math.round(t.costPerHaUsd).toLocaleString()}/ha · Soil lab saves +{formatUsd(t.soilSavingsUsd, true)}
          </p>
          <div className="mt-3 h-44">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={cashflow.costBreakdown}
                  dataKey="amountUsd"
                  nameKey="label"
                  innerRadius={44}
                  outerRadius={70}
                  paddingAngle={2}
                >
                  {cashflow.costBreakdown.map((item) => (
                    <Cell key={item.key} fill={item.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(val: number) => formatUsd(val)}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 space-y-1.5 text-xs">
            {cashflow.costBreakdown.slice(0, 5).map((c) => (
              <div key={c.key} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 truncate text-slate-600 dark:text-slate-300">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-xs"
                    style={{ backgroundColor: c.color }}
                  />
                  <span className="truncate">{c.label}</span>
                </span>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  {c.sharePct}%
                </span>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400">Peak Working Deficit</span>
            <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
              {formatUsd(t.peakWorkingCapitalDeficitUsd, true)} ({t.cashRunwayMonths}m runway)
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
