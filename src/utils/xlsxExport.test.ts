import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { INITIAL_BLOCKS } from '../data/blocksRaw';
import { FINANCIAL_PRESETS, PRODUCTION_MODELS } from '../data/farmData';
import type { WeatherFeedState } from '../data/farmTypes';
import { INITIAL_TRUTH } from '../lib/truthLoader';
import {
  computeEnrichedBlocks,
  computeFarmCashflow,
  computeZoneMetrics,
  DEFAULT_STRESS_CONTROLS,
} from './calculations';
import {
  buildMasterExcelWorkbook,
  parseAndValidateFieldFile,
  validateFieldDataRows,
} from './xlsxExport';

describe('xlsxExport workbook & validator', () => {
  it('appends optional 10th Cash_Ledger sheet and Stage 8 verification rows when provided', () => {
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
      daily: [],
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
    const cashLedger = [
      {
        id: 'led-1',
        date: '2026-12-01',
        type: 'OUTFLOW' as const,
        category: 'Fuel',
        description: 'Pump diesel',
        amountUsd: 420,
        source: 'local' as const,
        createdAt: '2026-12-01T00:00:00Z',
      },
    ];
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
      cashLedger,
      yieldBaseScale,
    });

    const wb = buildMasterExcelWorkbook({
      truth: INITIAL_TRUTH,
      cashflow,
      blocks,
      zones,
      models: PRODUCTION_MODELS,
      cashLedger,
      weather,
      stress: DEFAULT_STRESS_CONTROLS,
      frozenForecasts: [
        {
          blockId: 'A01',
          zone: 9,
          category: 'A',
          areaHa: 0.885,
          plantingDate: '2026-07-05',
          p10Kg: 6000,
          p50Kg: 9000,
          p90Kg: 13000,
          p10THa: 6.78,
          p50THa: 10.17,
          p90THa: 14.69,
          highRisk: false,
          riskDriver: 'Optimal',
        },
        {
          blockId: 'B11',
          zone: 8,
          category: 'B',
          areaHa: 0.885,
          plantingDate: '2026-08-01',
          p10Kg: 2000,
          p50Kg: 4000,
          p90Kg: 6000,
          p10THa: 2.26,
          p50THa: 4.52,
          p90THa: 6.78,
          highRisk: true,
          riskDriver: 'Clay drainage',
        },
      ],
      stage8WeighIns: {
        A01: {
          blockId: 'A01',
          actualHarvestKg: 9500,
          harvestDate: '2026-12-10',
        },
      },
    });

    expect(wb.worksheets.length).toBe(10);
    expect(wb.getWorksheet('Cash_Ledger')).toBeDefined();
    const s8 = wb.getWorksheet('Stage8_Harvest_Verification');
    expect(s8?.rowCount).toBe(3);
  });

  it('flags critical & warning anomalies accurately in validateFieldDataRows', () => {
    const res = validateFieldDataRows(
      [
        {
          date: '2026-12-10',
          block_id: 'A01',
          zone: 9,
          dat: 60,
          canopy_height_cm: 55,
          stem_diameter_mm: 12,
          survival_pct: 92,
          pest_pct: 10,
          soil_moisture_pct: 64,
          mkt_fruits: 22,
          actual_harvest_kg: 1250,
          grade_a_pct: 88,
        },
        {
          date: '2026-12-10',
          block_id: 'BADID',
          zone: 99,
          dat: 250,
          canopy_height_cm: 200,
          stem_diameter_mm: 50,
          survival_pct: 120,
          pest_pct: 140,
          mkt_fruits: 80,
          actual_harvest_kg: -5,
        },
        {
          date: '2026-12-10',
          block_id: 'B11',
          survival_pct: 65,
          pest_pct: 70,
        },
        {
          block_id: '',
        },
      ],
      'batch.csv'
    );

    expect(res.totalRows).toBe(4);
    expect(res.validRows).toBe(2);
    expect(res.schemaMatchPct).toBeGreaterThanOrEqual(80);
    expect(res.anomalies.some((a) => a.field === 'block_id' && a.severity === 'Critical')).toBe(true);
    expect(res.anomalies.some((a) => a.field === 'survival_pct' && a.severity === 'Warning')).toBe(true);
    expect(res.anomalies.some((a) => a.field === 'pest_pct' && a.severity === 'Warning')).toBe(true);
    expect(res.anomalies.some((a) => a.field === 'dat' && a.severity === 'Critical')).toBe(true);
    expect(res.anomalies.some((a) => a.field === 'canopy_height_cm' && a.severity === 'Critical')).toBe(true);
    expect(res.anomalies.some((a) => a.field === 'stem_diameter_mm' && a.severity === 'Critical')).toBe(true);
    expect(res.anomalies.some((a) => a.field === 'actual_harvest_kg' && a.severity === 'Critical')).toBe(true);
    expect(res.anomalies.some((a) => a.field === 'mkt_fruits' && a.severity === 'Warning')).toBe(true);
  });

  it('handles empty rows and parses CSV and XLSX uploads via exceljs', async () => {
    expect(validateFieldDataRows([], 'empty.csv').schemaMatchPct).toBe(0);

    const csvText = '\uFEFFdate,block_id,zone,survival_pct,pest_pct\n"2026-12-01","A""01",9,90,15\n2026-12-02,A02,9,88,20';
    const csvFile = {
      name: 'sample.csv',
      type: 'text/csv',
      text: async () => csvText,
    } as unknown as File;
    const csvParsed = await parseAndValidateFieldFile(csvFile);
    expect(csvParsed.sheetName).toBe('CSV');
    expect(csvParsed.totalRows).toBe(2);
    expect(csvParsed.validRows).toBe(1); // A"01 flagged as invalid block ID

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Scouting');
    ws.addRow(['date', 'block_id', 'zone', 'survival_pct', 'pest_pct']);
    ws.addRow([new Date('2026-12-05T00:00:00Z'), 'A01', 9, 91, 12]);
    ws.addRow([
      { richText: [{ text: '2026-12-06' }] },
      { formula: '"A02"', result: 'A02' },
      9,
      89,
      14,
    ]);
    ws.addRow(['', '', '', '', '']); // skipped blank row
    const buf = await wb.xlsx.writeBuffer();
    const xlsxFile = {
      name: 'scouting.xlsx',
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      arrayBuffer: async () => buf,
    } as unknown as File;
    const xlsxParsed = await parseAndValidateFieldFile(xlsxFile);
    expect(xlsxParsed.sheetName).toBe('Scouting');
    expect(xlsxParsed.totalRows).toBe(2);
    expect(xlsxParsed.validRows).toBe(2);
  });
});
