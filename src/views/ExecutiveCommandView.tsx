import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  ErrorBar,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CloudRain,
  Download,
  Printer,
  Scale,
  Sprout,
  TrendingUp,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ExplainBanner } from '../components/ExplainBanner';
import { KpiCard } from '../components/KpiCard';
import { PageHeader, SubTabBar } from '../components/PageHeader';

const SpatialWeatherTab = lazy(() =>
  import('../components/command/SpatialWeatherTab').then((m) => ({ default: m.SpatialWeatherTab }))
);
import { GROWTH_STANDARD_CURVE, PRODUCTION_MODELS } from '../data/farmData';
import type { ConfidenceBand } from '../data/farmTypes';
import { buildZoneForecastsFromTruth } from '../data/scientificData';
import { useTruth } from '../lib/useTruth';
import { useFarmState } from '../hooks/useFarmState';
import { formatUsd } from '../utils/calculations';

type CommandTab = 'overview' | 'spatial';

const formatAxisUsd = (v: number) => {
  if (Math.abs(v) >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
  if (Math.abs(v) >= 1_000) return `$${Math.round(v / 1_000)}K`;
  return `$${v}`;
};

export const ExecutiveCommandView: React.FC = () => {
  const {
    enrichedBlocks,
    zones,
    cashflow,
    confidenceBand,
    setConfidenceBand,
    weather,
    cashLedger,
    stress,
    stage8Metrics,
    frozenBlockForecasts,
    stage8WeighIns,
    estateHeadlines,
    setSelectedZoneNum,
    setSelectedBlockDrawerId,
    activeSubTab,
    setActiveSubTab,
    navigateTo,
    setExecutiveBriefOpen,
    addToast,
    darkMode,
  } = useFarmState();
  const { truth } = useTruth();

  const [tab, setTab] = useState<CommandTab>('overview');
  const [boardView, setBoardView] = useState<'chart' | 'table'>('chart');

  useEffect(() => {
    if (activeSubTab === 'overview' || activeSubTab === 'spatial') {
      setTab(activeSubTab);
      setActiveSubTab(null);
    }
  }, [activeSubTab, setActiveSubTab]);

  const rain7dMm = useMemo(
    () => Math.round(weather.daily.reduce((sum, d) => sum + d.precipMm, 0) * 10) / 10,
    [weather.daily]
  );

  const tooltipStyle = {
    backgroundColor: darkMode ? '#0f172a' : '#ffffff',
    borderColor: darkMode ? '#334155' : '#e2e8f0',
    borderRadius: '10px',
    fontSize: '12px',
    color: darkMode ? '#f8fafc' : '#0f172a',
    boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.25)',
  };

  const zoneP10P90Data = useMemo(
    () =>
      buildZoneForecastsFromTruth(truth).map((z) => ({
        zone: z.zone,
        name: z.zoneCode,
        category: z.category,
        plantedBlocks: z.plantedBlocks,
        p10THa: z.p10THa,
        p50THa: z.p50THa,
        p90THa: z.p90THa,
        p50Tonnes: z.p50Tonnes,
        areaHa: z.areaHa,
        highRiskBlocks: z.highRiskBlocks,
        primaryHazard: z.primaryHazard,
        uncertaintyBar: [
          Number((z.p50THa - z.p10THa).toFixed(2)),
          Number((z.p90THa - z.p50THa).toFixed(2)),
        ] as [number, number],
      })),
    [truth]
  );

  const yDomainMax = useMemo(
    () => Math.ceil(Math.max(...zoneP10P90Data.map((z) => z.p90THa), 15) / 5) * 5,
    [zoneP10P90Data]
  );

  const cashChartData = useMemo(
    () =>
      cashflow.monthlyRows.map((r) => ({
        month: r.monthLabel.slice(0, 3),
        inflow: Math.round(r.cashInflowUsd),
        outflow: Math.round(r.totalOutflowUsd),
        cumCash: Math.round(r.cumulativeCashUsd),
      })),
    [cashflow.monthlyRows]
  );

  const growthCurveData = useMemo(
    () =>
      GROWTH_STANDARD_CURVE.map((p) => ({
        dat: `${p.dat}d`,
        standard: p.standardHeightCm,
        catA: p.observedCatACm,
        catB: p.observedCatBCm,
      })),
    []
  );

  const priorityBlocks = useMemo(
    () =>
      enrichedBlocks
        .filter((b) => b.effectiveStatus === 'planted')
        .sort((a, b) => b.pestRiskScore - a.pestRiskScore)
        .slice(0, 4),
    [enrichedBlocks]
  );

  const handleExportWorkbook = () => {
    void import('../utils/xlsxExport').then(({ exportMasterExcelWorkbook }) =>
      exportMasterExcelWorkbook({
        blocks: enrichedBlocks,
        zones,
        cashflow,
        models: PRODUCTION_MODELS,
        cashLedger,
        weather,
        stress,
        frozenForecasts: frozenBlockForecasts,
        stage8WeighIns,
        truth,
      })
    );
    addToast(
      'Master Workbook Exported',
      `Downloaded ${truth.workbook.base_sheets_count}-sheet Red Sky 86 Excel workbook from active session state.`,
      'info'
    );
  };

  const { t } = useTranslation();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Command Center · DNTY Operations"
        title={t('nav.executive', 'Command Center')}
        subtitle={`P10–P50–P90 chili yield board, 10-zone risk profile, and live treasury outlook across ${truth.farm.planted_blocks} planted blocks (${truth.farm.planted_area_ha.toFixed(2)} ha).`}
        actions={
          <>
            <button
              type="button"
              onClick={handleExportWorkbook}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-sky-300 hover:bg-[#EFF6FF] hover:text-[#256DB0] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              Export Workbook
            </button>
            <button
              type="button"
              onClick={() => setExecutiveBriefOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#1E293B] dark:bg-[#D0F24B] dark:text-[#17242B] dark:hover:bg-[#c5e83d]"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Brief
            </button>
          </>
        }
      />

      {/* 4 Clean Equal-Width Executive KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Projected Harvest (P50)"
          value={`${estateHeadlines.p50Tonnes} t`}
          statusLabel={`P10–P90: ${estateHeadlines.p10Tonnes}–${estateHeadlines.p90Tonnes} t`}
          contextLine={`${estateHeadlines.farmMeanTHa} t/ha mean · ${estateHeadlines.plantedAreaHa} ha`}
          formulaTooltip={`Σ (Block Predicted Yield kg/ha × ${truth.farm.ha_per_block_exact.toFixed(4)} ha) across ${truth.farm.planted_blocks} planted blocks, reconciled between local decomposed and transfer prior into P10–P90 union bounds.`}
          tone="emerald"
          icon={<Sprout className="h-4 w-4" />}
          onClick={() => setBoardView((v) => (v === 'chart' ? 'table' : 'chart'))}
        />
        <KpiCard
          label="Next 7-Day Marketable"
          value={`${estateHeadlines.next7DayMarketableTonnes} t`}
          statusLabel="Reconciled Chain"
          contextLine={`${estateHeadlines.plantedBlocks} planted / ${estateHeadlines.mappedBlocks} mapped blocks`}
          formulaTooltip={`Active harvest-window blocks × weekly pick share × Model 1 fresh pod mass (ext. benchmark N=${truth.external_benchmarks.model1_pod_weight.sample_n}, R² ${truth.external_benchmarks.model1_pod_weight.r2}) scaled to reconciled P50.`}
          tone="sky"
          icon={<Scale className="h-4 w-4" />}
          onClick={() => navigateTo('ml', 'simulator')}
        />
        <KpiCard
          label={`Risk-Adjusted Net (${confidenceBand})`}
          value={formatUsd(cashflow.totals.netCashflowUsd, true)}
          statusLabel={`ROI ${cashflow.totals.roiOnCostPct}%`}
          contextLine={`Break-even $${cashflow.totals.breakEvenPriceKg.toFixed(2)}/kg · Payback ${cashflow.totals.paybackMonth}`}
          formulaTooltip="Accrued Revenue (Grade A/B blended farm-gate × salable harvest) minus Total CAPEX, OPEX, and DSSA-adjusted Basal Fertilizer."
          tone={cashflow.totals.netCashflowUsd >= 0 ? 'emerald' : 'rose'}
          icon={<TrendingUp className="h-4 w-4" />}
          onClick={() => navigateTo('cashflow', 'simulator')}
        />
        <KpiCard
          label="Risk Alerts & Weather"
          value={`${estateHeadlines.highRiskBlocksCount} / ${estateHeadlines.plantedBlocks}`}
          statusLabel={`${weather.current.harvestRiskLevel} · ${weather.current.tempC}°C`}
          contextLine={`${rain7dMm} mm 7d rain · ${weather.current.humidityPct}% RH · Zones 8 & 10`}
          formulaTooltip="Planted blocks scoring High on weekly pest-trap & mortality index paired with live Open-Meteo Pursat 7-day fungal rain window."
          tone={weather.current.harvestRiskLevel === 'High' ? 'rose' : 'amber'}
          icon={<AlertTriangle className="h-4 w-4" />}
          onClick={() => setTab('spatial')}
        />
      </div>

      <SubTabBar
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: 'overview', label: 'Farm Overview' },
          {
            id: 'spatial',
            label: 'Spatial Map & Weather',
            count: `${weather.current.tempC}°C · ${weather.current.harvestRiskLevel}`,
          },
        ]}
        rightSlot={
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Treasury Band:
            </span>
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-800 dark:bg-slate-900">
              {(['P10', 'P50', 'P90'] as ConfidenceBand[]).map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setConfidenceBand(b)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    confidenceBand === b
                      ? 'bg-[#3085D2] text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {b}
                </button>
              ))}
            </div>
          </div>
        }
      />

      <ExplainBanner
        title="Command Center Methodology"
        summary="How P10–P50–P90 zone forecasts, Open-Meteo fungal alerts, and treasury bands connect."
        points={[
          {
            label: 'P10–P50–P90 Uncertainty Bars',
            detail:
              `Each zone bar shows median (P50) t/ha with P10 cautious and P90 optimistic whiskers derived from the reconciled union envelope across ${truth.farm.planted_blocks} planted blocks (${truth.farm.planted_area_ha.toFixed(2)} ha).`,
          },
          {
            label: 'Interactive Drill-Down',
            detail:
              'Click any zone bar, table row, or watchlist block to open the unified Inspector Drawer with soil chemistry, growth trajectory, and inline field overrides.',
          },
          {
            label: 'Honest Weather & Baseline State',
            detail:
              'Fungal risk and site conditions sync directly from Open-Meteo (Damnak Troyoeung, Pursat) with zero synthetic sensor jitter; edits switch the status pill to Modified Session.',
          },
        ]}
        referenceNote={`Single Source of Truth (hash ${truth.data_hash}): Reconciled P50 ${truth.reconciliation.reconciled.p50_tonnes.toLocaleString('en-US')} t (${truth.reconciliation.reconciled.p10_tonnes.toLocaleString('en-US')}–${truth.reconciliation.reconciled.p90_tonnes.toLocaleString('en-US')} t union) · Local ${truth.reconciliation.local_method.tonnes_base.toLocaleString('en-US')} t vs. Transfer Prior ${truth.reconciliation.transfer_method.tonnes_p50} t (ext. benchmark) · ${truth.farm.planted_area_ha.toFixed(2)} ha planted.`}
      />

      {tab === 'overview' ? (
        <div className="space-y-6">
          {/* Primary Above-the-Fold Row: Zone P10-P50-P90 Yield Board + Compact Live Operational Alerts */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] xl:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Zone P10–P50–P90 Yield Board (Z01–Z10)
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    In simple words: Bars show expected median yield (P50) per zone; whiskers span conservative (P10) to optimistic (P90) outcomes. Click any bar or row to inspect.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="hidden rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300 sm:inline-block">
                    Mean {estateHeadlines.farmMeanTHa} t/ha
                  </span>
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-800 dark:bg-slate-900">
                    {(['chart', 'table'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setBoardView(mode)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-semibold capitalize transition-colors ${
                          boardView === mode
                            ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-700 dark:text-white'
                            : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {boardView === 'chart' ? (
                <div className="mt-4 h-76">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={zoneP10P90Data}
                      margin={{ top: 12, right: 16, left: -12, bottom: 0 }}
                    >
                      <CartesianGrid
                        vertical={false}
                        strokeDasharray="3 3"
                        stroke={darkMode ? '#1e293b' : '#e2e8f0'}
                      />
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 11, fill: '#94a3b8' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[0, yDomainMax]}
                        tick={{ fontSize: 11, fill: '#94a3b8' }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v: number) => `${v}t`}
                      />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const d = payload[0].payload;
                          return (
                            <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-xl dark:border-slate-700 dark:bg-[#0f172a]">
                              <div className="font-bold text-slate-900 dark:text-white">
                                {d.name} · {d.areaHa} ha
                              </div>
                              <div className="mt-1.5 space-y-1 font-mono text-[11px] tabular-nums">
                                <div className="text-emerald-600 dark:text-emerald-400">
                                  P90 Optimistic: {d.p90THa} t/ha
                                </div>
                                <div className="font-bold text-slate-900 dark:text-white">
                                  P50 Median: {d.p50THa} t/ha ({d.p50Tonnes} t)
                                </div>
                                <div className="text-amber-600 dark:text-amber-400">
                                  P10 Cautious: {d.p10THa} t/ha
                                </div>
                              </div>
                              <div className="mt-1.5 border-t border-slate-100 pt-1.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                                {d.primaryHazard}
                              </div>
                            </div>
                          );
                        }}
                      />
                      <ReferenceLine
                        y={estateHeadlines.farmMeanTHa}
                        stroke="#E11D48"
                        strokeDasharray="4 4"
                        label={{
                          value: `Farm Mean ${estateHeadlines.farmMeanTHa} t/ha`,
                          position: 'insideTopRight',
                          fill: '#E11D48',
                          fontSize: 10,
                          fontWeight: 600,
                        }}
                      />
                      <Bar
                        dataKey="p50THa"
                        name="P50 Forecast (t/ha)"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={38}
                        cursor="pointer"
                        onClick={(entry) => {
                          if (entry?.zone) setSelectedZoneNum(Number(entry.zone));
                        }}
                      >
                        {zoneP10P90Data.map((entry) => (
                          <Cell
                            key={entry.name}
                            fill={
                              entry.p50THa >= 12.0
                                ? '#10B981'
                                : entry.p50THa >= 9.0
                                ? '#0EA5E9'
                                : entry.p50THa >= 6.0
                                ? '#F59E0B'
                                : '#E11D48'
                            }
                          />
                        ))}
                        <ErrorBar
                          dataKey="uncertaintyBar"
                          width={6}
                          strokeWidth={1.8}
                          stroke={darkMode ? '#cbd5e1' : '#334155'}
                        />
                      </Bar>
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="mt-4 max-h-76 overflow-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                      <tr>
                        <th className="py-2 pr-2">Zone</th>
                        <th className="px-2 py-2 text-right">Ha</th>
                        <th className="px-2 py-2 text-right">P10</th>
                        <th className="px-2 py-2 text-right">P50 (t/ha)</th>
                        <th className="px-2 py-2 text-right">P90</th>
                        <th className="px-2 py-2 text-right">Total P50</th>
                        <th className="py-2 pl-2">Hazard Driver</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {zoneP10P90Data.map((z) => (
                        <tr
                          key={z.name}
                          onClick={() => setSelectedZoneNum(z.zone)}
                          className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/45"
                        >
                          <td className="py-2.5 pr-2 font-mono font-bold text-slate-900 dark:text-white">
                            {z.name}
                          </td>
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-slate-500">
                            {z.areaHa}
                          </td>
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                            {z.p10THa.toFixed(1)}
                          </td>
                          <td className="px-2 py-2.5 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                            {z.p50THa.toFixed(1)}
                          </td>
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                            {z.p90THa.toFixed(1)}
                          </td>
                          <td className="px-2 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                            {z.p50Tonnes.toFixed(1)} t
                          </td>
                          <td className="max-w-[180px] truncate py-2.5 pl-2 text-[11px] text-slate-500 dark:text-slate-400">
                            {z.primaryHazard}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Compact Live Operational Alerts Card */}
            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] xl:col-span-4">
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Live Operational Alerts
                  </h2>
                  <button
                    type="button"
                    onClick={() => navigateTo('blocks', 'explorer')}
                    className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-rose-600 hover:underline dark:text-rose-400"
                  >
                    All Blocks
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                </div>

                {/* Weather & Fungal Alert Strip */}
                <div className="mt-3.5 rounded-xl bg-slate-50 p-3 dark:bg-slate-900/60">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                      <CloudRain className="h-3.5 w-3.5 text-sky-500" />
                      {weather.current.tempC}°C · {weather.current.humidityPct}% RH
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        weather.current.harvestRiskLevel === 'High'
                          ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                          : 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                      }`}
                    >
                      {weather.current.harvestRiskLevel} Fungal Risk
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                    {weather.current.fungalAlert}
                  </p>
                </div>

                {/* Stage 8 Verification Readiness Row */}
                <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl bg-amber-50/70 p-3 dark:bg-amber-950/25">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-amber-950 dark:text-amber-200">
                      Stage 8 Verification: {stage8Metrics.weighedCount} / {stage8Metrics.totalPlanted}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-amber-800/80 dark:text-amber-300/80">
                      {stage8Metrics.weighedCount === 0
                        ? 'Pre-harvest baseline · log packhouse scale weights'
                        : `${stage8Metrics.totalActualTonnes} t weighed · MAE ${stage8Metrics.maeKgHa ?? '—'} kg/ha`}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo('blocks', 'stage8')}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-700"
                  >
                    Stage 8
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>

                {/* Priority High-Risk Blocks */}
                <div className="mt-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Priority Scout Watchlist
                  </div>
                  <div className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                    {priorityBlocks.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setSelectedBlockDrawerId(b.id)}
                        className="-mx-2 flex w-[calc(100%+1rem)] items-center justify-between gap-2 rounded-lg px-2 py-2 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="w-9 font-mono text-xs font-bold text-slate-900 dark:text-white">
                            {b.id}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                              Zone {b.zone} · {b.estimatedDat} DAT
                            </div>
                            <div className="text-[10px] tabular-nums text-slate-400">
                              Surv {b.effectiveSurvivalPct}% · {(b.yieldKgPerHa / 1000).toFixed(1)} t/ha
                            </div>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
                            b.pestRiskLevel === 'High'
                              ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                              : 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                          }`}
                        >
                          {b.pestRiskScore}/100
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Below-the-Fold Row: 10-Month Treasury Curve + 0–150 DAT Growth Standard */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] xl:col-span-7">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    10-Month Treasury Cash Trajectory ({confidenceBand} Band)
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Ending cash {formatUsd(cashflow.totals.endingCashUsd, true)} · Payback {cashflow.totals.paybackMonth}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateTo('cashflow', 'simulator')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline dark:text-rose-400"
                >
                  Stress Engine
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mt-4 h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={cashChartData}
                    margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
                  >
                    <CartesianGrid
                      vertical={false}
                      strokeDasharray="3 3"
                      stroke={darkMode ? '#1e293b' : '#e2e8f0'}
                    />
                    <XAxis
                      dataKey="month"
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
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(val: number, name: string) => [formatUsd(val), name]}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar
                      dataKey="inflow"
                      name="Cash Inflow"
                      fill="#10B981"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={18}
                    />
                    <Bar
                      dataKey="outflow"
                      name="Cash Outflow"
                      fill="#94A3B8"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={18}
                    />
                    <Line
                      type="monotone"
                      dataKey="cumCash"
                      name="Cumulative Cash"
                      stroke="#E11D48"
                      strokeWidth={2.5}
                      dot={{ r: 3, fill: '#E11D48' }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] xl:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Red Sky 86 Growth Standard (0–150 DAT)
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Canopy height benchmark vs. observed Cat A &amp; Cat B zones.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateTo('ml', 'simulator')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline dark:text-rose-400"
                >
                  Simulate
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-4 h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={growthCurveData}
                    margin={{ top: 8, right: 10, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid
                      vertical={false}
                      strokeDasharray="3 3"
                      stroke={darkMode ? '#1e293b' : '#e2e8f0'}
                    />
                    <XAxis
                      dataKey="dat"
                      tick={{ fontSize: 11, fill: '#94a3b8' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#94a3b8' }}
                      axisLine={false}
                      tickLine={false}
                      unit="cm"
                    />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Area
                      type="monotone"
                      dataKey="standard"
                      name="Standard Curve"
                      stroke="#94A3B8"
                      strokeDasharray="4 4"
                      fill="#94A3B8"
                      fillOpacity={0.08}
                      strokeWidth={1.5}
                    />
                    <Area
                      type="monotone"
                      dataKey="catA"
                      name="Cat A Observed"
                      stroke="#E11D48"
                      fill="#E11D48"
                      fillOpacity={0.12}
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="catB"
                      name="Cat B Observed"
                      stroke="#10B981"
                      fill="#10B981"
                      fillOpacity={0.12}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <Suspense fallback={<div role="status" className="h-96 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/60" />}>
          <SpatialWeatherTab />
        </Suspense>
      )}
    </div>
  );
};
