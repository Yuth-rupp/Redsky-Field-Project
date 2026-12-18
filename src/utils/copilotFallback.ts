import type {
  CashflowResult,
  ConfidenceBand,
  EnrichedBlock,
  StressControls,
  TelemetrySnapshot,
  WeatherFeedState,
  ZoneMetrics,
} from '../data/farmTypes';
import { SOIL_LAB_EVIDENCE } from '../data/farmData';
import {
  FARM_P10_P90_HEADLINES,
  REALITY_CHECK_CAVEATS,
  ZONE_P10_P90_FORECASTS,
  type ChainedSimulatorInputs,
  type ChainedSimulatorOutputs,
  type Stage8CalibrationMetrics,
} from '../data/scientificData';
import { formatSignedUsd, formatUsd } from './calculations';

export interface CopilotContextSnapshot {
  activeWorkspace: string;
  selectedZone: number | null;
  confidenceBand: ConfidenceBand;
  cashflow: CashflowResult;
  zones: ZoneMetrics[];
  blocks: EnrichedBlock[];
  weather: WeatherFeedState;
  telemetry: TelemetrySnapshot;
  stress: StressControls;
  sellingPriceGradeA: number;
  soilAdjusted: boolean;
  simulatorInputs: ChainedSimulatorInputs;
  simulatorOutput: ChainedSimulatorOutputs;
  stage8Metrics: Stage8CalibrationMetrics;
}

/**
 * Deterministic analytical fallback engine for Red Sky 86 AI Copilot.
 * Grounded 100% in live session state, 3-model P10/P50/P90 forecasts, Stage 8 weigh-ins,
 * and Scientific Reality Check caveats.
 */
export function generateDeterministicCopilotReply(
  prompt: string,
  ctx: CopilotContextSnapshot
): string {
  const q = prompt.toLowerCase();
  const {
    confidenceBand,
    cashflow,
    zones,
    blocks,
    weather,
    telemetry,
    stress,
    sellingPriceGradeA,
    simulatorInputs,
    simulatorOutput,
    stage8Metrics,
  } = ctx;
  const t = cashflow.totals;

  const sortedByGap = [...zones].sort((a, b) => a.yieldPerHaTonnes - b.yieldPerHaTonnes);
  const topZones = [...zones].sort((a, b) => b.activeHarvestTonnes - a.activeHarvestTonnes);
  const highPestBlocks = blocks.filter((b) => b.pestRiskLevel === 'High');

  // 1. Scientific Reality Check / Caveats / Governance
  if (
    q.includes('reality') ||
    q.includes('caveat') ||
    q.includes('governance') ||
    q.includes('domain') ||
    q.includes('limitation') ||
    q.includes('honest')
  ) {
    return [
      `### Scientific Reality Check & Model Governance (5 Key Caveats)`,
      ``,
      ...REALITY_CHECK_CAVEATS.map(
        (c) => `- **${c.title} (${c.severity}):** ${c.mitigation}`
      ),
      ``,
      `**Current Verification Progress:** **${stage8Metrics.weighedCount} / ${stage8Metrics.totalPlanted}** planted blocks weighed in Stage 8 (${stage8Metrics.retrainingReadinessPct}% toward the 30-block local retraining threshold).`,
    ].join('\n');
  }

  // 2. Stage 8 Harvest Verification & Retraining
  if (
    q.includes('stage 8') ||
    q.includes('weigh') ||
    q.includes('calibration') ||
    q.includes('retrain') ||
    q.includes('actual')
  ) {
    if (stage8Metrics.weighedCount === 0) {
      return [
        `### Stage 8 Harvest Verification — Pre-Harvest Baseline (0 / 98 Weighed)`,
        ``,
        `- **Status:** All **98 planted blocks (87.22 ha)** currently carry frozen pre-harvest P10 / P50 / P90 forecasts totaling **${FARM_P10_P90_HEADLINES.p50HarvestTonnes} t** (**${FARM_P10_P90_HEADLINES.p10HarvestTonnes}–${FARM_P10_P90_HEADLINES.p90HarvestTonnes} t**).`,
        `- **Retraining Gate:** **0% ready** (minimum **30 weighed blocks** recommended before fitting local Red Sky 86 residual bias correction).`,
        `- **Next Step:** Open **Stage 8 Harvest Tracker** to enter packhouse scale weights, import \`actual_harvest_input.csv\`, or load the 12-block sample weigh-in batch to inspect calibration MAE and P10–P90 coverage.`,
      ].join('\n');
    }
    return [
      `### Stage 8 Packhouse Verification & Calibration Scorecard`,
      ``,
      `- **Blocks Weighed:** **${stage8Metrics.weighedCount} / ${stage8Metrics.totalPlanted}** (${stage8Metrics.totalActualTonnes} t actual vs. ${stage8Metrics.totalForecastForWeighedTonnes} t frozen P50).`,
      `- **Empirical Accuracy:** MAE **${stage8Metrics.maeKgHa?.toLocaleString()} kg/ha** · Signed Bias **${stage8Metrics.biasKgHa !== null && stage8Metrics.biasKgHa >= 0 ? '+' : ''}${stage8Metrics.biasKgHa?.toLocaleString()} kg/ha** · Within ±15% Hit Rate **${stage8Metrics.within15PctRate}%**.`,
      `- **P10–P90 Uncertainty Coverage:** **${stage8Metrics.bandCoveragePct}%** of weighed blocks landed inside their frozen P10–P90 band.`,
      `- **Local Retraining Readiness:** **${stage8Metrics.retrainingReadinessPct}%** toward the 30-block retraining threshold.`,
    ].join('\n');
  }

  // 3. 3-Model Chain, P10/P50/P90 Uncertainty, or Active Simulator
  if (
    q.includes('p10') ||
    q.includes('p50') ||
    q.includes('p90') ||
    q.includes('simulator') ||
    q.includes('chain') ||
    q.includes('uncertainty') ||
    q.includes('model') ||
    q.includes('worldveg') ||
    q.includes('extra trees')
  ) {
    return [
      `### 3-Model Chained ML Pipeline & Active Simulator Snapshot`,
      ``,
      `- **Estate P10 / P50 / P90 Forecast:** **${FARM_P10_P90_HEADLINES.p50HarvestTonnes} t** P50 (**${FARM_P10_P90_HEADLINES.p10HarvestTonnes}–${FARM_P10_P90_HEADLINES.p90HarvestTonnes} t** across 87.22 ha, **${FARM_P10_P90_HEADLINES.farmMeanTHa} t/ha** mean; Z09 leads at **9.3 t/ha**, Z08 trails at **2.4 t/ha**).`,
      `- **3-Model Architecture:** Model 1 Pod Weight (**R²=0.97**, WorldVeg N=899) → Model 2 Early 60-DAT Fruits (**R²=0.69**, DNTY+NASA N=66) → Model 3 Harvest Yield **Tuned Extra Trees** (**Test R²=0.948**, **CV R²=0.9344**, **MAE 1,110 kg/ha**, -82.3% vs baseline).`,
      `- **Active Simulator Block (${simulatorInputs.areaHa} ha, ${simulatorOutput.climateMode}):** Pod Weight **${simulatorOutput.model1PodWeightG} g** → Fruits **${simulatorOutput.model2FruitsPerPlant}/plt** (${simulatorOutput.model2IsManual ? 'manual' : 'Model 2'}) → **P50 ${simulatorOutput.p50Tonnes} t** (P10 **${simulatorOutput.p10Tonnes} t** – P90 **${simulatorOutput.p90Tonnes} t**) · Net Profit **${formatSignedUsd(simulatorOutput.p50NetProfitUsd)}** (P10 ${formatSignedUsd(simulatorOutput.p10NetProfitUsd)} to P90 ${formatSignedUsd(simulatorOutput.p90NetProfitUsd)}).`,
    ].join('\n');
  }

  // 4. Yield gap / underperforming zones
  if (q.includes('gap') || q.includes('underperform') || q.includes('zone') || q.includes('worst')) {
    const worstBands = [...ZONE_P10_P90_FORECASTS].sort((a, b) => a.p50THa - b.p50THa).slice(0, 3);
    const bestBands = [...ZONE_P10_P90_FORECASTS].sort((a, b) => b.p50THa - a.p50THa).slice(0, 2);
    return [
      `### Zone Yield Gap Analysis (P10–P90 Estate Mean: ${FARM_P10_P90_HEADLINES.farmMeanTHa} t/ha)`,
      ``,
      `**Priority Gap Zones:**`,
      ...worstBands.map(
        (z) =>
          `- **${z.zoneCode} (Cat ${z.category} · ${z.highRiskBlocks}/${z.plantedBlocks} high-risk):** **${z.p50THa} t/ha** P50 (P10–P90: ${z.p10THa}–${z.p90THa} t/ha · ${z.p50Tonnes} t) — Driver: ${z.primaryHazard}.`
      ),
      ``,
      `**Estate Benchmarks to Replicate:**`,
      ...bestBands.map(
        (z) =>
          `- **${z.zoneCode} (Cat ${z.category}):** **${z.p50THa} t/ha** P50 (${z.p50Tonnes} t across ${z.areaHa} ha · P10–P90 ${z.p10Tonnes}–${z.p90Tonnes} t).`
      ),
      ``,
      `**Immediate Action:** Clear raised-bed clay drainage furrows in **Z08 & Z10** (31–36% clay, SoilGrids pH 5.7–5.8), audit drip pressure (${telemetry.dripPressureBar} bar avg), and apply foliar Boron + Ca(NO₃)₂ prior to warm nights (≥24.2°C).`,
    ].join('\n');
  }

  // 5. Cashflow stress / risk summary
  if (q.includes('cash') || q.includes('stress') || q.includes('risk') || q.includes('break') || q.includes('price')) {
    const treasurySafe = t.minTreasuryCashUsd > 0;
    return [
      `### Financial Stress & Treasury Risk Summary (Active Band: ${confidenceBand})`,
      ``,
      `- **Active Stress Profile:** Confidence Band **${confidenceBand}** · Grade-A Price **$${sellingPriceGradeA.toFixed(2)}/kg** · Yield Shock **${stress.yieldShockPct >= 0 ? '+' : ''}${stress.yieldShockPct}%** · Pest/Cull Loss **+${stress.pestLossPct}%** · Labor **${stress.laborCostMultPct}%** · Input Inflation **${stress.inputInflationPct >= 0 ? '+' : ''}${stress.inputInflationPct}%**.`,
      `- **Projected Revenue vs. OPEX:** **${formatUsd(t.cashInflowUsd)}** inflow vs. **${formatUsd(t.totalOutflowUsd)}** OPEX → **${formatUsd(t.netCashflowUsd)} Net Cashflow** (**${t.netMarginPct}%** margin, **${t.roiOnCostPct}%** ROI).`,
      `- **Liquidity & Working Capital:** Trough hits **${formatUsd(t.peakWorkingCapitalDeficitUsd)}** in **${t.workingCapitalTroughMonth}**, leaving minimum treasury reserve of **${formatUsd(t.minTreasuryCashUsd)}** (${treasurySafe ? 'Solvent — positive buffer' : 'DEFICIT WARNING — bridge capital required'}). Payback month: **${t.paybackMonth}**.`,
      `- **Safety Cushion:** Break-even price is **$${t.breakEvenPriceKg}/kg** vs. realized blended **$${t.blendedGrossPriceKg}/kg**; yield safety buffer is **${t.yieldSafetyBuffer}×** above break-even (**${t.breakEvenYieldTHa} t/ha**).`,
    ].join('\n');
  }

  // 6. Soil lab recommendations
  if (q.includes('soil') || q.includes('fertilizer') || q.includes('lime') || q.includes('ph') || q.includes('nutrient')) {
    return [
      `### Combined SoilGrids & DSSA RUPP Soil Lab Interventions`,
      ``,
      `- **SoilGrids Damnak Troyoeung Regional Warning:** Flags **pH 5.7–5.8** acidity and **31–36% clay** across outer sectors (Zones 8 & 10) — verify block-level pH before omitting lime and protect furrow drainage.`,
      ...SOIL_LAB_EVIDENCE.map(
        (s) => `- **DSSA Lab ${s.param}** (A1: ${s.a1} · A2: ${s.a2} vs Target ${s.target}): ${s.action} *(${s.saving})*`
      ),
      ``,
      `**Bottom-Line Impact:** Applying the verified soil-adjusted program eliminates **${t.soilAvoidedTonnes} tonnes** of excess dry fertilizer (**-${t.soilAvoidedPct}%** mass) and saves **${formatUsd(t.soilSavingsUsd)}** in OPEX.`,
    ].join('\n');
  }

  // 7. Weather / pest advisory
  if (q.includes('weather') || q.includes('rain') || q.includes('pest') || q.includes('fungal')) {
    return [
      `### Live Weather & Pest Risk Assessment (${weather.locationName})`,
      ``,
      `- **Current Telemetry:** **${weather.current.tempC}°C**, **${weather.current.humidityPct}% RH**, **${weather.current.precipMm} mm** rain, ET₀ **${weather.current.et0Mm} mm/day**, Soil Moisture **${telemetry.soilMoisturePct}%**, VPD **${telemetry.vpdKpa} kPa**.`,
      `- **Harvest & Fungal Risk Index:** **${weather.current.harvestRiskLevel} (${weather.current.harvestRiskScore}/100)** — ${weather.current.fungalAlert}`,
      `- **Agronomic Climate Drivers:** Flowering VPD (**r = +0.42**), heavy flowering rain (**r = -0.33**), and warm nights ≥24.2°C (**r = -0.33**). **${FARM_P10_P90_HEADLINES.highRiskBlocksCount}/98** blocks are currently under weather/soil watch (${highPestBlocks.length} high pest-risk blocks).`,
      `- **Harvest Operations:** ${weather.current.harvestWindowStatus}.`,
    ].join('\n');
  }

  // 8. Default / Investor summary
  const worst1 = sortedByGap[0];
  const best1 = topZones[0];
  return [
    `### Red Sky 86 F1 — Executive Investor Brief (Damnak Troyoeung, Pursat)`,
    ``,
    `- **P10–P90 Estate Forecast:** **98 planted blocks (87.22 ha)** projecting **${FARM_P10_P90_HEADLINES.p50HarvestTonnes} t P50** (**${FARM_P10_P90_HEADLINES.p10HarvestTonnes}–${FARM_P10_P90_HEADLINES.p90HarvestTonnes} t** P10–P90 band, **${FARM_P10_P90_HEADLINES.farmMeanTHa} t/ha** mean; **${FARM_P10_P90_HEADLINES.next7DayMarketableTonnes} t** ready next 7 days). Zone ${best1?.zone ?? 9} leads while Zone ${worst1?.zone ?? 8} is top intervention priority.`,
    `- **Treasury (${confidenceBand} Active):** **${formatUsd(t.cashInflowUsd)}** cash inflow vs. **${formatUsd(t.totalOutflowUsd)}** OPEX → **${formatUsd(t.netCashflowUsd)}** net cashflow (**${t.roiOnCostPct}% ROI**, payback **${t.paybackMonth}**).`,
    `- **Scientific ML Rigor:** 3-Model Chain (**Pod Weight R²=0.97** → **Early Fruits R²=0.69 N=66** → **Tuned Extra Trees R²=0.948**, MAE **1,110 kg/ha**, -82.3% vs baseline). Stage 8 packhouse verification stands at **${stage8Metrics.weighedCount}/${stage8Metrics.totalPlanted}** weighed.`,
    `- **Governance & Soil Resilience:** DSSA lab saves **${formatUsd(t.soilSavingsUsd)}** in avoided Lime/Super-P; planning uses P10–P90 bands until ≥30 Stage 8 weigh-ins unlock local retraining.`,
  ].join('\n');
}
