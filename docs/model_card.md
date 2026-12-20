# Model Card — DNTY 60-DAT Marketable Fruit Count (`dnty_mkt_fruits_et_nodate_v1`)

> **Runtime Artifact:** `public/artifacts/forest_model.json` & `public/artifacts/model_card.json`
> **Inference Engine:** Pure TypeScript (`src/lib/forest.ts`) — zero Python server required at runtime.

## 1. Intended Use & Scope

- **Target:** `mkt_fruits_per_plant` (marketable fruit count per plant at 60 DAT).
- **Intended Use:** Pre-harvest fruit-set diagnostics and calibrated uncertainty communication (`P10–P90`) across Red Sky 86 blocks using **non-date early agronomic scouting traits** (`s2_survival_pct`, `vigor_score_mean`, `height_cm_mean`, `canopy_avg_cm_mean`, `branches_mean`, `flowers_per_plant_mean`, `plants_flowering_pct`).
- **Out of Scope:**
  - Final packhouse tonnage guarantees (`0 / 98` planted blocks have actual Stage 8 scale weights).
  - Unobserved zones **`Z01` and `Z02`** (`0` observed 60-DAT fruit samples).
  - Reproducing external WorldVeg trial metrics (raw WorldVeg CSVs are not present in this repository).

## 2. Leakage Audit & Shortcut Feature Finding

1. Legacy `src/pipeline/yield_model.py` evaluated Category A/B models using random `KFold(shuffle=True)`, mixing blocks from the same irrigation zone across train and test folds.
2. In `data/processed/feature_importance.csv`, `planting_doy` (cohort transplant date) accounted for **82.24%** of Category B feature importance — a classic temporal/zone shortcut risk.
3. This Phase 2 artifact enforces **Leave-One-Zone-Out (LOZO) GroupKFold** across the 8 observed zones (`Z03–Z10`, `n = 67`) and **excludes `planting_doy`** from the active browser forest.

## 3. Reproduced Metrics (Strict LOZO GroupKFold, `n = 67`)

| Model | Validation Scheme | R² | MAE (fruits/plant) | RMSE | Verdict |
|---|---|---:|---:|---:|---|
| **Naive Global Median** | LOZO GroupKFold (Z3–Z10) | **-0.212** | **7.35** | **8.97** | Best point baseline under cross-zone holdout |
| **Naive Global Mean** | LOZO GroupKFold (Z3–Z10) | -0.233 | 7.43 | 9.04 | Standard mean baseline |
| **ExtraTrees (No Date Shortcut)** | LOZO GroupKFold (Z3–Z10) | **-0.407** | **7.60** | 9.66 | Browser-active JSON forest; does **not** beat mean/median yet |
| **ExtraTrees (+ `planting_doy` Ablation)** | LOZO GroupKFold (Z3–Z10) | **-0.696** | **8.27** | 10.61 | Worse cross-zone generalization |

## 4. Conformal P10–P90 Uncertainty Calibration

- **Method:** Signed out-of-fold residual quantiles (`actual - predicted`) across LOZO folds.
- **Signed residual quantiles:** `q10 = -11.913`, `q90 = +14.350` fruits/plant.
- **Empirical OOF coverage:** **79.1%** (nominal **80%** target).

## 5. Forecast vs. Nowcast Separation (`data/processed/cv_metrics.csv`)

- **Early Forecasts (H1 / H2):** Cat A H1 `R² 0.478`, H2 `R² 0.236`; Cat B H1 `R² 0.583`, H2 `R² 0.452` (legacy random KFold).
- **Mid-Season Nowcasts (H3):** Cat A `R² 0.900`, Cat B `R² 0.995` — **uses observed 60-DAT fruit counts** and must never be presented as an early-season forecast.

## 6. Reproducing Offline

```bash
# Offline Python (scikit-learn)
pip install -r ml/requirements.txt
python3 ml/train_models.py && python3 ml/export_forest_json.py

# Deterministic standalone Node regeneration (matches schema 1.0.0)
npm run generate:models
```
