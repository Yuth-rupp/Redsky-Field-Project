import { describe, expect, it } from 'vitest';
import type { FrozenBlockForecast, Stage8WeighIn } from '../data/scientificData';
import {
  computeCalibrationSummary,
  computeForecastIntegrityHash,
  createFrozenForecastSnapshot,
  DEFAULT_CALIBRATION_PARAMS,
  FrozenForecastSnapshotSchema,
} from './calibration';

function makeForecast(blockId: string, zone: number, p50Kg = 5000): FrozenBlockForecast {
  const areaHa = 0.885;
  const p10Kg = Math.round(p50Kg * 0.65);
  const p90Kg = Math.round(p50Kg * 1.45);
  return {
    blockId,
    zone,
    category: zone % 2 === 1 ? 'A' : 'B',
    areaHa,
    plantingDate: '2026-06-15',
    p10Kg,
    p50Kg,
    p90Kg,
    p10THa: Number((p10Kg / areaHa / 1000).toFixed(2)),
    p50THa: Number((p50Kg / areaHa / 1000).toFixed(2)),
    p90THa: Number((p90Kg / areaHa / 1000).toFixed(2)),
    highRisk: false,
    riskDriver: 'Nominal baseline risk',
  };
}

describe('Stage 8 Bayesian shrinkage & EWMA calibration engine', () => {
  const fixtures: FrozenBlockForecast[] = [
    makeForecast('A01', 1, 5000),
    makeForecast('A02', 1, 5000),
    makeForecast('A03', 1, 5000),
    makeForecast('B01', 2, 5000),
    makeForecast('B02', 2, 5000),
    makeForecast('C01', 3, 5000),
  ];

  it('returns null metrics and prior multiplier 1.0 when zero blocks weighed', () => {
    const summary = computeCalibrationSummary(fixtures, {});
    expect(summary.weighedCount).toBe(0);
    expect(summary.maeKgHa).toBeNull();
    expect(summary.biasKgHa).toBeNull();
    expect(summary.bandCoveragePct).toBeNull();
    expect(summary.farmPosteriorMultiplier).toBe(1.0);
    expect(summary.ewmaStatus).toBe('insufficient_data');
    expect(summary.calibratedP50TotalTonnes).toBe(summary.uncalibratedP50TotalTonnes);
  });

  it('shrinks small-sample farm ratio conservatively toward 1.0 prior', () => {
    const weighIns: Record<string, Stage8WeighIn> = {
      A01: { blockId: 'A01', actualHarvestKg: 6000, harvestDate: '2026-10-10' }, // 1.2x
      A02: { blockId: 'A02', actualHarvestKg: 6000, harvestDate: '2026-10-11' }, // 1.2x
    };
    const summary = computeCalibrationSummary(fixtures, weighIns, {
      ...DEFAULT_CALIBRATION_PARAMS,
      priorKappa: 8,
    });
    // w = 2 / (2 + 8) = 0.2 -> post = 0.2 * 1.2 + 0.8 * 1.0 = 1.04
    expect(summary.rawFarmRatio).toBeCloseTo(1.2, 3);
    expect(summary.farmShrinkageWeight).toBeCloseTo(0.2, 3);
    expect(summary.farmPosteriorMultiplier).toBeCloseTo(1.04, 3);
    expect(summary.calibratedP50TotalTonnes).toBeGreaterThan(summary.uncalibratedP50TotalTonnes);
  });

  it('hierarchically shrinks observed zone toward farm posterior and unobserved zone to farm posterior', () => {
    const weighIns: Record<string, Stage8WeighIn> = {
      A01: { blockId: 'A01', actualHarvestKg: 7000, harvestDate: '2026-10-10' }, // 1.4x
      A02: { blockId: 'A02', actualHarvestKg: 7000, harvestDate: '2026-10-11' }, // 1.4x
      B01: { blockId: 'B01', actualHarvestKg: 5000, harvestDate: '2026-10-12' }, // 1.0x
    };
    const summary = computeCalibrationSummary(fixtures, weighIns);
    const z1 = summary.zoneEstimates.find((z) => z.zone === 1)!;
    const z2 = summary.zoneEstimates.find((z) => z.zone === 2)!;
    const z9 = summary.zoneEstimates.find((z) => z.zone === 9)!;
    expect(z1.posteriorMultiplier).toBeGreaterThan(summary.farmPosteriorMultiplier);
    expect(z1.posteriorMultiplier).toBeLessThan(1.4);
    expect(z2.posteriorMultiplier).toBeLessThan(summary.farmPosteriorMultiplier);
    expect(z9.n).toBe(0);
    expect(z9.posteriorMultiplier).toBeCloseTo(summary.farmPosteriorMultiplier, 3);
  });

  it('flags under-predicting drift in EWMA control chart when consecutive residuals stay large positive', () => {
    const weighIns: Record<string, Stage8WeighIn> = {
      A01: { blockId: 'A01', actualHarvestKg: 9000, harvestDate: '2026-10-01' },
      A02: { blockId: 'A02', actualHarvestKg: 9200, harvestDate: '2026-10-02' },
      A03: { blockId: 'A03', actualHarvestKg: 9500, harvestDate: '2026-10-03' },
      B01: { blockId: 'B01', actualHarvestKg: 9400, harvestDate: '2026-10-04' },
      B02: { blockId: 'B02', actualHarvestKg: 9600, harvestDate: '2026-10-05' },
    };
    const summary = computeCalibrationSummary(fixtures, weighIns);
    expect(summary.ewmaStatus).toBe('under_predicting_drift');
    expect(summary.ewmaSeries.length).toBe(5);
    expect(summary.ewmaLatestKgHa!).toBeGreaterThan(summary.ewmaLatestLimitKgHa!);
    expect(summary.pinballLossAvgKgHa!).toBeGreaterThan(0);
  });

  it('keeps frozen forecast snapshot integrity hash deterministic and schema-valid', () => {
    const h1 = computeForecastIntegrityHash(fixtures, 'hash-abc');
    const h2 = computeForecastIntegrityHash(fixtures, 'hash-abc');
    const h3 = computeForecastIntegrityHash(
      [{ ...fixtures[0], p50Kg: 5001 }, ...fixtures.slice(1)],
      'hash-abc'
    );
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);

    const snapshot = createFrozenForecastSnapshot(fixtures, 'hash-abc', 'Lock Test');
    const parsed = FrozenForecastSnapshotSchema.safeParse(snapshot);
    expect(parsed.success).toBe(true);
    expect(snapshot.blockCount).toBe(6);
    expect(snapshot.totalP50Tonnes).toBe(30);
  });
});
