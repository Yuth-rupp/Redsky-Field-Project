import { describe, expect, it } from 'vitest';
import { INITIAL_BLOCKS } from '../data/blocksRaw';
import { FINANCIAL_PRESETS, PRODUCTION_MODELS } from '../data/farmData';
import type { WeatherFeedState } from '../data/farmTypes';
import { INITIAL_TRUTH } from '../lib/truthLoader';
import { BUNDLED_MODEL_CARD } from '../lib/forestLoader';
import {
  computeEnrichedBlocks,
  computeFarmCashflow,
  computeZoneMetrics,
  DEFAULT_STRESS_CONTROLS,
  formatUsd,
} from './calculations';
import { buildExecutiveBoardMarkdown } from './briefExport';
import { buildMasterExcelWorkbook } from './xlsxExport';

function buildFixturePayload() {
  const weather: WeatherFeedState = {
    locationName: 'Damnak Troyoeung',
    source: 'seasonal-fallback',
    loading: false,
    latitude: 12.185,
    longitude: 104.342,
    lastFetched: '2026-12-20T00:00:00Z',
    current: {
      tempC: 31,
      humidityPct: 72,
      precipMm: 2,
      windKmh: 9,
      et0Mm: 4.1,
      harvestRiskScore: 34,
      harvestRiskLevel: 'Moderate',
      fungalAlert: 'Standard scouting advised',
      harvestWindowStatus: 'Dry afternoon window',
    },
    daily: Array.from({ length: 7 }, (_, i) => ({
      date: `2026-12-${20 + i}`,
      dayLabel: `D${i + 1}`,
      tempMaxC: 32,
      tempMinC: 24,
      precipMm: 1,
      humidityPct: 70,
      et0Mm: 4.1,
      windKmh: 8,
      riskScore: 30,
      riskLevel: 'Low',
      riskReason: 'Dry window',
    })),
  };

  const yieldBaseScale =
    INITIAL_TRUTH.reconciliation.reconciled.p50_tonnes /
    INITIAL_TRUTH.reconciliation.local_method.tonnes_base;

  const blocks = computeEnrichedBlocks(
    INITIAL_BLOCKS,
    {},
    'Double Row',
    'Base',
    false,
    DEFAULT_STRESS_CONTROLS,
    yieldBaseScale
  );
  const zones = computeZoneMetrics(blocks, 0.81, yieldBaseScale);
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
    yieldBaseScale,
  });

  return {
    truth: INITIAL_TRUTH,
    cashflow,
    blocks,
    zones,
    models: PRODUCTION_MODELS,
    cashLedger: [],
    weather,
    stress: DEFAULT_STRESS_CONTROLS,
    frozenForecasts: [],
    stage8WeighIns: {},
  };
}

describe('Executive Brief & Master Workbook export parity', () => {
  it('matches reconciled P50, cashflow totals, Model Card LOZO metrics, and Assumption Register', () => {
    const payload = buildFixturePayload();
    const md = buildExecutiveBoardMarkdown(payload);
    const p50 = INITIAL_TRUTH.reconciliation.reconciled.p50_tonnes;
    expect(md).toContain(`${p50} t`);
    expect(md).toContain(INITIAL_TRUTH.data_hash);
    expect(md).toContain(formatUsd(payload.cashflow.totals.netCashflowUsd));
    expect(md).toContain(String(BUNDLED_MODEL_CARD.primary_metrics.r2_lozo));
    expect(md).toContain('## 6. Assumption Register');
    expect(md).toContain('needs source');

    const wb = buildMasterExcelWorkbook(payload);
    expect(wb.worksheets.length).toBe(9);
    const execSheet = wb.getWorksheet('Executive_Summary');
    expect(execSheet).toBeDefined();
    const values: unknown[] = [];
    execSheet!.eachRow((row) => values.push(row.getCell(2).value));
    expect(values).toContain(payload.cashflow.totals.netCashflowUsd);
    expect(values).toContain(payload.cashflow.totals.cashInflowUsd);
    expect(values.some((v) => String(v).includes(`${p50} t`))).toBe(true);
  });
});
