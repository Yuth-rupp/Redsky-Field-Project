"""
Single-command reproducible ML artifact generator for Red Sky 86.

Usage:
    python3 ml/run_all.py

Runs offline in <1 minute and writes all versioned JSON artifacts into public/artifacts/:
  - forest_model.json
  - models/dnty_et_nodate.json
  - models/parity_200.json
  - metrics.json
  - calibration.json
  - learning_curve.json
  - feature_importance.json
  - model_card.json (backward compatible with ModelCardArtifactSchema & copilotTools)
  - manifest.json (SHA-256 hashes over all generated artifacts)
"""
from __future__ import annotations

import hashlib
import json
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
IN_DIR = ROOT / "ml" / "out"
ARTIFACTS_DIR = ROOT / "public" / "artifacts"


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _run_step(cmd: list[str]) -> None:
    print(f"[run_all] Running: {' '.join(cmd)}")
    proc = subprocess.run(cmd, cwd=ROOT, check=False)
    if proc.returncode != 0:
        raise RuntimeError(f"Step failed with exit code {proc.returncode}: {' '.join(cmd)}")


def main() -> None:
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    _run_step([sys.executable, "ml/worldveg/train_models.py", "--allow-missing"])
    _run_step([sys.executable, "ml/train_models.py"])
    _run_step([sys.executable, "ml/export_forest_json.py"])

    summary = json.loads((IN_DIR / "train_summary.json").read_text(encoding="utf-8"))
    wv_status = json.loads((IN_DIR / "worldveg_status.json").read_text(encoding="utf-8"))

    lozo = summary["metrics"]["lozo"]
    week = summary["metrics"]["planting_week_cv"]
    et = lozo["extra_trees_nodate"]
    dm = lozo["dummy_mean"]
    dmed = lozo["dummy_median"]
    zmean = lozo["zone_mean"]
    abl = lozo["extra_trees_with_doy"]
    n_obs = summary["n_samples"]
    mae_lift_vs_mean_pct = round(((dm["mae"] - et["mae"]) / max(1e-6, dm["mae"])) * 100.0, 1)

    baseline_comparison = [
        {
            "id": "baseline_mean",
            "label": "Naive Global Mean",
            "family": "Dummy Baseline",
            "validation_scheme": "LOZO GroupKFold (Z3–Z10)",
            "n_samples": n_obs,
            "r2": dm["r2"],
            "mae": dm["mae"],
            "rmse": dm["rmse"],
            "unit": "fruits/plant",
            "is_baseline": True,
            "is_nowcast": False,
            "external_benchmark": False,
            "note": "Predicts training-fold mean fruit count ignoring all plant traits.",
        },
        {
            "id": "baseline_median",
            "label": "Naive Global Median",
            "family": "Dummy Baseline",
            "validation_scheme": "LOZO GroupKFold (Z3–Z10)",
            "n_samples": n_obs,
            "r2": dmed["r2"],
            "mae": dmed["mae"],
            "rmse": dmed["rmse"],
            "unit": "fruits/plant",
            "is_baseline": True,
            "is_nowcast": False,
            "external_benchmark": False,
            "note": "Predicts training-fold median fruit count ignoring all plant traits.",
        },
        {
            "id": "baseline_zone_mean",
            "label": "Zone Mean Fallback",
            "family": "Dummy Baseline",
            "validation_scheme": "LOZO GroupKFold (Z3–Z10)",
            "n_samples": n_obs,
            "r2": zmean["r2"],
            "mae": zmean["mae"],
            "rmse": zmean["rmse"],
            "unit": "fruits/plant",
            "is_baseline": True,
            "is_nowcast": False,
            "external_benchmark": False,
            "note": "Predicts held-out zone from other zones' global mean (cannot memorize unseen zone).",
        },
        {
            "id": "et_nodate_lozo",
            "label": "ExtraTrees (No Date Shortcut)",
            "family": "JSON Forest (Browser-Active)",
            "validation_scheme": "LOZO GroupKFold (Z3–Z10)",
            "n_samples": n_obs,
            "r2": et["r2"],
            "mae": et["mae"],
            "rmse": et["rmse"],
            "unit": "fruits/plant",
            "is_baseline": False,
            "is_nowcast": False,
            "external_benchmark": False,
            "note": (
                "Leak-free ≤45 DAT agronomic features only (excludes planting_doy). "
                + ("Beats LOZO baselines." if summary["beats_lozo_baselines"] else "Does NOT beat naive global mean/median baselines.")
            ),
        },
        {
            "id": "et_with_doy_ablation",
            "label": "ExtraTrees (+ planting_doy Ablation)",
            "family": "Shortcut-Feature Check",
            "validation_scheme": "LOZO GroupKFold (Z3–Z10)",
            "n_samples": n_obs,
            "r2": abl["r2"],
            "mae": abl["mae"],
            "rmse": abl["rmse"],
            "unit": "fruits/plant",
            "is_baseline": False,
            "is_nowcast": False,
            "external_benchmark": False,
            "note": "Includes planting_doy to test how cohort date drives variance across zones.",
        },
        {
            "id": "et_nodate_week_cv",
            "label": "ExtraTrees (Blocked by Planting Week)",
            "family": "Temporal CV Check",
            "validation_scheme": "Planting-Week GroupKFold",
            "n_samples": n_obs,
            "r2": week["extra_trees_nodate"]["r2"],
            "mae": week["extra_trees_nodate"]["mae"],
            "rmse": week["extra_trees_nodate"]["rmse"],
            "unit": "fruits/plant",
            "is_baseline": False,
            "is_nowcast": False,
            "external_benchmark": False,
            "note": "Blocked temporal validation preventing same-week leakage.",
        },
        *summary["metrics"]["repo_cv_rows"],
    ]

    model_card = {
        "schema_version": "1.0.0",
        "generated_at": summary["generated_at"],
        "data_hash": summary["data_hash"],
        "model_id": "dnty_mkt_fruits_et_nodate_sklearn_v1",
        "title": "DNTY 60-DAT Marketable Fruit Count Model Card",
        "target": "mkt_fruits_per_plant (fruits/plant at 60 DAT)",
        "intended_use": (
            "In-browser pre-harvest fruit-set diagnostics and uncertainty communication "
            "across Red Sky 86 blocks using non-date ≤45 DAT agronomic scouting traits."
        ),
        "out_of_scope": [
            "Final packhouse tonnage guarantee (0 / 98 planted blocks have actual Stage 8 scale weights).",
            "Unobserved early zones (Z01, Z02) without local 60-DAT calibration samples.",
            "Reproducing external WorldVeg trial metrics (raw WorldVeg CSVs are not present in this repository).",
        ],
        "data_provenance": {
            "local_training_file": "data/processed/block_predictions.csv",
            "local_obs_60dat": n_obs,
            "local_obs_75dat": summary["obs_75dat"],
            "local_actual_harvest_weighed": 0,
            "zones_covered": summary["zones_covered"],
            "zones_missing_target": summary["zones_unobserved"],
            "worldveg_raw_csv_present": bool(wv_status["worldveg_raw_csv_present"]),
        },
        "leakage_audit": {
            "legacy_cv_issue": (
                "Legacy src/pipeline/yield_model.py used random KFold(shuffle=True) across blocks "
                "within the same zone, risking spatial correlation leakage, and H3 multiplied observed 60-DAT counts."
            ),
            "shortcut_feature": "planting_doy",
            "shortcut_importance_cat_b_pct": summary["cat_b_doy_importance_pct"],
            "remediation": (
                "ml/train_models.py enforces dual Leave-One-Zone-Out + Planting-Week GroupKFold, "
                "excludes planting_doy from the primary Forecast model, and separates Forecast (≤45 DAT) from Nowcast (60 DAT)."
            ),
        },
        "primary_metrics": {
            "r2_lozo": et["r2"],
            "mae_lozo": et["mae"],
            "rmse_lozo": et["rmse"],
            "mae_lift_vs_mean_pct": mae_lift_vs_mean_pct,
            "empirical_p10_p90_coverage_pct": summary["conformal_residuals"]["empirical_oof_coverage_pct"],
            "r2_with_doy_ablation": abl["r2"],
            "mae_with_doy_ablation": abl["mae"],
            "mae_global_mean_baseline": dm["mae"],
            "mae_median_baseline": dmed["mae"],
        },
        "baseline_comparison": baseline_comparison,
        "calibration_bins": summary["calibration_bins"],
        "oof_points": summary["oof_points"],
        "external_reference_note": (
            "External benchmark (not reproduced here): WorldVeg raw CSVs are missing from this repo. "
            "Upload CSVs to data/raw/worldveg/ and re-run python3 ml/run_all.py to replace external priors."
        ),
        "offline_repro_command": "python3 ml/run_all.py",
    }

    (ARTIFACTS_DIR / "metrics.json").write_text(
        json.dumps(
            {
                "schema_version": "1.0.0",
                "generated_at": summary["generated_at"],
                "data_hash": summary["data_hash"],
                "n_samples": n_obs,
                "fruits_to_t_ha_factor": summary["fruits_to_t_ha_factor"],
                "beats_lozo_baselines": summary["beats_lozo_baselines"],
                "beats_week_baseline": summary["beats_week_baseline"],
                "worldveg_status": wv_status,
                "metrics": summary["metrics"],
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    (ARTIFACTS_DIR / "calibration.json").write_text(
        json.dumps(
            {
                "schema_version": "1.0.0",
                "generated_at": summary["generated_at"],
                "data_hash": summary["data_hash"],
                "conformal_residuals": summary["conformal_residuals"],
                "zone_coverage": summary["zone_coverage"],
                "calibration_bins": summary["calibration_bins"],
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    (ARTIFACTS_DIR / "learning_curve.json").write_text(
        json.dumps(
            {
                "schema_version": "1.0.0",
                "generated_at": summary["generated_at"],
                "data_hash": summary["data_hash"],
                **summary["learning_curve"],
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    (ARTIFACTS_DIR / "feature_importance.json").write_text(
        json.dumps(
            {
                "schema_version": "1.0.0",
                "generated_at": summary["generated_at"],
                "data_hash": summary["data_hash"],
                "shortcut_feature": "planting_doy",
                "cat_b_doy_importance_pct": summary["cat_b_doy_importance_pct"],
                "grouped_permutation_importance": summary["grouped_permutation_importance"],
                "partial_dependence": summary["partial_dependence"],
                "planting_week_zone_crosstab": summary["planting_week_zone_crosstab"],
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    (ARTIFACTS_DIR / "model_card.json").write_text(json.dumps(model_card, indent=2), encoding="utf-8")

    # Build manifest.json over all artifact JSON files (excluding manifest.json itself)
    files_entry = {}
    hash_inputs = []
    for p in sorted(ARTIFACTS_DIR.rglob("*.json")):
        if p.name == "manifest.json":
            continue
        rel = p.relative_to(ARTIFACTS_DIR).as_posix()
        digest = _sha256(p)
        files_entry[rel] = {
            "sha256": digest,
            "sha256_short": digest[:12],
            "bytes": p.stat().st_size,
        }
        hash_inputs.append(f"{rel}:{digest}")
    manifest_hash = hashlib.sha256("\n".join(hash_inputs).encode("utf-8")).hexdigest()[:16]
    manifest = {
        "schema_version": "1.0.0",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "manifest_hash": manifest_hash,
        "data_hash": summary["data_hash"],
        "worldveg_external_benchmark": bool(wv_status["external_benchmark"]),
        "files": files_entry,
    }
    (ARTIFACTS_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"[run_all] Regenerated {len(files_entry)} artifacts + manifest.json (hash={manifest_hash})")


if __name__ == "__main__":
    main()
