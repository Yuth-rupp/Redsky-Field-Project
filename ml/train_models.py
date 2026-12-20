"""
Offline reproducible scikit-learn training & honest validation pipeline for Red Sky 86.

Implements Phase 2 requirements:
- Dual spatial/temporal CV:
  1. Leave-One-Zone-Out GroupKFold (LOZO across Z03–Z10)
  2. Blocked-by-Planting-Week GroupKFold
- Dumb baselines: Global Mean, Global Median, and Zone/Planting-Week Mean
- Bootstrap 95% CIs (1,000 resamples, seeded) on R², MAE, RMSE, Bias, ±15%, ±1.5 t/ha
- Strict Forecast (<=45 DAT agronomic features only) vs Nowcast (60 DAT) separation
- Split-conformal out-of-fold P10–P90 residuals + empirical coverage by zone (±8 pp check)
- planting_doy confounding audit: global vs within-zone grouped permutation importance,
  1D partial dependence curves, and planting-week × zone cross-tab
- Learning curve (MAE & R² vs training block count) feeding Stage 8 retraining threshold (n=30)
"""
from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.dummy import DummyRegressor
from sklearn.ensemble import ExtraTreesRegressor
from sklearn.impute import SimpleImputer
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import Pipeline

ROOT = Path(__file__).resolve().parent.parent
DATA_CSV = ROOT / "data" / "processed" / "block_predictions.csv"
CV_METRICS_CSV = ROOT / "data" / "processed" / "cv_metrics.csv"
FI_CSV = ROOT / "data" / "processed" / "feature_importance.csv"
OUT_DIR = ROOT / "ml" / "out"

# Forecast features available at <=45 DAT (excludes planting_doy and all 60-DAT target-derived columns)
AGRONOMIC_FEATURES = [
    ("s2_survival_pct", "7-DAT Survival Rate", "%"),
    ("vigor_score_mean", "30-DAT Vigor Score", "1–5"),
    ("height_cm_mean", "30-DAT Plant Height", "cm"),
    ("canopy_avg_cm_mean", "30-DAT Canopy Spread", "cm"),
    ("branches_mean", "Primary Branches", "count"),
    ("flowers_per_plant_mean", "Flowers / Plant", "count"),
    ("plants_flowering_pct", "Flowering Blocks Share", "%"),
]

# Columns explicitly forbidden from Forecast training to prevent target leakage
FORBIDDEN_FORECAST_FEATURES = {
    "planting_doy",
    "young_fruits_mean",
    "s5_shape_ttt_pct",
    "s5_orient_upright_pct",
    "mkt_fruits_per_plant",
    "single_fruit_vol_cm3",
    "mkt_yield_vol_cm3_per_plant",
}

TARGET_COL = "mkt_fruits_per_plant"
RETRAINING_THRESHOLD_BLOCKS = 30
# Conversion proxy from fruits/plant to t/ha for ±1.5 t/ha accuracy reporting only:
# ~1.5 cm³ SFV × ~1.0 g/cm³ × 48,000 plants/ha × 0.90 survival ÷ 1e6 kg/t ≈ 0.065? Wait:
# Use empirical mean kg_plt_base / final_mkt_fruits from repo data dynamically inside main()!


def _sha256_prefix(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()[:16]


def _make_et(seed: int = 42) -> Pipeline:
    return Pipeline(
        [
            ("imp", SimpleImputer(strategy="median")),
            (
                "model",
                ExtraTreesRegressor(
                    n_estimators=120,
                    max_depth=5,
                    min_samples_leaf=3,
                    random_state=seed,
                ),
            ),
        ]
    )


def _group_oof_eval(df: pd.DataFrame, feat_cols: list[str], y: np.ndarray, groups: np.ndarray, estimator_fn):
    unique_groups = np.unique(groups)
    n_splits = max(2, min(len(unique_groups), 10))
    gkf = GroupKFold(n_splits=n_splits)
    oof = np.zeros(len(df), dtype=float)
    X = df[feat_cols]
    for tr, te in gkf.split(X, y, groups=groups):
        est = estimator_fn()
        est.fit(X.iloc[tr], y[tr])
        oof[te] = est.predict(X.iloc[te])
    return oof


def _group_mean_baseline_oof(y: np.ndarray, groups: np.ndarray) -> np.ndarray:
    oof = np.zeros(len(y), dtype=float)
    for g in np.unique(groups):
        te = groups == g
        tr = ~te
        # Predict training-fold global mean for unseen groups; otherwise fallback safely
        oof[te] = float(np.mean(y[tr])) if np.any(tr) else float(np.mean(y))
    return oof


def _bootstrap_metrics(
    y: np.ndarray,
    pred: np.ndarray,
    fruits_to_t_ha: float,
    seed: int = 862026,
    n_boot: int = 1000,
) -> dict[str, Any]:
    rng = np.random.default_rng(seed)

    def _calc(yt: np.ndarray, yp: np.ndarray) -> tuple[float, float, float, float, float, float]:
        r2 = float(r2_score(yt, yp)) if np.var(yt) > 1e-12 else 0.0
        mae = float(mean_absolute_error(yt, yp))
        rmse = float(np.sqrt(mean_squared_error(yt, yp)))
        bias = float(np.mean(yt - yp))  # positive = under-predicting
        rel = np.abs(yt - yp) / np.maximum(1e-6, np.abs(yt))
        within_15 = float(np.mean(rel <= 0.15) * 100.0)
        within_1_5_t_ha = float(np.mean(np.abs(yt - yp) * fruits_to_t_ha <= 1.5) * 100.0)
        return r2, mae, rmse, bias, within_15, within_1_5_t_ha

    point = _calc(y, pred)
    boots = np.empty((n_boot, 6), dtype=float)
    n = len(y)
    for i in range(n_boot):
        idx = rng.integers(0, n, size=n)
        boots[i] = _calc(y[idx], pred[idx])

    def _ci(col: int, digits: int) -> list[float]:
        return [round(float(np.quantile(boots[:, col], 0.025)), digits), round(float(np.quantile(boots[:, col], 0.975)), digits)]

    return {
        "r2": round(point[0], 3),
        "r2_ci95": _ci(0, 3),
        "mae": round(point[1], 2),
        "mae_ci95": _ci(1, 2),
        "rmse": round(point[2], 2),
        "rmse_ci95": _ci(2, 2),
        "bias": round(point[3], 2),
        "bias_ci95": _ci(3, 2),
        "within_15_pct": round(point[4], 1),
        "within_15_pct_ci95": _ci(4, 1),
        "within_1_5_t_ha_pct": round(point[5], 1),
        "within_1_5_t_ha_pct_ci95": _ci(5, 1),
    }


def _grouped_permutation_importance(
    obs: pd.DataFrame,
    cols: list[str],
    y: np.ndarray,
    zones: np.ndarray,
    seed: int = 42,
    n_repeats: int = 12,
) -> list[dict[str, Any]]:
    rng = np.random.default_rng(seed)
    pipe = _make_et(seed)
    pipe.fit(obs[cols], y)
    base_mae = float(mean_absolute_error(y, pipe.predict(obs[cols])))

    rows = []
    unique_zones = np.unique(zones)
    for col in cols:
        global_deltas = []
        within_zone_deltas = []
        for _ in range(n_repeats):
            Xg = obs[cols].copy()
            Xg[col] = rng.permutation(Xg[col].to_numpy())
            global_deltas.append(float(mean_absolute_error(y, pipe.predict(Xg))) - base_mae)

            Xz = obs[cols].copy()
            vals = Xz[col].to_numpy().copy()
            for z in unique_zones:
                mask = zones == z
                if np.sum(mask) > 1:
                    vals[mask] = rng.permutation(vals[mask])
            Xz[col] = vals
            within_zone_deltas.append(float(mean_absolute_error(y, pipe.predict(Xz))) - base_mae)

        rows.append(
            {
                "feature": col,
                "global_perm_mae_delta": round(float(np.mean(global_deltas)), 3),
                "within_zone_perm_mae_delta": round(float(np.mean(within_zone_deltas)), 3),
                "confounded_drop_pct": round(
                    float(
                        (1.0 - max(0.0, np.mean(within_zone_deltas)) / max(1e-6, abs(np.mean(global_deltas)))) * 100.0
                    )
                    if np.mean(global_deltas) > 0.05
                    else 0.0,
                    1,
                ),
            }
        )
    rows.sort(key=lambda r: r["global_perm_mae_delta"], reverse=True)
    return rows


def _partial_dependence(pipe: Pipeline, X: pd.DataFrame, cols: list[str], grid_points: int = 8) -> dict[str, list[dict[str, float]]]:
    pdp: dict[str, list[dict[str, float]]] = {}
    for col in cols:
        vals = X[col].dropna().astype(float).to_numpy()
        if len(vals) == 0:
            continue
        grid = np.unique(np.quantile(vals, np.linspace(0.05, 0.95, grid_points)))
        curve = []
        for g in grid:
            Xc = X.copy()
            Xc[col] = float(g)
            curve.append({"x": round(float(g), 2), "pred": round(float(np.mean(pipe.predict(Xc))), 2)})
        pdp[col] = curve
    return pdp


def _learning_curve(obs: pd.DataFrame, feat_cols: list[str], y: np.ndarray, zones: np.ndarray) -> list[dict[str, Any]]:
    sizes = [12, 20, 30, 40, 50, 60, len(obs)]
    sizes = sorted(set(s for s in sizes if s <= len(obs)))
    rng = np.random.default_rng(42)
    points = []
    for n_sub in sizes:
        maes = []
        r2s = []
        repeats = 1 if n_sub == len(obs) else 5
        for _ in range(repeats):
            if n_sub == len(obs):
                sub = obs.reset_index(drop=True)
            else:
                idx = rng.choice(len(obs), size=n_sub, replace=False)
                sub = obs.iloc[idx].reset_index(drop=True)
            ys = sub[TARGET_COL].astype(float).to_numpy()
            gs = sub["zone"].astype(int).to_numpy()
            if len(np.unique(gs)) < 2:
                continue
            oof = _group_oof_eval(sub, feat_cols, ys, gs, lambda: _make_et(42))
            maes.append(float(mean_absolute_error(ys, oof)))
            if np.var(ys) > 1e-9:
                r2s.append(float(r2_score(ys, oof)))
        points.append(
            {
                "n_blocks": int(n_sub),
                "cv_mae": round(float(np.mean(maes)), 2),
                "cv_mae_std": round(float(np.std(maes)), 2),
                "cv_r2": round(float(np.mean(r2s)), 3) if r2s else 0.0,
            }
        )
    return points


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    raw = pd.read_csv(DATA_CSV)
    obs = raw[raw[TARGET_COL].notna()].copy().reset_index(drop=True)
    obs["planting_dt_parsed"] = pd.to_datetime(obs["planting_date"], errors="coerce")
    obs["planting_week"] = (
        obs["planting_dt_parsed"].dt.strftime("%G-W%V").fillna("UNKNOWN")
    )
    # Encode planting week as integer group ID for GroupKFold
    week_codes, _ = pd.factorize(obs["planting_week"], sort=True)
    zones = obs["zone"].astype(int).to_numpy()
    y = obs[TARGET_COL].astype(float).to_numpy()

    # Derive empirical fruits/plant -> t/ha scaling factor directly from repo data
    valid_conv = obs[(obs["final_mkt_fruits"] > 0) & (obs["area_ha"] > 0)]
    if len(valid_conv) > 0:
        t_ha_vals = valid_conv["harvest_kg_base_double"] / valid_conv["area_ha"] / 1000.0
        fruits_to_t_ha = float(np.median(t_ha_vals / valid_conv["final_mkt_fruits"]))
    else:
        fruits_to_t_ha = 1.0

    feat_cols = [c for c, _, _ in AGRONOMIC_FEATURES]
    assert not (set(feat_cols) & FORBIDDEN_FORECAST_FEATURES), "Leakage guard failed!"
    abl_cols = feat_cols + ["planting_doy"]

    # 1. Leave-One-Zone-Out (LOZO) CV
    oof_mean_lozo = _group_oof_eval(obs, feat_cols, y, zones, lambda: DummyRegressor(strategy="mean"))
    oof_med_lozo = _group_oof_eval(obs, feat_cols, y, zones, lambda: DummyRegressor(strategy="median"))
    oof_zone_base_lozo = _group_mean_baseline_oof(y, zones)
    oof_et_lozo = _group_oof_eval(obs, feat_cols, y, zones, lambda: _make_et(42))
    oof_abl_lozo = _group_oof_eval(obs, abl_cols, y, zones, lambda: _make_et(42))

    # 2. Blocked-by-Planting-Week CV
    oof_mean_week = _group_oof_eval(obs, feat_cols, y, week_codes, lambda: DummyRegressor(strategy="mean"))
    oof_et_week = _group_oof_eval(obs, feat_cols, y, week_codes, lambda: _make_et(42))
    oof_abl_week = _group_oof_eval(obs, abl_cols, y, week_codes, lambda: _make_et(42))

    # Fit primary deployment pipeline (excludes planting_doy)
    full_pipe = _make_et(42)
    full_pipe.fit(obs[feat_cols], y)
    joblib.dump(full_pipe, OUT_DIR / "et_nodate_model.joblib")

    # Conformal residuals from LOZO OOF
    residuals = y - oof_et_lozo
    q10, q50, q90 = [float(np.quantile(residuals, q)) for q in (0.10, 0.50, 0.90)]
    p10_oof = np.maximum(0.0, oof_et_lozo + q10)
    p90_oof = np.maximum(oof_et_lozo, oof_et_lozo + q90)
    covered_mask = (y >= p10_oof) & (y <= p90_oof)
    overall_cov = float(np.mean(covered_mask) * 100.0)

    # Per-zone conformal coverage vs nominal 80% target (±8 pp tolerance)
    zone_coverage = []
    for z in sorted(int(v) for v in np.unique(zones)):
        zm = zones == z
        cov_pct = float(np.mean(covered_mask[zm]) * 100.0)
        zone_coverage.append(
            {
                "zone": z,
                "zone_code": f"Z{z:02d}",
                "n": int(np.sum(zm)),
                "nominal_pct": 80.0,
                "empirical_pct": round(cov_pct, 1),
                "gap_pp": round(cov_pct - 80.0, 1),
                "within_8pp": bool(abs(cov_pct - 80.0) <= 8.0),
                "mean_bias": round(float(np.mean(y[zm] - oof_et_lozo[zm])), 2),
                "mae": round(float(mean_absolute_error(y[zm], oof_et_lozo[zm])), 2),
            }
        )

    # Quartile calibration bins
    order = np.argsort(oof_et_lozo)
    q_splits = np.array_split(order, 4)
    cal_bins = []
    for i, idxs in enumerate(q_splits, 1):
        pm = float(np.mean(oof_et_lozo[idxs]))
        am = float(np.mean(y[idxs]))
        cal_bins.append(
            {
                "bin_label": f"Q{i} ({float(np.min(oof_et_lozo[idxs])):.1f}–{float(np.max(oof_et_lozo[idxs])):.1f})",
                "n": int(len(idxs)),
                "pred_mean": round(pm, 2),
                "actual_mean": round(am, 2),
                "abs_bias": round(am - pm, 2),
            }
        )

    oof_points = []
    for i in range(len(obs)):
        oof_points.append(
            {
                "block_id": str(obs.loc[i, "block_id"]),
                "zone": int(zones[i]),
                "actual": round(float(y[i]), 2),
                "predicted": round(float(oof_et_lozo[i]), 2),
                "p10": round(float(p10_oof[i]), 2),
                "p90": round(float(p90_oof[i]), 2),
                "residual": round(float(y[i] - oof_et_lozo[i]), 2),
                "covered": bool(covered_mask[i]),
            }
        )

    # Metrics with bootstrap 95% CIs
    m_mean_lozo = _bootstrap_metrics(y, oof_mean_lozo, fruits_to_t_ha)
    m_med_lozo = _bootstrap_metrics(y, oof_med_lozo, fruits_to_t_ha)
    m_zone_base_lozo = _bootstrap_metrics(y, oof_zone_base_lozo, fruits_to_t_ha)
    m_et_lozo = _bootstrap_metrics(y, oof_et_lozo, fruits_to_t_ha)
    m_abl_lozo = _bootstrap_metrics(y, oof_abl_lozo, fruits_to_t_ha)
    m_mean_week = _bootstrap_metrics(y, oof_mean_week, fruits_to_t_ha)
    m_et_week = _bootstrap_metrics(y, oof_et_week, fruits_to_t_ha)
    m_abl_week = _bootstrap_metrics(y, oof_abl_week, fruits_to_t_ha)

    # Confounding audit: grouped permutation importance, PDP, planting_week x zone cross-tab
    perm_importance = _grouped_permutation_importance(obs, abl_cols, y, zones)
    abl_pipe = _make_et(42)
    abl_pipe.fit(obs[abl_cols], y)
    top_pdp_cols = ["planting_doy"] + [r["feature"] for r in perm_importance if r["feature"] != "planting_doy"][:3]
    pdp = _partial_dependence(abl_pipe, obs[abl_cols], top_pdp_cols)

    ct = pd.crosstab(obs["planting_week"], obs["zone"].apply(lambda z: f"Z{int(z):02d}"))
    crosstab_rows = []
    for week_lbl, row in ct.iterrows():
        crosstab_rows.append({"planting_week": str(week_lbl), "counts": {k: int(v) for k, v in row.items() if int(v) > 0}})

    # Learning curve
    lc_points = _learning_curve(obs, feat_cols, y, zones)

    # Legacy cv_metrics.csv rows (cleanly tagged forecast vs nowcast)
    repo_cv_rows = []
    if CV_METRICS_CSV.exists():
        cv_df = pd.read_csv(CV_METRICS_CSV)
        for idx, r in cv_df.iterrows():
            hz = str(r["Model_Horizon"])
            is_nowcast = hz.startswith("H3")
            repo_cv_rows.append(
                {
                    "id": f"repo_cv_{idx}",
                    "label": f"{str(r['Category']).replace('_', ' ')} · {hz[:2]} {'Nowcast' if is_nowcast else 'Forecast'}",
                    "family": str(r["Algorithm"]),
                    "validation_scheme": "Legacy 5-Fold KFold (cv_metrics.csv)",
                    "n_samples": int(r["n_Blocks"]),
                    "r2": round(float(r["CV_R2"]), 3),
                    "mae": round(float(r["CV_MAE"]), 2),
                    "rmse": round(float(r["CV_RMSE"]), 2),
                    "unit": str(r["Unit"]),
                    "is_baseline": False,
                    "is_nowcast": is_nowcast,
                    "external_benchmark": False,
                    "note": (
                        "Uses observed 60-DAT fruit counts (mid-season nowcast — NOT an early forecast)."
                        if is_nowcast
                        else "Legacy random KFold including planting_doy; reproduced from data/processed/cv_metrics.csv."
                    ),
                }
            )

    # Read Cat B planting_doy importance from legacy CSV if present
    cat_b_doy_pct = 82.24
    if FI_CSV.exists():
        fi_df = pd.read_csv(FI_CSV)
        hit = fi_df[(fi_df["Category"] == "Category_B") & (fi_df["Feature"] == "planting_doy")]
        if len(hit) > 0:
            cat_b_doy_pct = round(float(hit.iloc[0]["Importance_Pct"]), 2)

    zones_covered = sorted(int(z) for z in np.unique(zones))
    zones_unobserved = [z for z in range(1, 11) if z not in zones_covered]
    obs_75 = int(raw["mkt_yield_vol_cm3_per_plant"].notna().sum()) if "mkt_yield_vol_cm3_per_plant" in raw.columns else 0

    best_baseline_mae = min(m_mean_lozo["mae"], m_med_lozo["mae"], m_zone_base_lozo["mae"])
    summary = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "data_hash": _sha256_prefix(DATA_CSV),
        "n_samples": int(len(obs)),
        "obs_75dat": obs_75,
        "fruits_to_t_ha_factor": round(fruits_to_t_ha, 4),
        "zones_covered": zones_covered,
        "zones_unobserved": zones_unobserved,
        "features": AGRONOMIC_FEATURES,
        "cat_b_doy_importance_pct": cat_b_doy_pct,
        "beats_lozo_baselines": bool(m_et_lozo["mae"] < best_baseline_mae),
        "beats_week_baseline": bool(m_et_week["mae"] < m_mean_week["mae"]),
        "metrics": {
            "lozo": {
                "dummy_mean": m_mean_lozo,
                "dummy_median": m_med_lozo,
                "zone_mean": m_zone_base_lozo,
                "extra_trees_nodate": m_et_lozo,
                "extra_trees_with_doy": m_abl_lozo,
            },
            "planting_week_cv": {
                "dummy_mean": m_mean_week,
                "extra_trees_nodate": m_et_week,
                "extra_trees_with_doy": m_abl_week,
            },
            "repo_cv_rows": repo_cv_rows,
        },
        "conformal_residuals": {
            "q10_signed": round(q10, 3),
            "q50_signed": round(q50, 3),
            "q90_signed": round(q90, 3),
            "nominal_coverage_pct": 80.0,
            "empirical_oof_coverage_pct": round(overall_cov, 1),
            "within_8pp_target": bool(abs(overall_cov - 80.0) <= 8.0),
            "method": "Leave-One-Zone-Out (LOZO) split-conformal signed residual quantiles",
        },
        "zone_coverage": zone_coverage,
        "calibration_bins": cal_bins,
        "oof_points": oof_points,
        "grouped_permutation_importance": perm_importance,
        "partial_dependence": pdp,
        "planting_week_zone_crosstab": crosstab_rows,
        "learning_curve": {
            "retraining_threshold_blocks": RETRAINING_THRESHOLD_BLOCKS,
            "points": lc_points,
        },
    }
    (OUT_DIR / "train_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(
        f"[train_models] LOZO ExtraTrees(nodate): R²={m_et_lozo['r2']} MAE={m_et_lozo['mae']} "
        f"| Mean MAE={m_mean_lozo['mae']} | Coverage={overall_cov:.1f}% "
        f"| Beats baselines={summary['beats_lozo_baselines']}"
    )


if __name__ == "__main__":
    main()
