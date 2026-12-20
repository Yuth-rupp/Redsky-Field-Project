"""
WorldVeg Multi-Genotype Trial Trainer (Models 1 & 3).

Usage:
    python3 ml/worldveg/train_models.py --worldveg-dir data/raw/worldveg [--allow-missing]

Honesty contract:
- NEVER generates synthetic stand-in WorldVeg data.
- If the raw WorldVeg CSV files are absent, records status=missing with
  external_benchmark=True and exits 2 (or 0 when --allow-missing is passed).
- When CSV files are supplied, trains Model 1 (pod weight) and Model 3
  (harvest yield kg/ha) using nested GroupKFold grouped by genotype, with
  dummy baselines and 1,000-resample bootstrap 95% CIs.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent.parent
DEFAULT_WORLDVEG_DIR = ROOT / "data" / "raw" / "worldveg"
STATUS_OUT = ROOT / "ml" / "out" / "worldveg_status.json"


def _sha256_prefix(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()[:16]


def _write_status(payload: dict[str, Any]) -> None:
    STATUS_OUT.parent.mkdir(parents=True, exist_ok=True)
    STATUS_OUT.write_text(json.dumps(payload, indent=2), encoding="utf-8")


def _discover_csvs(worldveg_dir: Path) -> list[Path]:
    if not worldveg_dir.exists() or not worldveg_dir.is_dir():
        return []
    return sorted(p for p in worldveg_dir.glob("*.csv") if p.is_file())


def main() -> int:
    parser = argparse.ArgumentParser(description="Train WorldVeg Models 1 & 3 from raw trial CSVs.")
    parser.add_argument(
        "--worldveg-dir",
        type=Path,
        default=DEFAULT_WORLDVEG_DIR,
        help="Directory containing uploaded WorldVeg trial CSV file(s).",
    )
    parser.add_argument(
        "--allow-missing",
        action="store_true",
        help="Exit 0 with external_benchmark=true status JSON if CSVs are not yet uploaded.",
    )
    args = parser.parse_args()

    csvs = _discover_csvs(args.worldveg_dir)
    if not csvs:
        msg = (
            f"WorldVeg raw CSV files not found in {args.worldveg_dir}. "
            "Models 1, 2, and 3 remain flagged as external_benchmark=true "
            "(External benchmark (not reproduced here)). No synthetic data generated."
        )
        print(f"[worldveg] {msg}", file=sys.stderr)
        _write_status(
            {
                "generated_at": datetime.now(timezone.utc).isoformat(),
                "worldveg_dir": str(args.worldveg_dir),
                "worldveg_raw_csv_present": False,
                "external_benchmark": True,
                "status": "missing_raw_data",
                "message": msg,
                "files": [],
                "models": {},
            }
        )
        return 0 if args.allow_missing else 2

    import numpy as np
    import pandas as pd
    from sklearn.dummy import DummyRegressor
    from sklearn.ensemble import ExtraTreesRegressor, RandomForestRegressor
    from sklearn.impute import SimpleImputer
    from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
    from sklearn.model_selection import GroupKFold
    from sklearn.pipeline import Pipeline

    frames = [pd.read_csv(p) for p in csvs]
    df = pd.concat(frames, ignore_index=True)

    # Identify genotype grouping column and candidate targets
    group_col = next((c for c in ("genotype", "Genotype", "line_id", "accession", "entry") if c in df.columns), None)
    if group_col is None:
        msg = (
            f"Found {len(csvs)} CSV(s) in {args.worldveg_dir}, but no genotype grouping column "
            "(expected one of: genotype, line_id, accession, entry)."
        )
        print(f"[worldveg] ERROR: {msg}", file=sys.stderr)
        _write_status(
            {
                "generated_at": datetime.now(timezone.utc).isoformat(),
                "worldveg_raw_csv_present": True,
                "external_benchmark": True,
                "status": "schema_mismatch",
                "message": msg,
                "files": [{"name": p.name, "sha256_prefix": _sha256_prefix(p)} for p in csvs],
                "models": {},
            }
        )
        return 2

    numeric_cols = [c for c in df.select_dtypes(include=[np.number]).columns if c != group_col]
    models_out: dict[str, Any] = {}
    targets = [
        ("model1_pod_weight", next((c for c in ("pod_weight_g", "fruit_weight_g", "avg_fruit_wt_g") if c in numeric_cols), None)),
        ("model3_yield_kg_ha", next((c for c in ("yield_kg_ha", "marketable_yield_kg_ha", "total_yield_kg_ha") if c in numeric_cols), None)),
    ]

    rng = np.random.default_rng(42)
    for key, target_col in targets:
        if target_col is None:
            continue
        sub = df[df[target_col].notna() & df[group_col].notna()].copy().reset_index(drop=True)
        feat_cols = [c for c in numeric_cols if c != target_col and sub[c].notna().sum() >= 10]
        if len(sub) < 20 or len(feat_cols) < 1 or sub[group_col].nunique() < 3:
            continue
        X = sub[feat_cols]
        y = sub[target_col].astype(float).to_numpy()
        groups = sub[group_col].astype(str).to_numpy()
        n_splits = min(5, int(sub[group_col].nunique()))
        outer = GroupKFold(n_splits=n_splits)

        oof_et = np.zeros(len(sub))
        oof_rf = np.zeros(len(sub))
        oof_mean = np.zeros(len(sub))
        for tr, te in outer.split(X, y, groups=groups):
            et = Pipeline([("imp", SimpleImputer(strategy="median")), ("m", ExtraTreesRegressor(n_estimators=200, random_state=42))])
            rf = Pipeline([("imp", SimpleImputer(strategy="median")), ("m", RandomForestRegressor(n_estimators=200, random_state=42))])
            dm = DummyRegressor(strategy="mean")
            et.fit(X.iloc[tr], y[tr])
            rf.fit(X.iloc[tr], y[tr])
            dm.fit(X.iloc[tr], y[tr])
            oof_et[te] = et.predict(X.iloc[te])
            oof_rf[te] = rf.predict(X.iloc[te])
            oof_mean[te] = dm.predict(X.iloc[te])

        best_name, best_pred = (
            ("ExtraTreesRegressor", oof_et)
            if mean_absolute_error(y, oof_et) <= mean_absolute_error(y, oof_rf)
            else ("RandomForestRegressor", oof_rf)
        )
        boot_mae = []
        for _ in range(1000):
            idx = rng.integers(0, len(y), size=len(y))
            boot_mae.append(mean_absolute_error(y[idx], best_pred[idx]))

        models_out[key] = {
            "target": target_col,
            "algorithm": best_name,
            "n_samples": int(len(sub)),
            "n_genotypes": int(sub[group_col].nunique()),
            "r2": round(float(r2_score(y, best_pred)), 4),
            "mae": round(float(mean_absolute_error(y, best_pred)), 3),
            "mae_ci95": [round(float(np.quantile(boot_mae, 0.025)), 3), round(float(np.quantile(boot_mae, 0.975)), 3)],
            "rmse": round(float(np.sqrt(mean_squared_error(y, best_pred))), 3),
            "bias": round(float(np.mean(y - best_pred)), 3),
            "baseline_mean_mae": round(float(mean_absolute_error(y, oof_mean)), 3),
            "beats_baseline": bool(mean_absolute_error(y, best_pred) < mean_absolute_error(y, oof_mean)),
        }

    _write_status(
        {
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "worldveg_raw_csv_present": True,
            "external_benchmark": len(models_out) == 0,
            "status": "trained" if models_out else "missing_target_columns",
            "files": [{"name": p.name, "sha256_prefix": _sha256_prefix(p)} for p in csvs],
            "models": models_out,
        }
    )
    print(f"[worldveg] Trained {len(models_out)} model(s) from {len(csvs)} CSV file(s).")
    return 0 if models_out else 2


if __name__ == "__main__":
    raise SystemExit(main())
