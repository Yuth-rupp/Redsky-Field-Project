# Red Sky 86 F1 — Enterprise Agronomic, Dataset Cleaning & Real-Time Cashflow Platform (v5.0)

End-to-end **automated raw dataset cleaning**, **physics-decomposed category-separated ML yield prediction**, **real-system commercial cashflow & working capital modeling**, **live 6-sheet Excel synchronization**, and **real-time file-watching enterprise web application** for the **100-ha Red Sky 86 F1 Commercial Chili Farm** (98 planted blocks / 86.73 ha + 15 unplanted reserve blocks / 13.27 ha across 10 zones).

---

## Clean Modular Project Architecture

```text
RedSky86_Enterprise_Platform/
├── config/
│   ├── agronomic_standards.json         # Red Sky 86 F1 0-150 DAT standards, densities, nutrient schedule & soil lab proof
│   ├── financial_defaults.json          # Persisted real-system cashflow settings & 4 commercial presets
│   ├── raw_column_schema.csv            # Canonical 334-column raw field Excel dictionary
│   ├── qc_guidelines.csv                # GREEN / YELLOW / RED agronomic QA thresholds
│   └── cash_ledger.json                 # Actual farm cash receipts & expense vouchers log
├── data/
│   ├── raw/
│   │   ├── field_qaqc/                  # Watched raw field workbooks (QA_QC-Management_DNTY-UKMAC.xlsx)
│   │   └── references/                  # DSSA Soil Lab PDF/JSON, Planting Guide PDF, Laminated Field Guide, Growth Standard
│   ├── cleaned/                         # Automated ETL outputs:
│   │   ├── blocks_wide_clean.csv        # 113 cleaned blocks with standardized traits & QA flags
│   │   ├── plant_slots_clean.csv        # 22,600 cleaned per-plant measurements (outliers & non-numeric masked)
│   │   ├── weekly_pest_clean.csv        # 2,373 cleaned weekly IPM pest checks (year-1900 formula bug repaired)
│   │   ├── data_quality_report.json     # 15-rule anomaly report & cell-by-cell repair audit
│   │   ├── block_overrides.json         # Live field updates / newly planted blocks from Web UI
│   │   └── QAQC_Chili_Farm_Cleaned.xlsx # 4-sheet cleaned agronomic audit workbook
│   └── processed/                       # ML & Cashflow outputs:
│       ├── block_predictions.csv
│       ├── unplanted_blocks.csv
│       ├── zone_summary.csv
│       ├── monthly_cashflow.csv
│       ├── cv_metrics.csv
│       ├── feature_importance.csv
│       └── platform_state.json          # Master synchronized state payload
├── models/
│   └── artifacts/                       # 6 trained scikit-learn joblib pipelines + model_metadata.json
├── exports/
│   └── RedSky86_Master_Cashflow_Workbook.xlsx  # Auto-synced 6-sheet Excel Financial & Agronomic Model
├── src/
│   ├── pipeline/
│   │   ├── data_cleaner.py              # Raw 334-col Excel parser & 15-rule automated cleaning engine
│   │   ├── yield_model.py               # Category A (ExtraTrees) & Category B (RandomForest) decomposed ML engine
│   │   ├── cashflow_engine.py           # Real-system commercial cashflow, grading, AR lags, sensitivity & ledger
│   │   ├── excel_exporter.py            # Dynamic 6-sheet Excel formula & chart builder
│   │   └── orchestrator.py              # Incremental pipeline runner, SHA-256 file manifest & offline snapshot writer
│   └── server/
│       ├── app.py                       # FastAPI REST + Server-Sent Events (/api/events) backend
│       └── file_watcher.py              # Watchdog real-time disk monitor (auto-syncs Excel, configs & browser)
├── web/
│   ├── index.html                       # 6-Workspace Enterprise Web Application (works via FastAPI & offline file://)
│   ├── css/styles.css                   # Enterprise design system
│   └── js/
│       ├── app.js                       # SPA controller, Chart.js visuals & real-time SSE client
│       └── offline-snapshot.js          # Auto-synced fallback snapshot for zero-server file:// viewing
├── scripts/
│   ├── start_realtime_app.bat           # One-click Windows launcher (starts FastAPI + Watchdog + opens browser)
│   └── run_pipeline.py                  # CLI full ETL -> ML -> Cashflow -> Excel runner
├── tests/
│   └── test_platform.py                 # Automated end-to-end verification suite
└── requirements.txt
```

---

## Quick Start

### Option 1: Launch Full Real-Time Web Application + Live File Watcher (Recommended)
Double-click **`scripts\start_realtime_app.bat`**, or run in PowerShell:

```powershell
cd C:\Users\ASUS\.gemini\antigravity\scratch\RedSky86_Enterprise_Platform
$env:PYTHONPATH = (Get-Location).Path
python -m uvicorn src.server.app:app --host 127.0.0.1 --port 8050
```
Then open **`http://127.0.0.1:8050`**.
- Edit `data/raw/field_qaqc/QA_QC-Management_DNTY-UKMAC.xlsx` in Excel or drop a new `.xlsx` file into `data/raw/field_qaqc/` — `watchdog` detects the disk save automatically, runs `data_cleaner -> yield_model -> cashflow_engine -> excel_exporter`, and pushes live updates to your open browser tabs via SSE!
- Change any financial price, preset, block override, or cash ledger entry in the Web UI — it persists to disk and updates `exports/RedSky86_Master_Cashflow_Workbook.xlsx` immediately.

### Option 2: Zero-Server Offline Mode
Double-click **`web\index.html`** directly in File Explorer. It loads the auto-synced `web/js/offline-snapshot.js` snapshot.

### Option 3: CLI Pipeline Rebuild & Automated Tests
```powershell
$env:PYTHONPATH = "C:\Users\ASUS\.gemini\antigravity\scratch\RedSky86_Enterprise_Platform"
python scripts/run_pipeline.py
python tests/test_platform.py
```
