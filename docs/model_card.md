# Model Card — DNTY 60-DAT Marketable Fruit Count (`dnty_mkt_fruits_et_nodate_sklearn_v1`)

> **Runtime Artifacts:** `public/artifacts/forest_model.json`, `public/artifacts/model_card.json`, `public/artifacts/metrics.json`, `public/artifacts/calibration.json`, `public/artifacts/feature_importance.json`, `public/artifacts/learning_curve.json`, and `public/artifacts/manifest.json` (`data_hash: c7118d4951ad5cb8`, `manifest_hash: 4b7c99e971978432`).
> **Inference Engine:** Pure TypeScript (`src/lib/forest.ts`) — zero Python server required at runtime.

## 1. Intended Use & Out-of-Scope Uses

- **Target:** `mkt_fruits_per_plant` (marketable fruit count per plant at 60 DAT).
- **Intended Use:** Pre-harvest fruit-set diagnostics and calibrated uncertainty communication (`P10–P90`) across Red Sky 86 blocks using **non-date ≤45 DAT agronomic scouting traits** (`s2_survival_pct`, `vigor_score_mean`, `height_cm_mean`, `canopy_avg_cm_mean`, `branches_mean`, `flowers_per_plant_mean`, `plants_flowering_pct`).
- **Out of Scope:**
  - Final packhouse tonnage guarantees (`0 / 98` planted blocks have actual Stage 8 scale weights).
  - Unobserved early zones **`Z01` and `Z02`** (`0` observed 60-DAT fruit samples).
  - Reproducing external WorldVeg trial metrics (raw WorldVeg CSVs and NASA POWER extracts are not present in this repository).

## 2. Validation Protocol & Dual CV Results (`n = 67`, `Z03–Z10`)

Every model is evaluated against dumb baselines using **two leak-resistant grouped schemes** with bootstrap 95% confidence intervals (`public/artifacts/metrics.json`):

1. **Leave-One-Zone-Out (LOZO) GroupKFold** across the 8 observed zones (`Z03–Z10`).
2. **Planting-Week GroupKFold** blocking same-week transplant cohorts together.

### A. LOZO GroupKFold (Spatial / Cross-Zone Generalization)

| Model | R² (95% CI) | MAE (95% CI) | RMSE (95% CI) | Bias | Within ±15% | Within ±1.5 t/ha | Beats Baseline? |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Naive Global Median** | -0.212 (-0.335, -0.176) | **7.35** (6.14, 8.54) | **8.97** (7.54, 10.43) | +0.91 | 22.4% | 7.5% | Baseline |
| **Naive Global Mean** | -0.233 (-0.349, -0.198) | 7.43 (6.22, 8.64) | 9.04 (7.64, 10.48) | +0.22 | 22.4% | 9.0% | Baseline |
| **Zone Mean Fallback** | -0.233 (-0.349, -0.198) | 7.43 (6.22, 8.64) | 9.04 (7.64, 10.48) | +0.22 | 22.4% | 9.0% | Baseline |
| **ExtraTrees (No Date Shortcut)** *(active)* | -0.488 (-0.783, -0.308) | 7.71 (6.24, 9.15) | 9.94 (8.23, 11.50) | +0.30 | 26.9% | 17.9% | **No** (`-3.8%` MAE vs. mean) |
| **ExtraTrees (+ `planting_doy` Ablation)** | -0.750 (-1.121, -0.512) | 8.33 (6.69, 9.83) | 10.77 (8.92, 12.29) | +0.69 | 25.4% | 13.4% | **No** (worse cross-zone) |

### B. Planting-Week GroupKFold (Temporal Cohort Holdout)

| Model | R² (95% CI) | MAE (95% CI) | RMSE (95% CI) | Bias | Within ±15% | Within ±1.5 t/ha | Beats Baseline? |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Naive Global Mean** | -0.063 (-0.158, -0.038) | 6.91 (5.76, 8.05) | 8.39 (7.06, 9.76) | -0.00 | 17.9% | 11.9% | Baseline |
| **ExtraTrees (No Date Shortcut)** *(active)* | -0.120 (-0.376, +0.063) | **6.66** (5.37, 8.02) | 8.62 (7.05, 10.04) | -0.45 | **29.9%** | 13.4% | **Yes (MAE & ±15%)** |
| **ExtraTrees (+ `planting_doy`)** | -0.067 (-0.325, +0.125) | 6.48 (5.20, 7.78) | 8.41 (6.80, 9.79) | -0.22 | 31.3% | 14.9% | Diagnostic only |

> **Plain-language takeaway:** On unseen irrigation zones (`LOZO`), the current 67-block local model **does not yet beat** predicting the farm median (`MAE 7.71` vs. `7.35 fruits/plant`). More local blocks and real Stage 8 packhouse scale weights are required before trusting the ML model as a point estimator over conservative baseline averages.

## 3. Forecast vs. Nowcast Separation (`data/processed/cv_metrics.csv`)

Legacy `src/pipeline/yield_model.py` mixed early forecasts with mid-season nowcasts under random 5-fold `KFold`. This upgrade separates them strictly:

- **Forecast (≤45 DAT features only — real predictive claim):**
  - Active LOZO ExtraTrees (no date shortcut): `R² -0.488`, `MAE 7.71 fruits/plant`.
  - Legacy Cat A H1 Early: `R² 0.478` (`n = 37`, MAE `4.58`), H2 Decomposed: `R² 0.236` (`n = 22`, MAE `9.38`).
  - Legacy Cat B H1 Early: `R² 0.583` (`n = 30`, MAE `2.15`), H2 Decomposed: `R² 0.452` (`n = 23`, MAE `4.52`).
- **Nowcast (uses observed 60-DAT fruit count — NEVER presented as forecast skill):**
  - Legacy Cat A H3: `R² 0.900` (`n = 22`, MAE `3.36 cm³/plant`).
  - Legacy Cat B H3: `R² 0.995` (`n = 23`, MAE `0.41 cm³/plant`) — high R² mostly reflects multiplying an observed 60-DAT count by a predicted per-fruit volume (`SFV`).

## 4. Conformal P10–P90 Uncertainty Calibration (`public/artifacts/calibration.json`)

- **Method:** Leave-One-Zone-Out split-conformal signed residual quantiles (`actual - predicted`).
- **Signed residual quantiles:** `q10 = -12.125`, `q50 = +0.159`, `q90 = +15.167` fruits/plant.
- **Aggregate empirical OOF coverage:** **79.1%** vs. **80.0%** nominal target (**within ±8 pp**).
- **Per-zone coverage breakdown (small samples — handle with caution):**

| Zone | `n` | Empirical P10–P90 Coverage | Gap vs. 80% | Mean Bias (fruits/plant) | MAE | Within ±8 pp? |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Z03 | 6 | 100.0% | +20.0 pp | +0.20 | 2.63 | No (wide) |
| Z04 | 5 | 100.0% | +20.0 pp | -0.76 | 1.12 | No (wide) |
| Z05 | 8 | 100.0% | +20.0 pp | -1.33 | 3.13 | No (wide) |
| Z06 | 11 | 100.0% | +20.0 pp | +0.34 | 3.84 | No (wide) |
| Z07 | 11 | 72.7% | -7.3 pp | +6.45 | 9.74 | **Yes** |
| Z08 | 6 | 83.3% | +3.3 pp | -11.05 | 11.05 | **Yes** |
| Z09 | 12 | 66.7% | -13.3 pp | +11.63 | 11.63 | **No (under-covers)** |
| Z10 | 8 | **25.0%** | **-55.0 pp** | **-14.36** | **14.36** | **No (severe under-coverage)** |

## 5. `planting_doy` Confounding Audit (`public/artifacts/feature_importance.json`)

- In legacy `data/processed/feature_importance.csv`, `planting_doy` carried **82.24%** of Category B importance.
- **Grouped within-zone permutation test:** shuffling `planting_doy` globally increases MAE by `1.254` fruits/plant, whereas shuffling `planting_doy` *within* each zone increases MAE by only `0.222` — an **82.3% drop**. Similarly, `branches_mean` drops `71.4%` (`1.782 → 0.509`) and `vigor_score_mean` drops `71.8%` (`0.688 → 0.194`).
- **Planting-week × zone cross-tabulation:** blocks were transplanted sequentially by zone (`2026-W27–W28`: Z09/Z10 → `W30–W31`: Z07/Z08 → `W32–W34`: Z04/Z05/Z06 → `W35–W36`: Z03/Z05).
- **Finding:** `planting_doy` is heavily confounded with zone identity, soil/drainage, and seasonal weather. It **cannot** support causal claims about optimal transplant timing and is therefore excluded from the active browser forest.

## 6. Learning Curve & Retraining Threshold (`public/artifacts/learning_curve.json`)

| Blocks (`n`) | 12 | 20 | 30 | 40 | 50 | 60 | 67 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **CV MAE (fruits/plant)** | 7.01 ± 1.90 | 7.59 ± 0.86 | 7.54 ± 0.56 | 7.86 ± 0.44 | 7.85 ± 0.60 | 7.65 ± 0.39 | 7.71 ± 0.00 |
| **CV R²** | -0.525 | -0.469 | -0.459 | -0.528 | -0.524 | -0.468 | -0.488 |

Because error plateaus with only 67 60-DAT observations and zero packhouse harvest weights, the Stage 8 retraining readiness bar is set at **`retraining_threshold_blocks = 30`** verified packhouse weigh-ins (preferably spanning ≥5 zones).

## 7. External Benchmarks — `External benchmark (not reproduced here)`

Raw WorldVeg multi-genotype CSVs and NASA POWER climate extracts are **not** bundled in this repository. Accordingly, `ml/worldveg/train_models.py` refuses to synthesize stand-in data (`worldveg_raw_csv_present: false`, `external_benchmark: true`) and the following legacy reference numbers carry an explicit **`External benchmark (not reproduced here)`** badge everywhere in the UI:

- **Model 1 (Pod Weight):** WorldVeg `N = 899`, `R² = 0.97`, `RMSE = 0.41 g` — *External benchmark (not reproduced here)*.
- **Model 2 (Early 60-DAT Fruits/Plant):** DNTY + NASA POWER `N = 66`, `R² = 0.69` — *External benchmark (not reproduced here)*.
- **Model 3 (Tuned Extra Trees Yield):** WorldVeg `N = 899`, Test `R² = 0.948`, CV `R² = 0.9344`, MAE `1,110 kg/ha` — *External benchmark (not reproduced here)*.

## 8. Failure Modes & Offline Reproduction

- **Known failure modes:** Extreme high-yielding blocks (`Z09`: +11.63 bias, `A02`/`A15–A17` above P90) and severe clay waterlogging blocks (`Z08`/`Z10`: -11.05 / -14.36 bias, `Z10` 25% coverage) systematically violate uniform homoscedastic residuals.
- **Reproduce all artifacts offline and verify TypeScript parity (`< 1e-6` over 200 samples):**

```bash
pip install -r ml/requirements.txt
python3 ml/run_all.py
npx vitest run src/lib/forest.test.ts
```
