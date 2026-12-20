import React, { useMemo, useRef } from 'react';
import { AlertTriangle, Download, Printer, X } from 'lucide-react';
import { PRODUCTION_MODELS } from '../data/farmData';
import {
  buildRealityCheckCaveats,
  buildZoneForecastsFromTruth,
} from '../data/scientificData';
import { BUNDLED_MODEL_CARD } from '../lib/forestLoader';
import {
  buildAssumptionRegister,
  buildDecisionModules,
  DEFAULT_MONTE_CARLO_FX_KHR,
  runMonteCarloSimulation,
} from '../lib/monteCarlo';
import { useTruth } from '../lib/useTruth';
import { useFarmState } from '../hooks/useFarmState';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { formatSignedUsd, formatUsd } from '../utils/calculations';
import { buildExecutiveBoardMarkdown, downloadMarkdownFile } from '../utils/briefExport';

export const ExecutiveBriefModal: React.FC = () => {
  const { truth } = useTruth();
  const {
    executiveBriefOpen,
    setExecutiveBriefOpen,
    cashflow,
    enrichedBlocks,
    zones,
    cashLedger,
    weather,
    stress,
    confidenceBand,
    frozenBlockForecasts,
    stage8WeighIns,
    stage8Metrics,
    calibrationSummary,
    activeFrozenSnapshot,
    estateHeadlines,
    hasSessionModifications,
    sessionModCount,
    addToast,
  } = useFarmState();

  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, executiveBriefOpen, () => setExecutiveBriefOpen(false));

  const zoneForecasts = useMemo(() => buildZoneForecastsFromTruth(truth), [truth]);
  const caveats = useMemo(() => buildRealityCheckCaveats(truth), [truth]);
  const modelCard = BUNDLED_MODEL_CARD;

  const mcBrief = useMemo(() => {
    const t = cashflow.totals;
    return runMonteCarloSimulation({
      runs: 2500,
      seed: 862026,
      areaHa: Math.max(1, estateHeadlines.plantedAreaHa),
      baseGrossTonnes: Math.max(10, t.grossHarvestTonnes),
      basePriceUsdKg: Math.max(0.25, t.blendedGrossPriceKg),
      baseCullFrac: Math.min(0.4, Math.max(0.02, t.cullTonnes / Math.max(1, t.grossHarvestTonnes))),
      baseTotalCostUsd: Math.max(10000, t.totalOutflowUsd),
      laborCostShare: 0.35,
      inputCostShare: 0.45,
      yieldSigma: 0.28,
      priceSigma: 0.16,
      yieldPriceCorr: -0.25,
      costSigma: 0.08,
      cullSigma: 0.04,
      fxKhrPerUsd: DEFAULT_MONTE_CARLO_FX_KHR,
      openingCashUsd: t.openingCashUsd,
      hedgeCoveragePct: 0.5,
      hedgeFloorUsdKg: 0.78,
    });
  }, [cashflow.totals, estateHeadlines.plantedAreaHa]);

  const assumptions = useMemo(
    () =>
      buildAssumptionRegister({
        plantedAreaHa: estateHeadlines.plantedAreaHa,
        basePriceUsdKg: cashflow.totals.blendedGrossPriceKg,
        costPerHaUsd: cashflow.totals.costPerHaUsd,
        cullRatePct:
          (cashflow.totals.cullTonnes / Math.max(1, cashflow.totals.grossHarvestTonnes)) * 100,
        fxKhrPerUsd: DEFAULT_MONTE_CARLO_FX_KHR,
        soilSavingsUsd: cashflow.totals.soilSavingsUsd,
        yieldSigma: 0.28,
        priceSigma: 0.16,
      }),
    [cashflow.totals, estateHeadlines.plantedAreaHa]
  );

  const decisionBrief = useMemo(
    () =>
      buildDecisionModules({
        mc: mcBrief,
        idleBlocks: estateHeadlines.unplantedBlocks,
        idleAreaHa: Number((estateHeadlines.unplantedBlocks * truth.farm.ha_per_block_exact).toFixed(2)),
        expectedYieldTHa: estateHeadlines.farmMeanTHa,
        costPerHaUsd: cashflow.totals.costPerHaUsd,
        basePriceUsdKg: cashflow.totals.blendedGrossPriceKg,
        minTreasuryCashUsd: cashflow.totals.minTreasuryCashUsd,
        workingCapitalTroughMonth: cashflow.totals.workingCapitalTroughMonth,
        soilSavingsUsd: cashflow.totals.soilSavingsUsd,
        hedgeFloorUsdKg: 0.78,
        hedgeCoveragePct: 0.5,
      }),
    [cashflow.totals, estateHeadlines.farmMeanTHa, estateHeadlines.unplantedBlocks, mcBrief, truth.farm.ha_per_block_exact]
  );

  if (!executiveBriefOpen) return null;

  const exportPayload = {
    cashflow,
    blocks: enrichedBlocks,
    zones,
    models: PRODUCTION_MODELS,
    cashLedger,
    weather,
    stress,
    frozenForecasts: frozenBlockForecasts,
    stage8WeighIns,
    truth,
  };

  const handleDownloadBriefMarkdown = () => {
    const md = buildExecutiveBoardMarkdown(exportPayload);
    downloadMarkdownFile(
      `RedSky86_Executive_Brief_${new Date().toISOString().slice(0, 10)}.md`,
      md
    );
    addToast('Executive Brief Downloaded', 'Saved boardroom summary document (.md).', 'info');
  };

  const highRiskBlocks = enrichedBlocks
    .filter((b) => b.effectiveStatus === 'planted' && b.pestRiskLevel === 'High')
    .sort((a, b) => b.pestRiskScore - a.pestRiskScore)
    .slice(0, 5);

  const rain7dMm =
    Math.round(weather.daily.reduce((sum, d) => sum + d.precipMm, 0) * 10) / 10;

  return (
    <div
      className="print-brief-overlay fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      onClick={() => setExecutiveBriefOpen(false)}
    >
      <div
        ref={dialogRef}
        className="print-brief-sheet flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#111827]"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Executive Brief Preview"
      >
        {/* Screen-only Action Toolbar */}
        <div className="no-print flex items-center justify-between border-b border-slate-200 px-6 py-3.5 dark:border-slate-800">
          <div className="text-xs font-semibold text-slate-900 dark:text-white">
            Boardroom Executive Brief · Red Sky 86 F1
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#3085D2] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#256DB0]"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={handleDownloadBriefMarkdown}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              Markdown
            </button>
            <button
              type="button"
              onClick={() => setExecutiveBriefOpen(false)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              aria-label="Close brief"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="print-brief-body flex-1 space-y-5 overflow-y-auto p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                Executive Agronomic &amp; Treasury Briefing
              </div>
              <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                Red Sky 86 F1 — DNTY-UKMAC Estate Operations
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Generated {new Date().toLocaleDateString('en-US', { dateStyle: 'long' })} ·{' '}
                {estateHeadlines.plantedAreaHa} ha Planted across 10 Zones ({estateHeadlines.plantedBlocks} /{' '}
                {estateHeadlines.mappedBlocks} Blocks) · hash {truth.data_hash}
              </p>
            </div>
            <div className="text-right text-[11px]">
              <div className="font-semibold text-slate-700 dark:text-slate-200">
                {hasSessionModifications
                  ? `Modified Session (${sessionModCount} active edits)`
                  : 'Verified DNTY Baseline'}
              </div>
              <div className="text-slate-500 dark:text-slate-400">
                {weather.source === 'open-meteo' ? 'Open-Meteo Live' : 'Pursat Climatology'} ·{' '}
                {weather.current.tempC}°C / {weather.current.humidityPct}% RH
              </div>
            </div>
          </div>

          {/* 4 Headline KPIs */}
          <div className="print-break-avoid grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Projected Harvest (P50)</div>
              <div className="mt-1 text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                {estateHeadlines.p50Tonnes} t
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                P10–P90: {estateHeadlines.p10Tonnes}–{estateHeadlines.p90Tonnes} t
              </div>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Gross Revenue ({confidenceBand})</div>
              <div className="mt-1 text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                {formatUsd(cashflow.totals.accruedRevenueUsd, true)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                ${cashflow.totals.blendedGrossPriceKg.toFixed(2)}/kg blended
              </div>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Net Operating Cash</div>
              <div className="mt-1 text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                {formatUsd(cashflow.totals.netCashflowUsd, true)}
              </div>
              <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                {cashflow.totals.netMarginPct}% margin · {cashflow.totals.roiOnCostPct}% ROI
              </div>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Break-Even Price</div>
              <div className="mt-1 text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                ${cashflow.totals.breakEvenPriceKg.toFixed(2)}/kg
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Payback {cashflow.totals.paybackMonth}
              </div>
            </div>
          </div>

          {/* Analytical Summaries */}
          <div className="print-break-avoid grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                P10 / P50 / P90 Forecast &amp; Stage 8 Calibration
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                Reconciled Estate P50 forecast is{' '}
                <strong>{estateHeadlines.p50Tonnes} t</strong> (
                <strong>
                  {estateHeadlines.p10Tonnes}–{estateHeadlines.p90Tonnes} t
                </strong>{' '}
                widened P10–P90 union band, {estateHeadlines.farmMeanTHa} t/ha mean) blending Method A local decomposed ({truth.reconciliation.local_method.tonnes_base.toLocaleString('en-US')} t) and Method B external transfer prior ({truth.reconciliation.transfer_method.tonnes_p50.toLocaleString('en-US')} t; ext. benchmark R² ={' '}
                <strong>{truth.external_benchmarks.model3_tuned_extra_trees.test_r2}</strong>, not reproduced here). Stage 8 packhouse verification:{' '}
                <strong>
                  {stage8Metrics.weighedCount}/{stage8Metrics.totalPlanted} blocks
                </strong>{' '}
                weighed
                {stage8Metrics.maeKgHa !== null
                  ? ` (MAE ${stage8Metrics.maeKgHa} kg/ha, ${stage8Metrics.bandCoveragePct}% inside P10–P90)`
                  : ' (pre-harvest baseline)'}
                .
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                Weather Risk &amp; Soil Lab Intelligence
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                Harvest risk rated <strong>{weather.current.harvestRiskLevel}</strong> (
                {weather.current.harvestRiskScore}/100, {rain7dMm} mm 7-day rain) at{' '}
                {weather.current.tempC}°C / {weather.current.humidityPct}% RH. DSSA lab avoids{' '}
                <strong>{truth.data_quality.soil_avoided_tonnes.toFixed(1)} t</strong> excess Lime &amp; Super-P (
                <strong>+{formatUsd(cashflow.totals.soilSavingsUsd, true)}</strong>), while SoilGrids
                flags outer-zone acidity (pH 5.7–5.8) and 31–36% clay drainage watch.
              </p>
            </div>
          </div>

          {/* Model Card Summary */}
          <div className="print-break-avoid rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/50">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
              Model Card Summary (Honest Reproducible Forecast · LOZO)
            </h3>
            <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
              <div className="rounded-lg bg-white p-2 dark:bg-slate-800/60">
                <div className="text-[10px] text-slate-500">LOZO ExtraTrees R²</div>
                <div className="font-mono font-bold text-slate-900 dark:text-white">
                  {modelCard.primary_metrics.r2_lozo}
                </div>
              </div>
              <div className="rounded-lg bg-white p-2 dark:bg-slate-800/60">
                <div className="text-[10px] text-slate-500">LOZO MAE (fruits/pl)</div>
                <div className="font-mono font-bold text-slate-900 dark:text-white">
                  {modelCard.primary_metrics.mae_lozo} vs {modelCard.primary_metrics.mae_global_mean_baseline}
                </div>
              </div>
              <div className="rounded-lg bg-white p-2 dark:bg-slate-800/60">
                <div className="text-[10px] text-slate-500">Conformal Coverage</div>
                <div className="font-mono font-bold text-slate-900 dark:text-white">
                  {modelCard.primary_metrics.empirical_p10_p90_coverage_pct}% (nom. 80%)
                </div>
              </div>
              <div className="rounded-lg bg-white p-2 dark:bg-slate-800/60">
                <div className="text-[10px] text-slate-500">Local Sample (Z3–Z10)</div>
                <div className="font-mono font-bold text-slate-900 dark:text-white">
                  n={modelCard.data_provenance.local_obs_60dat} ({modelCard.data_provenance.local_actual_harvest_weighed} weighed)
                </div>
              </div>
            </div>
            <p className="mt-2 text-[11px] text-slate-600 dark:text-slate-400">
              {modelCard.intended_use} External WorldVeg metrics are not reproduced in this repository.
            </p>
          </div>

          {/* Monte Carlo Tail-Risk & Decision Verdicts */}
          <div className="print-break-avoid rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/50">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                Monte Carlo Risk Envelope &amp; Decision Verdicts (seed 862026 · FX {DEFAULT_MONTE_CARLO_FX_KHR} KHR/USD)
              </h3>
              <span className="font-mono text-[10px] text-slate-500">
                EB Mult: {calibrationSummary.farmPosteriorMultiplier.toFixed(3)}×
                {activeFrozenSnapshot ? ` · Locked ${activeFrozenSnapshot.snapshotId}` : ''}
              </span>
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
              <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/60">
                <div className="text-[10px] text-slate-500">MC P10 / P50 / P90</div>
                <div className="font-mono font-semibold text-slate-900 dark:text-white">
                  {formatUsd(mcBrief.p10Usd, true)} / {formatUsd(mcBrief.p50Usd, true)} / {formatUsd(mcBrief.p90Usd, true)}
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/60">
                <div className="text-[10px] text-slate-500">Neg-Cash Month Prob</div>
                <div className="font-mono font-semibold text-slate-900 dark:text-white">
                  {mcBrief.probNegativeCashAnyMonthPct}% (P5 low {formatUsd(mcBrief.p5CashLowPointUsd, true)})
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/60">
                <div className="text-[10px] text-slate-500">Loss Prob (Spot → Hedged)</div>
                <div className="font-mono font-semibold text-slate-900 dark:text-white">
                  {mcBrief.probLossPct}% → {mcBrief.hedgedProbLossPct ?? mcBrief.probLossPct}%
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/60">
                <div className="text-[10px] text-slate-500">Worst 10% CVaR</div>
                <div className="font-mono font-semibold text-rose-600 dark:text-rose-400">
                  {formatSignedUsd(mcBrief.cvar10Usd, true)}
                </div>
              </div>
            </div>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {decisionBrief.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-1.5 text-[11px] dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                    {d.title}
                  </span>
                  <span className="shrink-0 font-mono font-bold text-[#3085D2]">
                    {d.verdict} · {d.headlineMetric}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* 10-Zone Forecast Summary Table */}
          <div className="print-break-avoid">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
              Zone P10–P50–P90 Yield Breakdown (Z01–Z10)
            </h3>
            <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-900/70">
                  <tr>
                    <th className="px-3 py-2">Zone</th>
                    <th className="px-2 py-2 text-right">Area (ha)</th>
                    <th className="px-2 py-2 text-right">P10 (t/ha)</th>
                    <th className="px-2 py-2 text-right">P50 (t/ha)</th>
                    <th className="px-2 py-2 text-right">P90 (t/ha)</th>
                    <th className="px-2 py-2 text-right">P50 Total</th>
                    <th className="px-3 py-2">Primary Hazard</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {zoneForecasts.map((z) => (
                    <tr key={z.zoneCode}>
                      <td className="px-3 py-1.5 font-mono font-semibold text-slate-900 dark:text-white">
                        {z.zoneCode}
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {z.areaHa.toFixed(2)}
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400">
                        {z.p10THa.toFixed(1)}
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                        {z.p50THa.toFixed(1)}
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        {z.p90THa.toFixed(1)}
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                        {z.p50Tonnes.toFixed(1)} t
                      </td>
                      <td className="px-3 py-1.5 text-slate-600 dark:text-slate-300">
                        {z.primaryHazard}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Assumption Register (Printable) */}
          <div className="print-break-avoid">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
              Assumption Register ({assumptions.length} entries · {assumptions.filter((a) => a.needsSource).length} needs source)
            </h3>
            <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-[10px]">
                <thead className="bg-slate-50 text-[9px] font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-900/70">
                  <tr>
                    <th className="px-2.5 py-1.5">ID</th>
                    <th className="px-2.5 py-1.5">Parameter</th>
                    <th className="px-2.5 py-1.5">Value</th>
                    <th className="px-2.5 py-1.5">Source / Flag</th>
                    <th className="px-2.5 py-1.5">Owner</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {assumptions.map((a) => (
                    <tr key={a.id}>
                      <td className="px-2.5 py-1 font-mono font-semibold text-slate-500">{a.id}</td>
                      <td className="px-2.5 py-1 font-medium text-slate-800 dark:text-slate-200">{a.parameter}</td>
                      <td className="px-2.5 py-1 font-mono text-[#3085D2]">{a.value}</td>
                      <td className="px-2.5 py-1">
                        {a.needsSource ? (
                          <span className="inline-flex items-center gap-0.5 rounded-sm bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-900 dark:bg-amber-500/20 dark:text-amber-300">
                            <AlertTriangle className="h-2.5 w-2.5" />
                            needs source
                          </span>
                        ) : (
                          <span className="text-slate-600 dark:text-slate-300">{a.source}</span>
                        )}
                      </td>
                      <td className="px-2.5 py-1 text-slate-500">{a.owner}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Scientific Caveats */}
          <div className="print-break-avoid rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900/50 dark:bg-amber-950/20">
            <h3 className="text-xs font-semibold text-amber-950 dark:text-amber-200">
              Scientific Reality Check &amp; Model Governance ({caveats.length} Key Caveats)
            </h3>
            <ul className="mt-2 space-y-1 text-[11px] leading-relaxed text-amber-900/90 dark:text-amber-200/80">
              {caveats.slice(0, 3).map((c) => (
                <li key={c.id}>
                  <strong>{c.title}:</strong> {c.mitigation}
                </li>
              ))}
            </ul>
          </div>

          {/* Priority Interventions */}
          <div className="print-break-avoid">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
              Priority Field Interventions ({highRiskBlocks.length} Elevated Blocks)
            </h3>
            {highRiskBlocks.length === 0 ? (
              <p className="mt-1.5 text-xs text-slate-500">
                All planted blocks are operating within nominal pest and canopy risk thresholds.
              </p>
            ) : (
              <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 dark:bg-slate-900/70">
                    <tr>
                      <th className="px-3 py-2">Block</th>
                      <th className="px-3 py-2">Zone / Stage</th>
                      <th className="px-3 py-2 text-right">Survival</th>
                      <th className="px-3 py-2 text-right">Pest Index</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {highRiskBlocks.map((b) => (
                      <tr key={b.id}>
                        <td className="px-3 py-2 font-mono font-semibold text-slate-900 dark:text-white">
                          {b.id}
                        </td>
                        <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                          Zone {b.zone} · {b.growthStage} ({b.estimatedDat} DAT)
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">
                          {b.effectiveSurvivalPct}%
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-semibold text-rose-600 dark:text-rose-400">
                          {b.pestRiskScore}/100
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
