"""
Offline reproducible scikit-learn training pipeline for Red Sky 86.
Run locally in a Python environment with ml/requirements.txt installed:

    python3 ml/train_models.py && python3 ml/export_forest_json.py

Implements:
- Leave-One-Zone-Out GroupKFold spatial validation (fixes random KFold leakage)
- Naive dummy baselines (mean, median)
- Shortcut-feature ablation (with vs. without planting_doy)
- Split-conformal out-of-fold residual P10–P90 quantiles
- Exports joblib artifact + metadata ready for ml/export_forest_json.py
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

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
OUT_DIR = ROOT / "ml" / "out"

AGRONOMIC_FEATURES = [
    ("s2_survival_pct", "7-DAT Survival Rate", "%"),
    ("vigor_score_mean", "30-DAT Vigor Score", "1–5"),
    ("height_cm_mean", "30-DAT Plant Height", "cm"),
    ("canopy_avg_cm_mean", "30-DAT Canopy Spread", "cm"),
    ("branches_mean", "Primary Branches", "count"),
    ("flowers_per_plant_mean", "Flowers / Plant", "count"),
    ("plants_flowering_pct", "Flowering Blocks Share", "%"),
]

TARGET_COL = "mkt_fruits_per_plant"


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


def _lozo_eval(df: pd.DataFrame, feat_cols: list[str], y: np.ndarray, estimator_fn):
    groups = df["zone"].astype(int).to_numpy()
    unique_zones = np.unique(groups)
    gkf = GroupKFold(n_splits=len(unique_zones))
    oof = np.zeros(len(df), dtype=float)
    X = df[feat_cols]
    for tr, te in gkf.split(X, y, groups=groups):
        est = estimator_fn()
        est.fit(X.iloc[tr], y[tr])
        oof[te] = est.predict(X.iloc[te])
    return oof


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    raw = pd.read_csv(DATA_CSV)
    obs = raw[raw[TARGET_COL].notna()].copy().reset_index(drop=True)
    y = obs[TARGET_COL].astype(float).to_numpy()

    feat_cols = [c for c, _, _ in AGRONOMIC_FEATURES]
    abl_cols = feat_cols + ["planting_doy"]

    oof_mean = _lozo_eval(obs, feat_cols, y, lambda: DummyRegressor(strategy="mean"))
    oof_med = _lozo_eval(obs, feat_cols, y, lambda: DummyRegressor(strategy="median"))
    oof_et = _lozo_eval(obs, feat_cols, y, lambda: _make_et(42))
    oof_abl = _lozo_eval(obs, abl_cols, y, lambda: _make_et(42))

    residuals = y - oof_et
    q10, q50, q90 = [float(np.quantile(residuals, q)) for q in (0.10, 0.50, 0.90)]

    full_pipe = _make_et(42)
    full_pipe.fit(obs[feat_cols], y)
    joblib.dump(full_pipe, OUT_DIR / "et_nodate_model.joblib")

    def metrics(pred: np.ndarray) -> dict[str, float]:
        return {
            "r2": round(float(r2_score(y, pred)), 3),
            "mae": round(float(mean_absolute_error(y, pred)), 2),
            "rmse": round(float(np.sqrt(mean_squared_error(y, pred))), 2),
        }

    covered = np.mean((y >= np.maximum(0, oof_et + q10)) & (y <= np.maximum(oof_et, oof_et + q90))) * 100.0
    zones_covered = sorted(int(z) for z in obs["zone"].unique())
    zones_unobserved = [z for z in range(1, 11) if z not in zones_covered]

    summary = {
        "data_hash": _sha256_prefix(DATA_CSV),
        "n_samples": int(len(obs)),
        "zones_covered": zones_covered,
        "zones_unobserved": zones_unobserved,
        "features": AGRONOMIC_FEATURES,
        "metrics": {
            "dummy_mean": metrics(oof_mean),
            "dummy_median": metrics(oof_med),
            "extra_trees_nodate": metrics(oof_et),
            "extra_trees_with_doy": metrics(oof_abl),
        },
        "conformal_residuals": {
            "q10_signed": round(q10, 3),
            "q50_signed": round(q50, 3),
            "q90_signed": round(q90, 3),
            "empirical_oof_coverage_pct": round(float(covered), 1),
        },
    }
    (OUT_DIR / "train_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary["metrics"], indent=2))


if __name__ == "__main__":
    main()
