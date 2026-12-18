import * as XLSX from 'xlsx';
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

/**
 * Generates and downloads a multi-sheet .xlsx Master Workbook including P10/P50/P90 zone forecasts,
 * 8-model benchmarks, Stage 8 harvest verification, and active monthly cashflow.
 */
export function exportMasterExcelWorkbook(payload: MasterWorkbookPayload) {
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
  const wb = XLSX.utils.book_new();
  const stage8Stats = computeStage8Metrics(frozenForecasts, stage8WeighIns);

  // Sheet 1: Executive_Summary
  const execSummaryRows = [
    { Metric: 'Farm Site', Value: 'Damnak Troyoeung (DNTY), Pursat · Red Sky 86 F1', Notes: '87.22 ha Planted (98/113 Mapped Blocks)' },
    { Metric: 'Export Timestamp', Value: new Date().toISOString(), Notes: 'Live session snapshot' },
    { Metric: 'Estate P50 Forecast (P10–P90 Band)', Value: `${FARM_P10_P90_HEADLINES.p50HarvestTonnes} t (${FARM_P10_P90_HEADLINES.p10HarvestTonnes}–${FARM_P10_P90_HEADLINES.p90HarvestTonnes} t)`, Notes: `${FARM_P10_P90_HEADLINES.farmMeanTHa} t/ha estate mean · 3-Model Chain` },
    { Metric: 'Next 7-Day Marketable Harvest', Value: `${FARM_P10_P90_HEADLINES.next7DayMarketableTonnes} t`, Notes: 'Model 1 Pod Weight Chain (R²=0.97)' },
    { Metric: 'Stage 8 Packhouse Verification', Value: `${stage8Stats.weighedCount} / ${stage8Stats.totalPlanted} blocks weighed`, Notes: stage8Stats.maeKgHa !== null ? `MAE ${stage8Stats.maeKgHa} kg/ha · Within ±15%: ${stage8Stats.within15PctRate}% · P10–P90 Coverage: ${stage8Stats.bandCoveragePct}%` : 'Pre-harvest frozen baseline pending scale weights' },
    { Metric: 'Active Blocks / Area', Value: `${cashflow.totals.activeBlocks} blocks (${cashflow.totals.activeHa} ha)`, Notes: `${cashflow.totals.remainingIdleBlocks} idle reserve blocks` },
    { Metric: 'Salable Harvest (Gr-A + Gr-B)', Value: `${cashflow.totals.salableHarvestTonnes} t`, Notes: `Grade A: ${cashflow.totals.gradeATonnes} t · Cull: ${cashflow.totals.cullTonnes} t` },
    { Metric: 'Cash Inflow (USD)', Value: cashflow.totals.cashInflowUsd, Notes: `Blended gross price $${cashflow.totals.blendedGrossPriceKg}/kg` },
    { Metric: 'Total OPEX Outflow (USD)', Value: cashflow.totals.totalOutflowUsd, Notes: `$${cashflow.totals.costPerHaUsd}/ha` },
    { Metric: 'Projected Net Cashflow (USD)', Value: cashflow.totals.netCashflowUsd, Notes: `${cashflow.totals.netMarginPct}% net margin · ${cashflow.totals.roiOnCostPct}% ROI` },
    { Metric: 'Working Capital Trough (USD)', Value: cashflow.totals.peakWorkingCapitalDeficitUsd, Notes: `Trough month: ${cashflow.totals.workingCapitalTroughMonth} · Payback: ${cashflow.totals.paybackMonth}` },
    { Metric: 'Soil-Lab Fertilizer Savings (USD)', Value: cashflow.totals.soilSavingsUsd, Notes: `${cashflow.totals.soilAvoidedTonnes} t Lime & Super-P avoided` },
    { Metric: 'Active Stress Shock', Value: `Yield ${stress.yieldShockPct >= 0 ? '+' : ''}${stress.yieldShockPct}% / Pest +${stress.pestLossPct}%`, Notes: `Labor ${stress.laborCostMultPct}% · Input ${stress.inputInflationPct >= 0 ? '+' : ''}${stress.inputInflationPct}%` },
    { Metric: 'Live Weather Risk', Value: `${weather.current.harvestRiskLevel} (${weather.current.harvestRiskScore}/100)`, Notes: `${weather.current.tempC}°C · ${weather.current.humidityPct}% RH · ${weather.current.fungalAlert}` },
  ];
  const wsExec = XLSX.utils.json_to_sheet(execSummaryRows);
  wsExec['!cols'] = [{ wch: 34 }, { wch: 42 }, { wch: 52 }];
  XLSX.utils.book_append_sheet(wb, wsExec, 'Executive_Summary');

  // Sheet 2: Zone_P10_P50_P90_Forecasts
  const zoneBandRows = ZONE_P10_P90_FORECASTS.map((z) => ({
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
  }));
  const wsZoneBands = XLSX.utils.json_to_sheet(zoneBandRows);
  XLSX.utils.book_append_sheet(wb, wsZoneBands, 'Zone_P10_P50_P90_Forecasts');

  // Sheet 3: Model_Benchmarks_8_Models
  const benchRows = EIGHT_MODEL_BENCHMARKS.map((m) => ({
    Model_Candidate: m.name,
    Family: m.family,
    MAE_kg_Ha: m.maeKgHa,
    RMSE_kg_Ha: m.rmseKgHa,
    Test_R2: m.testR2,
    CV_R2: m.cvR2,
    Within_15_Pct: m.within15Pct,
    CV_Acc_Pct: m.cvAccPct,
    Selected: m.selected ? 'YES (Production)' : 'No',
  }));
  const wsBench = XLSX.utils.json_to_sheet(benchRows);
  XLSX.utils.book_append_sheet(wb, wsBench, 'Model_Benchmarks_8_Models');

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
  const wsStage8 = XLSX.utils.json_to_sheet(
    stage8Rows.length > 0
      ? stage8Rows
      : [{ Block_ID: 'N/A', Status: 'No frozen block forecasts loaded' }]
  );
  XLSX.utils.book_append_sheet(wb, wsStage8, 'Stage8_Harvest_Verification');

  // Sheet 5: Monthly_Cashflow
  const cfRows = cashflow.monthlyRows.map((m) => ({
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
  }));
  const wsCf = XLSX.utils.json_to_sheet(cfRows);
  XLSX.utils.book_append_sheet(wb, wsCf, 'Monthly_Cashflow');

  // Sheet 6: Block_Predictions
  const blockRows = blocks.map((b) => ({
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
  }));
  const wsBlocks = XLSX.utils.json_to_sheet(blockRows);
  XLSX.utils.book_append_sheet(wb, wsBlocks, 'Block_Predictions');

  // Sheet 7: Zone_Summary
  const zoneRows = zones.map((z) => ({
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
  }));
  const wsZones = XLSX.utils.json_to_sheet(zoneRows);
  XLSX.utils.book_append_sheet(wb, wsZones, 'Zone_Summary');

  // Sheet 8: Internal_QAQC_CatAB_Artifacts (Auxiliary Feature-Stage Models)
  const modelRows = models.map((m) => ({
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
  }));
  const wsModels = XLSX.utils.json_to_sheet(modelRows);
  XLSX.utils.book_append_sheet(wb, wsModels, 'Internal_QAQC_CatAB_Models');

  // Sheet 9: Soil_Lab_DSSA
  const soilRows = SOIL_LAB_EVIDENCE.map((s) => ({
    Parameter: s.param,
    Field_A1: s.a1,
    Field_A2: s.a2,
    Target: s.target,
    Recommended_Action: s.action,
    Impact: s.saving,
  }));
  const wsSoil = XLSX.utils.json_to_sheet(soilRows);
  XLSX.utils.book_append_sheet(wb, wsSoil, 'Soil_Lab_DSSA');

  if (cashLedger.length > 0) {
    const ledgerRows = cashLedger.map((e) => ({
      Date: e.date,
      Type: e.type,
      Category: e.category,
      Description: e.description,
      Amount_USD: e.amountUsd,
      Source: e.source,
    }));
    const wsLedger = XLSX.utils.json_to_sheet(ledgerRows);
    XLSX.utils.book_append_sheet(wb, wsLedger, 'Cash_Ledger');
  }

  XLSX.writeFile(wb, `RedSky86_Master_Workbook_${new Date().toISOString().slice(0, 10)}.xlsx`);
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
    `**Estate:** Damnak Troyoeung (DNTY), Pursat, Cambodia · 87.22 ha Planted (98/113 Mapped Blocks)  `,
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
    `- **Model 3 (Selected Harvest Yield — Tuned Extra Trees):** Nested 5-Fold GroupKFold, **Test R² = 0.948**, **CV R² = 0.9344**, **MAE = 1,110 kg/ha** (-82.3% vs Mean Baseline), **86.2% within ±1.5 t/ha**`,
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

export interface ParsedUploadResult {
  fileName: string;
  sheetName: string;
  totalRows: number;
  validRows: number;
  anomalies: { rowNum: number; blockId: string; field: string; issue: string; severity: 'Critical' | 'Warning' }[];
  previewRows: {
    blockId: string;
    zone: number;
    survivalPct: number;
    mktFruits: number;
    actualHarvestKg?: number;
    valid: boolean;
  }[];
  schemaMatchPct: number;
}

/**
 * Parses an uploaded .csv or .xlsx file in-browser via SheetJS, validates Red Sky 86 QA/QC schema,
 * detects anomalies, and produces merge-ready block updates.
 */
export async function parseAndValidateFieldFile(file: File): Promise<ParsedUploadResult> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName = wb.SheetNames[0] || 'Sheet1';
  const sheet = wb.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const anomalies: ParsedUploadResult['anomalies'] = [];
  const previewRows: ParsedUploadResult['previewRows'] = [];

  const expectedHeaders = ['block_id', 'zone', 'survival', 'fruits', 'harvest'];
  const firstRowKeys = rawRows.length > 0 ? Object.keys(rawRows[0]).map((k) => k.toLowerCase()) : [];
  const matchedHeaders = expectedHeaders.filter((h) =>
    firstRowKeys.some((k) => k.includes(h))
  ).length;
  const schemaMatchPct = Math.min(100, Math.round((matchedHeaders / expectedHeaders.length) * 100));

  const getField = (row: Record<string, unknown>, candidates: string[]): unknown => {
    for (const key of Object.keys(row)) {
      const lower = key.toLowerCase().trim();
      if (candidates.some((c) => lower.includes(c))) {
        return row[key];
      }
    }
    return undefined;
  };

  rawRows.slice(0, 150).forEach((row, idx) => {
    const rowNum = idx + 2;
    const rawId = String(getField(row, ['block_id', 'block', 'id']) ?? '').trim().toUpperCase();
    const rawZone = Number(getField(row, ['zone']) ?? 0);
    const rawSurv = Number(getField(row, ['survival', 'surv']) ?? NaN);
    const rawFruits = Number(getField(row, ['mkt_fruits', 'fruits', 'fruit_set']) ?? NaN);
    const rawHarvest = Number(getField(row, ['harvest_kg', 'actual_harvest', 'harvest', 'yield_kg']) ?? NaN);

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

    if (!Number.isNaN(rawSurv) && (rawSurv < 0 || rawSurv > 100)) {
      isValid = false;
      anomalies.push({
        rowNum,
        blockId: rawId || `Row ${rowNum}`,
        field: 'survival_pct',
        issue: `Survival ${rawSurv}% out of valid 0–100% range`,
        severity: 'Critical',
      });
    } else if (!Number.isNaN(rawSurv) && rawSurv < 75) {
      anomalies.push({
        rowNum,
        blockId: rawId || `Row ${rowNum}`,
        field: 'survival_pct',
        issue: `Low survival (${rawSurv}%) flagged for nursery QA inspection`,
        severity: 'Warning',
      });
    }

    if (!Number.isNaN(rawFruits) && (rawFruits < 0 || rawFruits > 65)) {
      anomalies.push({
        rowNum,
        blockId: rawId || `Row ${rowNum}`,
        field: 'mkt_fruits',
        issue: `Physiological outlier (${rawFruits} fruits/plant > 65 cap)`,
        severity: 'Warning',
      });
    }

    previewRows.push({
      blockId: rawId || `ROW-${rowNum}`,
      zone: rawZone >= 1 && rawZone <= 10 ? rawZone : 1,
      survivalPct: Number.isNaN(rawSurv) ? 90 : Math.min(100, Math.max(0, rawSurv)),
      mktFruits: Number.isNaN(rawFruits) ? 18 : Math.min(60, Math.max(0, rawFruits)),
      actualHarvestKg: !Number.isNaN(rawHarvest) && rawHarvest > 0 ? rawHarvest : undefined,
      valid: isValid,
    });
  });

  return {
    fileName: file.name,
    sheetName,
    totalRows: rawRows.length,
    validRows: previewRows.filter((r) => r.valid).length,
    anomalies,
    previewRows,
    schemaMatchPct: rawRows.length === 0 ? 0 : Math.max(40, schemaMatchPct),
  };
}
