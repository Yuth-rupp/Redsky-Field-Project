# Red Sky 86 — Enterprise Chili Yield Intelligence & Financial Stress Platform

**Damnak Troyoeung (DNTY-UKMAC), Pursat, Cambodia · 86.73 ha Planted (98 Active / 113 Mapped Blocks) · Red Sky 86 F1**

Red Sky 86 is a decision-intelligence web platform built for commercial **Red Sky 86 F1** chili operations at Damnak Troyoeung (`DNTY-UKMAC`), Pursat, Cambodia. It turns QA/QC-cleaned agronomic scouting logs, MAFF/DSSA soil chemistry, SoilGrids maps, and live Open-Meteo weather into **single-source-of-truth P10/P50/P90 yield forecasts**, **honest cross-validated ML diagnostics**, **Stage 8 offline-first packhouse calibration**, **10,000-run Monte Carlo cashflow stress testing**, **data lineage audits**, and a **tool-grounded Gemini Copilot** — running Node/browser-only at runtime with all Python ML confined to an offline reproducible pipeline (`ml/`).

---

## Screenshots

| Command Center | Forecast Reconciliation & Model Card |
| :---: | :---: |
| *`[placeholder: docs/screenshots/command-center.png]`* | *`[placeholder: docs/screenshots/reconciliation-model-card.png]`* |
| **Monte Carlo Cashflow Stress** | **360px Field Mode (English & Khmer)** |
| *`[placeholder: docs/screenshots/cashflow-monte-carlo.png]`* | *`[placeholder: docs/screenshots/field-mode-km.png]`* |

---

## Architecture

```mermaid
flowchart LR
  Raw["Raw Field Data & Config\n(data/processed, config/*.json)"] --> TruthGen["npm run generate:truth\n(scripts/generate-truth.mjs)"]
  Raw --> ML["Offline Python ML\n(python3 ml/run_all.py)"]
  TruthGen --> Artifacts["public/artifacts/*.json\ntruth · model_card · metrics\ncalibration · forest_model · manifest"]
  ML --> Artifacts
  Artifacts --> SPA["React 19 + TypeScript SPA\n(Vite, PWA, Tailwind 4, Recharts, Leaflet)"]
  SPA --> Forest["In-Browser Forest\n(src/lib/forest.ts)"]
  SPA --> MC["Web Worker Monte Carlo\n(10,000 seeded runs)"]
  SPA --> Store["Offline Storage\n(IndexedDB / Firestore adapter)"]
  Artifacts --> Server["Express server.ts\n(helmet, Zod, rate limit)"]
  Server --> Copilot["Grounded Gemini Copilot\n(11 function-calling tools + fallback)"]
```

### How the Numbers Are Produced

1. **Single Source of Truth (`truth.json`):** `npm run generate:truth` derives estate area (`98 × 100/113 = 86.73 ha`), Method A (`1,805.3 t`), Method B (`466.0 t`, flagged *External benchmark*), the 50/50 geometric-mean reconciled P50 (`917.2 t`) with widened union envelope (`303.0–2,143.1 t`), and reconciled cashflow totals (`+$232,855` P50). Runtime validation via `zod` runs at startup; `npm run check:metrics` blocks hardcoded headline literals in `src/`.
2. **Reproducible Offline ML (`ml/run_all.py`):** Trains a leak-free ExtraTrees regressor (`≤45 DAT` traits, excluding confounded `planting_doy`) with dual **LOZO GroupKFold** and **Planting-Week GroupKFold**, naive baselines, bootstrap 95% CIs, split-conformal residuals, grouped permutation audit, and exports compact JSON decision trees for zero-Python browser inference (`src/lib/forest.ts`, verified `< 1e-6` parity over 200 samples).
3. **Manifest Hashing:** `public/artifacts/manifest.json` records SHA-256 hashes over every artifact JSON (`manifest_hash: 4b7c99e971978432`, displayed in the Sidebar footer and cited by Copilot answers).

---

## Reconciled Headline Metrics (`public/artifacts/truth.json` & `model_card.json`)

| Domain | Metric | Value | Provenance / Status |
| :--- | :--- | :--- | :--- |
| **Estate Footprint** | Active Planted Area | **98 blocks · 86.73 ha** | Exact `98 × (100/113)` (`15` idle / `13.27 ha`; fixes legacy `87.22 ha`) |
| **Method A (Local)** | Decomposed Plant Volume | **1,805.3 t** (`20.82 t/ha`) | Range `1,485.0–2,143.1 t` from `data/processed/zone_summary.csv` & `blocksRaw.ts` |
| **Method B (Transfer)** | WorldVeg Transfer Prior | **466.0 t** (`5.37 t/ha`) | Range `303–681 t` · **External benchmark (not reproduced here)** |
| **Reconciled Headline** | 50/50 Geometric Blend | **917.2 t** (`10.58 t/ha`) | Union **P10–P90: 303.0–2,143.1 t** (`3.87×` gap; next 7d: `42.9 t`) |
| **Sanity Band** | Provisional Reference | **8–18 t/ha** (typ. `13 t/ha`) | **`needs source`** (`config/agronomic_standards.json`) |
| **Reconciled Cashflow** | Net Cashflow (P10/P50/P90) | **+$232,855** P50 | `P10 -$179,642` (`-43.1%` ROI) · `P90 +$1,056,169` (`170.7%` ROI) · opening `$250,000` |
| **Local Forecast (LOZO)** | ExtraTrees (No Date, `n=67`) | **R² -0.488 · MAE 7.71** | Does **not** beat Naive Median (`7.35`) or Mean (`7.43`); conformal coverage **79.1%** vs. 80% |
| **Legacy H3 Nowcast** | Obs 60-DAT × SFV | Cat A `0.900` · Cat B `0.995` | **Mid-season nowcast only** — never presented as early forecast skill |
| **External ML Ref** | Model 3 Tuned Extra Trees | **R² 0.948 · CV 0.9344** | MAE `1,110 kg/ha` · **External benchmark (not reproduced here)** |
| **Soil Lab ROI** | MAFF / DSSA (A1 / A2) | **130.1 t avoided inputs** | `+$26,538` est. savings (unit costs flagged `needs source`) |
| **Data Quality** | 6-Stage QA/QC Pipeline | **100.0% completeness** | `1,597` anomalies repaired (`1,394` formula bugs, `4` orphans quarantined, `0` dupes) |
| **Excel Workbook** | Canonical Export | **9 sheets** (`10` w/ Cash Ledger) | `exceljs` web export + `openpyxl` Python exporter |

---

## 5 Workspace Pillars

1. **Command Center** — KPI strip, interactive Zone `P10–P50–P90` Yield Board (`Z01–Z10`), alerts, Treasury curve, growth curve, plain-language `"In simple words:"` captions, and lazy-loaded Spatial Map + Open-Meteo Weather.
2. **Blocks & Harvest** — 113-block Explorer, Inspector Drawer, manual overrides with audit trail, **Stage 8 Packhouse Verification** (`0/98` baseline, Empirical Bayes shrinkage, EWMA drift chart, frozen snapshot ledger, 30-block retraining progress bar + CSV export), and **360px Field Mode**.
3. **Yield ML & Simulator** — **Forecast Reconciliation** (side-by-side Methods A & B, blend slider, sanity band, root-cause table), **Model Card** (dual CV, CIs, baselines, conformal coverage, confounding audit, learning curve, Forecast vs. Nowcast toggle), **3-Model Simulator**, **Benchmarks & Loss**, **Diagnostics & Soil**, and **Reality Check**.
4. **Cashflow Stress** — `P10/P50/P90` switcher, **10,000-run Web Worker Monte Carlo** (correlation sliders, liquidity deficit probability, ±20% Tornado, break-even surface), **Assumption Register** (`needs source` badges), **4 Operational Decision Modules**, scenario matrix, and editable cash ledger.
5. **Data & Reports** — 6-stage QA/QC runner, Zod CSV/XLSX validator with fix hints, **Trust, Lineage Diff & Audit Log** (`>2%` high-impact flags, `>5%` block diff), 9/10-sheet `.xlsx` export (`exceljs`), and printable PDF Executive Brief (incl. Model Card + Assumption Register).

Bilingual **English / ខ្មែរ (Khmer)** toggle, WCAG 2.2 AA keyboard focus trapping, `prefers-reduced-motion` compliance, `ErrorBoundary` diagnostics download, and offline-first PWA (`vite-plugin-pwa`).

---

## 10-Minute Reproduction Steps

```bash
# 1. Install dependencies (Node 22 + Python 3.12)
npm ci
cp .env.example .env            # Optional: add server-side GEMINI_API_KEY
pip install -r ml/requirements.txt

# 2. Regenerate single-source-of-truth & offline ML artifacts
npm run generate:truth
python3 ml/run_all.py

# 3. Start the app (Express API + Vite HMR on http://localhost:3000)
npm run dev
```

### Verification Commands

```bash
npm run check:metrics      # Hardcoded headline literal guardrail
npm run lint               # ESLint (incl. jsx-a11y) + strict tsc --noEmit
npm run test:coverage      # Vitest + v8 coverage (≥80% lines on src/lib & src/utils)
npm run eval:copilot       # 25 golden grounded-Copilot checks (fallback or live Gemini)
npm run build              # Production Vite build + PWA service worker
npm run check:bundle       # Initial JS ≤ 350 kB gzip budget
npm run test:e2e           # Playwright smoke tests (5 pillars, Khmer, Esc, 360px Field Mode)
python3 -m pytest          # Python unit + tmp_path E2E pipeline tests
npm audit --audit-level=high
```

---

## Limitations

- **Zero local packhouse weigh-ins (`0 / 98`):** All estate tonnage totals remain pre-harvest projections until Stage 8 scale weights arrive.
- **WorldVeg domain transfer gap:** Raw WorldVeg CSVs and NASA POWER extracts are absent from this repo; Models 1–3 cannot be reproduced here and are flagged `External benchmark (not reproduced here)`.
- **Small local sample sizes (`n = 22–67`) & unobserved zones:** Zones `Z01` and `Z02` have zero 60-DAT fruit samples; `Z10` exhibits severe conformal under-coverage (`25.0%`).
- **Confounded `planting_doy`:** Zones were transplanted sequentially (`2026-W27` to `W36`), causing an 82.3% drop in grouped within-zone permutation importance.
- **Unsourced financial & agronomic defaults:** 18 of 19 financial parameters and the `8–18 t/ha` chili sanity band are flagged **`needs source`** pending real quotes, contracts, and citations.
- **Machine-translated Khmer strings:** Pending native speaker review logged in `src/i18n/TODO_REVIEW.md`.

---

## Documentation Index

- [`docs/forecast_reconciliation.md`](docs/forecast_reconciliation.md) — Method A vs. Method B reconciliation rule & cashflow impact
- [`docs/model_card.md`](docs/model_card.md) — Dual CV metrics, CIs, conformal coverage, confounding audit & Forecast vs. Nowcast
- [`docs/stage8_calibration.md`](docs/stage8_calibration.md) — Empirical Bayes, EWMA drift, frozen snapshots & airplane-mode PWA test steps
- [`docs/cashflow_monte_carlo.md`](docs/cashflow_monte_carlo.md) — Seeded Monte Carlo simulation & decision rules
- [`docs/data_trust_lineage.md`](docs/data_trust_lineage.md) — Zod validation, 15 repair rules, lineage diff & audit log
- [`docs/ai_copilot_grounding.md`](docs/ai_copilot_grounding.md) — Tool-grounded Gemini Copilot architecture & golden evals
- [`docs/data_dictionary.md`](docs/data_dictionary.md) — All artifact JSON schemas, `blocksRaw.ts`, CSV imports & IndexedDB stores
- [`docs/assumptions.md`](docs/assumptions.md) — Full assumption register (`financial_defaults.json` & `agronomic_standards.json`)
- [`docs/runbook.md`](docs/runbook.md) — Retraining & release workflow after ≥30 Stage 8 weigh-ins
- [`CONTRIBUTING.md`](CONTRIBUTING.md) · [`SECURITY.md`](SECURITY.md) · [`LICENSE`](LICENSE)

---

## Roadmap

1. Collect **≥30 Stage 8 packhouse weigh-ins** across ≥5 zones (prioritizing `Z01`, `Z02`, `Z08`, `Z09`, `Z10`) and retrain via `docs/runbook.md`.
2. Ingest raw **WorldVeg trial CSVs** and NASA POWER extracts into `data/raw/worldveg/` to reproduce Models 1–3 locally.
3. Archive signed vendor invoices, wholesale off-take quotes, and a peer-reviewed Cambodian chili yield citation to clear all **`needs source`** flags.
4. Connect optional **Firebase Firestore** sync for multi-device packhouse crews.
5. Complete **native Khmer speaker review** of `src/i18n/TODO_REVIEW.md`.
