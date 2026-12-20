# Phase 4 — Cashflow Monte Carlo, Decision Modules & ExcelJS Migration

## 1. Seeded Monte Carlo Cashflow Engine (`src/lib/monteCarlo.ts` & `src/workers/monteCarlo.worker.ts`)
- Runs **10,000 deterministic simulations** off the main thread in a dedicated Web Worker (seed `862026`, Mulberry32 PRNG + Box–Muller Gaussians).
- Models correlated yield and farm-gate price shocks (`ρ = -0.25` supply-glut relationship), cost inflation (`σ = 8%`), and post-harvest cull/spoilage variance (`σ = 4%`).
- Outputs dual-currency **USD & KHR** quantiles (`P5`, `P10`, `P25`, `P50`, `P75`, `P90`, `P95`, default FX `4,080 KHR/USD`), **Probability of Loss**, **CVaR (Expected Shortfall, worst 10%)**, and **≥25% ROI probability**.
- Includes an interactive **Off-Taker Floor-Price Hedge** slider to quantify exact reductions in loss probability and tail shortfall.

## 2. Sensitivity & Break-Even Tools
- **Tornado Sensitivity Chart:** Ranks 6 key drivers by total net-profit swing (`±1.28σ`).
- **Break-Even Profitability Surface:** 7×7 grid of farm-gate price (`$0.50–$1.15/kg`) vs. estate yield (`3.0–10.0 t/ha`).
- **Assumption Register:** Explicit 9-entry provenance catalog distinguishing `Verified Local`, `DSSA Lab`, `Market Ref`, and `Provisional` parameters.

## 3. Four Executive Decision Modules
1. **Working Capital & Credit Line Sizing** — covers peak monthly cash trough plus tail drawdown buffer.
2. **Idle-Block Expansion (15 reserve blocks / 13.27 ha)** — marginal CAPEX, expected revenue, ROI, and Go/Conditional/Hold verdict.
3. **Off-Taker Floor-Price Hedge** — compares unhedged spot exposure vs. hedged downside protection.
4. **Acid-Soil Lime & Drainage Remediation** — targeted outer-zone clay/pH remediation economics while retaining DSSA lab savings on verified sectors.

## 4. `exceljs` Security Migration
- Removed legacy `xlsx@0.18.5` from `package.json`.
- Rewrote `src/utils/xlsxExport.ts` using `exceljs` for styled, frozen-header multi-sheet `.xlsx` exports and safe in-browser `.xlsx` + pure-JS `.csv` upload parsing.

## 5. Boardroom Brief PDF
- `ExecutiveBriefModal.tsx` now includes the live Monte Carlo envelope (`P10/P50/P90`, KHR reference, loss probability spot vs. hedged, CVaR), active Stage 8 EB multiplier/locked snapshot ID, and all 4 decision module verdicts with `@media print` styling.
