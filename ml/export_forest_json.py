"""
Exports the fitted scikit-learn ExtraTreesRegressor from ml/out/et_nodate_model.joblib
into compact JSON consumed by src/lib/forest.ts:
  - public/artifacts/forest_model.json
  - public/artifacts/models/dnty_et_nodate.json
  - public/artifacts/models/parity_200.json (200 deterministic inputs + exact sklearn predictions)
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
DATA_CSV = ROOT / "data" / "processed" / "block_predictions.csv"
IN_DIR = ROOT / "ml" / "out"
OUT_PATH = ROOT / "public" / "artifacts" / "forest_model.json"
MODELS_DIR = ROOT / "public" / "artifacts" / "models"


def _export_tree(tree, node_id: int = 0) -> dict:
    left = int(tree.children_left[node_id])
    right = int(tree.children_right[node_id])
    if left == right:
        return {
            "t": "leaf",
            "v": float(tree.value[node_id][0][0]),
            "n": int(tree.n_node_samples[node_id]),
        }
    return {
        "t": "split",
        "f": int(tree.feature[node_id]),
        "thr": float(tree.threshold[node_id]),
        "l": _export_tree(tree, left),
        "r": _export_tree(tree, right),
    }


def main() -> None:
    summary = json.loads((IN_DIR / "train_summary.json").read_text(encoding="utf-8"))
    pipe = joblib.load(IN_DIR / "et_nodate_model.joblib")
    model = pipe.named_steps["model"]

    raw = pd.read_csv(DATA_CSV)
    obs = raw[raw["mkt_fruits_per_plant"].notna()].copy()

    feat_cols = [c for c, _, _ in summary["features"]]
    feature_stats = []
    for col, label, unit in summary["features"]:
        vals = obs[col].dropna().astype(float).to_numpy()
        feature_stats.append(
            {
                "name": col,
                "label": label,
                "unit": unit,
                "min": round(float(np.min(vals)), 3),
                "p05": round(float(np.quantile(vals, 0.05)), 3),
                "median": round(float(np.median(vals)), 3),
                "p95": round(float(np.quantile(vals, 0.95)), 3),
                "max": round(float(np.max(vals)), 3),
                "non_null_n": int(len(vals)),
            }
        )

    artifact = {
        "schema_version": "1.0.0",
        "model_id": "dnty_mkt_fruits_et_nodate_sklearn_v1",
        "model_name": "DNTY Agronomic ExtraTrees (scikit-learn Export)",
        "target": "mkt_fruits_per_plant",
        "target_unit": "fruits/plant",
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "data_hash": summary["data_hash"],
        "source_file": "data/processed/block_predictions.csv",
        "trainer": "ml/train_models.py + ml/export_forest_json.py (scikit-learn ExtraTreesRegressor)",
        "n_samples": summary["n_samples"],
        "zones_covered": summary["zones_covered"],
        "zones_unobserved": summary["zones_unobserved"],
        "features": feat_cols,
        "feature_stats": feature_stats,
        "conformal_residuals": summary["conformal_residuals"],
        "trees": [_export_tree(est.tree_) for est in model.estimators_],
    }

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    serialized = json.dumps(artifact)
    OUT_PATH.write_text(serialized, encoding="utf-8")
    (MODELS_DIR / "dnty_et_nodate.json").write_text(serialized, encoding="utf-8")

    # Generate 200 deterministic random inputs for TS vs sklearn parity test (<1e-6)
    rng = np.random.default_rng(2026086)
    mins = np.array([s["min"] for s in feature_stats], dtype=float)
    maxs = np.array([s["max"] for s in feature_stats], dtype=float)
    X_rand = rng.uniform(mins, maxs, size=(200, len(feat_cols)))
    # Use float32 round-trip? No, sklearn Tree stores float64 thresholds and converts X to float32 internally.
    # Passing exact float64 values after float32 cast matches sklearn's internal Cython float32 check identically.
    X_parity = X_rand.astype(np.float32).astype(np.float64)
    preds_df = pd.DataFrame(X_parity, columns=feat_cols)
    sklearn_preds = pipe.predict(preds_df)
    tree_preds = np.stack([est.predict(X_parity) for est in model.estimators_], axis=1)

    parity_samples = []
    for i in range(200):
        parity_samples.append(
            {
                "input": {col: float(X_parity[i, j]) for j, col in enumerate(feat_cols)},
                "sklearn_pred": float(sklearn_preds[i]),
                "sklearn_tree_std": float(np.std(tree_preds[i])),
            }
        )
    parity_payload = {
        "schema_version": "1.0.0",
        "model_id": artifact["model_id"],
        "tolerance": 1e-6,
        "count": len(parity_samples),
        "samples": parity_samples,
    }
    (MODELS_DIR / "parity_200.json").write_text(json.dumps(parity_payload), encoding="utf-8")
    print(f"[export_forest_json] Exported {len(artifact['trees'])} trees + 200 parity samples -> {MODELS_DIR}")


if __name__ == "__main__":
    main()
