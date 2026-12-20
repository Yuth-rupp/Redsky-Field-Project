# Assumption Register — Financial Defaults & Agronomic Standards

> **Rule:** Every planning parameter that lacks a verified commercial quote, invoice, or peer-reviewed citation carries an explicit **`needs source`** badge both here and in the Cashflow Stress UI / Executive Brief export. Never treat provisional defaults as audited actuals.

## 1. Financial Assumptions (`config/financial_defaults.json`)

Active preset: **`Cambodia Commercial Benchmark`** (Graded Commercial: Grade A + B + Cull, Spot Cash 0-Day).

| Parameter Key | Default Value | Owner | Date | Confidence | Source / Status | Note |
| :--- | :---: | :--- | :--- | :---: | :--- | :--- |
| `selling_price_grade_a` | `$0.85/kg` | Farm Commercial Lead | 2026-10-01 | Low | **`needs source`** | Local wholesale chili quote required (placeholder default). |
| `selling_price_grade_b` | `$0.42/kg` | Farm Commercial Lead | 2026-10-01 | Low | **`needs source`** | Secondary/processor off-take quote required. |
| `grade_a_share_pct` | `88.0%` | Packhouse Lead | 2026-10-01 | Low | **`needs source`** | Pending Stage 8 packhouse grading tally. |
| `grade_b_share_pct` | `8.0%` | Packhouse Lead | 2026-10-01 | Low | **`needs source`** | Pending Stage 8 packhouse grading tally. |
| `post_harvest_shrink_pct` | `4.0%` | Packhouse Lead | 2026-10-01 | Low | **`needs source`** | Pending Stage 8 reject weigh-outs. |
| `urea_cost_kg` | `$0.58/kg` | Procurement | 2026-10-01 | Medium | **`needs source`** | Attach supplier invoice. |
| `npk_cost_kg` | `$0.68/kg` | Procurement | 2026-10-01 | Medium | **`needs source`** | Attach supplier invoice. |
| `dap_cost_kg` | `$0.78/kg` | Procurement | 2026-10-01 | Medium | **`needs source`** | Attach supplier invoice. |
| `kcl_cost_kg` | `$0.62/kg` | Procurement | 2026-10-01 | Medium | **`needs source`** | Attach supplier invoice. |
| `manure_cost_m3` | `$14.00/m³` | Procurement | 2026-10-01 | Low | **`needs source`** | Local organic manure supplier quote needed. |
| `lime_cost_kg` | `$0.14/kg` | Agronomy Lead | 2026-10-01 | Medium | DSSA Soil Lab avoidance baseline · **`needs source`** | Verify delivered unit cost per kg. |
| `super_p_cost_kg` | `$0.38/kg` | Agronomy Lead | 2026-10-01 | Medium | DSSA Soil Lab avoidance baseline · **`needs source`** | Verify delivered unit cost per kg. |
| `seed_nursery_ha` | `$320/ha` | Nursery Manager | 2026-10-01 | Low | **`needs source`** | Golden Coin Seeds invoice pending. |
| `land_prep_mulch_drip_ha` | `$680/ha` | Operations Lead | 2026-10-01 | Low | **`needs source`** | Contractor BOQ pending. |
| `crop_protection_irrigation_ha` | `$540/ha` | Agronomy Lead | 2026-10-01 | Low | **`needs source`** | Fuel & IPM invoice pending. |
| `field_maintenance_labor_ha` | `$660/ha` | HR / Field Lead | 2026-10-01 | Low | **`needs source`** | Cambodia wage sheet pending. |
| `harvest_picking_packing_kg` | `$0.11/kg` | Packhouse Lead | 2026-10-01 | Low | **`needs source`** | Piece-rate picking contract pending. |
| `fixed_monthly_overhead_usd` | `$8,500/mo` | Finance Lead | 2026-10-01 | Low | **`needs source`** | Trial balance confirmation pending. |
| `opening_cash_usd` | `$250,000` | Finance Lead | 2026-06-01 | Medium | Treasury baseline config (sourced) | Working capital reserve assumption. |

**Summary:** 18 of 19 financial defaults are currently flagged **`needs source`** and require signed vendor invoices, labor sheets, wholesale buyer quotes, or Stage 8 packhouse records. Use **`Teacher Blank Mode ($0.00)`** for zero-assumption classroom entry.

## 2. Agronomic Standards (`config/agronomic_standards.json`)

| Constant / Standard | Configured Value | Status / Evidence |
| :--- | :--- | :--- |
| **Total Estate Footprint** | `100.0 ha` (`113` mapped / `98` planted = `86.73 ha` exact) | Verified from estate block table (`src/data/blocksRaw.ts`). |
| **Planting Density** | Double Row: `48,000 plants/ha` · Single Row: `36,000 plants/ha` | Standard commercial spacing configuration. |
| **Commercial Chili Sanity Band** | Low `8 t/ha` · Typical `13 t/ha` · High `18 t/ha` | **`needs source`** — placeholder range pending cited Cambodia/Mekong commercial Red Sky 86 F1 trial or extension literature. |
| **Harvest Cycle Picks** | `[75, 90, 105, 120, 135]` DAT (Equal 5-Pick or Bell-Curve 15/25/25/20/15%) | Internal crop plan configuration. |
| **Guide Pod & Yield Specs** | `6.5–7.8 cm` length, `1.1–1.2 cm` diameter, `1.50–1.60 kg/plant` theoretical guide | Seed-guide ceiling (not realized commercial P50). |
| **MAFF / DSSA Soil Lab (A1 / A2)** | pH `7.16 / 7.11` (neutral-alkaline), Bray-II P `155 / 173 ppm` (very high), OM `2.92% / 3.20%`, CEC `18.4 / 18.5` | Supports avoiding `95.4 t` basal lime and `34.7 t` Super-P (`130.1 t` total, `+$26,538` estimated savings; unit costs flagged `needs source`). Note: lab coverage covers A1/A2 only; non-lab blocks rely on SoilGrids interpolation. |

## 3. Monte Carlo Risk & Correlation Defaults (`src/lib/monteCarlo.ts`)

- Seeded deterministic engine (`seed = 862026`, `10,000` runs executed off the main thread in a Web Worker).
- Yield distribution spans the reconciled P10–P90 envelope (`303.0–2,143.1 t` around `917.2 t` P50).
- User-editable correlation sliders (`yieldCullCorr`, `inputFxCorr`) and opening cash reserve (`$250,000` default) let treasury stress-test joint downside shocks.
