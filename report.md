# Red Sky 86 F1 Commercial Chili Farm (100 ha) — End-to-End Agronomic Data Engineering, Physics-Decomposed Yield ML & Real-Time Commercial Cashflow Report

**Platform Release:** Enterprise v5.0 (Real-Time File-Synced Architecture)  
**Crop & Scale:** _Capsicum annuum_ L. — **Red Sky 86 F1** (Golden Coin Seeds) · **100.00 ha** Commercial Layout (**113 Blocks** across **10 Zones**: **98 Planted / 86.73 ha** + **15 Reserve / 13.27 ha**)  
**Operating Horizon:** June 2026 – March 2027 (Full 0–150 DAT Crop & Treasury Cycle)

---

## 1. Executive Summary

This report documents the complete transformation of raw field quality-assurance/quality-control (QA/QC) records, agronomic standards, and soil laboratory findings for the **100-hectare Red Sky 86 F1 Commercial Chili Farm** into an automated, real-time decision-intelligence platform. The system integrates **automated raw Excel cleaning**, **category-separated physics-decomposed machine learning**, **soil-test nutrient optimization**, **real-system commercial cashflow and working-capital treasury modeling**, **live 6-sheet Excel synchronization**, and a **6-workspace enterprise web application**.

| Pillar                    | Metric / Indicator                        | Verified Result (Enterprise v5.0)                                   | Source / Verification Module                                                                                                                                            |
| :------------------------ | :---------------------------------------- | :------------------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Farm Footprint**        | Mapped Commercial Layout                  | **100.00 ha** (`113` blocks @ `0.8850 ha/block`)                    | [agronomic_standards.json](file:///C:/Users/ASUS/.gemini/antigravity/scratch/RedSky86_Enterprise_Platform/config/agronomic_standards.json)                              |
| **Active vs. Idle Land**  | Planted vs. Unplanted Reserve             | **98 blocks (`86.73 ha`)** active · **15 blocks (`13.27 ha`)** idle | [blocks_wide_clean.csv](file:///C:/Users/ASUS/.gemini/antigravity/scratch/RedSky86_Enterprise_Platform/data/cleaned/blocks_wide_clean.csv)                              |
| **Dataset Cleaning**      | Raw Excel Cells Audited & Repaired        | **40,590 cells** audited · **1,597 anomalies repaired** (15 rules)  | [data_cleaner.py](file:///C:/Users/ASUS/.gemini/antigravity/scratch/RedSky86_Enterprise_Platform/src/pipeline/data_cleaner.py)                                          |
| **ML Accuracy (Cat A)**   | Odd Zones (`1,3,5,7,9`) 5-Fold CV $R^2$   | **H1 Early $R^2 = 0.4780$** · **H3 Decomposed $R^2 = 0.9000$**      | [yield_model.py](file:///C:/Users/ASUS/.gemini/antigravity/scratch/RedSky86_Enterprise_Platform/src/pipeline/yield_model.py)                                            |
| **ML Accuracy (Cat B)**   | Even Zones (`2,4,6,8,10`) 5-Fold CV $R^2$ | **H1 Early $R^2 = 0.5828$** · **H3 Decomposed $R^2 = 0.9952$**      | [cv_metrics.csv](file:///C:/Users/ASUS/.gemini/antigravity/scratch/RedSky86_Enterprise_Platform/data/processed/cv_metrics.csv)                                          |
| **Forecast Production**   | Active Double-Row Gross Harvest           | **1,805.3 tonnes** (`20.82 t/ha`; range `1,485.0 – 2,143.1 t`)      | [block_predictions.csv](file:///C:/Users/ASUS/.gemini/antigravity/scratch/RedSky86_Enterprise_Platform/data/processed/block_predictions.csv)                            |
| **Idle Land Upside**      | Unplanted 15-Block Catch-Up Potential     | **+230.9 tonnes** additional potential (`2,036.2 t` full-farm)      | [unplanted_blocks.csv](file:///C:/Users/ASUS/.gemini/antigravity/scratch/RedSky86_Enterprise_Platform/data/processed/unplanted_blocks.csv)                              |
| **Soil-Lab Optimization** | Dry Amendment Reduction (MAFF/GDA)        | **130.1 tonnes avoided** (`-52.4%` dry mass · **\$26,538 saved**)   | [soil_lab_dssa_rupp.json](file:///C:/Users/ASUS/.gemini/antigravity/scratch/RedSky86_Enterprise_Platform/data/raw/references/soil_lab_dssa_rupp.json)                   |
| **Commercial Revenue**    | Graded Packout Cash Collections           | **\$1,411,043** (`1,733.1 t` salable @ `\$0.782/kg` blended)        | [cashflow_engine.py](file:///C:/Users/ASUS/.gemini/antigravity/scratch/RedSky86_Enterprise_Platform/src/pipeline/cashflow_engine.py)                                    |
| **Operating Outflow**     | Full-Cycle CAPEX/OPEX Cash Outflow        | **\$581,723** (`\$6,708/ha` · `\$0.322/kg` break-even price)        | [monthly_cashflow.csv](file:///C:/Users/ASUS/.gemini/antigravity/scratch/RedSky86_Enterprise_Platform/data/processed/monthly_cashflow.csv)                              |
| **Net Operating Cash**    | Full-Cycle Net Cash Flow & ROI            | **+\$829,320** (**58.8%** Net Margin · **142.6%** ROI on Cost)      | [RedSky86_Master_Cashflow_Workbook.xlsx](file:///C:/Users/ASUS/.gemini/antigravity/scratch/RedSky86_Enterprise_Platform/exports/RedSky86_Master_Cashflow_Workbook.xlsx) |
| **Working Capital Need**  | Pre-Harvest Self-Funded Cash Trough       | **-\$188,443** trough (`2026-09`) · Full payback in **`2026-11`**   | [cashflow_engine.py](file:///C:/Users/ASUS/.gemini/antigravity/scratch/RedSky86_Enterprise_Platform/src/pipeline/cashflow_engine.py)                                    |

> [!IMPORTANT]
> **Critical Working-Capital Finding:** Because 64 of the 98 active blocks (`65.3%`) are transplanted between July and August 2026 while first harvest picks begin at `75 DAT` (mid-September 2026), cumulative self-funded operating cash draws down to **-\$188,443** in September 2026 before surging to **+\$302,748** in November 2026 and closing at **+\$829,320** net operating cashflow (or **\$1,079,320** ending treasury balance with a \$250,000 opening working-capital reserve).

---

## 2. System Architecture & Real-Time File Synchronization Design

Prior iterations relied on static CSV snapshots and disconnected frontend scripts (`data.js`) with blank \$0.00 price placeholders and no automated cleaning script for the raw field workbook. Version 5.0 introduces an event-driven, modular architecture where disk edits, Excel workbooks, machine-learning artifacts, and open web browser tabs remain continuously synchronized.

```mermaid
flowchart LR
    subgraph RawInputs["1. Watched Source Files (Disk)"]
        R1["QA_QC-Management_DNTY-UKMAC.xlsx<br/>(129 x 334 Raw Field Sheet)"]
        R2["soil_lab_dssa_rupp.json &<br/>agronomic_standards.json"]
        R3["financial_defaults.json &<br/>cash_ledger.json & block_overrides.json"]
    end

    subgraph Pipeline["2. Automated Python Pipeline (src/pipeline/)"]
        P1["data_cleaner.py<br/>15-Rule ETL & Cell Audit"]
        P2["yield_model.py<br/>Cat-A ExtraTrees & Cat-B RF"]
        P3["cashflow_engine.py<br/>Commercial Treasury & 5x5 Stress"]
        P4["excel_exporter.py<br/>6-Sheet Dynamic Formula .xlsx"]
    end

    subgraph Realtime["3. Real-Time Server (src/server/)"]
        W1["file_watcher.py<br/>Watchdog 0.75s Debounce"]
        S1["app.py (FastAPI)<br/>REST API + SSE /api/events"]
    end

    subgraph Outputs["4. Live Synchronized Deliverables"]
        O1["6-Workspace Enterprise Web App<br/>(http://127.0.0.1:8050 + Offline Snapshot)"]
        O2["RedSky86_Master_Cashflow_Workbook.xlsx<br/>& QAQC_Chili_Farm_Cleaned.xlsx"]
    end

    R1 --> W1
    R2 --> W1
    R3 --> W1
    W1 -->|"Full or Incremental Trigger"| P1
    P1 --> P2 --> P3 --> P4
    R3 -->|"Fast Cashflow Mode (~250ms)"| P3
    P3 --> S1
    P4 --> O2
    S1 -->|"Server-Sent Events Push"| O1
    O1 -->|"Live Edits / Raw Upload / Ledger"| S1
```

### Key Engineering Design Principles

1. **Separation of Concerns:** Configuration schemas (`config/`), immutable raw references (`data/raw/`), deterministic cleaned tables (`data/cleaned/`), model artifacts (`models/artifacts/`), analytical outputs (`data/processed/`), live Excel exports (`exports/`), backend pipeline/server modules (`src/`), and SPA assets (`web/`) are cleanly isolated.
2. **Loop-Free Real-Time Watchdog:** [file_watcher.py](file:///C:/Users/ASUS/.gemini/antigravity/scratch/RedSky86_Enterprise_Platform/src/server/file_watcher.py) monitors **source inputs only** (`data/raw/**`, `config/*.json`, and `data/cleaned/block_overrides.json`), filters out temporary Microsoft Office lock files (`~$*.xlsx`), and classifies events into **Full Pipeline Mode** (raw field workbook or agronomic override changed) versus **Fast Cashflow Mode** (financial assumptions or cash ledger changed, updating cashflow and rebuilding the 6-sheet Excel workbook in under 300 ms).
3. **Dual Online + Offline Execution:** Every orchestrator run updates both [platform_state.json](file:///C:/Users/ASUS/.gemini/antigravity/scratch/RedSky86_Enterprise_Platform/data/processed/platform_state.json) (streamed over FastAPI Server-Sent Events) and [offline-snapshot.js](file:///C:/Users/ASUS/.gemini/antigravity/scratch/RedSky86_Enterprise_Platform/web/js/offline-snapshot.js), allowing [index.html](file:///C:/Users/ASUS/.gemini/antigravity/scratch/RedSky86_Enterprise_Platform/web/index.html) to operate both as a live real-time server application and as a zero-install standalone local file.

---

## 3. Agronomic Domain Grounding & Reference Standards

All physical calculations are anchored strictly in the three primary reference documents in `data/raw/references/`:

1. **Golden Coin Seeds — Red Sky 86 F1 Planting Guide** ([PLANTING_GUIDE_RED_SKY_86.pdf](file:///C:/Users/ASUS/.gemini/antigravity/scratch/RedSky86_Enterprise_Platform/data/raw/references/PLANTING_GUIDE_RED_SKY_86.pdf)):
   - **Phenology & Morphology:** Upward-oriented pungent F1 hybrid chili with strong branching, virus/bacterial-wilt tolerance, first harvest at **75 DAT**, harvest window **75–150 DAT**, fruit length **6.5–7.8 cm** (midpoint `7.15 cm`), fruit diameter **1.1–1.2 cm** (midpoint `1.15 cm`), and genetic yield potential **1.50–1.60 kg/plant** (midpoint `1.55 kg/plant`).
   - **Planting Density Modes:**
     - **Double Row per Bed** (`1.2 m` bed × `0.3–0.4 m` spacing): `4,100–5,500 plants / 1,000 m²` → midpoint **48,000 plants/ha** (`42,478` planted seeds/seedlings per `0.8850 ha` block).
     - **Single Row per Bed** (`0.8 m` bed × `0.3–0.4 m` spacing): `3,100–4,100 plants / 1,000 m²` → midpoint **36,000 plants/ha**.
   - **Standard Nutrient Schedule (per `1,000 m²`):** `-7 DAT` Lime (`100–120 kg`, mid `110 kg`); `0 DAT` Basal Manure (`2.5 m³`), Super Phosphate (`40 kg`), NPK 16-16-8 (`14 kg`), KCl (`12 kg`); `7 DAT` DAP drench (`1 kg`); `10, 20, 30 DAT` Urea (`1.5 kg`) + NPK (`4 kg`) + DAP (`3 kg`); `40, 50, 60, 70 DAT` Urea (`4 kg`) + NPK (`6 kg`) + KCl (`5 kg`); `80, 90 DAT` Urea (`3 kg`) + NPK (`5 kg`) + KCl (`4 kg`); plus `75–80+ DAT` periodic foliar $\text{Ca(NO}_3)_2$ sprays every 5 days to prevent calcium-deficiency fruit tip rot.
2. **100-ha Commercial QA/QC Field Measurement Protocol** ([Chili_QA_QC_Laminated_Field_Measurement_Guide.pdf](file:///C:/Users/ASUS/.gemini/antigravity/scratch/RedSky86_Enterprise_Platform/data/raw/references/Chili_QA_QC_Laminated_Field_Measurement_Guide.pdf) & [Red_Sky_86_Agronomic_Growth_Standard_0_150_DAT.xlsx](file:///C:/Users/ASUS/.gemini/antigravity/scratch/RedSky86_Enterprise_Platform/data/raw/references/Red_Sky_86_Agronomic_Growth_Standard_0_150_DAT.xlsx)):
   - Defines standardized 20-plant block sampling across 10 developmental traits (`0 DAT` leaf stage & seedling health; `7 DAT` plant survival — **GREEN $\ge 95\%$**, **YELLOW $90\text{–}94.9\%$**, **RED $<90\%$** — and upright recovery; `30 DAT` vigor `1–5`, height, perpendicular canopy widths $A$ and $B$, and branches; `45 DAT` open-flower count & flowering incidence; `60 DAT` set young fruits, erect orientation, and true-to-type tapering shape; `75 DAT` caliper diameter and fruit length).

---

## 4. Stage 1: Raw Dataset Audit & Automated 15-Rule ETL Cleaning Pipeline

The raw field workbook ([QA_QC-Management_DNTY-UKMAC.xlsx](file:///C:/Users/ASUS/.gemini/antigravity/scratch/RedSky86_Enterprise_Platform/data/raw/field_qaqc/QA_QC-Management_DNTY-UKMAC.xlsx), sheet `D1. QAQC Raw Data`) spans **129 rows × 334 columns** (`40,590` data-region cells below the 6-row merged banner/header block). Direct ingestion without structural and formula auditing causes severe silent corruption—including off-by-one Excel date formulas, year-1900 timestamps, spacer-row contamination, and physiological outliers.

Our automated ETL engine ([data_cleaner.py](file:///C:/Users/ASUS/.gemini/antigravity/scratch/RedSky86_Enterprise_Platform/src/pipeline/data_cleaner.py)) loads both the evaluated workbook (`data_only=True`) and raw formula AST strings (`data_only=False`) against the 334-column canonical dictionary ([raw_column_schema.csv](file:///C:/Users/ASUS/.gemini/antigravity/scratch/RedSky86_Enterprise_Platform/config/raw_column_schema.csv)), executing **15 deterministic cleaning rules**:

![Automated Data Cleaning & 0-150 DAT Stage Completeness Funnel](C:/Users/ASUS/.gemini/antigravity/brain/802c26e0-1e59-4828-aeac-878b65ae5b62/fig1_data_cleaning_and_funnel.png)

### Complete Audit of Repaired Raw Excel Quality Issues (`1,597` Cells)

| Rule / Issue Code                      |  Severity  | Category       | Cells | Rows | Example Coordinates    | Automated Remediation Action in `data_cleaner.py`                                                                                                         |
| :------------------------------------- | :--------: | :------------- | ----: | ---: | :--------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `STAGE_DATE_WRONG_ROW_FORMULA`         |  **HIGH**  | Formula Bug    |   152 |   51 | `HO7; HT7; IR7; HO8`   | Regex-detected formulas referencing `D{row-1}` instead of `D{row}`; blanked corrupted dates and derived stage windows from `planting_date + planned_dat`. |
| `MISSING_PLANTING_DATE`                |  **HIGH**  | Completeness   |    15 |   15 | `D43; D44; D45; D53`   | Retained all 15 unplanted blocks with `has_planting_date=False` (`Unplanted` status) for idle land capacity modeling.                                     |
| `COUNT_SUM_NOT_20_NEW_GROWTH`          |  **HIGH**  | Consistency    |    14 |   14 | `P38:Q38; P108:Q108`   | Normalized 7-DAT upright growth percentage by actual observed plant denominator and flagged `new_growth_sum_valid=False`.                                 |
| `COUNT_SUM_NOT_20_SEEDLING_HEALTH`     |  **HIGH**  | Consistency    |     7 |    7 | `I68:K68; I109:K109`   | Normalized 0-DAT healthy seedling share by actual observed count sum and flagged `seedling_health_sum_valid=False`.                                       |
| `ORPHAN_ROW_MISSING_BLOCK_ID`          |  **HIGH**  | Structural     |     4 |    4 | `C19; C28; C52; C65`   | Quarantined 4 unlabeled visual spacer rows containing stray typed numbers so they never pollute block training rows.                                      |
| `STAGE_DATE_FORMULA_ERROR`             |  **HIGH**  | Formula Bug    |     4 |    1 | `HO108; HT108; IR108`  | Stripped literal `#REF!` / `#VALUE!` Excel errors on Block `A56` and reconstructed stage dates from `planting_date`.                                      |
| `COUNT_SUM_NOT_20_SEEDLING_LEAF_STAGE` |  **HIGH**  | Consistency    |     3 |    3 | `F30:H30; F36:H36`     | Normalized 4–5 true-leaf percentage by observed denominator and flagged `seedling_leaf_stage_sum_valid=False`.                                            |
| `PLANT_VALUE_OUT_OF_RANGE`             |  **HIGH**  | Plausibility   |     3 |    2 | `GV34; HK34; HL71`     | Masked out-of-bounds per-plant measurements (`[valid_min, valid_max]`) to `NaN` prior to computing block `mean`, `SD`, and `CV`.                          |
| `COUNT_SUM_NOT_20_PLANT_SURVIVAL`      |  **HIGH**  | Consistency    |     2 |    2 | `N98:O98; N126:O126`   | Blocks `B35` & `B43` summed to 19 plants; set `verified_survival_pct=NaN` (`UNVERIFIED` QC band) and imputed via Category median (`90.0%`).               |
| `PEST_DATE_FORMULA_BUG`                | **MEDIUM** | Formula Bug    | 1,238 |  107 | `JG7; JK7; JN7; JP7`   | Weekly pest date formulas pointed to leaf-count columns (`year-1900` serial dates); reconstructed `planting_date + 7 × week_no`.                          |
| `FRACTIONAL_DISCRETE_COUNT`            | **MEDIUM** | Plausibility   |     6 |    4 | `F24; G24; F26; G26`   | Preserved numeric proportion for `.5` half-count entries while logging discrete-count audit flags.                                                        |
| `STRAY_VALUE_IN_SEPARATOR_COL`         | **MEDIUM** | Structural     |     4 |    3 | `L68; GS68; L69; EP71` | Ignored stray entries inside blank visual divider columns during wide-table aggregation.                                                                  |
| `INVISIBLE_CHAR_IN_NUMERIC`            | **MEDIUM** | Data Type      |     1 |    1 | `V99`                  | Stripped hidden non-numeric text inside numeric plant slot `V99` and coerced cleanly to `NaN`.                                                            |
| `FRUIT_SAMPLE_SUM_20_VS_HEADER_50`     |  **LOW**   | Protocol       |   143 |   67 | `FO7:FQ7; FS7:FU7`     | Header states _"50 fruits/block"_ while scouts sampled 20 fruits; normalized true-to-type and upright percentages by actual `20`-fruit denominator.       |
| `ASTERISK_BLOCK_ID`                    |  **LOW**   | Identification |     1 |    1 | `C45` (`B11*`)         | Preserved identifier `B11*` and flagged `is_flagged_block_id=True` for field supervisor verification.                                                     |

> [!NOTE]
> **Self-Contained Canopy Calculation:** Rather than relying on Excel's cached `AVERAGE(BJ, CE)` formula values (which remain blank when new workbooks are saved programmatically without Excel GUI recalculation), `data_cleaner.py` computes per-plant mean canopy diameter directly from clean perpendicular widths $(W_{A,p} + W_{B,p}) / 2$ for every plant slot $p \in \{1,\dots,20\}$.

---

## 5. Stage 2: Physics-Decomposed Category-Separated ML Yield Engine (v5)

### Why Physics Decomposition & Category Separation Are Essential

In the cleaned dataset, `98` blocks are planted (`45` have reached `75 DAT` fruit-sizing measurements, `67` have reached `60 DAT` young-fruit set counts, and `31` late-planted cohorts have `0–45 DAT` vegetative/flowering observations only; cumulative end-of-cycle harvest weights `75–150 DAT` are still in progress). Furthermore, **Odd Zones (`1, 3, 5, 7, 9` — Category A, `57` planted blocks)** and **Even Zones (`2, 4, 6, 8, 10` — Category B, `41` planted blocks)** follow distinct management and planting-cohort dynamics.

Instead of training a single black-box regressor across heterogeneous zones, [yield_model.py](file:///C:/Users/ASUS/.gemini/antigravity/scratch/RedSky86_Enterprise_Platform/src/pipeline/yield_model.py) decomposes per-plant marketable flush volume into two measurable biological components:

1. **Marketable Fruits per Plant ($N_{\text{mkt},b}$ at 60 DAT):**
   $$N_{\text{mkt},b} = \bar{N}_{\text{young},b} \times \frac{S_{\text{true-to-type},b}}{100}$$
2. **Single-Fruit Conical-Ellipsoid Volume ($V_{\text{fruit},b}$ in $\text{cm}^3$ at 75 DAT):**
   Approximating Red Sky 86 F1's tapering, broad-belly fruit geometry (cone $\frac{\pi}{12} D^2 L$ to ellipsoid $\frac{\pi}{6} D^2 L$ conserved ratio anchored identically to both field observations and the Planting Guide reference fruit $D_{\text{ref}} = 1.15\text{ cm}, L_{\text{ref}} = 7.15\text{ cm} \implies V_{\text{ref}} = 2.4755\text{ cm}^3$):
   $$V_{\text{fruit},b} = \frac{\pi}{12} \, \bar{D}_b^{\,2} \, \bar{L}_b, \qquad V_{\text{mkt},b} = N_{\text{mkt},b} \times V_{\text{fruit},b}$$
3. **Agronomic Yield Realization Index ($\text{YRI}_b$) & Full-Cycle Calibration ($\text{kg/plant}$):**
   Using the farm's 95th-percentile marketable fruit load ($P_{95}(N_{\text{mkt}}) = 32.00\text{ fruits/plant}$) times the Planting Guide's ideal fruit volume ($V_{\text{ideal}} = 32.00 \times 2.4755 = 79.218\text{ cm}^3/\text{plant}$):
   $$\text{YRI}_b = \frac{V_{\text{mkt},b}}{V_{\text{ideal}}}, \qquad Y_{\text{base},b} = 1.55 \times \text{YRI}_b \;\; (\text{kg / live plant})$$
   $$\text{Harvest}_{\text{base},b} = A_b \times \rho_{\text{layout}} \times \left(\frac{\text{Survival}_b}{100}\right) \times Y_{\text{base},b}$$
   Conservative and Optimistic bounds scale against the Planting Guide's $1.50\text{–}1.60\text{ kg/plant}$ range with $\pm 15\%$ stress factors ($1.50 \times 0.85 = 1.275$ vs. $1.60 \times 1.15 = 1.840$).

![Physics-Decomposed ML Validation & 10-Zone Harvest Capacity](C:/Users/ASUS/.gemini/antigravity/brain/802c26e0-1e59-4828-aeac-878b65ae5b62/fig2_ml_validation_and_zones.png)

### 5-Fold Out-of-Fold Cross-Validation Benchmark

| Category                    | Forecast Horizon                                           | Selected Pipeline               | Train $n$ | 5-Fold CV $R^2$ | CV MAE | CV RMSE | Unit           |
| :-------------------------- | :--------------------------------------------------------- | :------------------------------ | --------: | --------------: | -----: | ------: | :------------- |
| **Category A** (Odd Zones)  | **H1 Early** (`0–45 DAT` $\to$ `60 DAT` Mkt Fruits)        | `ExtraTrees (+Uniformity CV)`   |        37 |      **0.4780** |  4.580 |   5.719 | `fruits/plant` |
| **Category A** (Odd Zones)  | **H2 Early Decomposed** (`0–45 DAT` $\to$ `75 DAT` Vol)    | `H1 ExtraTrees × ET SFV`        |        22 |      **0.2359** |  9.376 |  11.285 | `cm³/plant`    |
| **Category A** (Odd Zones)  | **H3 Mid-Season Decomposed** (`60 DAT` $\to$ `75 DAT` Vol) | `Obs60 × ExtraTrees SFV`        |        22 |      **0.9000** |  3.355 |   4.082 | `cm³/plant`    |
| **Category B** (Even Zones) | **H1 Early** (`0–45 DAT` $\to$ `60 DAT` Mkt Fruits)        | `RandomForest (+Uniformity CV)` |        30 |      **0.5828** |  2.147 |   3.282 | `fruits/plant` |
| **Category B** (Even Zones) | **H2 Early Decomposed** (`0–45 DAT` $\to$ `75 DAT` Vol)    | `H1 RandomForest × RF SFV`      |        23 |      **0.4521** |  4.522 |   6.639 | `cm³/plant`    |
| **Category B** (Even Zones) | **H3 Mid-Season Decomposed** (`60 DAT` $\to$ `75 DAT` Vol) | `Obs60 × RandomForest SFV`      |        23 |      **0.9952** |  0.413 |   0.622 | `cm³/plant`    |

### Key Feature Importance Drivers (Early-Season H1 Models)

- **Category A (`ExtraTrees`, Balanced Agronomic Sensitivity):** `planting_doy` (`26.58%`), 0-DAT 4–5 true-leaf transplant quality `s1_leaf_good_pct` (`13.78%`), 45-DAT `plants_flowering_pct` (`12.03%`), 30-DAT within-block height uniformity `height_cv` (`9.50%`), 7-DAT `s2_survival_pct` (`7.09%`), and 0-DAT `s1_healthy_pct` (`6.85%`). Including within-block coefficient-of-variation (`CV = SD / mean`) uniformity features measurably boosts early predictive skill because uneven stands suffer asymmetric shading and flower abortion.
- **Category B (`RandomForest`, Cohort-Dominated Regime):** `planting_doy` (`82.24%`), `height_cv` (`4.74%`), `canopy_avg_cm_mean` (`3.29%`), and `height_cm_mean` (`1.62%`), reflecting the sharp fruit-set drop observed in late-cohort Even Zones 8 and 10.
- **Tiered Block Assignment:** Across the 98 active blocks, the platform assigns the highest-certainty tier available: **Tier 0** (`Observed 75 DAT` on 45 blocks), **Tier 1** (`H3 Mid-Season 60 DAT` on 22 blocks, where $R^2 \ge 0.90$), **Tier 2** (`H2 Early-Season 0–45 DAT` on 31 blocks), or **Actual Recorded Harvest Override** whenever field harvest weights are logged.

---

## 6. Stage 3: Zone-by-Zone Spatial Diagnosis & Idle Land Opportunity

|    Zone     |   Category   | Planted Blocks | Idle Blocks | Active Area (`ha`) | Mean 7-DAT Survival | Mkt Fruits / Plant | Fruit Vol (`cm³`) | Yield Realization | Active Harvest (`t`) | Idle Upside (`t`) | Gross Cash Revenue (`\$`) |
| :---------: | :----------: | -------------: | ----------: | -----------------: | ------------------: | -----------------: | ----------------: | ----------------: | -------------------: | ----------------: | ------------------------: |
| **Zone 1**  |  Category A  |             14 |           4 |              12.39 |     **77.9%** (RED) |              14.17 |             1.459 |             26.1% |                187.8 |             +56.4 |                 \$146,809 |
| **Zone 2**  |  Category B  |              7 |           3 |               6.19 |               89.3% |              16.21 |             1.673 |             34.2% |                140.8 |             +60.5 |                 \$110,086 |
| **Zone 3**  |  Category A  |             11 |           1 |               9.73 |               90.0% |              16.92 |             1.462 |             31.2% |                202.5 |             +18.4 |                 \$158,263 |
| **Zone 4**  |  Category B  |              9 |           0 |               7.96 |               90.0% |              16.87 |             1.686 |             35.9% |                191.3 |               0.0 |                 \$149,514 |
| **Zone 5**  |  Category A  |              8 |           4 |               7.08 |               88.1% |              14.98 |             1.454 |             27.4% |                126.9 |             +68.3 |                  \$99,189 |
| **Zone 6**  |  Category B  |             11 |           0 |               9.73 |               88.2% |              16.29 |             1.636 |             33.8% |                215.2 |               0.0 |                 \$168,195 |
| **Zone 7**  |  Category A  |             12 |           0 |              10.62 |               87.5% |              21.93 |             1.480 |             41.1% |                279.8 |               0.0 |                 \$218,677 |
| **Zone 8**  |  Category B  |              6 |           3 |               5.31 |               91.7% |     **7.47** (LOW) |             1.547 |             14.6% |                 52.9 |             +27.2 |                  \$41,350 |
| **Zone 9**  |  Category A  |             12 |           0 |              10.62 |               86.7% |    **27.25** (TOP) |             1.423 |         **49.5%** |            **337.9** |               0.0 |             **\$264,074** |
| **Zone 10** |  Category B  |              8 |           0 |               7.08 |               90.6% |     **7.58** (LOW) |             1.540 |             14.7% |                 70.2 |               0.0 |                  \$54,885 |
|  **TOTAL**  | **10 Zones** |         **98** |      **15** |          **86.73** |           **87.3%** |          **17.16** |         **1.527** |         **32.7%** |          **1,805.3** |        **+230.9** |           **\$1,411,043** |

### Three High-Impact Spatial Findings

1. **Zone 9 & Zone 7 Benchmark Leadership (`617.7 t` Combined):** Zone 9 (`337.9 t`, `31.8 t/ha`) and Zone 7 (`279.8 t`, `26.3 t/ha`) generate `34.2%` of total farm production on just `24.5%` of planted area, driven by superior 60-DAT fruit retention (`21.9–27.3` marketable fruits/plant).
2. **Even-Zone Fruit-Set Collapse in Zones 8 & 10 (`123.1 t` Combined):** Despite healthy 7-DAT survival (`90.6–91.7%`), Zones 8 and 10 collapsed to `7.47–7.58` marketable fruits/plant (`14.6–14.7%` yield realization). Agronomically, strong vegetative stand followed by severe fruit-set loss points to flowering-stage heat/moisture stress, thrips vector pressure, or excess ammonium-nitrogen abortion at `40–60 DAT`.
3. **Zone 1 Establishment Mortality (`77.9%` Mean 7-DAT Survival) & 15 Idle Blocks (`13.27 ha`):** Zone 1 falls deep inside the **RED (`<90%`)** QA band, losing `22.1%` of productive plant stand immediately after transplanting. Meanwhile, activating the 15 unplanted blocks across Zones 1, 2, 3, 5, and 8 represents **+230.9 tonnes** (`+\$180,446` gross revenue potential) of untapped capacity.

---

## 7. Stage 4: MAFF / GDA Soil Laboratory Evidence & Nutrient Optimization

Laboratory testing conducted by the **Ministry of Agriculture, Forestry and Fisheries (MAFF) — General Directorate of Agriculture (GDA), Cambodia** ([DSSA_Soil_Lab_Report.pdf](file:///C:/Users/ASUS/.gemini/antigravity/scratch/RedSky86_Enterprise_Platform/data/raw/references/DSSA_Soil_Lab_Report.pdf), Lab ID `11/23`, Fields `A1` and `A2`) reveals a fertile neutral-alkaline silty-clay-loam profile that directly contradicts blind application of the generic Planting Guide basal amendments:

| Soil Parameter                                   |  Field A1 (Lab #1)   |  Field A2 (Lab #2)   | Chili Agronomic Optimum | Evidence-Based Fertilizer & Cashflow Action                                                                                                                                              | Physical & USD Impact (86.73 ha)               |
| :----------------------------------------------- | :------------------: | :------------------: | :---------------------: | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------- |
| **Soil $\text{pH}$ ($\text{H}_2\text{O}$ 1:5)**  |       **7.16**       |       **7.11**       |       `5.5 – 6.5`       | **Eliminate Basal Lime (`110 kg / 1,000 m²`):** Soil is already above neutral; liming would push $\text{pH} > 7.5$, locking out $\text{Fe, Mn, Zn, B}$ and inducing blossom-end/tip rot. | **95.40 t Lime avoided** (`\$13,356` saved)    |
| **Available Phosphorus (Bray-II)**               |    **155.0 ppm**     |    **173.0 ppm**     |      `25 – 50 ppm`      | **Eliminate Basal Super-P (`40 kg / 1,000 m²`):** Available P exceeds 3×–6× sufficiency; retain only soluble starter/vegetative DAP (`10 kg`) + NPK maintenance.                         | **34.69 t Super-P avoided** (`\$13,182` saved) |
| **Organic Matter & C:N Ratio**                   | **2.92%** (`C:N 10`) | **3.20%** (`C:N 10`) |      `2.5 – 4.0%`       | **Retain Full Basal Manure (`2.5 m³ / 1,000 m²`):** Buffers root-zone moisture and microbial mineralization across the `60–63%` silt fraction.                                           | `2,168.1 m³` Manure applied (`\$30,354`)       |
| **CEC, $\text{Ca}^{2+}$ & $\text{K}^+$ Balance** | CEC `18.4`; K `0.77` | CEC `18.5`; K `1.98` |  CEC `> 15`; K `> 0.8`  | **Retain Full KCl (`40 kg`) + 5-Day Foliar $\text{Ca(NO}_3)_2$:** Field A1 exchangeable $\text{K}^+$ (`0.77 meq/100g`) requires full fruiting potash and foliar calcium protection.      | Protects `88%` Grade-A packout ratio           |

> [!TIP]
> **Total Soil-Adjusted Amendment Savings:** Switching from _Guide Standard_ (`248.47 tonnes` dry amendments) to _Soil-Adjusted_ (`118.38 tonnes` applied Urea, NPK 16-16-8, DAP, and KCl) eliminates **130.09 tonnes (`52.4%`)** of unnecessary bulk amendments and saves **\$26,538** in upfront pre-planting cash outflow during the tightest working-capital months (`June–September 2026`).

---

## 8. Stage 5: Real-System Commercial Cashflow, Treasury & Stress-Test Analysis

### Commercial Agribusiness Cashflow Mechanics

Unlike simplified academic sheets that multiply gross tonnage by a single price with zero shrinkage or overhead, [cashflow_engine.py](file:///C:/Users/ASUS/.gemini/antigravity/scratch/RedSky86_Enterprise_Platform/src/pipeline/cashflow_engine.py) models a complete commercial chili operation under four instant presets (_Cambodia Commercial Benchmark [Default]_, _Conservative Market Stress_, _Export / Contract Off-Take_, and _Teacher Blank Mode \$0.00_):

- **Packhouse Grading & Realized Blended Price:** Under the _Cambodia Commercial Benchmark_, gross harvested chili (`1,805.33 t`) sorts into **88.0% Grade A Fresh Wholesale** (`1,588.69 t` @ `\$0.85/kg`), **8.0% Grade B Secondary/Processing** (`144.43 t` @ `\$0.42/kg`), and **4.0% Post-Harvest Cull & Moisture Shrink** (`72.21 t` @ `\$0.00/kg`), yielding `1,733.11 t` salable packout and an effective blended realization of **\$0.7816 per gross kg** (**\$1,411,043** total cash inflow).
- **Stage-Synchronized Outflows:** Nutrient purchases align to exact `-7 to 90 DAT` block schedules (`\$76,986` chemical fertilizers + `\$30,354` basal manure); establishment outlays occur in each block's planting month (`\$27,752` F1 seed & 25-day nursery + `\$58,973` land prep, raised beds, plastic mulch & drip tape); IPM crop protection/foliar $\text{Ca(NO}_3)_2$/irrigation (`\$46,832`) and field maintenance/QA scouting labor (`\$57,239`) spread across active crop months; harvest picking, sorting & crate packing scales variably at `\$0.11/kg` (`\$198,586`); and fixed farm management/packhouse/security overhead runs at `\$8,500/month` (`\$85,000`).

![10-Month Commercial Cashflow, Working Capital & Outflow Breakdown](C:/Users/ASUS/.gemini/antigravity/brain/802c26e0-1e59-4828-aeac-878b65ae5b62/fig3_cashflow_and_treasury.png)

### Verified 10-Month Physical & Financial Cash Flow Schedule (Jun 2026 – Mar 2027)

|    Month    | Blocks Planted | Area (`ha`) | Gross Harvest (`t`) | Salable Packout (`t`) | Applied Dry Fert (`t`) | Avoided Lime+P (`t`) | Cash Inflow (`\$`) | Operating Outflow (`\$`) | Monthly Net Cash (`\$`) | Self-Funded Cum. (`\$`) | Treasury Balance (`\$`) |
| :---------: | -------------: | ----------: | ------------------: | --------------------: | ---------------------: | -------------------: | -----------------: | -----------------------: | ----------------------: | ----------------------: | ----------------------: |
| **2026-06** |              0 |        0.00 |                 0.0 |                   0.0 |                   0.00 |                11.68 |                \$0 |                  \$8,500 |              (-\$8,500) |              (-\$8,500) |               \$241,500 |
| **2026-07** |             30 |       26.55 |                 0.0 |                   0.0 |                   9.89 |                33.01 |                \$0 |                 \$61,563 |             (-\$61,563) |             (-\$70,063) |               \$179,937 |
| **2026-08** |             34 |       30.09 |                 0.0 |                   0.0 |                  19.27 |                48.05 |                \$0 |                 \$84,571 |             (-\$84,571) |            (-\$154,635) |                \$95,365 |
| **2026-09** |             24 |       21.24 |                79.8 |                  76.6 |                  29.13 |                28.94 |           \$62,400 |                 \$96,208 |             (-\$33,808) |        **(-\$188,443)** |            **\$61,557** |
| **2026-10** |             10 |        8.85 |               315.9 |                 303.3 |                  31.44 |                 8.41 |          \$246,909 |                 \$99,529 |              +\$147,380 |             (-\$41,063) |               \$208,937 |
| **2026-11** |              0 |        0.00 |           **561.6** |             **539.1** |                  20.13 |                 0.00 |      **\$438,935** |                 \$95,124 |          **+\$343,811** |          **+\$302,748** |               \$552,748 |
| **2026-12** |              0 |        0.00 |               477.3 |                 458.2 |                   7.35 |                 0.00 |          \$373,060 |                 \$69,208 |              +\$303,852 |              +\$606,600 |               \$856,600 |
| **2027-01** |              0 |        0.00 |               275.8 |                 264.7 |                   1.17 |                 0.00 |          \$215,530 |                 \$39,575 |              +\$175,955 |              +\$782,555 |             \$1,032,555 |
| **2027-02** |              0 |        0.00 |                91.2 |                  87.5 |                   0.00 |                 0.00 |           \$71,273 |                 \$18,531 |               +\$52,743 |              +\$835,298 |             \$1,085,298 |
| **2027-03** |              0 |        0.00 |                 3.8 |                   3.6 |                   0.00 |                 0.00 |            \$2,936 |                  \$8,913 |              (-\$5,978) |          **+\$829,320** |         **\$1,079,320** |
|  **TOTAL**  |         **98** |   **86.73** |         **1,805.3** |           **1,733.1** |             **118.38** |           **130.09** |    **\$1,411,043** |            **\$581,723** |          **+\$829,320** |        **Payback: Nov** |       **End: \$1.079M** |

### 2D Price × Yield Commercial Stress-Test Matrix

Even under a simultaneous **-20% market price collapse AND -20% yield shock** (`1,444 t` gross output), the soil-adjusted operation remains solidly cash-positive at **+\$361,000 net operating cashflow (`40.0%` net margin)** because the farm's all-in break-even selling price is **\$0.322/kg** (less than half the \$0.782/kg blended realization) and break-even yield is **6.58 t/ha** (versus `20.82 t/ha` forecast):

![2D Price x Yield Commercial Sensitivity Heatmap](C:/Users/ASUS/.gemini/antigravity/brain/802c26e0-1e59-4828-aeac-878b65ae5b62/fig4_sensitivity_heatmap.png)

---

## 9. Stage 6: Enterprise Web Application & Synchronized Excel Deliverables

The complete software suite in [RedSky86_Enterprise_Platform](file:///C:/Users/ASUS/.gemini/antigravity/scratch/RedSky86_Enterprise_Platform) provides six integrated operational workspaces alongside a live 6-sheet Excel model:

1. **Workspace 1 — Executive Commapython -m venv .venvnd Center:** Farm-wide KPIs, Monthly Harvest & Treasury charts, **Interactive 10-Zone × 113-Block Spatial Farm Grid** (click any block tile to inspect or edit field data live), and automated diagnostic alerts.
2. **Workspace 2 — Dataset Cleaning Studio:** Displays the 0–150 DAT completeness funnel, all 15 automated cleaning rules, a filterable cell-by-cell before/after anomaly inspector, and a **Drag-and-Drop Raw `.xlsx` Upload Zone**.
3. **Workspace 3 — Real-System Cashflow Workstation:** Instant switching across 4 financial presets (including _Teacher Blank Mode \$0.00_), buyer payment lag controls (`0-Day`, `15-Day Split`, `30-Day Credit`), itemized cost boxes, `5×5` sensitivity matrix, and an **Actual Cash Ledger** for recording real farm sales receipts and supplier vouchers.
4. **Workspace 4 — 113-Block Explorer & Live Field Entry:** Searchable, multi-filter table with a **Live Block Update Modal** to plant idle blocks, update survival or vegetative/fruiting traits, or enter actual harvested kilograms—automatically re-running ML inference and updating Excel.
5. **Workspace 5 — ML Yield Engine & Soil Lab:** Interactive single-block What-If ML Yield & Profit Simulator (calling live `joblib` models via `/api/predict`), 5-fold CV benchmarks, feature importances, and DSSA soil lab proof.
6. **Workspace 6 — Real-Time File Sync Manifest:** Live `SHA-256` file integrity table across all tracked workspace files, Watchdog pipeline execution history, and one-click file downloads, paired with the auto-regenerated 6-tab [RedSky86_Master_Cashflow_Workbook.xlsx](file:///C:/Users/ASUS/.gemini/antigravity/scratch/RedSky86_Enterprise_Platform/exports/RedSky86_Master_Cashflow_Workbook.xlsx) (`01_Executive_Dashboard`, `02_Real_System_Cashflow`, `03_Assumptions_Inputs`, `04_Block_Yield_Forecast`, `05_ML_Model_Validation`, `06_Data_Cleaning_Audit`).

---

## 10. Strategic Recommendations & Action Plan

1. **Ring-Fence \$200,000–\$250,000 Pre-Harvest Working Capital (Immediate — Treasury):**
   Maintain at least **\$200,000** in committed working capital through September 2026 to cover the **-\$188,443** cumulative pre-harvest outlay trough (plus a 15–30 day buffer if off-taker receivables settle on 15-day or 30-day credit terms).
2. **Enforce the Soil-Adjusted Nutrient Protocol Across Fields A1/A2 (Immediate — Procurement):**
   Cancel bulk procurement of `95.4 t` Lime and `34.7 t` Super Phosphate (**\$26,538** direct savings), and redirect crop-nutrition attention to 5-day foliar $\text{Ca(NO}_3)_2$ sprays starting at `75 DAT` and full fruiting KCl potash (`40 kg / 1,000 m²`), especially on lower-potassium blocks matching Field A1 (`0.77 meq K / 100g`).
3. **Target Agronomic Root-Cause Audits on Zone 1 & Even Zones 8 / 10 (Short-Term — Agronomy & QA/QC):**
   - _Zone 1 (`77.9%` 7-DAT survival):_ Audit nursery hardening, damping-off drench compliance (_Mancozeb + Metalaxyl-M / Validamycin A_), and drip emitter uniformity before replanting or infilling.
   - _Zones 8 & 10 (`7.5–7.6` fruits/plant):_ Inspect for thrips/mite flower-drop pressure and heat-induced flower abortion at `40–55 DAT`; enforce tag-cohort fruit-set checks at `60 DAT` where our H3 decomposed ML model unlocks $R^2 \ge 0.90$ precision.
4. **Stagger-Plant the 15 Idle Reserve Blocks (`13.27 ha`) & Fix Field Excel Templates (Medium-Term — Operations):**
   - Lock stage-date formulas in field data-collection templates (or transition scouts directly to Workspace 4's Live Field Entry modal) to permanently eliminate the `1,394` off-by-one and year-1900 Excel formula bugs.
   - Bring the 15 idle blocks in Zones 1, 2, 3, 5, and 8 into staggered production once November harvest cash inflows turn positive, capturing **+230.9 tonnes** of incremental chili output without external debt financing.
