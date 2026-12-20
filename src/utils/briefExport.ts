import { INITIAL_TRUTH } from '../lib/truthLoader';
import type { TruthArtifact } from '../lib/truthSchema';
import { BUNDLED_MODEL_CARD } from '../lib/forestLoader';
import { buildAssumptionRegister, DEFAULT_MONTE_CARLO_FX_KHR } from '../lib/monteCarlo';
import type {
  CashflowResult,
  CashLedgerEntry,
  EnrichedBlock,
  ProductionModelArtifact,
  StressControls,
  WeatherFeedState,
  ZoneMetrics,
} from '../data/farmTypes';
import {
  buildEstateHeadlinesFromTruth,
  buildRealityCheckCaveats,
  computeStage8Metrics,
  type FrozenBlockForecast,
  type Stage8WeighIn,
} from '../data/scientificData';
import { formatUsd } from './calculations';

export interface MasterWorkbookPayload {
  truth?: TruthArtifact;
  cashflow: CashflowResult;
  blocks: EnrichedBlock[];
  zones: ZoneMetrics[];
  models: ProductionModelArtifact[];
  cashLedger: CashLedgerEntry[];
  weather: WeatherFeedState;
  stress: StressControls;
  frozenForecasts?: FrozenBlockForecast[];
  stage8WeighIns?: Record<string, Stage8WeighIn>;
}

/**
 * Lightweight Executive Board Report generator (.md) isolated from ExcelJS
 * so views/modals do not pull the ~950 KB exceljs vendor bundle into initial load.
 */
export function buildExecutiveBoardMarkdown(payload: MasterWorkbookPayload): string {
  const {
    cashflow,
    zones,
    blocks,
    weather,
    stress,
    frozenForecasts = [],
    stage8WeighIns = {},
  } = payload;

  const truth = payload.truth ?? INITIAL_TRUTH;
  const headlines = buildEstateHeadlinesFromTruth(truth);
  const caveats = buildRealityCheckCaveats(truth);
  const m1 = truth.external_benchmarks.model1_pod_weight;
  const m2 = truth.external_benchmarks.model2_early_fruits;
  const m3 = truth.external_benchmarks.model3_tuned_extra_trees;
  const rec = truth.reconciliation;
  const mc = BUNDLED_MODEL_CARD;

  const stage8Stats = computeStage8Metrics(frozenForecasts, stage8WeighIns);
  const worstZones = [...zones].sort((a, b) => a.yieldPerHaTonnes - b.yieldPerHaTonnes).slice(0, 3);
  const topZones = [...zones].sort((a, b) => b.activeHarvestTonnes - a.activeHarvestTonnes).slice(0, 3);
  const highPestBlocks = blocks.filter((b) => b.pestRiskLevel === 'High').slice(0, 6);

  const assumptions = buildAssumptionRegister({
    plantedAreaHa: truth.farm.planted_area_ha,
    basePriceUsdKg: cashflow.totals.blendedGrossPriceKg,
    costPerHaUsd: cashflow.totals.costPerHaUsd,
    cullRatePct: (cashflow.totals.cullTonnes / Math.max(1, cashflow.totals.grossHarvestTonnes)) * 100,
    fxKhrPerUsd: DEFAULT_MONTE_CARLO_FX_KHR,
    soilSavingsUsd: cashflow.totals.soilSavingsUsd,
    yieldSigma: 0.28,
    priceSigma: 0.16,
  });

  return [
    `# Red Sky 86 F1 — Executive Board Intelligence Brief`,
    ``,
    `**Estate:** ${truth.farm.location_label} · ${truth.farm.planted_area_ha.toFixed(2)} ha Planted (${truth.farm.planted_blocks}/${truth.farm.mapped_blocks} Mapped Blocks)  `,
    `**Artifact Hash:** \`${truth.data_hash}\`  `,
    `**Generated:** ${new Date().toLocaleString()}  `,
    `**Active Stress Scenario:** Yield Shock ${stress.yieldShockPct >= 0 ? '+' : ''}${stress.yieldShockPct}% · Pest Loss +${stress.pestLossPct}% · Labor ${stress.laborCostMultPct}% · Input Inflation ${stress.inputInflationPct >= 0 ? '+' : ''}${stress.inputInflationPct}%`,
    ``,
    `---`,
    ``,
    `## 1. Reconciled P10 / P50 / P90 Estate Forecast & Treasury Summary`,
    ``,
    `| Metric | Live Projection | Benchmark / Context |`,
    `| :--- | ---: | :--- |`,
    `| Reconciled Estate P50 | ${headlines.p50HarvestTonnes} t | Union P10–P90 Band: ${headlines.p10HarvestTonnes}–${headlines.p90HarvestTonnes} t (${headlines.farmMeanTHa} t/ha mean) |`,
    `| Method A (Local Decomposed) | ${rec.local_method.tonnes_base} t | ${rec.local_method.mean_t_ha} t/ha · ${rec.local_method.provenance.label} |`,
    `| Method B (Transfer Prior) | ${rec.transfer_method.tonnes_p50} t | ${rec.transfer_method.mean_t_ha} t/ha · ${rec.transfer_method.provenance.label} (${rec.ratio_local_to_transfer}× gap) |`,
    `| Next 7-Day Marketable Harvest | ${headlines.next7DayMarketableTonnes} t | Model 1 external ref (R² = ${m1.r2}; ${m1.provenance.label}) |`,
    `| Stage 8 Packhouse Verification | ${stage8Stats.weighedCount} / ${stage8Stats.totalPlanted} blocks | ${stage8Stats.maeKgHa !== null ? `MAE ${stage8Stats.maeKgHa} kg/ha · P10–P90 Coverage ${stage8Stats.bandCoveragePct}%` : `Pending first scale weigh-ins (0/${truth.farm.planted_blocks})`} |`,
    `| Salable Packout (Gr-A & Gr-B) | ${cashflow.totals.salableHarvestTonnes.toLocaleString()} t | Grade A: ${cashflow.totals.gradeATonnes.toLocaleString()} t |`,
    `| Total Cash Inflow | ${formatUsd(cashflow.totals.cashInflowUsd)} | Blended gross price $${cashflow.totals.blendedGrossPriceKg}/kg |`,
    `| Total Operating Outflow | ${formatUsd(cashflow.totals.totalOutflowUsd)} | Break-even price $${cashflow.totals.breakEvenPriceKg}/kg |`,
    `| **Net Operating Cashflow** | **${formatUsd(cashflow.totals.netCashflowUsd)}** | **${cashflow.totals.netMarginPct}% Net Margin · ${cashflow.totals.roiOnCostPct}% ROI** |`,
    `| Working Capital Trough | ${formatUsd(cashflow.totals.peakWorkingCapitalDeficitUsd)} | Trough: ${cashflow.totals.workingCapitalTroughMonth} · Payback: ${cashflow.totals.paybackMonth} |`,
    `| Soil-Lab Fertilizer Savings | ${formatUsd(cashflow.totals.soilSavingsUsd)} | ${cashflow.totals.soilAvoidedTonnes} t Lime & Super-P avoided (MAFF/GDA) |`,
    ``,
    `## 2. Live Weather & Harvest Risk Advisory (${weather.source === 'open-meteo' ? 'Open-Meteo Live' : 'Seasonal Fallback'})`,
    ``,
    `- **Current Conditions:** ${weather.current.tempC}°C · ${weather.current.humidityPct}% Relative Humidity · ${weather.current.precipMm} mm precip · ET₀ ${weather.current.et0Mm} mm/day`,
    `- **Harvest & Fungal Risk Index:** **${weather.current.harvestRiskLevel}** (${weather.current.harvestRiskScore}/100)`,
    `- **Agronomic Advisory:** ${weather.current.fungalAlert}`,
    `- **Harvest Window:** ${weather.current.harvestWindowStatus}`,
    ``,
    `## 3. Top Performing & Watchlist Zones`,
    ``,
    `### Top Producers`,
    ...topZones.map(
      (z) =>
        `- **Zone ${z.zone} (Cat ${z.category}):** ${z.activeHarvestTonnes} t (${z.yieldPerHaTonnes} t/ha) · Survival ${z.avgSurvivalPct}% · Gross Revenue ${formatUsd(z.grossRevenueUsd)}`
    ),
    ``,
    `### Priority Intervention Zones`,
    ...worstZones.map(
      (z) =>
        `- **Zone ${z.zone} (Cat ${z.category} — ${z.statusLabel}):** ${z.activeHarvestTonnes} t (${z.yieldPerHaTonnes} t/ha) · Survival ${z.avgSurvivalPct}% · ${z.plainSummary}`
    ),
    ``,
    `## 4. High Pest-Risk & Flagged Blocks (${highPestBlocks.length} top alerts)`,
    ``,
    ...(highPestBlocks.length > 0
      ? highPestBlocks.map(
          (b) =>
            `- **${b.id} (Zone ${b.zone}, ${b.growthStage}):** Pest Risk ${b.pestRiskScore}/100 · Survival ${b.effectiveSurvivalPct}% · Projected ${(b.effectiveHarvestKg / 1000).toFixed(1)} t`
        )
      : ['- No blocks currently exceed the high pest risk threshold.']),
    ``,
    `## 5. Model Card Summary (Reproducible LOZO vs External Benchmarks)`,
    ``,
    `- **Local Forecast Model (\`model_card.json\`):** ${mc.title} (n=${mc.data_provenance.local_obs_60dat}, Z03–Z10)`,
    `- **LOZO ExtraTrees (≤45 DAT, no date shortcut):** R² = ${mc.primary_metrics.r2_lozo}, MAE = ${mc.primary_metrics.mae_lozo} fruits/plant (vs Global Mean MAE ${mc.primary_metrics.mae_global_mean_baseline}, Median MAE ${mc.primary_metrics.mae_median_baseline})`,
    `- **Conformal P10–P90 Coverage:** ${mc.primary_metrics.empirical_p10_p90_coverage_pct}% (nominal 80% target)`,
    `- **Model 1 (${m1.provenance.label}):** WorldVeg N=${m1.sample_n}, R² = ${m1.r2}`,
    `- **Model 2 (${m2.provenance.label}):** DNTY + NASA POWER N=${m2.sample_n}, R² = ${m2.r2}`,
    `- **Model 3 (${m3.provenance.label}):** Tuned Extra Trees, Test R² = ${m3.test_r2}, CV R² = ${m3.cv_r2}, MAE = ${m3.mae_kg_ha.toLocaleString('en-US')} kg/ha`,
    ``,
    `### Scientific Reality Check Caveats`,
    ...caveats.map((c) => `- **${c.title} (${c.severity}):** ${c.mitigation}`),
    ``,
    `## 6. Assumption Register`,
    ``,
    `| ID | Parameter | Value | Source / Flag | Owner | Confidence |`,
    `| :--- | :--- | :--- | :--- | :--- | :--- |`,
    ...assumptions.map(
      (a) =>
        `| ${a.id} | ${a.parameter} | ${a.value} | ${a.needsSource ? 'needs source' : a.source} | ${a.owner} | ${a.confidence} |`
    ),
    ``,
  ].join('\n');
}

export function downloadMarkdownFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
