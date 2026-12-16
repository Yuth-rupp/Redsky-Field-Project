"""
Master Pipeline Orchestrator & Live File Manifest Builder.
Runs full or incremental stages (clean -> model -> cashflow -> excel -> snapshot)
and compiles data/processed/platform_state.json + web/js/offline-snapshot.js
for both real-time SSE clients and standalone offline browser viewing.
"""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import threading
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

import pandas as pd

from src.pipeline.cashflow_engine import run_cashflow_engine
from src.pipeline.data_cleaner import run_data_cleaning
from src.pipeline.excel_exporter import build_excel_workbook
from src.pipeline.yield_model import run_yield_model

BASE_DIR = Path(__file__).resolve().parent.parent.parent
CONFIG_DIR = BASE_DIR / "config"
CLEAN_DIR = BASE_DIR / "data" / "cleaned"
PROC_DIR = BASE_DIR / "data" / "processed"
ART_DIR = BASE_DIR / "models" / "artifacts"
WEB_JS_DIR = BASE_DIR / "web" / "js"

_PIPELINE_LOCK = threading.Lock()
_SYNC_EVENTS: List[Dict[str, Any]] = []


def _human_size(num_bytes: int) -> str:
    if num_bytes < 1024:
        return f"{num_bytes} B"
    if num_bytes < 1024 * 1024:
        return f"{num_bytes / 1024.0:.1f} KB"
    return f"{num_bytes / (1024.0 * 1024.0):.2f} MB"


def _short_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()[:12]


def collect_file_manifest() -> List[Dict[str, Any]]:
    tracked_groups = [
        ("Raw Field Data", BASE_DIR / "data" / "raw" / "field_qaqc"),
        ("Agronomic & Lab References", BASE_DIR / "data" / "raw" / "references"),
        ("Cleaned ETL Outputs", CLEAN_DIR),
        ("Processed Analytics", PROC_DIR),
        ("System Configuration", CONFIG_DIR),
        ("Trained ML Artifacts", ART_DIR),
        ("Live Excel Exports", BASE_DIR / "exports"),
    ]
    manifest: List[Dict[str, Any]] = []
    for group_name, folder in tracked_groups:
        if not folder.exists():
            continue
        for p in sorted(folder.iterdir()):
            if not p.is_file() or p.name.startswith("~$") or p.name == "platform_state.json":
                continue
            st = p.stat()
            rel = p.relative_to(BASE_DIR).as_posix()
            manifest.append({
                "group": group_name,
                "name": p.name,
                "rel_path": rel,
                "ext": p.suffix.lower(),
                "size_bytes": st.st_size,
                "size_human": _human_size(st.st_size),
                "modified_at": dt.datetime.fromtimestamp(st.st_mtime).isoformat(timespec="seconds"),
                "sha256": _short_sha256(p),
            })
    return manifest


def _build_unified_blocks_list() -> List[Dict[str, Any]]:
    full = pd.read_csv(PROC_DIR / "block_predictions.csv")
    unplanted = pd.read_csv(PROC_DIR / "unplanted_blocks.csv")
    overrides = {}
    ov_path = CLEAN_DIR / "block_overrides.json"
    if ov_path.exists():
        try:
            overrides = json.loads(ov_path.read_text(encoding="utf-8")).get("overrides", {})
        except Exception:
            overrides = {}

    records: List[Dict[str, Any]] = []
    for _, r in full.iterrows():
        bid = str(r["block_id"])
        records.append({
            "block_id": bid,
            "excel_row": int(r["excel_row"]),
            "batch": str(r["batch"]) if pd.notna(r["batch"]) else "#B1",
            "zone": int(r["zone"]),
            "category": str(r["category"]).replace("_", " "),
            "planted": True,
            "is_overridden": bid in overrides,
            "planting_date": str(r["planting_date"])[:10],
            "tier": str(r["forecast_tier"]),
            "qc_band": str(r["survival_qc_band"]),
            "survival_pct": round(float(r["survival_used_pct"]), 2),
            "verified_survival_raw": round(float(r["verified_survival_pct"]), 2) if pd.notna(r["verified_survival_pct"]) else None,
            "area_ha": round(float(r["area_ha"]), 4),
            "height_cm": round(float(r["height_cm_mean"]), 2) if pd.notna(r["height_cm_mean"]) else None,
            "canopy_cm": round(float(r["canopy_avg_cm_mean"]), 2) if pd.notna(r["canopy_avg_cm_mean"]) else None,
            "vigor_score": round(float(r["vigor_score_mean"]), 2) if pd.notna(r["vigor_score_mean"]) else None,
            "branches": round(float(r["branches_mean"]), 2) if pd.notna(r["branches_mean"]) else None,
            "flowers_per_plant": round(float(r["flowers_per_plant_mean"]), 2) if pd.notna(r["flowers_per_plant_mean"]) else None,
            "flowering_pct": round(float(r["plants_flowering_pct"]), 1) if pd.notna(r["plants_flowering_pct"]) else None,
            "young_fruits": round(float(r["young_fruits_mean"]), 2) if pd.notna(r["young_fruits_mean"]) else None,
            "fruit_length_cm": round(float(r["fruit_length_cm_mean"]), 2) if pd.notna(r["fruit_length_cm_mean"]) else None,
            "fruit_diameter_cm": round(float(r["fruit_diameter_cm_mean"]), 2) if pd.notna(r["fruit_diameter_cm_mean"]) else None,
            "mkt_fruits": round(float(r["final_mkt_fruits"]), 2),
            "sfv_cm3": round(float(r["final_sfv_cm3"]), 3),
            "mkt_yvol_cm3": round(float(r["final_mkt_yvol_cm3"]), 2),
            "yri_pct": round(float(r["yri_vs_guide"]) * 100.0, 2),
            "kg_plt_base": round(float(r["kg_plt_base"]), 4),
            "harvest_kg_base_double": round(float(r["harvest_kg_base_double"]), 1),
            "actual_harvest_kg": round(float(r["cumulative_harvest_kg"]), 1) if pd.notna(r["cumulative_harvest_kg"]) else None,
            "harvest_start": str(r["harvest_start_dt"])[:10],
            "harvest_end": str(r["harvest_end_dt"])[:10],
            "qc_issue_count": int(r["qc_issue_count"]),
            "qc_issue_codes": str(r["qc_issue_codes"]) if pd.notna(r["qc_issue_codes"]) else "",
        })

    for _, r in unplanted.iterrows():
        bid = str(r["block_id"])
        records.append({
            "block_id": bid,
            "excel_row": int(r["excel_row"]),
            "batch": str(r["batch"]) if pd.notna(r["batch"]) else "#B1",
            "zone": int(r["zone"]),
            "category": str(r["category"]).replace("_", " "),
            "planted": False,
            "is_overridden": bid in overrides,
            "planting_date": "Unplanted",
            "tier": "Idle / Unplanted Reserve",
            "qc_band": "UNVERIFIED",
            "survival_pct": 0.0,
            "verified_survival_raw": None,
            "area_ha": round(float(r["area_ha"]), 4),
            "height_cm": None,
            "canopy_cm": None,
            "vigor_score": None,
            "branches": None,
            "flowers_per_plant": None,
            "flowering_pct": None,
            "young_fruits": None,
            "fruit_length_cm": None,
            "fruit_diameter_cm": None,
            "mkt_fruits": 0.0,
            "sfv_cm3": 0.0,
            "mkt_yvol_cm3": 0.0,
            "yri_pct": 0.0,
            "kg_plt_base": 0.0,
            "harvest_kg_base_double": 0.0,
            "potential_harvest_kg_double": round(float(r["potential_harvest_kg_double"]), 1),
            "actual_harvest_kg": None,
            "harvest_start": "Idle",
            "harvest_end": "Idle",
            "qc_issue_count": int(r["qc_issue_count"]),
            "qc_issue_codes": str(r["qc_issue_codes"]) if pd.notna(r["qc_issue_codes"]) else "",
        })

    records.sort(key=lambda x: (x["zone"], x["excel_row"]))
    return records


def run_pipeline(mode: str = "full", trigger_source: str = "manual_init") -> Dict[str, Any]:
    """
    mode='full'     -> runs data_cleaner -> yield_model -> cashflow_engine -> excel_exporter
    mode='cashflow' -> skips ML retraining when only financial_defaults.json / cash_ledger.json changed
    """
    with _PIPELINE_LOCK:
        t0 = time.perf_counter()
        stages_run: List[str] = []

        if mode == "full" or not (PROC_DIR / "block_predictions.csv").exists():
            dq_report = run_data_cleaning()
            stages_run.append("data_cleaner")
            ml_res = run_yield_model()
            stages_run.append("yield_model")
        else:
            dq_report = json.loads((CLEAN_DIR / "data_quality_report.json").read_text(encoding="utf-8"))
            ml_res = {
                "meta": json.loads((ART_DIR / "model_metadata.json").read_text(encoding="utf-8")),
                "cv_records": pd.read_csv(PROC_DIR / "cv_metrics.csv").to_dict(orient="records"),
                "fi_records": pd.read_csv(PROC_DIR / "feature_importance.csv").to_dict(orient="records"),
                "zone_summary": pd.read_csv(PROC_DIR / "zone_summary.csv").to_dict(orient="records"),
            }

        cf_res = run_cashflow_engine()
        stages_run.append("cashflow_engine")

        build_excel_workbook()
        stages_run.append("excel_exporter")

        standards = json.loads((CONFIG_DIR / "agronomic_standards.json").read_text(encoding="utf-8"))
        soil_lab = json.loads((BASE_DIR / "data" / "raw" / "references" / "soil_lab_dssa_rupp.json").read_text(encoding="utf-8"))

        elapsed_ms = int(round((time.perf_counter() - t0) * 1000))
        now_iso = dt.datetime.now().isoformat(timespec="seconds")

        evt = {
            "id": int(time.time() * 1000),
            "timestamp": now_iso,
            "trigger": trigger_source,
            "mode": mode,
            "stages": stages_run,
            "duration_ms": elapsed_ms,
        }
        _SYNC_EVENTS.insert(0, evt)
        del _SYNC_EVENTS[35:]

        manifest = collect_file_manifest()
        state_payload = {
            "system_version": "5.0.0-Enterprise-RealTime",
            "synced_at": now_iso,
            "last_event": evt,
            "sync_history": list(_SYNC_EVENTS),
            "agronomic_standards": standards,
            "soil_lab_raw": soil_lab,
            "data_quality": dq_report,
            "ml_model": ml_res,
            "cashflow": cf_res,
            "blocks": _build_unified_blocks_list(),
            "files_manifest": manifest,
        }

        PROC_DIR.mkdir(parents=True, exist_ok=True)
        WEB_JS_DIR.mkdir(parents=True, exist_ok=True)
        (PROC_DIR / "platform_state.json").write_text(json.dumps(state_payload, indent=2), encoding="utf-8")
        (WEB_JS_DIR / "offline-snapshot.js").write_text(
            "window.REDSKY86_SNAPSHOT = " + json.dumps(state_payload) + ";\n",
            encoding="utf-8",
        )
        return state_payload


def get_cached_state() -> Dict[str, Any]:
    state_file = PROC_DIR / "platform_state.json"
    if not state_file.exists():
        return run_pipeline(mode="full", trigger_source="cold_boot")
    return json.loads(state_file.read_text(encoding="utf-8"))


if __name__ == "__main__":
    st = run_pipeline(mode="full", trigger_source="cli_build")
    print(
        f"Orchestrator complete in {st['last_event']['duration_ms']} ms | "
        f"Tracked files: {len(st['files_manifest'])} | "
        f"Net Cashflow: ${st['cashflow']['totals']['net_cashflow_usd']:,.0f}"
    )
