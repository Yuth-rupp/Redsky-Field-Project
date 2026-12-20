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
import type {
  ChainedSimulatorInputs,
  ChainedSimulatorOutputs,
  Stage8CalibrationMetrics,
} from '../data/scientificData';
import {
  formatStructuredResponseAsMarkdown,
  runGroundedCopilotFallback,
  type CopilotStructuredResponse,
  type CopilotToolRuntimeContext,
} from '../lib/copilotTools';
import { BUNDLED_MODEL_CARD } from '../lib/forestLoader';
import { INITIAL_TRUTH } from '../lib/truthLoader';
import type { TruthArtifact } from '../lib/truthSchema';

export interface CopilotContextSnapshot {
  truth?: TruthArtifact;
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
  dataTrust?: {
    elevatedRulesCount?: number;
    overrideAuditCount?: number;
    pipelineRunCount?: number;
  };
}

export function buildCopilotToolContext(ctx: CopilotContextSnapshot): CopilotToolRuntimeContext {
  const t = ctx.cashflow.totals;
  return {
    truth: ctx.truth ?? INITIAL_TRUTH,
    modelCard: BUNDLED_MODEL_CARD,
    activeWorkspace: ctx.activeWorkspace,
    selectedZone: ctx.selectedZone,
    confidenceBand: ctx.confidenceBand,
    zones: ctx.zones.map((z) => ({
      zone: z.zone,
      category: z.category,
      status: z.statusLabel,
      activeHarvestTonnes: z.activeHarvestTonnes,
      yieldPerHaTonnes: z.yieldPerHaTonnes,
      avgSurvivalPct: z.avgSurvivalPct,
      avgMktFruits: z.avgMktFruits,
      idleBlocks: z.idleBlocks,
      grossRevenueUsd: z.grossRevenueUsd,
    })),
    blocks: ctx.blocks.map((b) => ({
      id: b.id,
      zone: b.zone,
      status: b.effectiveStatus,
      survivalPct: b.effectiveSurvivalPct,
      mktFruits: b.effectiveMktFruits,
      pestRiskLevel: b.pestRiskLevel,
      pestRiskScore: b.pestRiskScore,
      harvestKg: b.effectiveHarvestKg,
      yieldTHa: Number((b.yieldKgPerHa / 1000).toFixed(2)),
    })),
    cashflowTotals: {
      cashInflowUsd: t.cashInflowUsd,
      totalOutflowUsd: t.totalOutflowUsd,
      netCashflowUsd: t.netCashflowUsd,
      netMarginPct: t.netMarginPct,
      roiOnCostPct: t.roiOnCostPct,
      breakEvenPriceKg: t.breakEvenPriceKg,
      blendedGrossPriceKg: t.blendedGrossPriceKg,
      breakEvenYieldTHa: t.breakEvenYieldTHa,
      yieldSafetyBuffer: t.yieldSafetyBuffer,
      peakWorkingCapitalDeficitUsd: t.peakWorkingCapitalDeficitUsd,
      workingCapitalTroughMonth: t.workingCapitalTroughMonth,
      minTreasuryCashUsd: t.minTreasuryCashUsd,
      paybackMonth: t.paybackMonth,
      soilAvoidedTonnes: t.soilAvoidedTonnes,
      soilAvoidedPct: t.soilAvoidedPct,
      soilSavingsUsd: t.soilSavingsUsd,
    },
    sellingPriceGradeA: ctx.sellingPriceGradeA,
    stress: ctx.stress,
    stage8: {
      weighedCount: ctx.stage8Metrics.weighedCount,
      totalPlanted: ctx.stage8Metrics.totalPlanted,
      retrainingReadinessPct: ctx.stage8Metrics.retrainingReadinessPct,
      maeKgHa: ctx.stage8Metrics.maeKgHa,
      biasKgHa: ctx.stage8Metrics.biasKgHa,
      bandCoveragePct: ctx.stage8Metrics.bandCoveragePct,
      within15PctRate: ctx.stage8Metrics.within15PctRate,
    },
    weather: {
      locationName: ctx.weather.locationName,
      tempC: ctx.weather.current.tempC,
      humidityPct: ctx.weather.current.humidityPct,
      precipMm: ctx.weather.current.precipMm,
      et0Mm: ctx.weather.current.et0Mm,
      harvestRiskScore: ctx.weather.current.harvestRiskScore,
      harvestRiskLevel: ctx.weather.current.harvestRiskLevel,
      fungalAlert: ctx.weather.current.fungalAlert,
      harvestWindowStatus: ctx.weather.current.harvestWindowStatus,
    },
    soilLabSummary: SOIL_LAB_EVIDENCE.map(
      (s) => `${s.param} (A1 ${s.a1} / A2 ${s.a2} vs ${s.target}): ${s.action} (${s.saving})`
    ),
    dataTrust: ctx.dataTrust,
    simulator: {
      areaHa: ctx.simulatorInputs.areaHa,
      climateMode: ctx.simulatorOutput.climateMode,
      p10Tonnes: ctx.simulatorOutput.p10Tonnes,
      p50Tonnes: ctx.simulatorOutput.p50Tonnes,
      p90Tonnes: ctx.simulatorOutput.p90Tonnes,
      p50NetProfitUsd: ctx.simulatorOutput.p50NetProfitUsd,
    },
  };
}

/**
 * Deterministic grounded fallback using the EXACT SAME tool executors as
 * server-side Gemini function calling.
 */
export function generateStructuredCopilotFallback(
  prompt: string,
  ctx: CopilotContextSnapshot
): { structured: CopilotStructuredResponse; reply: string } {
  const toolCtx = buildCopilotToolContext(ctx);
  const structured = runGroundedCopilotFallback(prompt, toolCtx);
  const reply = formatStructuredResponseAsMarkdown(structured);
  return { structured, reply };
}

export function generateDeterministicCopilotReply(
  prompt: string,
  ctx: CopilotContextSnapshot
): string {
  return generateStructuredCopilotFallback(prompt, ctx).reply;
}
