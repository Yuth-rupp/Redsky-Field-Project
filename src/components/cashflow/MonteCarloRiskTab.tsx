import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Coins,
  Compass,
  Cpu,
  Grid3X3,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import { KpiCard } from '../KpiCard';
import { useFarmState } from '../../hooks/useFarmState';
import { useTruth } from '../../lib/useTruth';
import {
  buildAssumptionRegister,
  buildDecisionModules,
  DEFAULT_MONTE_CARLO_FX_KHR,
  runMonteCarloSimulation,
  type MonteCarloInput,
  type MonteCarloResult,
} from '../../lib/monteCarlo';
import { buildAllOperationalDecisionModules } from '../../lib/decisionModules';
import { formatSignedUsd, formatUsd } from '../../utils/calculations';

function formatKhrBillions(khr: number): string {
  const b = khr / 1_000_000;
  const sign = b < 0 ? '-' : '';
  return `${sign}${Math.abs(b).toFixed(0)}M KHR`;
}

export const MonteCarloRiskTab: React.FC = () => {
  const { cashflow, estateHeadlines, darkMode, zones, enrichedBlocks, weather } = useFarmState();
  const { truth } = useTruth();
  const t = cashflow.totals;

  const [yieldSigmaPct, setYieldSigmaPct] = useState(28);
  const [priceSigmaPct, setPriceSigmaPct] = useState(16);
  const [yieldPriceCorr, setYieldPriceCorr] = useState(-0.25);
  const [yieldCullCorr, setYieldCullCorr] = useState(-0.15);
  const [inputFxCorr, setInputFxCorr] = useState(0.2);
  const [fxKhrPerUsd, setFxKhrPerUsd] = useState(DEFAULT_MONTE_CARLO_FX_KHR);
  const [hedgeCoveragePct, setHedgeCoveragePct] = useState(50);
  const [hedgeFloorUsdKg, setHedgeFloorUsdKg] = useState(0.78);
  const [currency, setCurrency] = useState<'USD' | 'KHR'>('USD');
  const [workerMode, setWorkerMode] = useState<'worker' | 'sync'>('worker');
  const [computing, setComputing] = useState(false);

  const mcInput = useMemo<MonteCarloInput>(
    () => ({
      runs: 10000,
      seed: 862026,
      areaHa: Math.max(1, estateHeadlines.plantedAreaHa),
      baseGrossTonnes: Math.max(10, t.grossHarvestTonnes),
      basePriceUsdKg: Math.max(0.25, t.blendedGrossPriceKg),
      baseCullFrac: Math.min(
        0.4,
        Math.max(0.02, t.cullTonnes / Math.max(1, t.grossHarvestTonnes))
      ),
      baseTotalCostUsd: Math.max(10000, t.totalOutflowUsd),
      laborCostShare: 0.35,
      inputCostShare: 0.45,
      yieldSigma: yieldSigmaPct / 100,
      priceSigma: priceSigmaPct / 100,
      yieldPriceCorr,
      yieldCullCorr,
      inputFxCorr,
      costSigma: 0.08,
      cullSigma: 0.04,
      fxKhrPerUsd,
      openingCashUsd: t.openingCashUsd,
      hedgeCoveragePct: hedgeCoveragePct / 100,
      hedgeFloorUsdKg,
    }),
    [
      estateHeadlines.plantedAreaHa,
      fxKhrPerUsd,
      hedgeCoveragePct,
      hedgeFloorUsdKg,
      inputFxCorr,
      priceSigmaPct,
      t.blendedGrossPriceKg,
      t.cullTonnes,
      t.grossHarvestTonnes,
      t.openingCashUsd,
      t.totalOutflowUsd,
      yieldCullCorr,
      yieldPriceCorr,
      yieldSigmaPct,
    ]
  );

  const [result, setResult] = useState<MonteCarloResult>(() =>
    runMonteCarloSimulation({ ...mcInput, runs: 2500 })
  );
  const workerRef = useRef<Worker | null>(null);
  const reqIdRef = useRef(0);

  useEffect(() => {
    try {
      const worker = new Worker(
        new URL('../../workers/monteCarlo.worker.ts', import.meta.url),
        { type: 'module' }
      );
      workerRef.current = worker;
      setWorkerMode('worker');
      worker.onmessage = (e: MessageEvent<{ requestId: number; result: MonteCarloResult }>) => {
        if (e.data.requestId === reqIdRef.current) {
          setResult(e.data.result);
          setComputing(false);
        }
      };
      return () => {
        worker.terminate();
        workerRef.current = null;
      };
    } catch {
      setWorkerMode('sync');
      return undefined;
    }
  }, []);

  useEffect(() => {
    const nextId = ++reqIdRef.current;
    setComputing(true);
    if (workerRef.current) {
      workerRef.current.postMessage({ requestId: nextId, input: mcInput });
    } else {
      const timer = window.setTimeout(() => {
        if (nextId === reqIdRef.current) {
          setResult(runMonteCarloSimulation(mcInput));
          setComputing(false);
        }
      }, 0);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [mcInput]);

  const assumptions = useMemo(
    () =>
      buildAssumptionRegister({
        plantedAreaHa: estateHeadlines.plantedAreaHa,
        basePriceUsdKg: t.blendedGrossPriceKg,
        costPerHaUsd: t.costPerHaUsd,
        cullRatePct: (t.cullTonnes / Math.max(1, t.grossHarvestTonnes)) * 100,
        fxKhrPerUsd,
        soilSavingsUsd: t.soilSavingsUsd,
        yieldSigma: yieldSigmaPct / 100,
        priceSigma: priceSigmaPct / 100,
      }),
    [
      estateHeadlines.plantedAreaHa,
      fxKhrPerUsd,
      priceSigmaPct,
      t.blendedGrossPriceKg,
      t.costPerHaUsd,
      t.cullTonnes,
      t.grossHarvestTonnes,
      t.soilSavingsUsd,
      yieldSigmaPct,
    ]
  );

  const needsSourceCount = useMemo(
    () => assumptions.filter((a) => a.needsSource).length,
    [assumptions]
  );

  const decisionModules = useMemo(
    () =>
      buildDecisionModules({
        mc: result,
        idleBlocks: estateHeadlines.unplantedBlocks,
        idleAreaHa: Number((estateHeadlines.unplantedBlocks * truth.farm.ha_per_block_exact).toFixed(2)),
        expectedYieldTHa: estateHeadlines.farmMeanTHa,
        costPerHaUsd: t.costPerHaUsd,
        basePriceUsdKg: t.blendedGrossPriceKg,
        minTreasuryCashUsd: t.minTreasuryCashUsd,
        workingCapitalTroughMonth: t.workingCapitalTroughMonth,
        soilSavingsUsd: t.soilSavingsUsd,
        hedgeFloorUsdKg,
        hedgeCoveragePct: hedgeCoveragePct / 100,
      }),
    [
      estateHeadlines.farmMeanTHa,
      estateHeadlines.unplantedBlocks,
      hedgeCoveragePct,
      hedgeFloorUsdKg,
      result,
      t.blendedGrossPriceKg,
      t.costPerHaUsd,
      t.minTreasuryCashUsd,
      t.soilSavingsUsd,
      t.workingCapitalTroughMonth,
      truth.farm.ha_per_block_exact,
    ]
  );

  const operationalModules = useMemo(
    () =>
      buildAllOperationalDecisionModules({
        zones,
        blocks: enrichedBlocks,
        weather,
        soilSavingsUsd: t.soilSavingsUsd,
      }),
    [enrichedBlocks, t.soilSavingsUsd, weather, zones]
  );

  const formatMoney = (usd: number) =>
    currency === 'USD'
      ? formatSignedUsd(usd, true)
      : formatKhrBillions(usd * fxKhrPerUsd);

  const cellMap = useMemo(() => {
    const map = new Map<string, (typeof result.breakEvenSurface)[number]>();
    for (const c of result.breakEvenSurface) {
      map.set(`${c.priceUsdKg}_${c.yieldTHa}`, c);
    }
    return map;
  }, [result.breakEvenSurface]);

  return (
    <div className="space-y-5">
      {/* Control Strip */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-[#3085D2]" />
            <div>
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                10,000-Run Seeded Monte Carlo Controls (seed 862026)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                User-editable correlation matrix (ρ yield-price = {yieldPriceCorr.toFixed(2)}, yield-cull = {yieldCullCorr.toFixed(2)}, cost-FX = {inputFxCorr.toFixed(2)}) via{' '}
                {workerMode === 'worker' ? 'Web Worker' : 'sync engine'} ({result.elapsedMs} ms)
                {computing ? ' · updating…' : ''}.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-900">
              {(['USD', 'KHR'] as const).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setCurrency(cur)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    currency === cur
                      ? 'bg-[#3085D2] text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                  }`}
                >
                  {cur}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="flex justify-between text-[11px]">
              <span className="font-medium text-slate-600 dark:text-slate-300">Yield σ</span>
              <span className="font-mono font-bold text-[#3085D2]">±{yieldSigmaPct}%</span>
            </div>
            <input
              type="range"
              aria-label="Yield uncertainty sigma percent"
              min={10}
              max={45}
              step={2}
              value={yieldSigmaPct}
              onChange={(e) => setYieldSigmaPct(Number(e.target.value))}
              className="mt-1 w-full accent-[#3085D2]"
            />
          </div>
          <div>
            <div className="flex justify-between text-[11px]">
              <span className="font-medium text-slate-600 dark:text-slate-300">Price σ</span>
              <span className="font-mono font-bold text-[#3085D2]">±{priceSigmaPct}%</span>
            </div>
            <input
              type="range"
              aria-label="Price volatility sigma percent"
              min={5}
              max={35}
              step={1}
              value={priceSigmaPct}
              onChange={(e) => setPriceSigmaPct(Number(e.target.value))}
              className="mt-1 w-full accent-[#3085D2]"
            />
          </div>
          <div>
            <div className="flex justify-between text-[11px]">
              <span className="font-medium text-slate-600 dark:text-slate-300">Hedge Volume</span>
              <span className="font-mono font-bold text-[#3085D2]">{hedgeCoveragePct}%</span>
            </div>
            <input
              type="range"
              aria-label="Hedge volume coverage percent"
              min={0}
              max={100}
              step={10}
              value={hedgeCoveragePct}
              onChange={(e) => setHedgeCoveragePct(Number(e.target.value))}
              className="mt-1 w-full accent-[#3085D2]"
            />
          </div>
          <div>
            <div className="flex justify-between text-[11px]">
              <span className="font-medium text-slate-600 dark:text-slate-300">Floor Price</span>
              <span className="font-mono font-bold text-[#3085D2]">${hedgeFloorUsdKg.toFixed(2)}/kg</span>
            </div>
            <input
              type="range"
              aria-label="Hedge floor price USD per kg"
              min={0.55}
              max={1.05}
              step={0.02}
              value={hedgeFloorUsdKg}
              onChange={(e) => setHedgeFloorUsdKg(Number(e.target.value))}
              className="mt-1 w-full accent-[#3085D2]"
            />
          </div>
          <div>
            <div className="flex justify-between text-[11px]">
              <span className="font-medium text-slate-600 dark:text-slate-300">FX (KHR/USD)</span>
              <span className="font-mono font-bold text-[#3085D2]">{fxKhrPerUsd}</span>
            </div>
            <input
              type="range"
              aria-label="FX rate KHR per USD"
              min={3950}
              max={4250}
              step={10}
              value={fxKhrPerUsd}
              onChange={(e) => setFxKhrPerUsd(Number(e.target.value))}
              className="mt-1 w-full accent-[#3085D2]"
            />
          </div>
          <div>
            <div className="flex justify-between text-[11px]">
              <span className="font-medium text-slate-600 dark:text-slate-300">ρ (Yield ↔ Price)</span>
              <span className="font-mono font-bold text-[#3085D2]">{yieldPriceCorr.toFixed(2)}</span>
            </div>
            <input
              type="range"
              aria-label="Yield price correlation"
              min={-0.8}
              max={0.8}
              step={0.05}
              value={yieldPriceCorr}
              onChange={(e) => setYieldPriceCorr(Number(e.target.value))}
              className="mt-1 w-full accent-[#3085D2]"
            />
          </div>
          <div>
            <div className="flex justify-between text-[11px]">
              <span className="font-medium text-slate-600 dark:text-slate-300">ρ (Yield ↔ Cull)</span>
              <span className="font-mono font-bold text-[#3085D2]">{yieldCullCorr.toFixed(2)}</span>
            </div>
            <input
              type="range"
              aria-label="Yield cull correlation"
              min={-0.8}
              max={0.8}
              step={0.05}
              value={yieldCullCorr}
              onChange={(e) => setYieldCullCorr(Number(e.target.value))}
              className="mt-1 w-full accent-[#3085D2]"
            />
          </div>
          <div>
            <div className="flex justify-between text-[11px]">
              <span className="font-medium text-slate-600 dark:text-slate-300">ρ (Cost ↔ FX)</span>
              <span className="font-mono font-bold text-[#3085D2]">{inputFxCorr.toFixed(2)}</span>
            </div>
            <input
              type="range"
              aria-label="Input cost FX correlation"
              min={-0.8}
              max={0.8}
              step={0.05}
              value={inputFxCorr}
              onChange={(e) => setInputFxCorr(Number(e.target.value))}
              className="mt-1 w-full accent-[#3085D2]"
            />
          </div>
        </div>
      </div>

      {/* 4 Monte Carlo KPI Cards + Monthly Liquidity Strip */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          compact
          label="Simulated Median (P50)"
          value={formatMoney(result.p50Usd)}
          statusLabel={currency === 'USD' ? formatKhrBillions(result.p50Khr) : formatUsd(result.p50Usd, true)}
          contextLine={`P10 ${formatMoney(result.p10Usd)} · P90 ${formatMoney(result.p90Usd)}`}
          tone={result.p50Usd >= 0 ? 'emerald' : 'rose'}
          icon={<Coins className="h-4 w-4" />}
        />
        <KpiCard
          compact
          label="Probability of Loss"
          value={`${result.probLossPct}%`}
          statusLabel={
            result.hedgedProbLossPct !== null ? `Hedged: ${result.hedgedProbLossPct}%` : 'Spot Unhedged'
          }
          contextLine={`Neg-cash month: ${result.probNegativeCashAnyMonthPct}% · ${result.probRoiAbove25Pct}% ≥25% ROI`}
          tone={result.probLossPct <= 20 ? 'emerald' : result.probLossPct <= 40 ? 'amber' : 'rose'}
          icon={<ShieldAlert className="h-4 w-4" />}
        />
        <KpiCard
          compact
          label="Tail Risk CVaR (Worst 10%)"
          value={formatMoney(result.cvar10Usd)}
          statusLabel={
            result.hedgedCvar10Usd !== null ? `Hedged ${formatMoney(result.hedgedCvar10Usd)}` : 'Expected Shortfall'
          }
          contextLine={`P5 cash low: ${formatMoney(result.p5CashLowPointUsd)} · Buffer: ${formatUsd(result.requiredWorkingCapitalBufferUsd, true)}`}
          tone={result.cvar10Usd >= 0 ? 'sky' : 'rose'}
          icon={<Activity className="h-4 w-4" />}
        />
        <KpiCard
          compact
          label="Break-Even Threshold"
          value={`$${result.breakEvenPriceUsdKg.toFixed(2)}/kg`}
          statusLabel={`${result.breakEvenYieldTHa} t/ha`}
          contextLine={`Opening cash ${formatUsd(t.openingCashUsd, true)} · ${estateHeadlines.plantedAreaHa} ha`}
          tone={t.blendedGrossPriceKg > result.breakEvenPriceUsdKg ? 'emerald' : 'rose'}
          icon={<Cpu className="h-4 w-4" />}
        />
      </div>

      {/* Top 3 Variance Drivers Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900/60">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            Top 3 Variance Drivers (±20% OAT):
          </span>
          {result.topVarianceDrivers.map((drv, i) => (
            <span
              key={drv}
              className="rounded-md bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800 shadow-2xs ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700"
            >
              {i + 1}. {drv}
            </span>
          ))}
        </div>
        {needsSourceCount > 0 && (
          <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-500/20 dark:text-amber-300">
            <AlertTriangle className="h-3 w-3" />
            {needsSourceCount} assumptions flagged &quot;needs source&quot;
          </span>
        )}
      </div>

      {/* Distribution Histogram + Tornado Sensitivity */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827]">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Net Operating Profit Distribution (10,000 Runs, USD)
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            In simple words: Rose bars show losing seasons (&lt;$0); blue bars show profitable seasons across 10,000 simulated climates and prices.
          </p>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={result.histogram} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid
                  vertical={false}
                  strokeDasharray="3 3"
                  stroke={darkMode ? '#1e293b' : '#e2e8f0'}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 9, fill: '#94a3b8' }}
                  interval={3}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: darkMode ? '#0f172a' : '#ffffff',
                    borderColor: darkMode ? '#334155' : '#e2e8f0',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" name="Simulations" radius={[3, 3, 0, 0]}>
                  {result.histogram.map((bin, idx) => (
                    <Cell key={idx} fill={bin.isLoss ? '#D55E00' : '#0072B2'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827]">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Tornado Sensitivity Analysis (±20% One-At-A-Time)
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            In simple words: Longer bars move profit the most when that single input swings ±20%.
          </p>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={result.tornado}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 20, bottom: 0 }}
              >
                <CartesianGrid
                  horizontal={false}
                  strokeDasharray="3 3"
                  stroke={darkMode ? '#1e293b' : '#e2e8f0'}
                />
                <XAxis
                  type="number"
                  tick={{ fontSize: 10, fill: '#94a3b8' }}
                  tickFormatter={(v: number) => `${Math.round(v / 1000)}k`}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="driver"
                  width={150}
                  tick={{ fontSize: 10, fill: darkMode ? '#cbd5e1' : '#334155' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(v: number) => formatSignedUsd(v)}
                  contentStyle={{
                    backgroundColor: darkMode ? '#0f172a' : '#ffffff',
                    borderColor: darkMode ? '#334155' : '#e2e8f0',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <ReferenceLine x={0} stroke="#64748b" />
                <Bar
                  dataKey="lowDeltaUsd"
                  name="Downside (-20%)"
                  fill="#D55E00"
                  radius={[4, 0, 0, 4]}
                  maxBarSize={16}
                />
                <Bar
                  dataKey="highDeltaUsd"
                  name="Upside (+20%)"
                  fill="#009E73"
                  radius={[0, 4, 4, 0]}
                  maxBarSize={16}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Break-Even 2D Price × Yield Surface */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex items-center gap-2">
          <Grid3X3 className="h-4 w-4 text-[#3085D2]" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Break-Even Profitability Surface (Price $/kg × Yield t/ha)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              In simple words: Blue/green cells make money; amber/vermilion cells lose money across {estateHeadlines.plantedAreaHa} ha at active cost structure ({formatUsd(t.totalOutflowUsd, true)}).
            </p>
          </div>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] border-separate border-spacing-1 text-center text-[11px]">
            <thead>
              <tr>
                <th className="px-2 py-1.5 text-left text-[10px] font-semibold uppercase text-slate-500">
                  Price \ Yield
                </th>
                {result.surfaceYieldsTHa.map((y) => (
                  <th
                    key={y}
                    className="px-2 py-1.5 font-mono text-[10px] font-semibold text-slate-600 dark:text-slate-300"
                  >
                    {y.toFixed(1)} t/ha
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.surfacePrices.map((p) => (
                <tr key={p}>
                  <td className="px-2 py-1.5 text-left font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                    ${p.toFixed(2)}/kg
                  </td>
                  {result.surfaceYieldsTHa.map((y) => {
                    const cell = cellMap.get(`${p}_${y}`);
                    if (!cell) return <td key={y} />;
                    const toneClass =
                      cell.netProfitUsd >= 150000
                        ? 'bg-emerald-700 text-white'
                        : cell.netProfitUsd >= 40000
                        ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/25 dark:text-emerald-200'
                        : cell.netProfitUsd >= 0
                        ? 'bg-sky-50 text-sky-900 dark:bg-sky-500/20 dark:text-sky-200'
                        : cell.netProfitUsd >= -80000
                        ? 'bg-amber-50 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200'
                        : 'bg-orange-100 text-orange-950 dark:bg-orange-500/25 dark:text-orange-200';
                    return (
                      <td
                        key={y}
                        title={`ROI ${cell.roiPct}%`}
                        className={`rounded-md px-2 py-2 font-mono font-semibold tabular-nums ${toneClass}`}
                      >
                        {formatMoney(cell.netProfitUsd)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4 Financial Decision Modules */}
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
        {decisionModules.map((mod) => {
          const badgeTone =
            mod.verdict === 'Go' || mod.verdict === 'Recommended'
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
              : mod.verdict === 'Conditional'
              ? 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
              : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300';
          return (
            <div
              key={mod.id}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827]"
            >
              <div className="flex items-start justify-between gap-2">
                <h4 className="text-xs font-semibold text-slate-900 dark:text-white">{mod.title}</h4>
                <span className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold ${badgeTone}`}>
                  {mod.verdict}
                </span>
              </div>
              <div className="mt-2 font-mono text-lg font-bold tabular-nums text-[#3085D2]">
                {mod.headlineMetric}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {mod.summary}
              </p>
              <div className="mt-2 border-t border-slate-100 pt-2 font-mono text-[10px] text-slate-500 dark:border-slate-800">
                {mod.detailLine}
              </div>
            </div>
          );
        })}
      </div>

      {/* 4 Operational Agronomic Decision Modules (inputs / rule / output / why) */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827]">
        <div className="mb-3 flex items-center gap-2">
          <Compass className="h-4 w-4 text-[#3085D2]" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Operational Decision Modules (Inputs · Rule · Output · Why)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Transparent agronomic rules connecting live weather, DSSA vs SoilGrids coverage, scouting alerts, and packhouse limits.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {operationalModules.map((op) => {
            const verdictStyle =
              op.verdict === 'Verified Savings' || op.verdict === 'On Track'
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                : op.verdict === 'Watch'
                ? 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
                : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300';
            return (
              <div
                key={op.id}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900/50"
              >
                <div className="flex items-start justify-between gap-2">
                  <h4 className="font-semibold text-slate-900 dark:text-white">{op.title}</h4>
                  <span className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold ${verdictStyle}`}>
                    {op.verdict}
                  </span>
                </div>
                <dl className="mt-2 space-y-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                  <div>
                    <dt className="inline font-semibold text-slate-800 dark:text-slate-200">Inputs: </dt>
                    <dd className="inline">{op.inputs}</dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold text-slate-800 dark:text-slate-200">Rule: </dt>
                    <dd className="inline">{op.rule}</dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold text-slate-800 dark:text-slate-200">Output: </dt>
                    <dd className="inline">{op.output}</dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold text-slate-800 dark:text-slate-200">Why: </dt>
                    <dd className="inline">{op.why}</dd>
                  </div>
                </dl>
                {op.flags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {op.flags.map((flag) => (
                      <span
                        key={flag}
                        className="rounded-sm bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-900 dark:bg-amber-500/20 dark:text-amber-300"
                      >
                        {flag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Assumption Register */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#3085D2]" />
            Financial &amp; Agronomic Assumption Register ({assumptions.length} entries)
          </h3>
          <span className="text-[11px] text-slate-500">Dual-currency FX: {fxKhrPerUsd} KHR/USD</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:bg-[#0F172A] dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5">ID</th>
                <th className="px-3 py-2.5">Parameter</th>
                <th className="px-3 py-2.5">Active Value</th>
                <th className="px-3 py-2.5">Source / Status</th>
                <th className="px-3 py-2.5">Owner · Date</th>
                <th className="px-3 py-2.5">Conf.</th>
                <th className="px-4 py-2.5">Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {assumptions.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-2 font-mono text-[11px] font-semibold text-slate-500">
                    {a.id}
                  </td>
                  <td className="px-3 py-2 font-semibold text-slate-900 dark:text-white">
                    {a.parameter}
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px] text-[#3085D2]">{a.value}</td>
                  <td className="px-3 py-2">
                    {a.needsSource ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-500/20 dark:text-amber-300">
                        <AlertTriangle className="h-3 w-3" />
                        needs source
                      </span>
                    ) : (
                      <span className="inline-flex rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                        {a.source}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300">
                    <div>{a.owner}</div>
                    <div className="font-mono text-[10px] text-slate-400">{a.date}</div>
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`inline-flex rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                        a.confidence === 'High'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                          : a.confidence === 'Medium'
                          ? 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {a.confidence}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-[11px] text-slate-500 dark:text-slate-400">
                    {a.sourceNote}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
