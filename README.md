# Red Sky 86 — Enterprise Chili Yield Intelligence & Financial Stress Platform

**Damnak Troyoeung (DNTY-UKMAC), Pursat, Cambodia · 86.73 ha Planted (98 Active / 113 Mapped Blocks) · Red Sky 86 F1**

An end-to-end Smart Agriculture Decision Intelligence platform combining a 6-stage QA/QC field data pipeline, **Single-Source-of-Truth Forecast Reconciliation (`public/artifacts/truth.json`)**, a **3-Model Chained ML Yield & Uncertainty Engine (`P10 / P50 / P90`)**, **Stage 8 Packhouse Harvest Verification**, **SoilGrids + MAFF/DSSA Soil Chemistry**, live **Open-Meteo Weather Risk**, and a **P10 / P50 / P90 Cashflow Stress Simulator**.

---

## Reconciled Headline Metrics (Single Source of Truth)

All headline metrics are generated deterministically by `npm run generate:truth` into `public/artifacts/truth.json`, validated at runtime with `zod`, and enforced by `npm run check:metrics`.

| Domain | Metric | Value | Provenance |
| :--- | :--- | :--- | :--- |
| **Estate Footprint** | Active Planted Area | **98 blocks · 86.73 ha** | Exact `98 × (100 / 113) = 86.73 ha` (`15` idle / `13.27 ha`; fixes legacy `87.22 ha` rounding) |
| **Method A (Local)** | Decomposed Plant Volume | **1,805.3 t** (`20.82 t/ha`) | Range `1,485.0 – 2,143.1 t` (cons–opt) from `data/processed/zone_summary.csv` & `src/data/blocksRaw.ts` |
| **Method B (Transfer)** | WorldVeg Transfer Prior | **466.0 t** (`5.37 t/ha`) | Range `303 – 681 t` (`P10–P90`) · **External benchmark (not reproduced here)** |
| **Reconciled Baseline** | 50/50 Geometric Blend | **917.2 t** (`10.58 t/ha`) | Widened union envelope: **303.0 – 2,143.1 t** (`3.87×` method ratio; see `docs/forecast_reconciliation.md`) |
| **Sanity Band** | Provisional Reference | **8 – 18 t/ha** | **needs source** (pending peer-reviewed Cambodian commercial chili citation) |
| **Local CV (Repo)** | Cat A / Cat B Horizons | H1 `0.478 / 0.583` · H3 `0.900 / 0.995` | Reproduced from `data/processed/cv_metrics.csv` (H3 = mid-season nowcast) |
| **External ML Ref** | Model 3 Tuned Extra Trees | **R² `0.948`** · CV **`0.9344`** | MAE `1,110 kg/ha` · **External benchmark (not reproduced here)** — raw WorldVeg CSVs missing |
| **Soil Lab ROI** | MAFF / DSSA Chemistry | **130.1 t avoided inputs** | `+$26,538` estimated savings vs. standard blanket basal program |
| **Data Integrity** | 6-Stage QA/QC Pipeline | **100.0% completeness** | **1,597** anomalies repaired across 40,590 cells (`0` duplicates) |
| **Excel Workbook** | Sheet Count Clarification | **9 sheets** (`10` w/ Cash Ledger) | Web export (`src/utils/xlsxExport.ts`); legacy Python exporter test (`tests/test_platform.py`) checks `6` sheets |

---

## 5 Consolidated Workspace Pillars

1. **Command Center** — Executive KPI strip, interactive **Zone P10–P50–P90 Yield Board (`Z01–Z10`)**, live alerts, 10-month Treasury curve, growth curve, and **Spatial Map & Open-Meteo Weather**.
2. **Blocks & Harvest** — Full **113-block Explorer** with filters, slide-over Inspector Drawer, live field overrides, and **Stage 8 Harvest Verification** (`0/98` baseline weighed).
3. **Yield ML & Simulator** — **Forecast Reconciliation** (default tab: side-by-side comparison, interactive blend slider, sanity band, root-cause table, cashflow impact, local CV table), **Live 3-Model Simulator**, **8-Model Benchmarks & Loss Curves**, **Diagnostics & Soil Lab**, and **Scientific Reality Check**.
4. **Cashflow Stress** — `P10 / P50 / P90` confidence switcher, sensitivity sliders, cumulative cashflow risk envelope, scenario matrix & 5×5 heatmap, and editable monthly cash ledger.
5. **Data & Reports** — 6-stage QA/QC pipeline runner, CSV/Excel validator, sync configuration, 9-sheet (10 with ledger) Master `.xlsx` export, and printable Executive Brief.

---

## Quick Start & Verification Scripts

### Node.js / Vite / React 19

```bash
npm install
cp .env.example .env
npm run dev             # Starts Express + Vite on http://localhost:3000
npm run generate:truth  # Deterministically rebuilds public/artifacts/truth.json
npm run check:metrics   # CI guardrail: fails if hard-coded headline literals appear in src/
npm test                # Runs Vitest unit & truth schema contract tests
npm run lint            # TypeScript check (tsc --noEmit)
npm run build           # Production Vite build
```

### Offline Python Pipeline & Tests

```bash
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python scripts/run_pipeline.py
pytest
```

