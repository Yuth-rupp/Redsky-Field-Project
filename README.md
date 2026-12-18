# Red Sky 86 — Enterprise Chili Yield Intelligence & Financial Stress Platform

**Damnak Troyoeung (DNTY-UKMAC), Pursat, Cambodia · 87.22 ha Planted (98 Active / 113 Mapped Blocks) · Red Sky 86 F1**

An end-to-end Smart Agriculture Decision Intelligence platform combining a 6-stage QA/QC field data pipeline, a **3-Model Chained ML Yield & Uncertainty Engine (`P10 / P50 / P90`)**, **Stage 8 Packhouse Harvest Verification**, **SoilGrids + MAFF/DSSA Soil Chemistry**, live **Open-Meteo Weather Risk**, and a **P10 / P50 / P90 Cashflow Stress Simulator**.

---

## System Architecture

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│  1. FIELD INGESTION & QA/QC PIPELINE (6 Stages · 15 Repair Rules)            │
│     • DNTY Field Scouting (129 raw rows → 113 blocks, 98 planted / 87.22 ha) │
│     • WorldVeg Multi-Genotype Reference Trials (N = 899 plots)               │
│     • NASA POWER Agro-Climatology + Open-Meteo 7-Day Live Forecast           │
│     • SoilGrids 0–30 cm Geospatial Profile + MAFF/DSSA Soil Lab (A1/A2)      │
└──────────────────────────────────────┬───────────────────────────────────────┘
                                       ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│  2. 3-MODEL CHAINED ML INFERENCE & P10–P50–P90 UNCERTAINTY ENGINE            │
│     Model 1 (Pod Weight, R² 0.97)  ──►  Model 2 (60-DAT Fruits, R² 0.69)     │
│                                                  │                           │
│                                                  ▼                           │
│     Model 3 (Tuned Extra Trees · WorldVeg Genotype Holdout R² = 0.948)       │
│     Outputs: Block & Zone P10 (Cautious) · P50 (Median) · P90 (Optimistic)   │
└──────────────────────────────────────┬───────────────────────────────────────┘
                                       ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│  3. DECISION INTELLIGENCE, TREASURY STRESS & STAGE 8 CALIBRATION             │
│     • P10 / P50 / P90 10-Month Cashflow Risk Envelope & 5×5 Matrix           │
│     • Stage 8 Packhouse Scale Weigh-Ins vs. Frozen Forecasts (Live MAE/Bias) │
│     • 9-Sheet Master Excel (.xlsx), Boardroom Brief PDF/MD, & Red Sky AI     │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## Reconciled Headline Metrics (Single Source of Truth)

| Domain | Metric | Value | Notes |
| :--- | :--- | :--- | :--- |
| **Estate Footprint** | Active Planted Area | **98 blocks · 87.22 ha** | 10 irrigation zones (`Z01–Z10`) + 15 unplanted reserve blocks (`113` mapped) |
| **Estate Yield Forecast** | Projected Harvest (`P50`) | **466 t** (`5.34 t/ha` mean) | Full uncertainty envelope: **303–681 t** (`P10–P90`) |
| **Near-Term Harvest** | Next 7-Day Marketable | **21.8 t** | Derived from Model 1 pod weight chain across fruiting blocks |
| **Risk & Calibration** | Soil / Weather Risk Alerts | **68 / 98 blocks** | SoilGrids pH 5.7–5.8 & clay watch; Stage 8 baseline `0 / 98` weighed pre-harvest |
| **Headline ML Model** | Model 3 — Tuned Extra Trees | **Test R² = 0.948** | 5-Fold GroupKFold CV **R² = 0.9344** · MAE **1,110 kg/ha** (**-82%** vs `6,265 kg/ha` baseline) |
| **Holdout Accuracy** | Genotype Holdout Precision | **86.2% within ±1.5 t/ha** | **50.3%** within ±15% · Model 1 Pod Weight **R² = 0.97** · Model 2 Fruits (N=66) **R² = 0.69** |
| **Soil Lab ROI** | MAFF / DSSA Chemistry | **130.1 t avoided inputs** | Eliminates unnecessary basal Lime & Super-P in verified high-pH/high-P sectors |
| **Data Integrity** | 6-Stage QA/QC Pipeline | **100.0% completeness** | **1,597** anomalies repaired across 40,590 cells (`0` duplicate records) |

> *Note: Auxiliary `catA_*` and `catB_*` scikit-learn models inside `models/artifacts/` serve as **Internal QA/QC Feature-Stage Artifacts (Category A/B)** and are distinct from the headline WorldVeg 3-Model Production Harvest Forecast (`R² = 0.948`).*

---

## 5 Consolidated Workspace Pillars

1. **Command Center** — Executive KPI strip, interactive **Zone P10–P50–P90 Yield Board (`Z01–Z10`)** (Chart & Table toggle), compact Live Operational Alerts, 10-month Treasury curve, 0–150 DAT growth standard, and **Spatial Map & Open-Meteo Weather**.
2. **Blocks & Harvest** — Full **113-block Explorer** with quick filters (`Harvest-Ready`, `High Risk`, `Underperforming`, `Unplanted`), unified slide-over Inspector Drawer with live overrides, and **Stage 8 Harvest Verification** (live weigh-in logging, 12-block demo batch, calibration error, and `actual_harvest_input.csv` export).
3. **Yield ML & Simulator** — **Live 3-Model Chained Simulator** (default tab) with presets, sliders, P10/P50/P90 yield & block cashflow outputs; **8-Model Benchmarks & Loss Curves**; **Diagnostics, EDA & SoilGrids/DSSA Lab**; and **Scientific Reality Check**.
4. **Cashflow Stress** — Top `P10 / P50 / P90` confidence switcher, live sensitivity sliders, cumulative cashflow risk envelope, scenario matrix & 5×5 heatmap, and an editable monthly cash ledger.
5. **Data & Reports** — Interactive 6-stage QA/QC pipeline runner, Before → After repair preview, completeness waterfall, drag-and-drop CSV/Excel validator, REST/PostgreSQL sync configuration, and 9-sheet Master `.xlsx` / Boardroom Executive Brief exports.

---

## Scientific Reality Check (Model Governance)

High research-trial `R²` (`0.948` on WorldVeg genotype holdout) does not eliminate field uncertainty at Damnak Troyoeung:
1. **Zero Local Weighed Harvest Baseline (`0 / 98`)**: Until Stage 8 packhouse scale weights verify ≥30 local blocks, plan cashflow and logistics across the full `P10–P90` envelope (`303–681 t`).
2. **Small-Sample Model 2 Bottleneck (`N = 66`)**: Early 60-DAT fruiting (`Holdout MSE 0.510` vs `Train 0.046`) drives most of the prediction spread.
3. **Domain Transfer Gap**: WorldVeg research plots (`N = 899`) differ in management intensity from commercial 1-ha blocks at DNTY.
4. **Spatial Soil Coverage**: MAFF/DSSA lab assays cover Fields A1/A2; SoilGrids flags outer-zone acidity (`pH 5.7–5.8`) and `31–36%` clay drainage risk across Zones 3–10.
5. **Pre-Harvest Stress Shock**: Severe weather or pest events reduce yield up to `-87%` in WorldVeg stress trials.

---

## Quick Start

### 1. Frontend & Full-Stack Dev Server (Node.js / Vite / React 19)

```bash
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:3000`. The UI runs cleanly standalone (with full local persistence, Open-Meteo live weather, and client-side analytical Copilot) and automatically connects to `/api/copilot` if `GEMINI_API_KEY` is configured on the Express server.

### 2. Python Data Pipeline, ML Training & Tests

```bash
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt

# Run the 6-stage QA/QC, ML inference, and cashflow pipeline
python scripts/run_pipeline.py

# Run automated test suite
pytest
```

### 3. Production Build & Static Hosting (Vercel / Netlify)

```bash
npm run build
```

Deploy the generated `dist/` output directly to Vercel or any static host. When hosted statically without a backend API, the platform automatically runs in zero-error standalone mode with live Open-Meteo weather, full P10–P90 simulation, Stage 8 weigh-ins, Excel/CSV exports, and deterministic Red Sky AI briefings.
