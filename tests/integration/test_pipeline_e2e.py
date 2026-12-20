"""End-to-end integration test running offline ML training + export math against fixture data into tmp_path."""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import openpyxl
import pandas as pd
from sklearn.ensemble import ExtraTreesRegressor
from sklearn.model_selection import GroupKFold

ROOT = Path(__file__).resolve().parents[2]
FIXTURE_CSV = ROOT / "tests" / "fixtures" / "sample_blocks.csv"


def test_offline_fixture_pipeline_writes_to_tmp_only(tmp_path: Path) -> None:
    df = pd.read_csv(FIXTURE_CSV)
    feature_cols = [
        "s2_survival_pct",
        "height_cm_mean",
        "canopy_avg_cm_mean",
        "stem_diameter_mm_mean",
        "branches_mean",
        "vigor_score_mean",
    ]
    assert "planting_doy" not in feature_cols
    X = df[feature_cols].to_numpy(dtype=np.float64)
    y = df["mkt_fruits_per_plant"].to_numpy(dtype=np.float64)
    groups = df["zone"].to_numpy()

    gkf = GroupKFold(n_splits=3)
    oof = np.zeros_like(y)
    for tr, va in gkf.split(X, y, groups):
        model = ExtraTreesRegressor(n_estimators=20, random_state=42)
        model.fit(X[tr], y[tr])
        oof[va] = model.predict(X[va])

    mae = float(np.mean(np.abs(y - oof)))
    assert np.isfinite(mae) and mae < 10.0

    # Write JSON artifact & Excel workbook strictly inside tmp_path
    out_json = tmp_path / "metrics_fixture.json"
    out_json.write_text(json.dumps({"n": len(df), "mae": round(mae, 3), "features": feature_cols}), encoding="utf-8")
    loaded = json.loads(out_json.read_text(encoding="utf-8"))
    assert loaded["n"] == 12

    out_xlsx = tmp_path / "fixture_report.xlsx"
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Fixture_Summary"
    ws.append(["Block_ID", "Zone", "Actual_Fruits", "OOF_Pred"])
    for idx, row in df.iterrows():
        ws.append([row["block_id"], int(row["zone"]), float(row["mkt_fruits_per_plant"]), round(float(oof[idx]), 2)])
    wb.save(out_xlsx)
    assert out_xlsx.exists() and out_xlsx.stat().st_size > 1000
