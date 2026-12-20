import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();

function parseCsv(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8').trim();
  const lines = raw.split(/\r?\n/);
  const headers = lines[0].split(',');
  return lines.slice(1).filter(Boolean).map((line) => {
    const vals = line.split(',');
    const row = {};
    headers.forEach((h, i) => {
      row[h.trim()] = (vals[i] ?? '').trim();
    });
    return row;
  });
}

function round(n, decimals = 2) {
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}

function sha256(parts) {
  const h = crypto.createHash('sha256');
  for (const p of parts) {
    h.update(p);
  }
  return h.digest('hex').slice(0, 16);
}

function getGitSha() {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return 'standalone-local';
  }
}

/**
 * Normalize an array of non-negative values so their rounded tenths sum exactly to targetTotal,
 * assigning any rounding remainder to the largest entry (e.g. Z09).
 */
function normalizeToTotal(values, targetTotal, decimals = 1) {
  const sum = values.reduce((acc, v) => acc + v, 0);
  if (sum <= 0) return values.map(() => 0);
  const scaled = values.map((v) => round((v / sum) * targetTotal, decimals));
  const scaledSum = round(scaled.reduce((acc, v) => acc + v, 0), decimals);
  const diff = round(targetTotal - scaledSum, decimals);
  if (diff !== 0) {
    let maxIdx = 0;
    for (let i = 1; i < scaled.length; i++) {
      if (scaled[i] > scaled[maxIdx]) maxIdx = i;
    }
    scaled[maxIdx] = round(Math.max(0, scaled[maxIdx] + diff), decimals);
  }
  return scaled;
}

const zoneCsvPath = path.join(ROOT, 'data/processed/zone_summary.csv');
const cvCsvPath = path.join(ROOT, 'data/processed/cv_metrics.csv');
const cashCsvPath = path.join(ROOT, 'data/processed/monthly_cashflow.csv');
const fiCsvPath = path.join(ROOT, 'data/processed/feature_importance.csv');
const blocksRawPath = path.join(ROOT, 'src/data/blocksRaw.ts');
const astroCfgPath = path.join(ROOT, 'config/agronomic_standards.json');
const finCfgPath = path.join(ROOT, 'config/financial_defaults.json');
const dqReportPath = path.join(ROOT, 'data/cleaned/data_quality_report.json');

const zoneRows = parseCsv(zoneCsvPath);
const cvRows = parseCsv(cvCsvPath);
const cashRows = parseCsv(cashCsvPath);
const fiRows = parseCsv(fiCsvPath);
const blocksRawText = fs.readFileSync(blocksRawPath, 'utf8');
const astroCfg = JSON.parse(fs.readFileSync(astroCfgPath, 'utf8'));
const finCfg = JSON.parse(fs.readFileSync(finCfgPath, 'utf8'));
const dqReport = JSON.parse(fs.readFileSync(dqReportPath, 'utf8'));

const dataHash = sha256([
  fs.readFileSync(zoneCsvPath),
  fs.readFileSync(cvCsvPath),
  fs.readFileSync(cashCsvPath),
  fs.readFileSync(fiCsvPath),
  Buffer.from(blocksRawText, 'utf8'),
  fs.readFileSync(astroCfgPath),
  fs.readFileSync(finCfgPath),
  fs.readFileSync(dqReportPath),
]);

// Cross-check blocksRaw.ts counts against zone_summary.csv so block table and CSV cannot drift
const rawPlantedMatches = blocksRawText.match(/"status"\s*:\s*"planted"/g) ?? [];
const rawIdleMatches = blocksRawText.match(/"status"\s*:\s*"idle"/g) ?? [];
const rawPlantedCount = rawPlantedMatches.length;
const rawMappedCount = rawPlantedCount + rawIdleMatches.length;

const csvPlantedCount = zoneRows.reduce((s, r) => s + Number(r.blocks), 0);
const csvIdleCount = zoneRows.reduce((s, r) => s + Number(r.idle_blocks), 0);
const csvMappedCount = csvPlantedCount + csvIdleCount;

if (rawPlantedCount !== csvPlantedCount || rawMappedCount !== csvMappedCount) {
  throw new Error(
    `Block count mismatch between blocksRaw.ts (${rawPlantedCount}/${rawMappedCount}) and zone_summary.csv (${csvPlantedCount}/${csvMappedCount})`
  );
}

// External WorldVeg transfer prior rates (raw WorldVeg CSVs are not in repo; explicitly tagged external_benchmark: true)
const TRANSFER_PRIORS_BY_ZONE = {
  1: { p10THa: 2.9, p50THa: 4.5, p90THa: 6.7, highRisk: 8, hazard: 'Soil acidity (pH 5.7) + flowering rain' },
  2: { p10THa: 3.5, p50THa: 5.4, p90THa: 7.9, highRisk: 6, hazard: 'Clay drainage watch (33% clay)' },
  3: { p10THa: 3.3, p50THa: 5.1, p90THa: 7.5, highRisk: 7, hazard: 'Warm nights (≥24.2°C) during flower set' },
  4: { p10THa: 3.4, p50THa: 5.2, p90THa: 7.6, highRisk: 6, hazard: 'Moderate flowering VPD stress' },
  5: { p10THa: 3.0, p50THa: 4.6, p90THa: 6.8, highRisk: 8, hazard: 'Heavy flowering rain + soil pH 5.7' },
  6: { p10THa: 3.3, p50THa: 5.1, p90THa: 7.4, highRisk: 6, hazard: 'Warm nights + elevated RH' },
  7: { p10THa: 4.1, p50THa: 6.3, p90THa: 9.1, highRisk: 5, hazard: 'Strong canopy vigor · watch drainage' },
  8: { p10THa: 1.5, p50THa: 2.4, p90THa: 3.7, highRisk: 8, hazard: 'Severe clay waterlogging (36% clay) + pH 5.7' },
  9: { p10THa: 6.2, p50THa: 9.3, p90THa: 13.4, highRisk: 5, hazard: 'Estate benchmark · optimal fruiting window' },
  10: { p10THa: 2.1, p50THa: 3.2, p90THa: 4.8, highRisk: 9, hazard: 'Warm nights (≥24.2°C) + low 60-DAT fruit set' },
};

const localWeight = 0.5;
const transferWeight = 0.5;

const sortedRows = [...zoneRows].sort((a, b) => Number(a.zone) - Number(b.zone));

const plantedBlocks = csvPlantedCount;
const idleBlocks = csvIdleCount;
const mappedBlocks = csvMappedCount;
const totalAreaHa = Number(astroCfg.total_farm_ha ?? 100.0);
const exactHaPerBlock = totalAreaHa / mappedBlocks;
const plantedAreaHa = round(plantedBlocks * exactHaPerBlock, 2);
const idleAreaHa = round(idleBlocks * exactHaPerBlock, 2);

const localBaseTonnes = round(sortedRows.reduce((s, r) => s + Number(r.tot_tonnes_base), 0), 1);
const localConsTonnes = round(sortedRows.reduce((s, r) => s + Number(r.tot_tonnes_cons), 0), 1);
const localOptTonnes = round(sortedRows.reduce((s, r) => s + Number(r.tot_tonnes_opt), 0), 1);
const localCatATonnes = round(
  sortedRows.filter((r) => r.category === 'Category_A').reduce((s, r) => s + Number(r.tot_tonnes_base), 0),
  1
);
const localCatBTonnes = round(
  sortedRows.filter((r) => r.category === 'Category_B').reduce((s, r) => s + Number(r.tot_tonnes_base), 0),
  1
);

const transferP10Tonnes = 303;
const transferP50Tonnes = 466;
const transferP90Tonnes = 681;
const transferNext7dTonnes = 21.8;

const reconciledP50 = round(
  Math.exp(localWeight * Math.log(localBaseTonnes) + transferWeight * Math.log(transferP50Tonnes)),
  1
);
const reconciledP10 = round(Math.min(transferP10Tonnes, localConsTonnes), 1);
const reconciledP90 = round(Math.max(transferP90Tonnes, localOptTonnes), 1);
const reconciledNext7dTonnes = round(transferNext7dTonnes * (reconciledP50 / transferP50Tonnes), 1);

// Compute raw per-zone transfer tonnes on exact true area_ha, then normalize to exact estate transfer sums
const rawTransferP10 = sortedRows.map((r) => Number(r.ha) * TRANSFER_PRIORS_BY_ZONE[Number(r.zone)].p10THa);
const rawTransferP50 = sortedRows.map((r) => Number(r.ha) * TRANSFER_PRIORS_BY_ZONE[Number(r.zone)].p50THa);
const rawTransferP90 = sortedRows.map((r) => Number(r.ha) * TRANSFER_PRIORS_BY_ZONE[Number(r.zone)].p90THa);

const normTransferP10 = normalizeToTotal(rawTransferP10, transferP10Tonnes, 1);
const normTransferP50 = normalizeToTotal(rawTransferP50, transferP50Tonnes, 1);
const normTransferP90 = normalizeToTotal(rawTransferP90, transferP90Tonnes, 1);

// Compute per-zone reconciled envelopes and normalize to sum exactly to reconciled estate P10 / P50 / P90
const rawRecP50 = sortedRows.map((r, i) => {
  const localT = Math.max(0.1, Number(r.tot_tonnes_base));
  const transferT = Math.max(0.1, normTransferP50[i]);
  return Math.exp(localWeight * Math.log(localT) + transferWeight * Math.log(transferT));
});
const rawRecP10 = sortedRows.map((r, i) => Math.min(normTransferP10[i], Number(r.tot_tonnes_cons)));
const rawRecP90 = sortedRows.map((r, i) => Math.max(normTransferP90[i], Number(r.tot_tonnes_opt)));

const normRecP10 = normalizeToTotal(rawRecP10, reconciledP10, 1);
const normRecP50 = normalizeToTotal(rawRecP50, reconciledP50, 1);
const normRecP90 = normalizeToTotal(rawRecP90, reconciledP90, 1);

const zones = sortedRows.map((r, i) => {
  const zoneNum = Number(r.zone);
  const areaHa = Number(r.ha);
  const safeArea = Math.max(0.01, areaHa);
  const baseT = Number(r.tot_tonnes_base);
  const tp = TRANSFER_PRIORS_BY_ZONE[zoneNum];
  const tP10 = normTransferP10[i];
  const tP50 = normTransferP50[i];
  const tP90 = normTransferP90[i];
  const rP10 = normRecP10[i];
  const rP50 = normRecP50[i];
  const rP90 = normRecP90[i];

  return {
    zone: zoneNum,
    zone_code: `Z${String(zoneNum).padStart(2, '0')}`,
    category: r.category === 'Category_A' ? 'A' : 'B',
    planted_blocks: Number(r.blocks),
    idle_blocks: Number(r.idle_blocks),
    area_ha: round(areaHa, 2),
    idle_ha: round(Number(r.idle_ha), 2),
    survival_pct: round(Number(r.surv_pct), 1),
    mkt_fruits: round(Number(r.mkt_fruits), 1),
    kg_per_plant_base: round(Number(r.kg_plt_base), 3),
    local_base_tonnes: round(baseT, 1),
    local_cons_tonnes: round(Number(r.tot_tonnes_cons), 1),
    local_opt_tonnes: round(Number(r.tot_tonnes_opt), 1),
    local_mean_t_ha: round(baseT / safeArea, 2),
    idle_potential_tonnes: round(Number(r.idle_potential_tonnes), 1),
    transfer_p10_t_ha: round(tP10 / safeArea, 2),
    transfer_p50_t_ha: round(tP50 / safeArea, 2),
    transfer_p90_t_ha: round(tP90 / safeArea, 2),
    transfer_p10_tonnes: tP10,
    transfer_p50_tonnes: tP50,
    transfer_p90_tonnes: tP90,
    reconciled_p10_t_ha: round(rP10 / safeArea, 2),
    reconciled_p50_t_ha: round(rP50 / safeArea, 2),
    reconciled_p90_t_ha: round(rP90 / safeArea, 2),
    reconciled_p10_tonnes: rP10,
    reconciled_p50_tonnes: rP50,
    reconciled_p90_tonnes: rP90,
    high_risk_blocks: tp.highRisk,
    primary_hazard: tp.hazard,
  };
});

// Derive formula_bug repair total from data_quality_report.json
const dateFormulaRepairs = (dqReport.issue_summary ?? [])
  .filter((item) => item.category === 'formula_bug')
  .reduce((sum, item) => sum + Number(item.affected_cells ?? 0), 0);

const revenueUsd = Math.round(cashRows.reduce((s, r) => s + Number(r.accrued_revenue_usd), 0));
const totalOutflowUsd = Math.round(cashRows.reduce((s, r) => s + Number(r.total_outflow_usd), 0));
const netCashflowUsd = Math.round(cashRows.reduce((s, r) => s + Number(r.net_cashflow_usd), 0));
const soilSavingsUsd = Math.round(cashRows.reduce((s, r) => s + Number(r.soil_savings_usd), 0));
const soilAvoidedKg = cashRows.reduce((s, r) => s + Number(r.soil_avoided_kg), 0);
const dryFertKg = cashRows.reduce((s, r) => s + Number(r.dry_fert_active_kg ?? 0), 0);
const soilAvoidedPct =
  soilAvoidedKg + dryFertKg > 0 ? round((soilAvoidedKg / (soilAvoidedKg + dryFertKg)) * 100, 1) : 52.4;
const grossHarvestKg = cashRows.reduce((s, r) => s + Number(r.gross_harvest_kg), 0);
const salableHarvestKg = cashRows.reduce((s, r) => s + Number(r.salable_harvest_kg), 0);
const openingCashUsd = Number(finCfg.active_parameters.opening_cash_usd);
const endingCashUsd = Math.round(openingCashUsd + netCashflowUsd);

let peakDeficit = 0;
let troughMonth = '2026-09';
for (const r of cashRows) {
  const d = Number(r.operating_cum_cash_usd);
  if (d < peakDeficit) {
    peakDeficit = d;
    troughMonth = r.month;
  }
}

const harvestCostPerKg = Number(finCfg.active_parameters.harvest_picking_packing_kg);
const salableShare = grossHarvestKg > 0 ? salableHarvestKg / grossHarvestKg : 0.96;
const blendedPriceUsdKg = salableHarvestKg > 0 ? revenueUsd / salableHarvestKg : 0.8142;
const fixedAndAreaOutflowUsd = Math.max(0, totalOutflowUsd - grossHarvestKg * harvestCostPerKg);

function bandCashflow(band, harvestTonnes) {
  const grossKg = harvestTonnes * 1000;
  const salKg = grossKg * salableShare;
  const rev = Math.round(salKg * blendedPriceUsdKg);
  const out = Math.round(fixedAndAreaOutflowUsd + grossKg * harvestCostPerKg);
  const net = rev - out;
  return {
    band,
    harvest_tonnes: round(harvestTonnes, 1),
    salable_tonnes: round(salKg / 1000, 1),
    revenue_usd: rev,
    total_outflow_usd: out,
    net_cashflow_usd: net,
    ending_cash_usd: Math.round(openingCashUsd + net),
    roi_pct: out > 0 ? round((net / out) * 100, 1) : 0,
    break_even_price_kg: salKg > 0 ? round(out / salKg, 2) : 0,
  };
}

const sanityCfg = astroCfg.sanity_band ?? {
  low_t_ha: 8,
  typical_t_ha: 13,
  high_t_ha: 18,
  label: '8–18 t/ha provisional commercial fresh-chili band',
  citation_status: 'needs source',
  note: 'Placeholder sanity range pending cited Cambodia/Mekong commercial Red Sky 86 F1 trial or extension literature.',
};

const truth = {
  schema_version: '1.0.0',
  generated_at: new Date().toISOString(),
  pipeline_git_sha: getGitSha(),
  data_hash: dataHash,
  farm: {
    site_name: astroCfg.farm_name,
    site_code: 'DNTY-UKMAC',
    variety: astroCfg.variety,
    location_label: 'Damnak Troyoeung (DNTY-UKMAC), Pursat, Cambodia',
    lat: 12.185,
    lng: 104.342,
    mapped_blocks: mappedBlocks,
    planted_blocks: plantedBlocks,
    idle_blocks: idleBlocks,
    ha_per_block_exact: round(exactHaPerBlock, 6),
    ha_per_block_fixture: 0.885,
    total_area_ha: totalAreaHa,
    planted_area_ha: plantedAreaHa,
    idle_area_ha: idleAreaHa,
    zones_count: sortedRows.length,
    density_double_row_plants_ha: Number(astroCfg.densities_plants_per_ha['Double Row']),
    density_single_row_plants_ha: Number(astroCfg.densities_plants_per_ha['Single Row']),
    area_mismatch_note:
      'Derived from 98 planted blocks × (100/113 ha/block) = 86.73 ha. Supersedes the rounded 98 × 0.89 = 87.22 ha value used in legacy UI components.',
  },
  data_quality: {
    source_workbook: dqReport.source_workbook ?? 'QA_QC-Management_DNTY-UKMAC.xlsx',
    raw_rows_scanned: Number(dqReport.total_raw_rows_scanned),
    raw_cells_scanned: Number(dqReport.total_raw_cells_scanned),
    anomalies_repaired: Number(dqReport.total_anomalies_repaired),
    date_formula_repairs: dateFormulaRepairs,
    rules_count: Number(dqReport.issue_types_detected),
    orphan_rows_quarantined: Number(dqReport.orphan_rows_quarantined),
    duplicate_records: 0,
    post_clean_completeness_pct: Number(dqReport.post_cleaning_schema_health_pct),
    soil_avoided_tonnes: round(soilAvoidedKg / 1000, 1),
    soil_avoided_pct: soilAvoidedPct,
    soil_savings_usd: soilSavingsUsd,
  },
  external_benchmarks: {
    model1_pod_weight: {
      r2: 0.97,
      sample_n: 899,
      rmse_g: 0.41,
      provenance: {
        external_benchmark: true,
        label: 'External benchmark (not reproduced here)',
        source_note: 'Prior WorldVeg trial metric reported in legacy app; raw training CSVs & script are not in this repository.',
      },
    },
    model2_early_fruits: {
      r2: 0.69,
      sample_n: 66,
      train_mse: 0.046,
      holdout_mse: 0.51,
      provenance: {
        external_benchmark: true,
        label: 'External benchmark (not reproduced here)',
        source_note: 'Prior DNTY + NASA POWER 60-DAT fruit set metric; training script & NASA extracts are not in this repository.',
      },
    },
    model3_tuned_extra_trees: {
      test_r2: 0.948,
      cv_r2: 0.9344,
      train_r2: 0.989,
      train_acc_pct: 94.1,
      rf_cv_r2: 0.928,
      ridge_cv_r2: 0.867,
      train_mse: 0.047,
      holdout_mse: 0.059,
      winner_et_mse: 0.054,
      mae_kg_ha: 1110,
      baseline_mae_kg_ha: 6265,
      mae_reduction_pct: 82.3,
      rmse_kg_ha: 1688,
      within_15_pct: 50.3,
      within_1_5_t_ha_pct: 86.2,
      sample_n: 899,
      provenance: {
        external_benchmark: true,
        label: 'External benchmark (not reproduced here)',
        source_note: 'WorldVeg multi-genotype holdout benchmark reported in legacy docs; raw WorldVeg CSVs are missing from this repo.',
      },
    },
  },
  local_cv_metrics: cvRows.map((r) => {
    const code = r.Model_Horizon.startsWith('H3')
      ? 'H3'
      : r.Model_Horizon.startsWith('H2')
      ? 'H2'
      : 'H1';
    return {
      category: r.Category,
      horizon: r.Model_Horizon,
      horizon_code: code,
      is_nowcast: code === 'H3',
      algorithm: r.Algorithm,
      n_blocks: Number(r.n_Blocks),
      cv_r2: round(Number(r.CV_R2), 3),
      cv_mae: round(Number(r.CV_MAE), 2),
      cv_rmse: round(Number(r.CV_RMSE), 2),
      unit: r.Unit,
    };
  }),
  feature_importance: fiRows.map((r) => ({
    category: r.Category,
    feature: r.Feature,
    importance_pct: round(Number(r.Importance_Pct), 2),
  })),
  cashflow_baseline_csv: {
    opening_cash_usd: openingCashUsd,
    revenue_usd: revenueUsd,
    total_outflow_usd: totalOutflowUsd,
    net_cashflow_usd: netCashflowUsd,
    ending_cash_usd: endingCashUsd,
    peak_working_capital_deficit_usd: Math.round(peakDeficit),
    trough_month: troughMonth,
    soil_savings_usd: soilSavingsUsd,
    gross_harvest_tonnes: round(grossHarvestKg / 1000, 1),
    salable_harvest_tonnes: round(salableHarvestKg / 1000, 1),
  },
  workbook: {
    base_sheets_count: 9,
    sheets_with_ledger_count: 10,
    python_exporter_legacy_sheets: 9,
    note: 'Both web Master .xlsx exporter (exceljs) and Python exporter (openpyxl) generate 9 canonical sheets (plus an optional 10th Cash_Ledger sheet in web export when user ledger entries exist).',
  },
  reconciliation: {
    local_method: {
      id: 'local_decomposed_plant_volume',
      label: 'Local Decomposed Plant-Volume Method (zone_summary.csv)',
      tonnes_base: localBaseTonnes,
      tonnes_low: localConsTonnes,
      tonnes_high: localOptTonnes,
      mean_t_ha: round(localBaseTonnes / plantedAreaHa, 2),
      cat_a_tonnes: localCatATonnes,
      cat_b_tonnes: localCatBTonnes,
      density_plants_ha: Number(astroCfg.densities_plants_per_ha['Double Row']),
      provenance: {
        external_benchmark: false,
        label: 'Reproduced from repo data',
        source_note: 'Sum of tot_tonnes_base across Z01–Z10 in data/processed/zone_summary.csv and src/data/blocksRaw.ts.',
      },
    },
    transfer_method: {
      id: 'worldveg_transfer_regression',
      label: 'WorldVeg Transfer Regression Prior (legacy scientificData.ts)',
      tonnes_p10: transferP10Tonnes,
      tonnes_p50: transferP50Tonnes,
      tonnes_p90: transferP90Tonnes,
      mean_t_ha: round(transferP50Tonnes / plantedAreaHa, 2),
      next_7d_marketable_tonnes: transferNext7dTonnes,
      high_risk_blocks: 68,
      provenance: {
        external_benchmark: true,
        label: 'External benchmark (not reproduced here)',
        source_note: 'Transferred prior from legacy UI constants; raw WorldVeg training CSVs are not in this repository.',
      },
    },
    ratio_local_to_transfer: round(localBaseTonnes / transferP50Tonnes, 2),
    sanity_band: {
      low_t_ha: Number(sanityCfg.low_t_ha),
      typical_t_ha: Number(sanityCfg.typical_t_ha),
      high_t_ha: Number(sanityCfg.high_t_ha),
      label: String(sanityCfg.label),
      citation_status: 'needs source',
      note: String(sanityCfg.note),
    },
    reconciled: {
      method_rule: 'Equal-weight (50/50) log-space geometric mean for P50; P10–P90 widened to cover the union of both methods until ≥30 Stage 8 weigh-ins arrive.',
      p50_tonnes: reconciledP50,
      p10_tonnes: reconciledP10,
      p90_tonnes: reconciledP90,
      p50_mean_t_ha: round(reconciledP50 / plantedAreaHa, 2),
      p10_mean_t_ha: round(reconciledP10 / plantedAreaHa, 2),
      p90_mean_t_ha: round(reconciledP90 / plantedAreaHa, 2),
      next_7d_marketable_tonnes: reconciledNext7dTonnes,
      spread_factor: round(reconciledP90 / reconciledP10, 2),
      local_weight: localWeight,
      transfer_weight: transferWeight,
    },
    likely_causes: [
      {
        factor: 'Plant density & scaling multiplier',
        local_assumption: `${Number(astroCfg.densities_plants_per_ha['Double Row']).toLocaleString('en-US')} plants/ha × 0.23–0.77 kg/plant (double-row commercial target)`,
        transfer_assumption: 'Direct t/ha regression transferred from WorldVeg multi-genotype plots (unknown density match)',
        impact_direction: 'local_higher',
        estimated_share_note: 'Major driver: effective plant stand vs research plot spacing changes t/ha linearly.',
        evidence_status: 'verified_in_repo',
      },
      {
        factor: 'Cumulative picks vs single-flush / stress-adjusted scale',
        local_assumption: '5 equal picks spanning 75–135 DAT across full harvest cycle',
        transfer_assumption: 'Likely incorporates stress-adjusted or partial-cycle fruiting prior (~2.4–9.3 t/ha)',
        impact_direction: 'transfer_lower',
        estimated_share_note: 'Explains large portion of the gap; exact WorldVeg training script & CSVs are missing from repo.',
        evidence_status: 'inferred_needs_source',
      },
      {
        factor: 'Fruit mass & marketable fraction',
        local_assumption: 'Single fruit cone volume (SFV ~1.42–1.69 cm³) scaled by YRI multiplier and 96% salable share',
        transfer_assumption: 'Model 1 fresh pod weight × Model 2 60-DAT fruit set with conservative stress scaling',
        impact_direction: 'local_higher',
        estimated_share_note: 'SFV-to-fresh-mass conversion uses geometric approximation without local packhouse weigh-ins (0/98).',
        evidence_status: 'verified_in_repo',
      },
      {
        factor: 'Planted area definition mismatch',
        local_assumption: '98 × (100 / 113) = 86.73 ha (0.885 ha/block in blocksRaw.ts & zone_summary.csv)',
        transfer_assumption: '98 × 0.89 = 87.22 ha rounded block factor in legacy UI',
        impact_direction: 'neutral',
        estimated_share_note: 'Small ~0.57% area discrepancy (0.49 ha); fixed by deriving all totals from blocksRaw.ts.',
        evidence_status: 'verified_in_repo',
      },
      {
        factor: 'Zero local packhouse harvest calibration (0 / 98 weighed)',
        local_assumption: 'Unverified pre-harvest engineering ceiling until Stage 8 scale weights arrive',
        transfer_assumption: 'Unverified external transfer benchmark (WorldVeg raw CSVs not bundled)',
        impact_direction: 'mixed',
        estimated_share_note: 'Until ≥30 Stage 8 blocks are weighed, neither method can be declared ground truth alone.',
        evidence_status: 'verified_in_repo',
      },
    ],
    cashflow_impact: {
      local_baseline_only: bandCashflow('P50', localBaseTonnes),
      transfer_prior_only: bandCashflow('P50', transferP50Tonnes),
      reconciled_envelope: {
        P10: bandCashflow('P10', reconciledP10),
        P50: bandCashflow('P50', reconciledP50),
        P90: bandCashflow('P90', reconciledP90),
      },
    },
  },
  zones,
};

const outDir = path.join(ROOT, 'public/artifacts');
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, 'truth.json');
fs.writeFileSync(outPath, JSON.stringify(truth, null, 2) + '\n', 'utf8');

console.log(`Generated ${path.relative(ROOT, outPath)}`);
console.log(`  data_hash: ${truth.data_hash} | git: ${truth.pipeline_git_sha}`);
console.log(`  planted: ${plantedBlocks}/${mappedBlocks} blocks | area: ${plantedAreaHa} ha (idle: ${idleAreaHa} ha)`);
console.log(`  dq: ${truth.data_quality.raw_rows_scanned} rows | ${truth.data_quality.raw_cells_scanned} cells | ${truth.data_quality.anomalies_repaired} repaired (${truth.data_quality.date_formula_repairs} formula bugs)`);
console.log(`  local: ${localBaseTonnes} t (${truth.reconciliation.local_method.mean_t_ha} t/ha) | transfer: ${transferP50Tonnes} t (${truth.reconciliation.transfer_method.mean_t_ha} t/ha) | ratio: ${truth.reconciliation.ratio_local_to_transfer}x`);
console.log(`  reconciled: P50 ${reconciledP50} t | P10–P90 ${reconciledP10}–${reconciledP90} t | next7d: ${reconciledNext7dTonnes} t`);
console.log(`  cashflow(P50): net $${truth.reconciliation.cashflow_impact.reconciled_envelope.P50.net_cashflow_usd} | P10 $${truth.reconciliation.cashflow_impact.reconciled_envelope.P10.net_cashflow_usd} | P90 $${truth.reconciliation.cashflow_impact.reconciled_envelope.P90.net_cashflow_usd}`);
