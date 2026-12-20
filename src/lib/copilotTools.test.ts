import { describe, expect, it } from 'vitest';
import {
  COPILOT_GEMINI_TOOLS,
  COPILOT_TOOL_NAMES,
  executeCopilotTool,
  runGroundedCopilotFallback,
  type CopilotToolRuntimeContext,
} from './copilotTools';
import { evaluateCopilotGoldenSuite } from './copilotEval';
import { BUNDLED_MODEL_CARD } from './forestLoader';
import { INITIAL_TRUTH } from './truthLoader';

function makeTestContext(): CopilotToolRuntimeContext {
  return {
    truth: INITIAL_TRUTH,
    modelCard: BUNDLED_MODEL_CARD,
    confidenceBand: 'P50',
    activeWorkspace: 'executive',
    selectedZone: null,
    zones: INITIAL_TRUTH.zones.map((z) => ({
      zone: z.zone,
      category: z.category,
      status: 'Active',
      activeHarvestTonnes: z.local_base_tonnes,
      yieldPerHaTonnes: z.local_mean_t_ha,
      avgSurvivalPct: z.survival_pct,
      avgMktFruits: z.mkt_fruits,
      idleBlocks: z.idle_blocks,
      grossRevenueUsd: 42000,
    })),
    blocks: [
      {
        id: 'A01',
        zone: 1,
        status: 'Planted',
        survivalPct: 88.5,
        mktFruits: 15.2,
        pestRiskLevel: 'Moderate',
        pestRiskScore: 42,
        harvestKg: 8200,
        yieldTHa: 9.26,
      },
      {
        id: 'A54',
        zone: 9,
        status: 'Planted',
        survivalPct: 95.1,
        mktFruits: 18.8,
        pestRiskLevel: 'Low',
        pestRiskScore: 18,
        harvestKg: 11200,
        yieldTHa: 12.66,
      },
    ],
    cashflowTotals: {
      cashInflowUsd: 890000,
      totalOutflowUsd: 520000,
      netCashflowUsd: 370000,
      netMarginPct: 41.6,
      roiOnCostPct: 71.2,
      breakEvenPriceKg: 0.56,
      blendedGrossPriceKg: 0.96,
      breakEvenYieldTHa: 5.9,
      yieldSafetyBuffer: 1.79,
      peakWorkingCapitalDeficitUsd: -210000,
      workingCapitalTroughMonth: 'Nov 2026',
      minTreasuryCashUsd: 165000,
      paybackMonth: 'Jan 2027',
      soilAvoidedTonnes: INITIAL_TRUTH.data_quality.soil_avoided_tonnes,
      soilAvoidedPct: INITIAL_TRUTH.data_quality.soil_avoided_pct,
      soilSavingsUsd: INITIAL_TRUTH.data_quality.soil_savings_usd,
    },
    sellingPriceGradeA: 1.15,
    stress: {
      yieldShockPct: 0,
      pestLossPct: 0,
      laborCostMultPct: 100,
      inputInflationPct: 0,
    },
    stage8: {
      weighedCount: 0,
      totalPlanted: INITIAL_TRUTH.farm.planted_blocks,
      retrainingReadinessPct: 0,
      maeKgHa: null,
      biasKgHa: null,
      bandCoveragePct: null,
      within15PctRate: null,
    },
    weather: {
      locationName: 'Damnak Troyoeung, Pursat',
      tempC: 30.2,
      humidityPct: 74,
      precipMm: 1.4,
      et0Mm: 4.1,
      harvestRiskScore: 34,
      harvestRiskLevel: 'Moderate',
      fungalAlert: 'Moderate dew window; keep furrow drainage clear.',
      harvestWindowStatus: 'Dry morning pick window open',
    },
    dataTrust: {
      elevatedRulesCount: 4,
      overrideAuditCount: 3,
      pipelineRunCount: 3,
    },
  };
}

describe('copilotTools & 25-pair golden evaluation', () => {
  it('registers all 11 Gemini function declarations matching canonical tool names', () => {
    const names = COPILOT_GEMINI_TOOLS.map((t) => t.name);
    expect(names.length).toBe(11);
    expect(names).toEqual([...COPILOT_TOOL_NAMES]);
  });

  it('executes every deterministic tool cleanly with truth & live state', () => {
    const ctx = makeTestContext();
    for (const toolName of COPILOT_TOOL_NAMES) {
      const res = executeCopilotTool(
        toolName,
        toolName === 'get_block_details'
          ? { blockId: 'A01' }
          : toolName === 'get_zone_summary'
            ? { zone: 9 }
            : {},
        ctx
      );
      expect(res.name).toBe(toolName);
      expect(res.result).toBeTruthy();
    }
  });

  it('refuses unknown blocks without inventing numbers', () => {
    const ctx = makeTestContext();
    const res = runGroundedCopilotFallback('Tell me about block Q99', ctx);
    expect(res.refused).toBe(true);
    expect(res.tools_called).toContain('get_block_details');
    expect(res.summary).toContain('Q99');
  });

  it('passes all 25/25 golden evaluation pairs with zero failures', () => {
    const ctx = makeTestContext();
    const summary = evaluateCopilotGoldenSuite(ctx);
    expect(summary.total).toBe(25);
    expect(summary.failed).toBe(0);
    expect(summary.passed).toBe(25);
    expect(summary.passRatePct).toBe(100);
  });
});
