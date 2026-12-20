import { describe, expect, it } from 'vitest';
import { INITIAL_BLOCKS } from '../data/blocksRaw';
import { FINANCIAL_PRESETS } from '../data/farmData';
import {
  computeBaselinePestScore,
  computeBaselineSoilMoisturePct,
  computeBaselineStemDiameterMm,
  computeEnrichedBlocks,
  computeFarmCashflow,
  computeModelDiagnostics,
  computeScenarioComparisons,
  computeScoutingYieldMultiplier,
  computeZoneMetrics,
  DEFAULT_STRESS_CONTROLS,
  formatSignedUsd,
  formatUsd,
  getScaleMultiplier,
} from './calculations';

describe('calculations utility suite', () => {
  const sampleBlock = INITIAL_BLOCKS.find((b) => b.status === 'planted')!;

  it('formats USD and signed USD cleanly', () => {
    expect(formatUsd(12345)).toBe('$12,345');
    expect(formatUsd(12345, true)).toBe('$12.3k');
    expect(formatUsd(1_250_000, true)).toBe('$1.25M');
    expect(formatSignedUsd(500)).toBe('+$500');
    expect(formatSignedUsd(-500)).toBe('-$500');
  });

  it('computes baseline scouting scores and scale multiplier deterministically', () => {
    const pest = computeBaselinePestScore(sampleBlock);
    expect(pest).toBeGreaterThanOrEqual(0);
    expect(pest).toBeLessThanOrEqual(100);
    expect(computeBaselineStemDiameterMm(sampleBlock)).toBeGreaterThan(0);
    expect(computeBaselineSoilMoisturePct(sampleBlock)).toBeGreaterThan(0);
    expect(computeScoutingYieldMultiplier(sampleBlock)).toBeCloseTo(1.0, 2);

    const doubleBase = getScaleMultiplier('Double Row', 'Base', DEFAULT_STRESS_CONTROLS);
    const singleCons = getScaleMultiplier('Single Row', 'Conservative', DEFAULT_STRESS_CONTROLS);
    expect(doubleBase).toBeCloseTo(1.0, 3);
    expect(singleCons).toBeLessThan(doubleBase);
  });

  it('computes enriched blocks, zone metrics, cashflow, scenarios, and diagnostics', () => {
    const enriched = computeEnrichedBlocks(
      INITIAL_BLOCKS,
      {},
      'Double Row',
      'Base',
      false,
      DEFAULT_STRESS_CONTROLS,
      0.508
    );
    expect(enriched.length).toBe(113);
    expect(enriched.filter((b) => b.effectiveStatus === 'planted').length).toBe(98);

    const zones = computeZoneMetrics(enriched, 0.81, 0.508);
    expect(zones.length).toBe(10);

    const cashflow = computeFarmCashflow({
      blocks: enriched,
      overrides: {},
      params: FINANCIAL_PRESETS.benchmark.params,
      density: 'Double Row',
      yieldScenario: 'Base',
      soilAdjusted: true,
      paymentTerms: 'Spot Cash (0-Day)',
      pricingMode: 'Graded Commercial',
      simulateAllIdle: false,
      stress: DEFAULT_STRESS_CONTROLS,
      cashLedger: [
        {
          id: 'l-1',
          date: '2026-10-01',
          type: 'INFLOW',
          category: 'Trial Sale',
          description: 'Packhouse test lot',
          amountUsd: 5000,
          source: 'local',
          createdAt: '2026-10-01T00:00:00Z',
        },
      ],
      yieldBaseScale: 0.508,
    });
    expect(cashflow.monthlyRows.length).toBeGreaterThanOrEqual(10);
    expect(cashflow.sensitivityMatrix.length).toBe(5);
    expect(cashflow.costBreakdown.length).toBeGreaterThanOrEqual(5);
    expect(cashflow.totals.cashInflowUsd).toBeGreaterThan(0);

    const scenarios = computeScenarioComparisons(
      enriched,
      {},
      FINANCIAL_PRESETS.benchmark.params,
      'Double Row',
      'Base',
      true,
      false,
      [],
      0.508
    );
    expect(scenarios.length).toBe(4);

    const diag = computeModelDiagnostics(enriched);
    expect(diag.points.length).toBeGreaterThan(0);
    expect(diag.toleranceCurve.length).toBeGreaterThan(0);
  });

  it('responds cleanly to stress shocks (yield shock & input inflation)', () => {
    const base = computeFarmCashflow({
      blocks: INITIAL_BLOCKS,
      overrides: {},
      params: FINANCIAL_PRESETS.benchmark.params,
      density: 'Double Row',
      yieldScenario: 'Base',
      soilAdjusted: true,
      paymentTerms: '30-Day Credit',
      pricingMode: 'Flat Farm-Gate',
      simulateAllIdle: true,
      stress: DEFAULT_STRESS_CONTROLS,
      yieldBaseScale: 0.508,
    });
    const stressed = computeFarmCashflow({
      blocks: INITIAL_BLOCKS,
      overrides: {},
      params: FINANCIAL_PRESETS.benchmark.params,
      density: 'Double Row',
      yieldScenario: 'Base',
      soilAdjusted: false,
      paymentTerms: '30-Day Credit',
      pricingMode: 'Flat Farm-Gate',
      simulateAllIdle: true,
      stress: { yieldShockPct: -25, pestLossPct: 10, laborCostMultPct: 120, inputInflationPct: 20 },
      yieldBaseScale: 0.508,
    });
    expect(stressed.totals.netCashflowUsd).toBeLessThan(base.totals.netCashflowUsd);
    expect(base.totals.soilSavingsUsd).toBeGreaterThan(0);
  });
});
