import ExcelJS from 'exceljs';
import { INITIAL_TRUTH } from '../lib/truthLoader';
import type {
  CashflowResult,
  CashLedgerEntry,
  EnrichedBlock,
  ProductionModelArtifact,
  StressControls,
  WeatherFeedState,
  ZoneMetrics,
} from '../data/farmTypes';
import { SOIL_LAB_EVIDENCE } from '../data/farmData';
import {
  computeStage8Metrics,
  EIGHT_MODEL_BENCHMARKS,
  FARM_P10_P90_HEADLINES,
  REALITY_CHECK_CAVEATS,
  ZONE_P10_P90_FORECASTS,
  type FrozenBlockForecast,
  type Stage8WeighIn,
} from '../data/scientificData';
import { formatUsd } from './calculations';

export interface MasterWorkbookPayload {
  cashflow: CashflowResult;
  blocks: EnrichedBlock[];
  zones: ZoneMetrics[];
  models: ProductionModelArtifact[];
  cashLedger: CashLedgerEntry[];
  weather: WeatherFeedState;
  stress: StressControls;
  frozenForecasts?: FrozenBlockForecast[];
  stage8WeighIns?: Record<string, Stage8WeighIn>;
}

function appendJsonSheet(
  wb: ExcelJS.Workbook,
  name: string,
  rows: Record<string, unknown>[],
  widths?: number[]
) {
  const safeName = name.slice(0, 31);
  const ws = wb.addWorksheet(safeName);
  if (rows.length === 0) return ws;

  const keys = Object.keys(rows[0]);
  ws.columns = keys.map((key, idx) => ({
    header: key,
    key,
    width: widths?.[idx] ?? Math.max(14, Math.min(44, key.length + 6)),
  }));

  const headerRow = ws.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF17242B' },
  };
  headerRow.alignment = { vertical: 'middle' };

  for (const row of rows) {
    ws.addRow(row);
  }
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  return ws;
}

/**
 * Generates and downloads a multi-sheet .xlsx Master Workbook via exceljs (replacing legacy xlsx@0.18.5),
 * including P10/P50/P90 zone forecasts, 8-model benchmarks, Stage 8 harvest verification, and active monthly cashflow.
 */
export async function exportMasterExcelWorkbook(payload: MasterWorkbookPayload): Promise<void> {
  const {
    cashflow,
    blocks,
    zones,
    models,
    cashLedger,
    weather,
    stress,
    frozenForecasts = [],
    stage8WeighIns = {},
  } = payload;

  const wb = new ExcelJS.Workbook();
  wb.creator = 'RedSky 86 Platform';
  wb.created = new Date();
  const stage8Stats = computeStage8Metrics(frozenForecasts, stage8WeighIns);

  // Sheet 1: Executive_Summary
  appendJsonSheet(
    wb,
    'Executive_Summary',
    [
      {
        Metric: 'Farm Site',
        Value: 'Damnak Troyoeung (DNTY), Pursat · Red Sky 86 F1',
        Notes: `${INITIAL_TRUTH.farm.planted_area_ha.toFixed(2)} ha Planted (${INITIAL_TRUTH.farm.planted_blocks}/${INITIAL_TRUTH.farm.mapped_blocks} Mapped Blocks)`,
      },
      { Metric: 'Export Timestamp', Value: new Date().toISOString(), Notes: 'Live session snapshot' },
      {
        Metric: 'Estate P50 Forecast (P10–P90 Band)',
        Value: `${FARM_P10_P90_HEADLINES.p50HarvestTonnes} t (${FARM_P10_P90_HEADLINES.p10HarvestTonnes}–${FARM_P10_P90_HEADLINES.p90HarvestTonnes} t)`,
        Notes: `${FARM_P10_P90_HEADLINES.farmMeanTHa} t/ha estate mean · 3-Model Chain`,
      },
      {
        Metric: 'Next 7-Day Marketable Harvest',
        Value: `${FARM_P10_P90_HEADLINES.next7DayMarketableTonnes} t`,
        Notes: 'Model 1 Pod Weight Chain (R²=0.97)',
      },
      {
        Metric: 'Stage 8 Packhouse Verification',
        Value: `${stage8Stats.weighedCount} / ${stage8Stats.totalPlanted} blocks weighed`,
        Notes:
          stage8Stats.maeKgHa !== null
            ? `MAE ${stage8Stats.maeKgHa} kg/ha · Within ±15%: ${stage8Stats.within15PctRate}% · P10–P90 Coverage: ${stage8Stats.bandCoveragePct}%`
            : 'Pre-harvest frozen baseline pending scale weights',
      },
      {
        Metric: 'Active Blocks / Area',
        Value: `${cashflow.totals.activeBlocks} blocks (${cashflow.totals.activeHa} ha)`,
        Notes: `${cashflow.totals.remainingIdleBlocks} idle reserve blocks`,
      },
      {
        Metric: 'Salable Harvest (Gr-A + Gr-B)',
        Value: `${cashflow.totals.salableHarvestTonnes} t`,
        Notes: `Grade A: ${cashflow.totals.gradeATonnes} t · Cull: ${cashflow.totals.cullTonnes} t`,
      },
      {
        Metric: 'Cash Inflow (USD)',
        Value: cashflow.totals.cashInflowUsd,
        Notes: `Blended gross price $${cashflow.totals.blendedGrossPriceKg}/kg`,
      },
      {
        Metric: 'Total OPEX Outflow (USD)',
        Value: cashflow.totals.totalOutflowUsd,
        Notes: `$${cashflow.totals.costPerHaUsd}/ha`,
      },
      {
        Metric: 'Projected Net Cashflow (USD)',
        Value: cashflow.totals.netCashflowUsd,
        Notes: `${cashflow.totals.netMarginPct}% net margin · ${cashflow.totals.roiOnCostPct}% ROI`,
      },
      {
        Metric: 'Working Capital Trough (USD)',
        Value: cashflow.totals.peakWorkingCapitalDeficitUsd,
        Notes: `Trough month: ${cashflow.totals.workingCapitalTroughMonth} · Payback: ${cashflow.totals.paybackMonth}`,
      },
      {
        Metric: 'Soil-Lab Fertilizer Savings (USD)',
        Value: cashflow.totals.soilSavingsUsd,
        Notes: `${cashflow.totals.soilAvoidedTonnes} t Lime & Super-P avoided`,
      },
      {
        Metric: 'Active Stress Shock',
        Value: `Yield ${stress.yieldShockPct >= 0 ? '+' : ''}${stress.yieldShockPct}% / Pest +${stress.pestLossPct}%`,
        Notes: `Labor ${stress.laborCostMultPct}% · Input ${stress.inputInflationPct >= 0 ? '+' : ''}${stress.inputInflationPct}%`,
      },
      {
        Metric: 'Live Weather Risk',
        Value: `${weather.current.harvestRiskLevel} (${weather.current.harvestRiskScore}/100)`,
        Notes: `${weather.current.tempC}°C · ${weather.current.humidityPct}% RH · ${weather.current.fungalAlert}`,
      },
    ],
    [36, 42, 54]
  );

  // Sheet 2: Zone_P10_P50_P90_Forecasts
  appendJsonSheet(
    wb,
    'Zone_P10_P50_P90_Forecasts',
    ZONE_P10_P90_FORECASTS.map((z) => ({
      Zone_Code: z.zoneCode,
      Category: `Cat ${z.category}`,
      Planted_Blocks: z.plantedBlocks,
      Area_Ha: z.areaHa,
      P10_t_Ha: z.p10THa,
      P50_t_Ha: z.p50THa,
      P90_t_Ha: z.p90THa,
      P10_Tonnes: z.p10Tonnes,
      P50_Tonnes: z.p50Tonnes,
      P90_Tonnes: z.p90Tonnes,
      High_Risk_Blocks: z.highRiskBlocks,
      Primary_Hazard: z.primaryHazard,
    }))
  );

  // Sheet 3: Model_Benchmarks_8_Models
  appendJsonSheet(
    wb,
    'Model_Benchmarks_8_Models',
    EIGHT_MODEL_BENCHMARKS.map((m) => ({
      Model_Candidate: m.name,
      Family: m.family,
      MAE_kg_Ha: m.maeKgHa,
      RMSE_kg_Ha: m.rmseKgHa,
      Test_R2: m.testR2,
      CV_R2: m.cvR2,
      Within_15_Pct: m.within15Pct,
      CV_Acc_Pct: m.cvAccPct,
      Selected: m.selected ? 'YES (External Ref)' : 'No',
    }))
  );

  // Sheet 4: Stage8_Harvest_Verification
  const stage8Rows = frozenForecasts.map((f) => {
    const w = stage8WeighIns[f.blockId];
    const hasActual = Boolean(w && w.actualHarvestKg > 0);
    const actualKg = hasActual ? w.actualHarvestKg : null;
    const errorPct =
      actualKg !== null ? Number((((actualKg - f.p50Kg) / Math.max(1, actualKg)) * 100).toFixed(1)) : null;
    const inBand =
      actualKg !== null ? (actualKg >= f.p10Kg && actualKg <= f.p90Kg ? 'Inside P10-P90' : 'Outside Band') : 'Pending';
    return {
      Block_ID: f.blockId,
      Zone: `Z${String(f.zone).padStart(2, '0')}`,
      Category: `Cat ${f.category}`,
      Area_Ha: f.areaHa,
      Planting_Date: f.plantingDate,
      Frozen_P10_Kg: f.p10Kg,
      Frozen_P50_Kg: f.p50Kg,
      Frozen_P90_Kg: f.p90Kg,
      Actual_Harvest_Kg: actualKg ?? '',
      Harvest_Date: w?.harvestDate ?? '',
      Rel_Error_Pct: errorPct ?? '',
      Band_Status: inBand,
      Risk_Driver: f.riskDriver,
    };
  });
  appendJsonSheet(
    wb,
    'Stage8_Harvest_Verification',
    stage8Rows.length > 0
      ? stage8Rows
      : [{ Block_ID: 'N/A', Status: 'No frozen block forecasts loaded' }]
  );

  // Sheet 5: Monthly_Cashflow
  appendJsonSheet(
    wb,
    'Monthly_Cashflow',
    cashflow.monthlyRows.map((m) => ({
      Month: m.month,
      Blocks_Planted: m.blocksPlanted,
      CatA_Tonnes: m.catATonnes,
      CatB_Tonnes: m.catBTonnes,
      Idle_Tonnes: m.idleTonnes,
      Gross_Harvest_Tonnes: m.grossHarvestTonnes,
      Salable_Tonnes: m.salableHarvestTonnes,
      Accrued_Revenue_USD: m.accruedRevenueUsd,
      Cash_Inflow_USD: m.cashInflowUsd,
      Total_OPEX_USD: m.totalOutflowUsd,
      Net_Cashflow_USD: m.netCashflowUsd,
      Cumulative_Treasury_USD: m.cumulativeCashUsd,
      Accounts_Receivable_USD: m.accountsReceivableUsd,
      Soil_Savings_USD: m.soilSavingsUsd,
    }))
  );

  // Sheet 6: Block_Predictions
  appendJsonSheet(
    wb,
    'Block_Predictions',
    blocks.map((b) => ({
      Block_ID: b.id,
      Zone: b.zone,
      Category: `Cat ${b.category}`,
      Status: b.effectiveStatus,
      Planting_Date: b.plantingDate || 'Unplanted',
      DAT: b.estimatedDat,
      Growth_Stage: b.growthStage,
      Area_Ha: b.areaHa,
      Survival_Pct: b.effectiveSurvivalPct,
      Mkt_Fruits_Per_Plant: b.effectiveMktFruits,
      Predicted_Harvest_Kg: b.effectiveHarvestKg,
      Yield_Kg_Ha: b.yieldKgPerHa,
      Target_Gap_Pct: b.yieldGapPct,
      Pest_Risk_Score: b.pestRiskScore,
      Pest_Risk_Level: b.pestRiskLevel,
      Forecast_Tier: b.forecastTier,
      Override_Active: b.hasOverride ? 'Yes' : 'No',
    }))
  );

  // Sheet 7: Zone_Summary
  appendJsonSheet(
    wb,
    'Zone_Summary',
    zones.map((z) => ({
      Zone: `Zone ${z.zone}`,
      Category: `Cat ${z.category}`,
      Planted_Blocks: z.plantedBlocks,
      Idle_Blocks: z.idleBlocks,
      Active_Ha: z.activeAreaHa,
      Avg_Survival_Pct: z.avgSurvivalPct,
      Avg_Mkt_Fruits: z.avgMktFruits,
      Active_Harvest_Tonnes: z.activeHarvestTonnes,
      Target_Tonnes: z.targetHarvestTonnes,
      Yield_t_Ha: z.yieldPerHaTonnes,
      Gross_Revenue_USD: z.grossRevenueUsd,
      Status: z.statusLabel,
    }))
  );

  // Sheet 8: Internal_QAQC_CatAB_Models
  appendJsonSheet(
    wb,
    'Internal_QAQC_CatAB_Models',
    models.map((m) => ({
      Model_ID: m.id,
      Role: 'Internal QA/QC Feature-Stage Artifact (Category A/B)',
      Artifact: m.artifactName,
      Category: `Cat ${m.category}`,
      Algorithm_Family: m.family,
      Horizon: m.horizon,
      Target: m.target,
      QAQC_CV_R2: m.cvR2,
      QAQC_CV_RMSE: m.cvRmse,
      QAQC_CV_MAE: m.cvMae,
      Unit: m.unit,
      Train_Samples: m.trainSamples,
      CV_Folds: m.cvFolds,
      Status: m.status,
    }))
  );

  // Sheet 9: Soil_Lab_DSSA
  appendJsonSheet(
    wb,
    'Soil_Lab_DSSA',
    SOIL_LAB_EVIDENCE.map((s) => ({
      Parameter: s.param,
      Field_A1: s.a1,
      Field_A2: s.a2,
      Target: s.target,
      Recommended_Action: s.action,
      Impact: s.saving,
    }))
  );

  if (cashLedger.length > 0) {
    appendJsonSheet(
      wb,
      'Cash_Ledger',
      cashLedger.map((e) => ({
        Date: e.date,
        Type: e.type,
        Category: e.category,
        Description: e.description,
        Amount_USD: e.amountUsd,
        Source: e.source,
      }))
    );
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `RedSky86_Master_Workbook_${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Generates and downloads an Executive Board Report in Markdown (.md).
 */
export function buildExecutiveBoardMarkdown(payload: MasterWorkbookPayload): string {
  const {
    cashflow,
    zones,
    blocks,
    weather,
    stress,
    frozenForecasts = [],
    stage8WeighIns = {},
  } = payload;
  const stage8Stats = computeStage8Metrics(frozenForecasts, stage8WeighIns);
  const worstZones = [...zones]
    .sort((a, b) => a.yieldPerHaTonnes - b.yieldPerHaTonnes)
    .slice(0, 3);
  const topZones = [...zones]
    .sort((a, b) => b.activeHarvestTonnes - a.activeHarvestTonnes)
    .slice(0, 3);
  const highPestBlocks = blocks.filter((b) => b.pestRiskLevel === 'High').slice(0, 6);

  return [
    `# Red Sky 86 F1 — Executive Board Intelligence Brief`,
    ``,
    `**Estate:** Damnak Troyoeung (DNTY), Pursat, Cambodia · ${INITIAL_TRUTH.farm.planted_area_ha.toFixed(2)} ha Planted (${INITIAL_TRUTH.farm.planted_blocks}/${INITIAL_TRUTH.farm.mapped_blocks} Mapped Blocks)  `,
    `**Generated:** ${new Date().toLocaleString()}  `,
    `**Active Stress Scenario:** Yield Shock ${stress.yieldShockPct >= 0 ? '+' : ''}${stress.yieldShockPct}% · Pest Loss +${stress.pestLossPct}% · Labor ${stress.laborCostMultPct}% · Input Inflation ${stress.inputInflationPct >= 0 ? '+' : ''}${stress.inputInflationPct}%`,
    ``,
    `---`,
    ``,
    `## 1. P10 / P50 / P90 Estate Forecast & Treasury Summary`,
    ``,
    `| Metric | Live Projection | Benchmark / Context |`,
    `| :--- | ---: | :--- |`,
    `| Estate P50 Harvest (3-Model Chain) | ${FARM_P10_P90_HEADLINES.p50HarvestTonnes} t | P10–P90 Band: ${FARM_P10_P90_HEADLINES.p10HarvestTonnes}–${FARM_P10_P90_HEADLINES.p90HarvestTonnes} t (${FARM_P10_P90_HEADLINES.farmMeanTHa} t/ha mean) |`,
    `| Next 7-Day Marketable Harvest | ${FARM_P10_P90_HEADLINES.next7DayMarketableTonnes} t | Model 1 Pod Weight Chain (R² = 0.97) |`,
    `| Stage 8 Packhouse Verification | ${stage8Stats.weighedCount} / ${stage8Stats.totalPlanted} blocks | ${stage8Stats.maeKgHa !== null ? `MAE ${stage8Stats.maeKgHa} kg/ha · P10–P90 Coverage ${stage8Stats.bandCoveragePct}%` : 'Pending first scale weigh-ins (0/98)'} |`,
    `| Salable Packout (Gr-A & Gr-B) | ${cashflow.totals.salableHarvestTonnes.toLocaleString()} t | Grade A: ${cashflow.totals.gradeATonnes.toLocaleString()} t |`,
    `| Total Cash Inflow | ${formatUsd(cashflow.totals.cashInflowUsd)} | Blended gross price $${cashflow.totals.blendedGrossPriceKg}/kg |`,
    `| Total Operating Outflow | ${formatUsd(cashflow.totals.totalOutflowUsd)} | Break-even price $${cashflow.totals.breakEvenPriceKg}/kg |`,
    `| **Net Operating Cashflow** | **${formatUsd(cashflow.totals.netCashflowUsd)}** | **${cashflow.totals.netMarginPct}% Net Margin · ${cashflow.totals.roiOnCostPct}% ROI** |`,
    `| Working Capital Trough | ${formatUsd(cashflow.totals.peakWorkingCapitalDeficitUsd)} | Trough: ${cashflow.totals.workingCapitalTroughMonth} · Payback: ${cashflow.totals.paybackMonth} |`,
    `| Soil-Lab Fertilizer Savings | ${formatUsd(cashflow.totals.soilSavingsUsd)} | ${cashflow.totals.soilAvoidedTonnes} t Lime & Super-P avoided (MAFF/GDA) |`,
    ``,
    `## 2. Live Weather & Harvest Risk Advisory (${weather.source === 'open-meteo' ? 'Open-Meteo Live' : 'Seasonal Fallback'})`,
    ``,
    `- **Current Conditions:** ${weather.current.tempC}°C · ${weather.current.humidityPct}% Relative Humidity · ${weather.current.precipMm} mm precip · ET₀ ${weather.current.et0Mm} mm/day`,
    `- **Harvest & Fungal Risk Index:** **${weather.current.harvestRiskLevel}** (${weather.current.harvestRiskScore}/100)`,
    `- **Agronomic Advisory:** ${weather.current.fungalAlert}`,
    `- **Harvest Window:** ${weather.current.harvestWindowStatus}`,
    ``,
    `## 3. Top Performing & Watchlist Zones`,
    ``,
    `### Top Producers`,
    ...topZones.map(
      (z) =>
        `- **Zone ${z.zone} (Cat ${z.category}):** ${z.activeHarvestTonnes} t (${z.yieldPerHaTonnes} t/ha) · Survival ${z.avgSurvivalPct}% · Gross Revenue ${formatUsd(z.grossRevenueUsd)}`
    ),
    ``,
    `### Priority Intervention Zones`,
    ...worstZones.map(
      (z) =>
        `- **Zone ${z.zone} (Cat ${z.category} — ${z.statusLabel}):** ${z.activeHarvestTonnes} t (${z.yieldPerHaTonnes} t/ha) · Survival ${z.avgSurvivalPct}% · ${z.plainSummary}`
    ),
    ``,
    `## 4. High Pest-Risk & Flagged Blocks (${highPestBlocks.length} top alerts)`,
    ``,
    ...(highPestBlocks.length > 0
      ? highPestBlocks.map(
          (b) =>
            `- **${b.id} (Zone ${b.zone}, ${b.growthStage}):** Pest Risk ${b.pestRiskScore}/100 · Survival ${b.effectiveSurvivalPct}% · Projected ${(b.effectiveHarvestKg / 1000).toFixed(1)} t`
        )
      : ['- No blocks currently exceed the high pest risk threshold.']),
    ``,
    `## 5. 3-Model Chained ML Architecture & Scientific Reality Check`,
    ``,
    `- **Model 1 (Pod Weight):** WorldVeg N=899, **R² = 0.97**`,
    `- **Model 2 (Early 60-DAT Fruits/Plant):** DNTY + NASA POWER N=66, **R² = 0.69** (Holdout MSE 0.510 vs Train 0.046)`,
    `- **Model 3 (External Benchmark — not reproduced here):** Tuned Extra Trees, **Test R² = ${INITIAL_TRUTH.external_benchmarks.model3_tuned_extra_trees.test_r2}**, **CV R² = ${INITIAL_TRUTH.external_benchmarks.model3_tuned_extra_trees.cv_r2}**, **MAE = ${INITIAL_TRUTH.external_benchmarks.model3_tuned_extra_trees.mae_kg_ha.toLocaleString('en-US')} kg/ha**, **${INITIAL_TRUTH.external_benchmarks.model3_tuned_extra_trees.within_1_5_t_ha_pct}% within ±1.5 t/ha**`,
    `- **Soil Intelligence:** SoilGrids flags regional acidity (pH 5.7–5.8) & 31–36% clay drainage risk; DSSA RUPP Lab (Fields A1/A2: pH 7.11–7.16, Bray-II P 155–173 ppm) eliminates excess basal Lime & Super-P where verified.`,
    ``,
    `### Scientific Reality Check Caveats`,
    ...REALITY_CHECK_CAVEATS.map((c) => `- **${c.title} (${c.severity}):** ${c.mitigation}`),
    ``,
  ].join('\n');
}

export function downloadMarkdownFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface ParsedPreviewRow {
  date?: string;
  blockId: string;
  zone: number;
  dat?: number;
  canopyHeightCm?: number;
  stemDiameterMm?: number;
  survivalPct?: number;
  pestPct?: number;
  soilMoisturePct?: number;
  mktFruits?: number;
  actualHarvestKg?: number;
  gradeASharePct?: number;
  valid: boolean;
}

export interface ParsedUploadResult {
  fileName: string;
  sheetName: string;
  totalRows: number;
  validRows: number;
  anomalies: { rowNum: number; blockId: string; field: string; issue: string; severity: 'Critical' | 'Warning' }[];
  previewRows: ParsedPreviewRow[];
  schemaMatchPct: number;
}

function parseOptionalNumber(val: unknown): number | undefined {
  if (val === undefined || val === null) return undefined;
  const s = String(val).trim();
  if (!s) return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
}

/**
 * Validates raw row objects (from CSV/XLSX or simulated daily batch) against Red Sky 86 QA/QC rules.
 */
export function validateFieldDataRows(
  rawRows: Record<string, unknown>[],
  fileName: string,
  sheetName = 'DailyBatch'
): ParsedUploadResult {
  const anomalies: ParsedUploadResult['anomalies'] = [];
  const previewRows: ParsedPreviewRow[] = [];

  const dailyHeaders = [
    'date',
    'block_id',
    'dat',
    'canopy_height',
    'stem_diameter',
    'survival',
    'pest',
    'harvest',
  ];
  const firstRowKeys = rawRows.length > 0 ? Object.keys(rawRows[0]).map((k) => k.toLowerCase()) : [];
  const matchedHeaders = dailyHeaders.filter((h) =>
    firstRowKeys.some((k) => k.includes(h))
  ).length;
  const schemaMatchPct = Math.min(100, Math.round((matchedHeaders / Math.min(6, dailyHeaders.length)) * 100));

  const getField = (row: Record<string, unknown>, candidates: string[]): unknown => {
    for (const key of Object.keys(row)) {
      const lower = key.toLowerCase().trim();
      if (candidates.some((c) => lower === c || lower.includes(c))) {
        return row[key];
      }
    }
    return undefined;
  };

  const todayIso = new Date().toISOString().slice(0, 10);

  rawRows.slice(0, 200).forEach((row, idx) => {
    const rowNum = idx + 2;
    const rawDate = String(getField(row, ['date', 'scout_date', 'harvest_date']) ?? '').trim();
    const rawId = String(getField(row, ['block_id', 'block', 'id']) ?? '').trim().toUpperCase();
    const rawZone = parseOptionalNumber(getField(row, ['zone']));
    const rawDat = parseOptionalNumber(getField(row, ['dat', 'days_after']));
    const rawHeight = parseOptionalNumber(getField(row, ['canopy_height', 'height_cm', 'height']));
    const rawStem = parseOptionalNumber(getField(row, ['stem_diameter', 'stem_mm', 'stem']));
    const rawSurv = parseOptionalNumber(getField(row, ['survival_pct', 'survival', 'surv']));
    const rawPest = parseOptionalNumber(getField(row, ['pest_pct', 'pest_pressure', 'pest_score', 'pest']));
    const rawMoisture = parseOptionalNumber(getField(row, ['soil_moisture', 'moisture']));
    const rawFruits = parseOptionalNumber(getField(row, ['mkt_fruits', 'fruits', 'fruit_set']));
    const rawHarvest = parseOptionalNumber(getField(row, ['actual_harvest_kg', 'harvest_kg', 'actual_harvest', 'yield_kg']));
    const rawGradeA = parseOptionalNumber(getField(row, ['grade_a_pct', 'grade_a']));

    let isValid = true;
    if (!rawId || !/^[AB]\d{2}\*?$/.test(rawId)) {
      isValid = false;
      anomalies.push({
        rowNum,
        blockId: rawId || `Row ${rowNum}`,
        field: 'block_id',
        issue: rawId ? `Non-standard block ID "${rawId}" (expected A01–B57)` : 'Missing block_id (potential spacer row)',
        severity: 'Critical',
      });
    }

    if (rawSurv !== undefined && (rawSurv < 0 || rawSurv > 100)) {
      isValid = false;
      anomalies.push({
        rowNum,
        blockId: rawId || `Row ${rowNum}`,
        field: 'survival_pct',
        issue: `Survival ${rawSurv}% out of valid 0–100% range`,
        severity: 'Critical',
      });
    } else if (rawSurv !== undefined && rawSurv < 75) {
      anomalies.push({
        rowNum,
        blockId: rawId || `Row ${rowNum}`,
        field: 'survival_pct',
        issue: `Low survival (${rawSurv}%) flagged for nursery QA inspection`,
        severity: 'Warning',
      });
    }

    if (rawPest !== undefined && (rawPest < 0 || rawPest > 100)) {
      isValid = false;
      anomalies.push({
        rowNum,
        blockId: rawId || `Row ${rowNum}`,
        field: 'pest_pct',
        issue: `Pest pressure ${rawPest}% out of valid 0–100% range`,
        severity: 'Critical',
      });
    } else if (rawPest !== undefined && rawPest >= 60) {
      anomalies.push({
        rowNum,
        blockId: rawId || `Row ${rowNum}`,
        field: 'pest_pct',
        issue: `High weekly pest pressure (${rawPest}%) triggers immediate IPM scouting`,
        severity: 'Warning',
      });
    }

    if (rawDat !== undefined && (rawDat < 0 || rawDat > 180)) {
      isValid = false;
      anomalies.push({
        rowNum,
        blockId: rawId || `Row ${rowNum}`,
        field: 'dat',
        issue: `DAT ${rawDat} out of 0–180 agronomic lifecycle range`,
        severity: 'Critical',
      });
    }

    if (rawHeight !== undefined && (rawHeight < 5 || rawHeight > 160)) {
      isValid = false;
      anomalies.push({
        rowNum,
        blockId: rawId || `Row ${rowNum}`,
        field: 'canopy_height_cm',
        issue: `Canopy height ${rawHeight} cm outside plausible 5–160 cm range`,
        severity: 'Critical',
      });
    }

    if (rawStem !== undefined && (rawStem < 1 || rawStem > 35)) {
      isValid = false;
      anomalies.push({
        rowNum,
        blockId: rawId || `Row ${rowNum}`,
        field: 'stem_diameter_mm',
        issue: `Stem diameter ${rawStem} mm outside plausible 1–35 mm range`,
        severity: 'Critical',
      });
    }

    if (rawHarvest !== undefined && rawHarvest < 0) {
      isValid = false;
      anomalies.push({
        rowNum,
        blockId: rawId || `Row ${rowNum}`,
        field: 'actual_harvest_kg',
        issue: `Negative harvest weight (${rawHarvest} kg) rejected`,
        severity: 'Critical',
      });
    }

    if (rawFruits !== undefined && (rawFruits < 0 || rawFruits > 65)) {
      anomalies.push({
        rowNum,
        blockId: rawId || `Row ${rowNum}`,
        field: 'mkt_fruits',
        issue: `Physiological outlier (${rawFruits} fruits/plant > 65 cap)`,
        severity: 'Warning',
      });
    }

    previewRows.push({
      date: rawDate || todayIso,
      blockId: rawId || `ROW-${rowNum}`,
      zone: rawZone !== undefined && rawZone >= 1 && rawZone <= 10 ? Math.round(rawZone) : 1,
      dat: rawDat !== undefined ? Math.round(rawDat) : undefined,
      canopyHeightCm: rawHeight,
      stemDiameterMm: rawStem,
      survivalPct: rawSurv !== undefined ? Math.min(100, Math.max(0, rawSurv)) : undefined,
      pestPct: rawPest !== undefined ? Math.min(100, Math.max(0, rawPest)) : undefined,
      soilMoisturePct: rawMoisture !== undefined ? Math.min(100, Math.max(0, rawMoisture)) : undefined,
      mktFruits: rawFruits !== undefined ? Math.min(60, Math.max(0, rawFruits)) : undefined,
      actualHarvestKg: rawHarvest !== undefined && rawHarvest > 0 ? Math.round(rawHarvest) : undefined,
      gradeASharePct: rawGradeA !== undefined ? Math.min(100, Math.max(0, rawGradeA)) : undefined,
      valid: isValid,
    });
  });

  return {
    fileName,
    sheetName,
    totalRows: rawRows.length,
    validRows: previewRows.filter((r) => r.valid).length,
    anomalies,
    previewRows,
    schemaMatchPct: rawRows.length === 0 ? 0 : Math.max(40, schemaMatchPct),
  };
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCsvText(text: string): Record<string, unknown>[] {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = parseCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const vals = parseCsvLine(line);
    const obj: Record<string, unknown> = {};
    headers.forEach((h, i) => {
      if (h) obj[h] = vals[i] ?? '';
    });
    return obj;
  });
}

function normalizeCellValue(val: ExcelJS.CellValue): unknown {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object') {
    if ('result' in val && val.result !== undefined) return val.result;
    if ('text' in val && val.text !== undefined) return val.text;
    if (val instanceof Date) return val.toISOString().slice(0, 10);
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((part) => part.text).join('');
    }
  }
  return val;
}

/**
 * Parses an uploaded .csv or .xlsx file in-browser via pure CSV parsing / exceljs (no xlsx@0.18.5),
 * validates Red Sky 86 QA/QC schema, detects anomalies, and produces merge-ready block updates.
 */
export async function parseAndValidateFieldFile(file: File): Promise<ParsedUploadResult> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.csv') || file.type === 'text/csv') {
    const text = await file.text();
    const rawRows = parseCsvText(text);
    return validateFieldDataRows(rawRows, file.name, 'CSV');
  }

  const buffer = await file.arrayBuffer();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets[0];
  if (!ws) {
    return validateFieldDataRows([], file.name, 'Empty');
  }

  const headers: string[] = [];
  ws.getRow(1).eachCell({ includeEmpty: false }, (cell, colNumber) => {
    headers[colNumber - 1] = String(normalizeCellValue(cell.value)).trim();
  });

  const rawRows: Record<string, unknown>[] = [];
  ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const obj: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      if (!h) return;
      obj[h] = normalizeCellValue(row.getCell(idx + 1).value);
    });
    if (Object.values(obj).some((v) => String(v ?? '').trim() !== '')) {
      rawRows.push(obj);
    }
  });

  return validateFieldDataRows(rawRows, file.name, ws.name || 'Sheet1');
}
