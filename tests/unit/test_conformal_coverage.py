"""Unit tests validating split-conformal P10-P90 coverage artifacts and target tolerance."""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CALIBRATION = ROOT / "public" / "artifacts" / "calibration.json"


def test_conformal_calibration_artifact_structure_and_coverage_band() -> None:
    cal = json.loads(CALIBRATION.read_text(encoding="utf-8"))
    residuals = cal["conformal_residuals"]
    assert residuals["nominal_coverage_pct"] == 80.0
    overall = residuals["empirical_oof_coverage_pct"]
    assert 0.0 <= overall <= 100.0
    assert abs(overall - 80.0) <= 8.0, f"Coverage {overall}% outside 80% ± 8pp window"
    assert residuals["within_8pp_target"] is True
    assert isinstance(cal.get("zone_coverage"), list) and len(cal["zone_coverage"]) > 0
