import { describe, expect, it } from 'vitest';
import { INITIAL_BLOCKS } from '../data/blocksRaw';
import { FINANCIAL_PRESETS } from '../data/farmData';
import type { WeatherFeedState } from '../data/farmTypes';
import { INITIAL_TRUTH } from '../lib/truthLoader';
import {
  computeEnrichedBlocks,
  computeFarmCashflow,
  computeZoneMetrics,
  DEFAULT_STRESS_CONTROLS,
} from './calculations';
import {
  buildCopilotToolContext,
  generateStructuredCopilotFallback,
  type CopilotContextSnapshot,
} from './copilotFallback';

function makeSnapshot(): CopilotContextSnapshot {
  const scale =
    INITIAL_TRUTH.reconciliation.reconciled.p50_tonnes /
    INITIAL_TRUTH.reconciliation.local_method.tonnes_base;
  const blocks = computeEnrichedBlocks(
    INITIAL_BLOCKS,
    {},
    'Double Row',
    'Base',
    false,
    DEFAULT_STRESS_CONTROLS,
    scale
  );
  const zones = computeZoneMetrics(blocks, 0.81, scale);
  const cashflow = computeFarmCashflow({
    blocks,
    overrides: {},
    params: FINANCIAL_PRESETS.benchmark.params,
    density: 'Double Row',
    yieldScenario: 'Base',
    soilAdjusted: true,
    paymentTerms: 'Spot Cash (0-Day)',
    pricingMode: 'Graded Commercial',
    simulateAllIdle: false,
    stress: DEFAULT_STRESS_CONTROLS,
    cashLedger: [],
    yieldBaseScale: scale,
  });

  const weather: WeatherFeedState = {
    locationName: 'Damnak Troyoeung, Pursat',
    source: 'seasonal-fallback',
    loading: false,
    latitude: 12.185,
    longitude: 104.342,
    lastFetched: '2026-12-20T00:00:00Z',
    current: {
      tempC: 31,
      humidityPct: 74,
      precipMm: 1,
      windKmh: 8,
      et0Mm: 4.1,
      harvestRiskScore: 34,
      harvestRiskLevel: 'Moderate',
      fungalAlert: 'Standard check',
      harvestWindowStatus: 'Dry pick window',
    },
    daily: [],
  };

  return {
    truth: INITIAL_TRUTH,
    activeWorkspace: 'executive',
    selectedZone: 9,
    confidenceBand: 'P50',
    cashflow,
    zones,
    blocks,
    weather,
    telemetry: {
      vpdKpa: 1.2,
      dewPointC: 24,
      growingDegreeDays: 1450,
      lastPulseIso: '2026-12-20T00:00:00Z',
      eventsPerMin: 0,
      connected: false,
    } as unknown as CopilotContextSnapshot['telemetry'],
    stress: DEFAULT_STRESS_CONTROLS,
    sellingPriceGradeA: 0.9,
    soilAdjusted: true,
    simulatorInputs: {
      areaHa: 86.73,
      survivalPct: 90,
      fruitLengthCm: 10,
      fruitDiameterCm: 1.1,
      soilPh: 6.5,
      climateMode: 'Normal',
    } as unknown as CopilotContextSnapshot['simulatorInputs'],
    simulatorOutput: {
      podWeightG: 8.5,
      fruitsPerPlant: 18,
      p10Tonnes: 303,
      p50Tonnes: 917.2,
      p90Tonnes: 2143.1,
    } as unknown as CopilotContextSnapshot['simulatorOutput'],
    stage8Metrics: {
      weighedCount: 0,
      totalPlanted: 98,
      maeKgHa: null,
      biasKgHa: null,
      bandCoveragePct: null,
      within15PctRate: null,
    } as unknown as CopilotContextSnapshot['stage8Metrics'],
    dataTrust: { elevatedRulesCount: 4, overrideAuditCount: 0, pipelineRunCount: 3 },
  };
}

describe('copilotFallback helpers', () => {
  it('builds grounded tool context and returns structured fallback responses', () => {
    const snap = makeSnapshot();
    const ctx = buildCopilotToolContext(snap);
    expect(ctx.truth.data_hash).toBe(INITIAL_TRUTH.data_hash);

    const out = generateStructuredCopilotFallback(
      'Compare Method A local forecast and Method B transfer prior',
      snap
    );
    expect(out.structured.refused).toBe(false);
    expect(out.structured.tools_called).toContain('compare_methods');
    expect(out.structured.summary).toContain(INITIAL_TRUTH.data_hash);
    expect(out.reply).toContain('Method A');
  });
});
