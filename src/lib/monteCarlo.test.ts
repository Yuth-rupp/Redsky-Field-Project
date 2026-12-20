import { describe, expect, it } from 'vitest';
import { MONTE_CARLO_BASE_INPUT as baseInput } from '../data/fixtures/phase1Fixtures';
import {
  buildAssumptionRegister,
  buildDecisionModules,
  DEFAULT_MONTE_CARLO_FX_KHR,
  runMonteCarloSimulation,
} from './monteCarlo';

describe('Monte Carlo cashflow engine', () => {
  it('is 100% deterministic for the same seed and preserves quantile ordering', () => {
    const r1 = runMonteCarloSimulation(baseInput);
    const r2 = runMonteCarloSimulation(baseInput);
    expect(r1.p10Usd).toBe(r2.p10Usd);
    expect(r1.p50Usd).toBe(r2.p50Usd);
    expect(r1.p90Usd).toBe(r2.p90Usd);
    expect(r1.p5Usd).toBeLessThanOrEqual(r1.p10Usd);
    expect(r1.p10Usd).toBeLessThanOrEqual(r1.p50Usd);
    expect(r1.p50Usd).toBeLessThanOrEqual(r1.p90Usd);
    expect(r1.p90Usd).toBeLessThanOrEqual(r1.p95Usd);
    expect(r1.p50Khr).toBe(Math.round(r1.p50Usd * DEFAULT_MONTE_CARLO_FX_KHR));
  });

  it('runs 10,000 simulations in under 3000 ms and returns monthly liquidity metrics', () => {
    const res = runMonteCarloSimulation({
      ...baseInput,
      runs: 10000,
      yieldCullCorr: -0.2,
      inputFxCorr: 0.25,
      openingCashUsd: 180000,
    });
    expect(res.elapsedMs).toBeLessThan(3000);
    expect(res.probNegativeCashAnyMonthPct).toBeGreaterThanOrEqual(0);
    expect(res.probNegativeCashAnyMonthPct).toBeLessThanOrEqual(100);
    expect(Number.isFinite(res.p5CashLowPointUsd)).toBe(true);
    expect(res.requiredWorkingCapitalBufferUsd).toBeGreaterThanOrEqual(0);
    expect(res.topVarianceDrivers.length).toBe(3);
  });

  it('reduces loss probability and raises tail CVaR when a floor-price hedge is active', () => {
    const res = runMonteCarloSimulation({
      ...baseInput,
      hedgeCoveragePct: 0.6,
      hedgeFloorUsdKg: 0.85,
    });
    expect(res.hedgedProbLossPct).not.toBeNull();
    expect(res.hedgedProbLossPct!).toBeLessThanOrEqual(res.probLossPct);
    expect(res.hedgedCvar10Usd!).toBeGreaterThanOrEqual(res.cvar10Usd);
  });

  it('produces sorted ±20% tornado bars and 7x7 break-even surface', () => {
    const res = runMonteCarloSimulation(baseInput);
    expect(res.tornado.length).toBe(6);
    expect(res.tornado[0].driver).toContain('±20%');
    expect(res.tornado[0].swingUsd).toBeGreaterThanOrEqual(res.tornado[1].swingUsd);
    expect(res.breakEvenSurface.length).toBe(49);
    expect(res.histogram.length).toBe(24);
  });

  it('builds complete assumption register with needsSource metadata and 4 decision modules', () => {
    const mc = runMonteCarloSimulation(baseInput);
    const assumptions = buildAssumptionRegister({
      plantedAreaHa: 86.73,
      basePriceUsdKg: 0.85,
      costPerHaUsd: 3150,
      cullRatePct: 10,
      fxKhrPerUsd: DEFAULT_MONTE_CARLO_FX_KHR,
      soilSavingsUsd: 26538,
      yieldSigma: 0.28,
      priceSigma: 0.16,
    });
    expect(assumptions.length).toBeGreaterThanOrEqual(8);
    expect(assumptions.some((a) => a.needsSource)).toBe(true);
    expect(assumptions.every((a) => Boolean(a.owner && a.date && a.confidence))).toBe(true);

    const modules = buildDecisionModules({
      mc,
      idleBlocks: 15,
      idleAreaHa: 13.27,
      expectedYieldTHa: baseInput.baseGrossTonnes / baseInput.areaHa,
      costPerHaUsd: 3150,
      basePriceUsdKg: 0.85,
      minTreasuryCashUsd: -62000,
      workingCapitalTroughMonth: 'Month 4',
      soilSavingsUsd: 26538,
      hedgeFloorUsdKg: 0.78,
      hedgeCoveragePct: 0.5,
    });
    expect(modules.length).toBe(4);
  });
});
