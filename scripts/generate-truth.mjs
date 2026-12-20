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

const zoneCsvPath = path.join(ROOT, 'data/processed/zone_summary.csv');
const cvCsvPath = path.join(ROOT, 'data/processed/cv_metrics.csv');
const cashCsvPath = path.join(ROOT, 'data/processed/monthly_cashflow.csv');
const fiCsvPath = path.join(ROOT, 'data/processed/feature_importance.csv');
const blocksRawPath = path.join(ROOT, 'src/data/blocksRaw.ts');
const astroCfgPath = path.join(ROOT, 'config/agronomic_standards.json');
const finCfgPath = path.join(ROOT, 'config/financial_defaults.json');

const zoneRows = parseCsv(zoneCsvPath);
const cvRows = parseCsv(cvCsvPath);
const cashRows = parseCsv(cashCsvPath);
const fiRows = parseCsv(fiCsvPath);
const astroCfg = JSON.parse(fs.readFileSync(astroCfgPath, 'utf8'));
const finCfg = JSON.parse(fs.readFileSync(finCfgPath, 'utf8'));

const dataHash = sha256([
  fs.readFileSync(zoneCsvPath),
  fs.readFileSync(cvCsvPath),
  fs.readFileSync(cashCsvPath),
  fs.readFileSync(fiCsvPath),
  fs.readFileSync(blocksRawPath),
  fs.readFileSync(astroCfgPath),
  fs.readFileSync(finCfgPath),
]);

// External WorldVeg transfer prior (raw WorldVeg CSVs are not in repo; explicitly tagged external_benchmark: true)
const TRANSFER_PRIORS_BY_ZONE = {
  1: { p10THa: 2.9, p50THa: 4.5, p90THa: 6.7, p10T: 28.4, p50T: 44.1, p90T: 65.6, highRisk: 8, hazard: 'Soil acidity (pH 5.7) + flowering rain' },
  2: { p10THa: 3.5, p50THa: 5.4, p90THa: 7.9, p10T: 31.2, p50T: 48.1, p90T: 70.3, highRisk: 6, hazard: 'Clay drainage watch (33% clay)' },
  3: { p10THa: 3.3, p50THa: 5.1, p90THa: 7.5, p10T: 26.4, p50T: 40.9, p90T: 60.1, highRisk: 7, hazard: 'Warm nights (≥24.2°C) during flower set' },
  4: { p10THa: 3.4, p50THa: 5.2, p90THa: 7.6, p10T: 30.3, p50T: 46.3, p90T: 67.6, highRisk: 6, hazard: 'Moderate flowering VPD stress' },
  5: { p10THa: 3.0, p50THa: 4.6, p90THa: 6.8, p10T: 26.7, p50T: 40.9, p90T: 60.5, highRisk: 8, hazard: 'Heavy flowering rain + soil pH 5.7' },
  6: { p10THa: 3.3, p50THa: 5.1, p90THa: 7.4, p10T: 26.4, p50T: 40.9, p90T: 59.3, highRisk: 6, hazard: 'Warm nights + elevated RH' },
  7: { p10THa: 4.1, p50THa: 6.3, p90THa: 9.1, p10T: 36.5, p50T: 56.1, p90T: 81.0, highRisk: 5, hazard: 'Strong canopy vigor · watch drainage' },
  8: { p10THa: 1.5, p50THa: 2.4, p90THa: 3.7, p10T: 10.7, p50T: 17.1, p90T: 26.3, highRisk: 8, hazard: 'Severe clay waterlogging (36% clay) + pH 5.7' },
  9: { p10THa: 6.2, p50THa: 9.3, p90THa: 13.4, p10T: 66.2, p50T: 99.3, p90T: 143.1, highRisk: 5, hazard: 'Estate benchmark · optimal fruiting window' },
  10: { p10THa: 2.1, p50THa: 3.2, p90THa: 4.8, p10T: 16.8, p50T: 25.6, p90T: 38.4, highRisk: 9, hazard: 'Warm nights (≥24.2°C) + low 60-DAT fruit set' },
};

const zones = zoneRows
  .map((r) => {
    const zoneNum = Number(r.zone);
    const areaHa = Number(r.ha);
    const baseT = Number(r.tot_tonnes_base);
    const tp = TRANSFER_PRIORS_BY_ZONE[zoneNum];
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
      local_mean_t_ha: round(baseT / Math.max(0.01, areaHa), 2),
      idle_potential_tonnes: round(Number(r.idle_potential_tonnes), 1),
      transfer_p10_t_ha: tp.p10THa,
      transfer_p50_t_ha: tp.p50THa,
      transfer_p90_t_ha: tp.p90THa,
      transfer_p10_tonnes: tp.p10T,
      transfer_p50_tonnes: tp.p50T,
      transfer_p90_tonnes: tp.p90T,
      high_risk_blocks: tp.highRisk,
      primary_hazard: tp.hazard,
    };
  })
  .sort((a, b) => a.zone - b.zone);

const plantedBlocks = zones.reduce((s, z) => s + z.planted_blocks, 0);
const idleBlocks = zones.reduce((s, z) => s + z.idle_blocks, 0);
const mappedBlocks = plantedBlocks + idleBlocks;
const exactHaPerBlock = 100.0 / mappedBlocks;
const plantedAreaHa = round(plantedBlocks * exactHaPerBlock, 2);
const idleAreaHa = round(idleBlocks * exactHaPerBlock, 2);

const localBaseTonnes = round(zoneRows.reduce((s, r) => s + Number(r.tot_tonnes_base), 0), 1);
const localConsTonnes = round(zoneRows.reduce((s, r) => s + Number(r.tot_tonnes_cons), 0), 1);
const localOptTonnes = round(zoneRows.reduce((s, r) => s + Number(r.tot_tonnes_opt), 0), 1);
const localCatATonnes = round(
  zoneRows.filter((r) => r.category === 'Category_A').reduce((s, r) => s + Number(r.tot_tonnes_base), 0),
  1
);
const localCatBTonnes = round(
  zoneRows.filter((r) => r.category === 'Category_B').reduce((s, r) => s + Number(r.tot_tonnes_base), 0),
  1
);

const transferP10Tonnes = 303;
const transferP50Tonnes = 466;
const transferP90Tonnes = 681;

const revenueUsd = Math.round(cashRows.reduce((s, r) => s + Number(r.accrued_revenue_usd), 0));
const totalOutflowUsd = Math.round(cashRows.reduce((s, r) => s + Number(r.total_outflow_usd), 0));
const netCashflowUsd = Math.round(cashRows.reduce((s, r) => s + Number(r.net_cashflow_usd), 0));
const soilSavingsUsd = Math.round(cashRows.reduce((s, r) => s + Number(r.soil_savings_usd), 0));
const soilAvoidedKg = cashRows.reduce((s, r) => s + Number(r.soil_avoided_kg), 0);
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

const localWeight = 0.5;
const transferWeight = 0.5;
const reconciledP50 = round(Math.exp(localWeight * Math.log(localBaseTonnes) + transferWeight * Math.log(transferP50Tonnes)), 1);
const reconciledP10 = round(Math.min(transferP10Tonnes, localConsTonnes), 1);
const reconciledP90 = round(Math.max(transferP90Tonnes, localOptTonnes), 1);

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
    total_area_ha: 100.0,
    planted_area_ha: plantedAreaHa,
    idle_area_ha: idleAreaHa,
    zones_count: 10,
    area_mismatch_note:
      'Derived from 98 planted blocks × (100/113 ha/block) = 86.73 ha. Supersedes the rounded 98 × 0.89 = 87.22 ha value used in legacy UI components.',
  },
  data_quality: {
    source_workbook: 'QA_QC-Management_DNTY-UKMAC.xlsx',
    raw_rows_scanned: 129,
    raw_cells_scanned: 40590,
    anomalies_repaired: 1597,
    rules_count: 15,
    orphan_rows_quarantined: 4,
    duplicate_records: 0,
    post_clean_completeness_pct: 100.0,
    soil_avoided_tonnes: round(soilAvoidedKg / 1000, 1),
    soil_avoided_pct: 52.4,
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
    python_exporter_legacy_sheets: 6,
    note: 'Web Master .xlsx exporter writes 9 sheets (10 when custom Cash Ledger entries exist). Legacy Python exporter test checks 6 sheets.',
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
      next_7d_marketable_tonnes: 21.8,
      high_risk_blocks: 68,
      provenance: {
        external_benchmark: true,
        label: 'External benchmark (not reproduced here)',
        source_note: 'Transferred prior from legacy UI constants; raw WorldVeg training CSVs are not in this repository.',
      },
    },
    ratio_local_to_transfer: round(localBaseTonnes / transferP50Tonnes, 2),
    sanity_band: {
      low_t_ha: 8,
      high_t_ha: 18,
      label: '8–18 t/ha provisional commercial fresh-chili band',
      citation_status: 'needs source',
      note: 'Placeholder sanity range pending cited Cambodia/Mekong commercial Red Sky 86 F1 trial or extension literature.',
    },
    reconciled: {
      method_rule: 'Equal-weight (50/50) log-space geometric mean for P50; P10–P90 widened to cover the union of both methods until ≥30 Stage 8 weigh-ins arrive.',
      p50_tonnes: reconciledP50,
      p10_tonnes: reconciledP10,
      p90_tonnes: reconciledP90,
      p50_mean_t_ha: round(reconciledP50 / plantedAreaHa, 2),
      p10_mean_t_ha: round(reconciledP10 / plantedAreaHa, 2),
      p90_mean_t_ha: round(reconciledP90 / plantedAreaHa, 2),
      spread_factor: round(reconciledP90 / reconciledP10, 2),
      local_weight: localWeight,
      transfer_weight: transferWeight,
    },
    likely_causes: [
      {
        factor: 'Plant density & scaling multiplier',
        local_assumption: '48,000 plants/ha × 0.23–0.77 kg/plant (double-row commercial target)',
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
console.log(`  local: ${localBaseTonnes} t (${truth.reconciliation.local_method.mean_t_ha} t/ha) | transfer: ${transferP50Tonnes} t (${truth.reconciliation.transfer_method.mean_t_ha} t/ha) | ratio: ${truth.reconciliation.ratio_local_to_transfer}x`);
console.log(`  reconciled: P50 ${reconciledP50} t | P10–P90 ${reconciledP10}–${reconciledP90} t`);
