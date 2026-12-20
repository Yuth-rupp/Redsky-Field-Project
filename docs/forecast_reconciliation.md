# Forecast Reconciliation — Local Decomposed Volume vs. WorldVeg Transfer Prior

> **Status:** Active pre-harvest reconciliation (0 / 98 planted blocks weighed at Stage 8 packhouse).
> **Single Source of Truth:** `public/artifacts/truth.json` generated deterministically by `node scripts/generate-truth.mjs`.

## 1. Purpose

Two separate yield-estimation methods currently exist inside the Red Sky 86 platform, producing headline estate totals that differ by **3.87×**:

| Method | Total Forecast | Mean Yield (86.73 ha) | Uncertainty Range | Provenance |
|---|---:|---:|---:|---|
| **Local Decomposed Plant Volume** (`zone_summary.csv` & `blocksRaw.ts`) | **1,805.3 t** | 20.82 t/ha | 1,485.0 – 2,143.1 t (cons–opt) | Local workbook derived in repo |
| **WorldVeg Transfer Regression Prior** (`scientificData.ts`) | **466.0 t** | 5.37 t/ha | 303.0 – 681.0 t (P10–P90) | External benchmark (not reproduced here) |
| **Reconciled Baseline (50/50 geometric blend)** | **917.2 t** | 10.58 t/ha | 303.0 – 2,143.1 t (union envelope) | Active planning envelope until Stage 8 |

Instead of silently hiding either number or treating the lower/higher model as absolute truth, the platform presents **both methods side-by-side**, flags unverified external priors explicitly, and computes a reconciled decision envelope.

## 2. Estate Area Reconciliation (`86.73 ha` vs. legacy `87.22 ha`)

- Mapped blocks: **113** (`100.0 ha` total estate basis)
- Planted blocks: **98** (`15` idle)
- Exact block size: `100 / 113 = 0.88495575… ha/block` (`0.885 ha` in `src/data/blocksRaw.ts`)
- Exact planted area: `98 × (100 / 113) = 86.73 ha` (`13.27 ha` idle)
- Legacy UI rounding (`98 × 0.89 = 87.22 ha`) overstated area by **0.49 ha (+0.57%)**. All headline UI components now read `planted_area_ha` from `public/artifacts/truth.json`.

## 3. Why the Two Methods Diverge (3.87× Ratio)

1. **Plant density & scaling multiplier** (*verified in repo*): The local method scales per-plant mass across 48,000 plants/ha commercial double-row spacing. Transfer regression predicts t/ha directly from external research plots whose spacing may differ.
2. **Cumulative picks vs. partial/stress-adjusted scale** (*inferred — needs source*): Local volume aggregates 5 equal picks across 75–135 DAT. The external transfer model's exact training CSVs and script are not present in this repository, so its cycle fraction cannot be reproduced locally.
3. **Fruit mass & marketable fraction** (*verified in repo*): Single-fruit cone volume (`SFV`) approximates fresh pod mass without local scale calibration.
4. **Area rounding mismatch** (*verified in repo*): `86.73 ha` vs `87.22 ha` accounts for ~0.57% of the gap and is now resolved.
5. **Zero local Stage 8 weigh-ins** (*verified in repo*): `0 / 98` blocks have realized packhouse weights.

## 4. Provisional Sanity Band (`config/agronomic_standards.json`)

- **Configured band (`sanity_band`):** low `8 t/ha`, typical `13 t/ha`, high `18 t/ha` (**needs source** — placeholder commercial rainfed/irrigated tropical chili reference pending peer-reviewed Cambodian agronomic citation).
- Under this provisional check:
  - Local decomposed (`20.82 t/ha`) sits **above** the upper bound.
  - WorldVeg transfer prior (`5.37 t/ha`) sits **below** the lower bound.
  - Reconciled 50/50 geometric P50 (`10.58 t/ha`) sits **inside** the band.

## 5. Reconciliation Formula

Until at least 30 Stage 8 blocks are weighed:

- **Point estimate (P50):** weighted log-space geometric mean (respects multiplicative yield ratios):
  $$\text{P50}_{\text{rec}} = \exp\big(w \ln Y_{\text{local}} + (1-w) \ln Y_{\text{transfer}}\big), \quad w = 0.50$$
- **Envelope (P10–P90):** strictly covers the union of both methods' ranges so treasury planning never understates model disagreement:
  $$\text{P10}_{\text{rec}} = \min(Y_{\text{transfer,P10}}, Y_{\text{local,cons}}, 0.85\,Y_{\text{local}}, 0.85\,Y_{\text{transfer}})$$
  $$\text{P90}_{\text{rec}} = \max(Y_{\text{transfer,P90}}, Y_{\text{local,opt}}, Y_{\text{local}}, Y_{\text{transfer}})$$

## 6. Per-Zone Reconciled Totals (`public/artifacts/truth.json`)

Per-zone transfer estimates are normalized proportionally to `303.0 / 466.0 / 681.0 t`, and per-zone reconciled envelopes sum directly to the estate envelope (**303.0 / 917.2 / 2,143.1 t** across **86.73 ha**; any 0.1 t rounding residual is assigned to Z09):

| Zone | Cat | Planted | Area (ha) | Local Base (t) | Transfer P50 (t) | Reconciled P10 (t) | Reconciled P50 (t) | Reconciled P90 (t) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Z01 | A | 14 | 12.39 | 187.8 | 56.0 | 36.0 | 102.7 | 223.0 |
| Z02 | B | 7 | 6.19 | 140.8 | 33.6 | 21.7 | 68.9 | 167.2 |
| Z03 | A | 11 | 9.73 | 202.5 | 49.9 | 32.2 | 100.7 | 240.4 |
| Z04 | B | 9 | 7.96 | 191.3 | 41.6 | 27.1 | 89.4 | 227.1 |
| Z05 | A | 8 | 7.08 | 126.9 | 32.7 | 21.3 | 64.5 | 150.6 |
| Z06 | B | 11 | 9.73 | 215.2 | 49.9 | 32.2 | 103.8 | 255.5 |
| Z07 | A | 12 | 10.62 | 279.8 | 67.3 | 43.6 | 137.5 | 332.1 |
| Z08 | B | 6 | 5.31 | 52.9 | 12.8 | 8.0 | 26.1 | 62.8 |
| Z09 | A | 12 | 10.62 | 337.9 | 99.4 | 66.0 | 183.5 | 401.0 |
| Z10 | B | 8 | 7.08 | 70.2 | 22.8 | 14.9 | 40.1 | 83.4 |
| **Estate** | — | **98** | **86.73** | **1,805.3** | **466.0** | **303.0** | **917.2** | **2,143.1** |

## 7. Recomputed Cashflow Impact (`opening_cash_usd = $250,000`)

All headline cashflow scenarios now scale from the reconciled P10 / P50 / P90 envelope rather than Method A alone:

| Basis | Harvest (t) | Salable (t) | Revenue (USD) | Outflow (USD) | Net Cashflow (USD) | Ending Cash (USD) | ROI (%) | Break-even ($/kg) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Reconciled **P10** | 303.0 | 290.9 | $236,825 | $416,467 | **-$179,642** | $70,358 | -43.1% | $1.43 |
| Reconciled **P50** | 917.2 | 880.5 | $716,884 | $484,029 | **+$232,855** | $482,855 | 48.1% | $0.55 |
| Reconciled **P90** | 2,143.1 | 2,057.4 | $1,675,047 | $618,878 | **+$1,056,169** | $1,306,169 | 170.7% | $0.30 |
| *Local-only baseline (Method A)* | *1,805.3* | *1,733.1* | *$1,411,023* | *$581,720* | *+$829,303* | *$1,079,303* | *142.6%* | *$0.34* |
| *Transfer-only prior (Method B)* | *466.0* | *447.4* | *$364,226* | *$434,397* | *-$70,171* | *$179,829* | *-16.2%* | *$0.97* |

## 8. Local Cross-Validation Note

Reproducible cross-validation metrics stored in `data/processed/cv_metrics.csv` reflect the local dataset:
- **Category A:** H1 Early `R² 0.478` (n=37, MAE `4.58`), H2 Early Decomposed `R² 0.236` (n=22, MAE `9.38`), H3 Mid-Season Nowcast `R² 0.900` (n=22, MAE `3.36`).
- **Category B:** H1 Early `R² 0.583` (n=30, MAE `2.15`), H2 Early Decomposed `R² 0.452` (n=23, MAE `4.52`), H3 Mid-Season Nowcast `R² 0.995` (n=23, MAE `0.41`).

External metrics (`R² 0.948`, `CV R² 0.9344`, `MAE 1,110 kg/ha`, Model 1 `R² 0.97`, Model 2 `R² 0.69`) are **not reproduced from repository files** and are explicitly badged **`External benchmark (not reproduced here)`** in the UI.
