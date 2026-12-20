"""Unit tests validating cashflow reconciliation consistency against public/artifacts/truth.json."""
from __future__ import annotations

import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TRUTH = ROOT / "public" / "artifacts" / "truth.json"


def test_truth_reconciliation_geometric_mean_and_union_band() -> None:
    truth = json.loads(TRUTH.read_text(encoding="utf-8"))
    rec = truth["reconciliation"]
    local_base = rec["local_method"]["tonnes_base"]
    transfer_p50 = rec["transfer_method"]["tonnes_p50"]

    expected_p50 = round(math.sqrt(local_base * transfer_p50), 1)
    assert abs(rec["reconciled"]["p50_tonnes"] - expected_p50) <= 0.2
    assert rec["reconciled"]["p10_tonnes"] <= rec["transfer_method"]["tonnes_p10"]
    assert rec["reconciled"]["p90_tonnes"] >= rec["local_method"]["tonnes_high"]
    assert rec["sanity_band"]["citation_status"] == "needs source"


def test_truth_cashflow_envelope_ordering_and_area_consistency() -> None:
    truth = json.loads(TRUTH.read_text(encoding="utf-8"))
    env = truth["reconciliation"]["cashflow_impact"]["reconciled_envelope"]
    assert env["P10"]["net_cashflow_usd"] < env["P50"]["net_cashflow_usd"] < env["P90"]["net_cashflow_usd"]
    assert truth["farm"]["planted_blocks"] + truth["farm"]["idle_blocks"] == truth["farm"]["mapped_blocks"]
    expected_ha = round(truth["farm"]["planted_blocks"] * (100.0 / truth["farm"]["mapped_blocks"]), 2)
    assert abs(truth["farm"]["planted_area_ha"] - expected_ha) <= 0.01
