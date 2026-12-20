import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { TruthArtifactSchema } from './truthSchema';
import { computeBandCashflow, reconcileForecasts } from './reconciliation';

describe('truth.json artifact contract', () => {
  it('validates public/artifacts/truth.json against TruthArtifactSchema', () => {
    const filePath = path.resolve(process.cwd(), 'public/artifacts/truth.json');
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const parsed = TruthArtifactSchema.parse(raw);

    expect(parsed.schema_version).toBe('1.0.0');
    expect(parsed.farm.mapped_blocks).toBe(113);
    expect(parsed.farm.planted_blocks).toBe(98);
    expect(parsed.farm.idle_blocks).toBe(15);

    // Exact area derivation: 98 * (100 / 113) ≈ 86.73 ha (not legacy 87.22 ha)
    const derivedArea = parsed.farm.planted_blocks * (100 / parsed.farm.mapped_blocks);
    expect(Math.abs(parsed.farm.planted_area_ha - derivedArea)).toBeLessThan(0.05);
    expect(parsed.zones).toHaveLength(10);

    // External benchmark provenance flags must remain honest
    expect(parsed.external_benchmarks.model3_tuned_extra_trees.provenance.external_benchmark).toBe(true);
    expect(parsed.reconciliation.transfer_method.provenance.external_benchmark).toBe(true);
    expect(parsed.reconciliation.sanity_band.citation_status).toBe('needs source');
  });
});

describe('reconcileForecasts', () => {
  const baseInput = {
    plantedAreaHa: 86.73,
    localBaseTonnes: 1805.3,
    localConsTonnes: 1485.0,
    localOptTonnes: 2143.1,
    localCatATonnes: 1134.9,
    localCatBTonnes: 670.5,
    transferP10Tonnes: 303,
    transferP50Tonnes: 466,
    transferP90Tonnes: 681,
  };

  it('computes ratio and equal-weight log-space geometric mean P50', () => {
    const out = reconcileForecasts(baseInput);
    expect(out.ratioLocalToTransfer).toBeCloseTo(3.87, 2);

    const expectedGeo = Math.sqrt(baseInput.localBaseTonnes * baseInput.transferP50Tonnes);
    expect(out.reconciledP50Tonnes).toBeCloseTo(expectedGeo, 0);
  });

  it('widens P10–P90 envelope to strictly cover both methods', () => {
    const out = reconcileForecasts(baseInput);
    expect(out.reconciledP10Tonnes).toBeLessThanOrEqual(baseInput.transferP10Tonnes);
    expect(out.reconciledP10Tonnes).toBeLessThanOrEqual(baseInput.localConsTonnes);
    expect(out.reconciledP90Tonnes).toBeGreaterThanOrEqual(baseInput.transferP90Tonnes);
    expect(out.reconciledP90Tonnes).toBeGreaterThanOrEqual(baseInput.localOptTonnes);
    expect(out.reconciledP10Tonnes).toBeGreaterThanOrEqual(0);
  });

  it('shifts P50 smoothly when Stage 8 weight favors local or transfer', () => {
    const equal = reconcileForecasts({ ...baseInput, localWeight: 0.5 });
    const moreLocal = reconcileForecasts({ ...baseInput, localWeight: 0.8 });
    const moreTransfer = reconcileForecasts({ ...baseInput, localWeight: 0.2 });

    expect(moreLocal.reconciledP50Tonnes).toBeGreaterThan(equal.reconciledP50Tonnes);
    expect(moreTransfer.reconciledP50Tonnes).toBeLessThan(equal.reconciledP50Tonnes);
    expect(moreLocal.transferWeight).toBeCloseTo(0.2, 2);
  });

  it('keeps cashflow band outputs bounded and consistent', () => {
    const zeroBand = computeBandCashflow('P10', 0, {
      blendedPriceUsdKg: 0.8142,
      salableShare: 0.96,
      fixedAndAreaOutflowUsd: 383207,
      harvestCostPerKgUsd: 0.11,
      openingCashUsd: 250000,
    });
    expect(zeroBand.harvest_tonnes).toBe(0);
    expect(zeroBand.revenue_usd).toBe(0);
    expect(zeroBand.net_cashflow_usd).toBe(-383207);
    expect(zeroBand.ending_cash_usd).toBe(-133207);
  });
});
