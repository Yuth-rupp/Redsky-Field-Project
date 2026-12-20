import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { INITIAL_BLOCKS } from '../data/blocksRaw';
import { FINANCIAL_PRESETS, PRODUCTION_MODELS } from '../data/farmData';
import { RECONCILIATION_TEST_INPUT } from '../data/fixtures/phase1Fixtures';
import type { WeatherFeedState } from '../data/farmTypes';
import {
  computeEnrichedBlocks,
  computeFarmCashflow,
  computeZoneMetrics,
  DEFAULT_STRESS_CONTROLS,
} from '../utils/calculations';
import { buildMasterExcelWorkbook } from '../utils/xlsxExport';
import { FARM } from './farmConstants';
import { computeBandCashflow, reconcileForecasts } from './reconciliation';
import { TruthArtifactSchema } from './truthSchema';

const loadTruth = () => {
  const filePath = path.resolve(process.cwd(), 'public/artifacts/truth.json');
  return TruthArtifactSchema.parse(JSON.parse(fs.readFileSync(filePath, 'utf8')));
};

const TEST_WEATHER: WeatherFeedState = {
  locationName: 'Damnak Troyoeung, Pursat',
  latitude: 12.185,
  longitude: 104.342,
  source: 'seasonal-fallback',
  lastFetched: '2026-12-20T00:00:00.000Z',
  loading: false,
  current: {
    tempC: 30.2,
    humidityPct: 74,
    precipMm: 1.4,
    windKmh: 9.2,
    et0Mm: 4.1,
    harvestRiskScore: 34,
    harvestRiskLevel: 'Moderate',
    fungalAlert: 'Moderate dew window; keep furrow drainage clear.',
    harvestWindowStatus: 'Dry morning pick window open',
  },
  daily: [],
};

describe('truth.json artifact contract & cross-file alignment', () => {
  it('validates public/artifacts/truth.json against TruthArtifactSchema and FARM constant', () => {
    const parsed = loadTruth();

    expect(parsed.schema_version).toBe('1.0.0');
    expect(parsed.farm.mapped_blocks).toBe(FARM.mappedBlocks);
    expect(parsed.farm.planted_blocks).toBe(FARM.plantedBlocks);
    expect(parsed.farm.idle_blocks).toBe(FARM.idleBlocks);
    expect(parsed.farm.zones_count).toBe(FARM.zonesCount);
    expect(parsed.farm.planted_area_ha).toBeCloseTo(FARM.plantedAreaHa, 2);
    expect(parsed.farm.idle_area_ha).toBeCloseTo(FARM.idleAreaHa, 2);
    expect(parsed.workbook.base_sheets_count).toBe(FARM.workbookSheetsCount);

    const derivedArea = parsed.farm.planted_blocks * (100 / parsed.farm.mapped_blocks);
    expect(Math.abs(parsed.farm.planted_area_ha - derivedArea)).toBeLessThan(0.05);
    expect(parsed.zones).toHaveLength(FARM.zonesCount);

    // External benchmark provenance flags must remain honest
    expect(parsed.external_benchmarks.model3_tuned_extra_trees.provenance.external_benchmark).toBe(true);
    expect(parsed.reconciliation.transfer_method.provenance.external_benchmark).toBe(true);
    expect(parsed.reconciliation.sanity_band.citation_status).toBe('needs source');
  });

  it('sums per-zone reconciled envelopes and areas to the estate totals', () => {
    const truth = loadTruth();
    const sumArea = truth.zones.reduce((s, z) => s + z.area_ha, 0);
    const sumP10 = truth.zones.reduce((s, z) => s + z.reconciled_p10_tonnes, 0);
    const sumP50 = truth.zones.reduce((s, z) => s + z.reconciled_p50_tonnes, 0);
    const sumP90 = truth.zones.reduce((s, z) => s + z.reconciled_p90_tonnes, 0);

    expect(Math.abs(sumArea - truth.farm.planted_area_ha)).toBeLessThanOrEqual(0.05);
    expect(Math.abs(sumP10 - truth.reconciliation.reconciled.p10_tonnes)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(sumP50 - truth.reconciliation.reconciled.p50_tonnes)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(sumP90 - truth.reconciliation.reconciled.p90_tonnes)).toBeLessThanOrEqual(0.5);
  });

  it('keeps metadata.json, README.md, tests/test_platform.py, and truth.json consistent', () => {
    const truth = loadTruth();
    const metadata = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'metadata.json'), 'utf8'));
    const readme = fs.readFileSync(path.resolve(process.cwd(), 'README.md'), 'utf8');
    const pyTest = fs.readFileSync(path.resolve(process.cwd(), 'tests/test_platform.py'), 'utf8');

    const areaToken = truth.farm.planted_area_ha.toFixed(2);
    const plantedToken = String(truth.farm.planted_blocks);
    const mappedToken = String(truth.farm.mapped_blocks);
    const sheetsToken = String(truth.workbook.base_sheets_count);

    expect(metadata.description).toContain(areaToken);
    expect(metadata.description).toContain(plantedToken);
    expect(metadata.description).toContain(mappedToken);

    expect(readme).toContain(areaToken);
    expect(readme).toContain(plantedToken);
    expect(readme).toContain(mappedToken);
    expect(readme).toContain(`${sheetsToken} sheets`);

    expect(pyTest).toContain(`== ${plantedToken}`);
    expect(pyTest).toContain(`== ${mappedToken}`);
    expect(pyTest).toContain(`len(wb.sheetnames) == ${sheetsToken}`);
  });
});

describe('reconcileForecasts', () => {
  it('computes ratio and equal-weight log-space geometric mean P50', () => {
    const out = reconcileForecasts(RECONCILIATION_TEST_INPUT);
    expect(out.ratioLocalToTransfer).toBeCloseTo(3.87, 2);

    const expectedGeo = Math.sqrt(
      RECONCILIATION_TEST_INPUT.localBaseTonnes * RECONCILIATION_TEST_INPUT.transferP50Tonnes
    );
    expect(out.reconciledP50Tonnes).toBeCloseTo(expectedGeo, 0);
  });

  it('widens P10–P90 envelope to strictly cover both methods', () => {
    const out = reconcileForecasts(RECONCILIATION_TEST_INPUT);
    expect(out.reconciledP10Tonnes).toBeLessThanOrEqual(RECONCILIATION_TEST_INPUT.transferP10Tonnes);
    expect(out.reconciledP10Tonnes).toBeLessThanOrEqual(RECONCILIATION_TEST_INPUT.localConsTonnes);
    expect(out.reconciledP90Tonnes).toBeGreaterThanOrEqual(RECONCILIATION_TEST_INPUT.transferP90Tonnes);
    expect(out.reconciledP90Tonnes).toBeGreaterThanOrEqual(RECONCILIATION_TEST_INPUT.localOptTonnes);
    expect(out.reconciledP10Tonnes).toBeGreaterThanOrEqual(0);
  });

  it('shifts P50 smoothly when Stage 8 weight favors local or transfer', () => {
    const equal = reconcileForecasts({ ...RECONCILIATION_TEST_INPUT, localWeight: 0.5 });
    const moreLocal = reconcileForecasts({ ...RECONCILIATION_TEST_INPUT, localWeight: 0.8 });
    const moreTransfer = reconcileForecasts({ ...RECONCILIATION_TEST_INPUT, localWeight: 0.2 });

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

describe('reconciled cashflow engine & workbook export parity', () => {
  it('matches truth.reconciliation.cashflow_impact.reconciled_envelope with yieldBaseScale', () => {
    const truth = loadTruth();
    const localBase = truth.reconciliation.local_method.tonnes_base;
    const env = truth.reconciliation.cashflow_impact.reconciled_envelope;

    const runBand = (targetTonnes: number) =>
      computeFarmCashflow({
        blocks: INITIAL_BLOCKS,
        overrides: {},
        params: FINANCIAL_PRESETS.benchmark.params,
        density: 'Double Row',
        yieldScenario: 'Base',
        soilAdjusted: true,
        paymentTerms: 'Spot Cash (0-Day)',
        pricingMode: 'Graded Commercial',
        simulateAllIdle: false,
        stress: DEFAULT_STRESS_CONTROLS,
        yieldBaseScale: targetTonnes / localBase,
      });

    const p10 = runBand(truth.reconciliation.reconciled.p10_tonnes);
    const p50 = runBand(truth.reconciliation.reconciled.p50_tonnes);
    const p90 = runBand(truth.reconciliation.reconciled.p90_tonnes);

    expect(p10.totals.netCashflowUsd).toBeLessThan(p50.totals.netCashflowUsd);
    expect(p50.totals.netCashflowUsd).toBeLessThan(p90.totals.netCashflowUsd);

    expect(Math.abs(p10.totals.grossHarvestTonnes - env.P10.harvest_tonnes)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(p50.totals.grossHarvestTonnes - env.P50.harvest_tonnes)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(p90.totals.grossHarvestTonnes - env.P90.harvest_tonnes)).toBeLessThanOrEqual(0.5);

    expect(Math.abs(p10.totals.netCashflowUsd - env.P10.net_cashflow_usd)).toBeLessThanOrEqual(2500);
    expect(Math.abs(p50.totals.netCashflowUsd - env.P50.net_cashflow_usd)).toBeLessThanOrEqual(2500);
    expect(Math.abs(p90.totals.netCashflowUsd - env.P90.net_cashflow_usd)).toBeLessThanOrEqual(2500);
  });

  it('builds a 9-sheet Master Excel workbook anchored to reconciled P50 and truth data_hash', () => {
    const truth = loadTruth();
    const p50Scale = truth.reconciliation.reconciled.p50_tonnes / truth.reconciliation.local_method.tonnes_base;

    const blocks = computeEnrichedBlocks(
      INITIAL_BLOCKS,
      {},
      'Double Row',
      'Base',
      false,
      DEFAULT_STRESS_CONTROLS,
      p50Scale
    );
    const cashflow = computeFarmCashflow({
      blocks: INITIAL_BLOCKS,
      overrides: {},
      params: FINANCIAL_PRESETS.benchmark.params,
      density: 'Double Row',
      yieldScenario: 'Base',
      soilAdjusted: true,
      paymentTerms: 'Spot Cash (0-Day)',
      pricingMode: 'Graded Commercial',
      simulateAllIdle: false,
      stress: DEFAULT_STRESS_CONTROLS,
      yieldBaseScale: p50Scale,
    });
    const zones = computeZoneMetrics(blocks, cashflow.totals.blendedGrossPriceKg, p50Scale);

    const wb = buildMasterExcelWorkbook({
      truth,
      cashflow,
      blocks,
      zones,
      models: PRODUCTION_MODELS,
      cashLedger: [],
      weather: TEST_WEATHER,
      stress: DEFAULT_STRESS_CONTROLS,
    });

    expect(wb.worksheets).toHaveLength(truth.workbook.base_sheets_count);

    const sheet1 = wb.getWorksheet('Executive_Summary');
    expect(sheet1).toBeDefined();
    const textDump: string[] = [];
    sheet1?.eachRow((row) => {
      row.eachCell((cell) => {
        textDump.push(String(cell.value ?? ''));
      });
    });
    const joined = textDump.join(' ');
    expect(joined).toContain(truth.data_hash);
    expect(joined).toContain(String(truth.reconciliation.reconciled.p50_tonnes));
  });
});
