"""
FastAPI Real-Time Web Application Backend for Red Sky 86 F1 Enterprise Platform.
Provides:
  - Server-Sent Events (/api/events) live real-time push whenever files or assumptions change
  - Real-System Cashflow configuration & preset persistence (/api/cashflow/update)
  - Actual Cash Transaction Ledger CRUD (/api/ledger)
  - Live Block Field Overrides & Planting Simulator (/api/blocks/{block_id}/override)
  - Drag-and-Drop Raw Excel Upload & Automated Cleaning (/api/upload/raw-workbook)
  - Live Single-Block ML Yield & Profit What-If Predictor (/api/predict)
  - Secure Tracked File Downloader (/api/files/download)
  - Static Enterprise SPA Hosting (/)
"""
from __future__ import annotations

import asyncio
import datetime as dt
import json
import time
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Dict, List, Optional, Set

from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from src.pipeline.cashflow_engine import load_financial_config, save_financial_config
from src.pipeline.orchestrator import get_cached_state, run_pipeline
from src.pipeline.yield_model import predict_single_block
from src.server.file_watcher import RealTimeProjectWatcher

BASE_DIR = Path(__file__).resolve().parent.parent.parent
CONFIG_DIR = BASE_DIR / "config"
CLEAN_DIR = BASE_DIR / "data" / "cleaned"
RAW_FIELD_DIR = BASE_DIR / "data" / "raw" / "field_qaqc"
WEB_DIR = BASE_DIR / "web"


class SSEBroadcaster:
    def __init__(self) -> None:
        self.clients: Set[asyncio.Queue] = set()
        self.loop: Optional[asyncio.AbstractEventLoop] = None

    def bind_loop(self, loop: asyncio.AbstractEventLoop) -> None:
        self.loop = loop

    def publish_threadsafe(self, event_type: str, payload: Dict[str, Any]) -> None:
        if self.loop is None or not self.clients:
            return

        def _push() -> None:
            msg = f"event: {event_type}\ndata: {json.dumps(payload)}\n\n"
            for q in list(self.clients):
                try:
                    q.put_nowait(msg)
                except asyncio.QueueFull:
                    pass

        self.loop.call_soon_threadsafe(_push)


broadcaster = SSEBroadcaster()


def _on_disk_file_changed(mode: str, source_tag: str) -> None:
    try:
        broadcaster.publish_threadsafe("pipeline_started", {"trigger": source_tag, "mode": mode})
        new_state = run_pipeline(mode=mode, trigger_source=source_tag)
        broadcaster.publish_threadsafe("state_updated", new_state)
    except Exception as exc:
        broadcaster.publish_threadsafe("pipeline_error", {"trigger": source_tag, "error": str(exc)})


watcher = RealTimeProjectWatcher(on_change_callback=_on_disk_file_changed)


@asynccontextmanager
async def lifespan(app: FastAPI):
    broadcaster.bind_loop(asyncio.get_running_loop())
    get_cached_state()
    watcher.start()
    yield
    watcher.stop()


app = FastAPI(
    title="Red Sky 86 F1 — Enterprise Agronomic & Real-Time Cashflow API",
    version="5.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class CashflowUpdatePayload(BaseModel):
    preset_name: Optional[str] = None
    scenario_controls: Optional[Dict[str, Any]] = None
    active_parameters: Optional[Dict[str, float]] = None


class LedgerEntryPayload(BaseModel):
    date: str
    type: str  # "INFLOW" or "OUTFLOW"
    category: str
    description: str
    amount_usd: float
    reference_block: Optional[str] = ""


class BlockOverridePayload(BaseModel):
    planting_date: Optional[str] = None
    verified_survival_pct: Optional[float] = None
    height_cm_mean: Optional[float] = None
    canopy_avg_cm_mean: Optional[float] = None
    vigor_score_mean: Optional[float] = None
    branches_mean: Optional[float] = None
    flowers_per_plant_mean: Optional[float] = None
    plants_flowering_pct: Optional[float] = None
    young_fruits_mean: Optional[float] = None
    fruit_length_cm_mean: Optional[float] = None
    fruit_diameter_cm_mean: Optional[float] = None
    cumulative_harvest_kg: Optional[float] = None


class SingleBlockPredictPayload(BaseModel):
    zone: int = 7
    planting_doy: int = 205
    survival_pct: float = 92.0
    height_cm: float = 32.0
    canopy_cm: float = 18.0
    vigor_score: float = 4.0
    branches: float = 4.5
    flowers_per_plant: float = 3.0
    flowering_pct: float = 78.0
    observed_mkt_fruits: Optional[float] = None
    area_ha: Optional[float] = None
    density_mode: str = "Double Row"


@app.get("/api/health")
def api_health() -> Dict[str, Any]:
    return {
        "status": "ok",
        "realtime_watcher": True,
        "watched_dirs": watcher.watched_dirs,
        "connected_clients": len(broadcaster.clients),
        "server_time": dt.datetime.now().isoformat(timespec="seconds"),
    }


@app.get("/api/state")
def api_get_state() -> Dict[str, Any]:
    st = get_cached_state()
    st["realtime_status"] = {
        "watching": True,
        "watched_dirs": watcher.watched_dirs,
        "connected_clients": len(broadcaster.clients),
    }
    return st


@app.get("/api/events")
async def api_sse_events():
    q: asyncio.Queue = asyncio.Queue(maxsize=25)
    broadcaster.clients.add(q)

    async def event_generator():
        try:
            hello = json.dumps({
                "watching": True,
                "watched_dirs": watcher.watched_dirs,
                "connected_at": dt.datetime.now().isoformat(timespec="seconds"),
            })
            yield f"event: connected\ndata: {hello}\n\n"
            while True:
                try:
                    msg = await asyncio.wait_for(q.get(), timeout=15.0)
                    yield msg
                except asyncio.TimeoutError:
                    ping = json.dumps({"ts": int(time.time()), "clients": len(broadcaster.clients)})
                    yield f"event: heartbeat\ndata: {ping}\n\n"
        finally:
            broadcaster.clients.discard(q)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.post("/api/cashflow/update")
def api_update_cashflow(payload: CashflowUpdatePayload) -> Dict[str, Any]:
    cfg = load_financial_config()

    if payload.preset_name and payload.preset_name in cfg.get("presets", {}):
        preset = cfg["presets"][payload.preset_name]
        cfg["active_preset"] = payload.preset_name
        cfg["active_parameters"] = dict(preset["params"])
        cfg["scenario_controls"]["pricing_mode"] = preset.get("pricing_mode", cfg["scenario_controls"]["pricing_mode"])
        cfg["scenario_controls"]["payment_terms"] = preset.get("payment_terms", cfg["scenario_controls"]["payment_terms"])
    else:
        if payload.scenario_controls:
            cfg["scenario_controls"].update(payload.scenario_controls)
        if payload.active_parameters:
            for k, v in payload.active_parameters.items():
                if k in cfg["active_parameters"]:
                    cfg["active_parameters"][k] = max(0.0, float(v))
            cfg["active_preset"] = "Custom Live Configuration"

    watcher.suppress_briefly(2.0)
    save_financial_config(cfg)
    new_state = run_pipeline(mode="cashflow", trigger_source="ui:cashflow_settings")
    broadcaster.publish_threadsafe("state_updated", new_state)
    return new_state


@app.post("/api/ledger/add")
def api_add_ledger_tx(payload: LedgerEntryPayload) -> Dict[str, Any]:
    ledger_path = CONFIG_DIR / "cash_ledger.json"
    data = {"transactions": []}
    if ledger_path.exists():
        try:
            data = json.loads(ledger_path.read_text(encoding="utf-8"))
        except Exception:
            data = {"transactions": []}

    tx = {
        "id": uuid.uuid4().hex[:10],
        "date": payload.date,
        "type": "INFLOW" if payload.type.upper() == "INFLOW" else "OUTFLOW",
        "category": payload.category,
        "description": payload.description.strip() or payload.category,
        "amount_usd": round(max(0.0, float(payload.amount_usd)), 2),
        "reference_block": (payload.reference_block or "").strip(),
        "created_at": dt.datetime.now().isoformat(timespec="seconds"),
    }
    data.setdefault("transactions", []).insert(0, tx)

    watcher.suppress_briefly(2.0)
    ledger_path.write_text(json.dumps(data, indent=2), encoding="utf-8")
    new_state = run_pipeline(mode="cashflow", trigger_source=f"ui:ledger_{tx['type'].lower()}")
    broadcaster.publish_threadsafe("state_updated", new_state)
    return new_state


@app.delete("/api/ledger/{tx_id}")
def api_delete_ledger_tx(tx_id: str) -> Dict[str, Any]:
    ledger_path = CONFIG_DIR / "cash_ledger.json"
    if not ledger_path.exists():
        raise HTTPException(status_code=404, detail="Ledger empty")
    data = json.loads(ledger_path.read_text(encoding="utf-8"))
    data["transactions"] = [t for t in data.get("transactions", []) if t.get("id") != tx_id]

    watcher.suppress_briefly(2.0)
    ledger_path.write_text(json.dumps(data, indent=2), encoding="utf-8")
    new_state = run_pipeline(mode="cashflow", trigger_source="ui:ledger_delete")
    broadcaster.publish_threadsafe("state_updated", new_state)
    return new_state


@app.post("/api/blocks/{block_id}/override")
def api_override_block(block_id: str, payload: BlockOverridePayload) -> Dict[str, Any]:
    ov_path = CLEAN_DIR / "block_overrides.json"
    store = {"overrides": {}}
    if ov_path.exists():
        try:
            store = json.loads(ov_path.read_text(encoding="utf-8"))
        except Exception:
            store = {"overrides": {}}

    clean_dict = {k: v for k, v in payload.model_dump().items() if v is not None and v != ""}
    store.setdefault("overrides", {})[block_id] = clean_dict

    watcher.suppress_briefly(3.0)
    ov_path.write_text(json.dumps(store, indent=2), encoding="utf-8")
    new_state = run_pipeline(mode="full", trigger_source=f"ui:block_edit:{block_id}")
    broadcaster.publish_threadsafe("state_updated", new_state)
    return new_state


@app.post("/api/blocks/reset-overrides")
def api_reset_block_overrides() -> Dict[str, Any]:
    ov_path = CLEAN_DIR / "block_overrides.json"
    watcher.suppress_briefly(3.0)
    ov_path.write_text(json.dumps({"overrides": {}}, indent=2), encoding="utf-8")
    new_state = run_pipeline(mode="full", trigger_source="ui:reset_block_overrides")
    broadcaster.publish_threadsafe("state_updated", new_state)
    return new_state


@app.post("/api/predict")
def api_predict_block(payload: SingleBlockPredictPayload) -> Dict[str, Any]:
    feats = {
        "planting_doy": payload.planting_doy,
        "s1_leaf_good_pct": 95.0,
        "s1_healthy_pct": 95.0,
        "s2_survival_pct": payload.survival_pct,
        "s2_upright_pct": 92.0,
        "vigor_score_mean": payload.vigor_score,
        "height_cm_mean": payload.height_cm,
        "canopy_avg_cm_mean": payload.canopy_cm,
        "branches_mean": payload.branches,
        "flowers_per_plant_mean": payload.flowers_per_plant,
        "plants_flowering_pct": payload.flowering_pct,
        "young_fruits_mean": payload.observed_mkt_fruits if payload.observed_mkt_fruits else None,
        "s5_shape_ttt_pct": 85.0,
        "s5_orient_upright_pct": 82.0,
    }
    pred = predict_single_block(
        zone=payload.zone,
        features=feats,
        area_ha=payload.area_ha,
        density_mode=payload.density_mode,
        observed_mkt_fruits=payload.observed_mkt_fruits,
    )
    st = get_cached_state()
    tot = st["cashflow"]["totals"]
    p = st["cashflow"]["active_parameters"]
    blended_price = float(tot["blended_selling_price_kg"])
    kg = float(pred["block_harvest_kg_base"])
    ha = float(pred["area_ha"])

    rev_usd = kg * blended_price
    pick_cost = kg * float(p["harvest_picking_packing_kg"])
    direct_ha_cost = ha * (
        float(p["seed_nursery_ha"])
        + float(p["land_prep_mulch_drip_ha"])
        + float(p["crop_protection_irrigation_ha"])
        + float(p["field_maintenance_labor_ha"])
    )
    est_fert_cost = ha * 10.0 * (
        26.5 * float(p["urea_cost_kg"])
        + 60.0 * float(p["npk_cost_kg"])
        + 10.0 * float(p["dap_cost_kg"])
        + 40.0 * float(p["kcl_cost_kg"])
        + 2.5 * float(p["manure_cost_m3"])
    )
    tot_cost = pick_cost + direct_ha_cost + est_fert_cost
    pred["financials"] = {
        "blended_price_kg": round(blended_price, 3),
        "projected_revenue_usd": round(rev_usd, 2),
        "projected_direct_cost_usd": round(tot_cost, 2),
        "projected_net_contribution_usd": round(rev_usd - tot_cost, 2),
        "break_even_price_kg": round(tot_cost / kg, 3) if kg > 0 else 0.0,
    }
    return pred


@app.post("/api/upload/raw-workbook")
async def api_upload_raw_workbook(file: UploadFile = File(...)) -> Dict[str, Any]:
    if not file.filename or not file.filename.lower().endswith(".xlsx"):
        raise HTTPException(status_code=400, detail="Only .xlsx raw field workbooks are supported.")
    safe_name = Path(file.filename).name
    target = RAW_FIELD_DIR / safe_name
    content = await file.read()
    watcher.suppress_briefly(3.5)
    target.write_bytes(content)
    new_state = run_pipeline(mode="full", trigger_source=f"upload:{safe_name}")
    broadcaster.publish_threadsafe("state_updated", new_state)
    return new_state


@app.post("/api/pipeline/run")
def api_trigger_pipeline(mode: str = Query("full", pattern="^(full|cashflow)$")) -> Dict[str, Any]:
    watcher.suppress_briefly(2.5)
    new_state = run_pipeline(mode=mode, trigger_source="ui:manual_resync")
    broadcaster.publish_threadsafe("state_updated", new_state)
    return new_state


@app.get("/api/files/download")
def api_download_file(path: str = Query(...)):
    candidate = (BASE_DIR / path).resolve()
    try:
        candidate.relative_to(BASE_DIR.resolve())
    except ValueError:
        raise HTTPException(status_code=403, detail="Access outside project workspace denied.")
    if not candidate.exists() or not candidate.is_file():
        raise HTTPException(status_code=404, detail=f"File not found: {path}")
    return FileResponse(path=str(candidate), filename=candidate.name)


from src.server.pg_api import router as pg_v1_router

app.include_router(pg_v1_router)

if WEB_DIR.exists():
    app.mount("/", StaticFiles(directory=str(WEB_DIR), html=True), name="web")
