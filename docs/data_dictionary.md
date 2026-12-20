# Data Dictionary — Red Sky 86 Artifacts, Estate Tables & Import Schemas

This reference documents every versioned JSON artifact, estate block table, daily CSV/XLSX import schema, and Stage 8 local store consumed by the React 19 + TypeScript application.

## 1. Versioned Runtime Artifacts (`public/artifacts/`)

| Artifact | Producer | Key Fields & Description |
| :--- | :--- | :--- |
| `truth.json` | `npm run generate:truth` | Single source of truth validated by `TruthArtifactSchema` (`src/lib/truthSchema.ts`). Contains `schema_version`, `generated_at`, `pipeline_git_sha`, `data_hash`, `farm` (area, block counts, densities), `data_quality`, `external_benchmarks` (Models 1–3 flagged `external_benchmark: true`), `local_cv_metrics`, `feature_importance`, `cashflow_baseline_csv`, `workbook` (9 base / 10 w/ ledger), `reconciliation` (`local_method`, `transfer_method`, `sanity_band`, `reconciled`, `likely_causes`, `cashflow_impact`), and `zones` (`Z01–Z10`). |
| `model_card.json` | `python3 ml/run_all.py` | Metadata, intended use, out-of-scope uses, `data_provenance` (`local_obs_60dat: 67`, `local_obs_75dat: 45`, `local_actual_harvest_weighed: 0`), `leakage_audit`, `primary_metrics`, `baseline_comparison`, `calibration_bins`, and `oof_points`. |
| `metrics.json` | `python3 ml/run_all.py` | `metrics.lozo` and `metrics.planting_week_cv` objects with `r2`, `mae`, `rmse`, `bias`, `within_15_pct`, `within_1_5_t_ha_pct` and each metric's bootstrap 95% CI (`*_ci95`). Also includes `beats_lozo_baselines`, `beats_week_baseline`, `worldveg_status`, and `repo_cv_rows`. |
| `calibration.json` | `python3 ml/run_all.py` | `conformal_residuals` (`q10_signed`, `q50_signed`, `q90_signed`, `nominal_coverage_pct`, `empirical_oof_coverage_pct`, `within_8pp_target`), `zone_coverage` per zone (`Z03–Z10`), and quantile `calibration_bins`. |
| `feature_importance.json` | `python3 ml/run_all.py` | `grouped_permutation_importance` (`global_perm_mae_delta`, `within_zone_perm_mae_delta`, `confounded_drop_pct`), `partial_dependence` curves, and `planting_week_zone_crosstab`. |
| `learning_curve.json` | `python3 ml/run_all.py` | `retraining_threshold_blocks` (`30`) and `points[]` (`n_blocks`, `cv_mae`, `cv_mae_std`, `cv_r2`). |
| `forest_model.json` / `models/dnty_et_nodate.json` | `ml/export_forest_json.py` | Compact decision-tree forest (`features`, `trees[]` with split `f`/`thr`/`l`/`r` or leaf `v`/`n` nodes, conformal quantiles, training medians/ranges) executed directly in `src/lib/forest.ts`. |
| `models/parity_200.json` | `ml/export_forest_json.py` | 200 test feature vectors and exact scikit-learn predictions asserted within `1e-6` by `src/lib/forest.test.ts`. |
| `manifest.json` | `python3 ml/run_all.py` | `manifest_hash` (16-hex SHA-256 over all artifact JSONs) plus per-file `sha256`, `sha256_short`, and `bytes`. Displayed in the sidebar footer and cited by Copilot answers. |

## 2. Estate Block Table (`src/data/blocksRaw.ts`)

113 mapped blocks (`98` planted, `15` idle) across zones `Z01–Z10` (`total_area_ha = 100.0`, `ha_per_block_exact = 100/113 ≈ 0.884956`, fixture rounded `0.885 ha`).

| Column | Type | Unit / Domain | Notes |
| :--- | :--- | :--- | :--- |
| `id` | string | `A01`–`B57` | Unique block identifier (optional trailing `*` for flagged layout IDs). |
| `zone` | int | `1–10` | Irrigation zone (`Z01–Z10`). |
| `category` | `'A' \| 'B'` | Cohort | Field planting block group (`A` or `B`). |
| `status` | `'planted' \| 'idle'` | Status | 98 planted active, 15 idle reserve. |
| `plantingDate` | string | `YYYY-MM-DD` or `""` | Transplant date (`""` for idle blocks). |
| `areaHa` | number | ha | `0.885` ha/block in fixture (`100/113` exact constant in `truth.json`). |
| `survivalPct` | number | `%` (`0–100`) | Establishment plant survival percentage. |
| `survivalBand` | string | Label | Survival tier (`IDLE`, etc.). |
| `mktFruits` | number | fruits/plant | 60-DAT marketable fruit count (`0` for idle/unobserved). |
| `sfvCm3` | number | cm³/fruit | Single-fruit cone volume estimate. |
| `yriPct` | number | `%` | Yield realization index multiplier. |
| `kgPerPlantBase` | number | kg/plant | Decomposed plant-level cumulative yield basis (Method A). |
| `harvestKgBase` | number | kg | Block-level Method A total forecast. |
| `forecastTier` / `tierCode` | string | Tier | Human-readable tier and compact code. |
| `qcIssues` / `flagged` | int / bool | QA/QC | Count of repaired anomalies and manual-review flag. |
| `youngFruits`, `heightCm`, `vigor`, `fruitShapeTttPct` | number \| null | Traits | Scouting trait observations (nullable). |
| `harvestStart` / `harvestEnd` | string | `YYYY-MM-DD` | Scheduled harvest window. |

## 3. Daily CSV / XLSX Import Schema (`src/utils/xlsxExport.ts` & `src/lib/dataTrust.ts`)

| Column | Required? | Valid Range / Rule | Severity on Violation |
| :--- | :---: | :--- | :--- |
| `block_id` | Yes | Matches `/^[AB]\d{2}\*?$/` | Critical |
| `date` | Optional | `YYYY-MM-DD` (`scout_date`, `harvest_date` accepted; never confused with `dat`) | Warning |
| `zone` | Optional | Integer `1–10` (defaults to `1` in preview if omitted) | — |
| `dat` | Optional | `0–180` days after transplant | Critical |
| `canopy_height_cm` | Optional | `5–160` cm | Critical |
| `stem_diameter_mm` | Optional | `1–35` mm | Critical |
| `survival_pct` | Optional | `0–100`% (`< 75%` triggers nursery QA warning) | Critical / Warning |
| `pest_pct` | Optional | `0–100`% (`>= 60%` triggers IPM scouting warning) | Critical / Warning |
| `soil_moisture_pct` | Optional | `0–100`% (clamped) | — |
| `mkt_fruits` | Optional | `0–65` fruits/plant (`> 65` flagged physiological outlier) | Warning |
| `actual_harvest_kg` | Optional | `>= 0` kg (negative rejected) | Critical |
| `grade_a_pct` | Optional | `0–100`% (clamped) | — |

## 4. Stage 8 Calibration Stores (`redsky86_stage8_v1` IndexedDB / Firestore adapter)

- **`weighins`**: keyed by `blockId` (`actualHarvestKg > 0`, `harvestDate`, optional `pickerCrew`, `grade`, `notes`, `updatedAt`, `source: 'manual' | 'csv' | 'sample'`, `synced`).
- **`frozen_snapshots`**: keyed by `snapshotId` (`label`, `frozenAt`, `dataHash`, `integrityHash`, `blockCount`, `totalP10Tonnes`, `totalP50Tonnes`, `totalP90Tonnes`, `forecasts[]`).
- **`meta`**: stores `activeSnapshotId` and `calibrationParams` (`priorKappa`, `zoneKappa`, `ewmaLambda`, `ewmaControlL`, `nominalCoverage`).
