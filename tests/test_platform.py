"""
End-to-End Automated Test Suite for Red Sky 86 F1 Enterprise Platform.
Verifies:
  1. Automated Raw-to-Clean ETL (15 rules, 113 blocks, 98 planted + 15 idle, 4 quarantined spacer rows)
  2. Physics-Decomposed ML Yield Model CV R2 benchmarks & single-block inference
  3. Real-System Commercial Cashflow math, presets, sensitivity matrix & 9-sheet Excel sync
  4. FastAPI REST endpoints & Watchdog real-time file event classification
"""
from __future__ import annotations

import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import openpyxl

try:
    from fastapi.testclient import TestClient
    from src.pipeline.orchestrator import run_pipeline
    from src.pipeline.yield_model import predict_single_block
    from src.server.app import app, watcher
    _HAS_LEGACY_BACKEND = True
except Exception:
    TestClient = None  # type: ignore[assignment]
    run_pipeline = None  # type: ignore[assignment]
    predict_single_block = None  # type: ignore[assignment]
    app = None  # type: ignore[assignment]
    watcher = None  # type: ignore[assignment]
    _HAS_LEGACY_BACKEND = False


def run_all_tests() -> None:
    print("[1/4] Verifying Full ETL -> ML -> Cashflow -> Excel Orchestrator...")
    state = run_pipeline(mode="full", trigger_source="test_suite")
    dq = state["data_quality"]
    assert dq["valid_farm_blocks"] == 113, f"Expected 113 blocks, got {dq['valid_farm_blocks']}"
    assert dq["planted_blocks"] == 98, f"Expected 98 planted, got {dq['planted_blocks']}"
    assert dq["unplanted_blocks"] == 15, f"Expected 15 unplanted, got {dq['unplanted_blocks']}"
    assert dq["orphan_rows_quarantined"] == 4, f"Expected 4 orphan rows, got {dq['orphan_rows_quarantined']}"
    assert dq["issue_types_detected"] == 15, f"Expected 15 rules detected, got {dq['issue_types_detected']}"

    print("[2/4] Verifying ML Model v5 Accuracy & Single-Block Inference...")
    cv_map = {(r["Category"], r["Model_Horizon"][:2]): r["CV_R2"] for r in state["ml_model"]["cv_records"]}
    assert cv_map[("Category_A", "H3")] > 0.89, f"Cat A H3 R2 too low: {cv_map[('Category_A', 'H3')]}"
    assert cv_map[("Category_B", "H3")] > 0.99, f"Cat B H3 R2 too low: {cv_map[('Category_B', 'H3')]}"
    pred = predict_single_block(zone=7, features={"planting_doy": 205, "s2_survival_pct": 94.0, "height_cm_mean": 34.0})
    assert pred["block_harvest_kg_base"] > 5000, f"Unexpected block prediction: {pred}"

    print("[3/4] Verifying Real-System Cashflow & 9-Sheet Live Excel Workbook...")
    tot = state["cashflow"]["totals"]
    assert 1800.0 <= tot["gross_harvest_tonnes"] <= 1810.0, f"Unexpected harvest tonnes: {tot['gross_harvest_tonnes']}"
    assert tot["soil_avoided_tonnes"] > 129.0, f"Expected ~130.1t avoided: {tot['soil_avoided_tonnes']}"
    assert tot["cash_inflow_usd"] > tot["total_outflow_usd"] > 0, "Commercial benchmark should be cash-positive"
    assert len(state["cashflow"]["sensitivity_matrix"]) == 5, "Expected 5x5 sensitivity matrix"

    xlsx_path = ROOT / "exports" / "RedSky86_Master_Cashflow_Workbook.xlsx"
    assert xlsx_path.exists(), "Master Excel workbook missing"
    wb = openpyxl.load_workbook(xlsx_path, read_only=True)
    assert len(wb.sheetnames) == 9, f"Expected 9 sheets, got {wb.sheetnames}"
    wb.close()

    print("[4/4] Verifying FastAPI Real-Time Endpoints & Watchdog Classification...")
    assert watcher._classify_event_path(str(ROOT / "data/raw/field_qaqc/QA_QC-Management_DNTY-UKMAC.xlsx")) == "full"
    assert watcher._classify_event_path(str(ROOT / "data/raw/field_qaqc/~$QA_QC-Management_DNTY-UKMAC.xlsx")) is None
    assert watcher._classify_event_path(str(ROOT / "config/financial_defaults.json")) == "cashflow"

    with TestClient(app) as client:
        r_health = client.get("/api/health")
        assert r_health.status_code == 200 and r_health.json()["realtime_watcher"] is True

        r_pred = client.post("/api/predict", json={"zone": 3, "planting_doy": 195, "survival_pct": 95.0})
        assert r_pred.status_code == 200 and "financials" in r_pred.json()

        # Test preset switching & restoring default
        r_blank = client.post("/api/cashflow/update", json={"preset_name": "Teacher Blank Mode ($0.00)"})
        assert r_blank.status_code == 200
        assert r_blank.json()["cashflow"]["totals"]["cash_inflow_usd"] == 0.0

        r_bench = client.post("/api/cashflow/update", json={"preset_name": "Cambodia Commercial Benchmark"})
        assert r_bench.status_code == 200
        assert r_bench.json()["cashflow"]["totals"]["net_cashflow_usd"] > 800000

        # Test live ledger add & delete
        r_ldg = client.post("/api/ledger/add", json={
            "date": "2026-09-25",
            "type": "INFLOW",
            "category": "Chili Harvest Sale",
            "description": "Batch #1 Fresh Harvest Receipt",
            "amount_usd": 12500.0,
        })
        assert r_ldg.status_code == 200
        txs = r_ldg.json()["cashflow"]["ledger_transactions"]
        assert len(txs) == 1
        r_del = client.delete(f"/api/ledger/{txs[0]['id']}")
        assert r_del.status_code == 200 and len(r_del.json()["cashflow"]["ledger_transactions"]) == 0

        # Test file download endpoint
        r_dl = client.get("/api/files/download?path=exports/RedSky86_Master_Cashflow_Workbook.xlsx")
        assert r_dl.status_code == 200 and len(r_dl.content) > 25000

    print("ALL 4 ENTERPRISE PLATFORM VERIFICATION SUITES PASSED!")


if __name__ == "__main__":
    run_all_tests()
