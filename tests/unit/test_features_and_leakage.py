"""Unit tests enforcing Forecast (<=45 DAT) vs Nowcast (60 DAT) separation and leakage guards."""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MODEL_CARD = ROOT / "public" / "artifacts" / "model_card.json"
FOREST_MODEL = ROOT / "public" / "artifacts" / "forest_model.json"


def test_primary_forecast_model_excludes_planting_doy() -> None:
    forest = json.loads(FOREST_MODEL.read_text(encoding="utf-8"))
    features = [f.lower() for f in forest.get("features", [])]
    assert len(features) > 0
    assert "planting_doy" not in features, "Primary Forecast forest must exclude planting_doy shortcut"
    assert "mkt_fruits_per_plant" not in features, "Target must never appear in features"
    assert "obs_60dat_fruits" not in features, "Nowcast 60-DAT fruit count must not leak into Forecast"


def test_model_card_documents_forecast_vs_nowcast_and_worldveg_status() -> None:
    card = json.loads(MODEL_CARD.read_text(encoding="utf-8"))
    leakage = card["leakage_audit"]
    assert leakage["shortcut_feature"] == "planting_doy"
    assert "nowcast" in leakage["remediation"].lower()
    assert card["data_provenance"]["worldveg_raw_csv_present"] is False
    ids = {row["id"] for row in card["baseline_comparison"]}
    assert "baseline_mean" in ids
    assert "baseline_median" in ids
