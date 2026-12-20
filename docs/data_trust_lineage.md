# Data Trust, Lineage & Override Audit Log

Phase 5 hardens the **Data & Reports** pillar with strict schema validation, per-rule anomaly monitoring, run-to-run lineage diffing, and an append-only audit log for field edits and baseline resets.

## 1. Zod Import Validation (`src/lib/dataTrust.ts`)

Every uploaded scouting or harvest batch in **Import & Validate File** passes through `validateImportBatchWithZod`, enforcing `FieldImportRowSchema`:

- `blockId`: trimmed, uppercased, matches canonical `^[AB]\d{2}\*?$` pattern.
- `date`: optional ISO `YYYY-MM-DD`.
- `zone`: integer `1–10`.
- `dat`: integer `0–180`.
- `canopyHeightCm`: `5–160 cm`.
- `stemDiameterMm`: `1–35 mm`.
- `survivalPct`, `pestPct`, `soilMoisturePct`, `gradeASharePct`: `0–100%`.
- `mktFruits`: `0–65`.
- `actualHarvestKg`: positive, `<= 25,000 kg`.

The gate reports:
- `schemaPassPct`: strict percentage of valid rows.
- `rejectedRows`: row number, block ID, and exact Zod issue messages.
- `duplicateBlockIds`: repeated `blockId` entries within the same batch.

## 2. Per-Rule `>2%` Anomaly Rate Watchlist

`evaluateRuleAnomalyRates` computes both **cell-level** (`affectedCells / raw_cells_scanned`) and **block-level** (`affectedBlocks / mapped_blocks`) anomaly rates against `ANOMALY_ALERT_THRESHOLD_PCT = 2.0%`.

- Denominators are sourced directly from `public/artifacts/truth.json` (`INITIAL_TRUTH.data_quality.raw_cells_scanned` and `INITIAL_TRUTH.farm.mapped_blocks`) — zero hard-coded baseline constants.
- Rules exceeding `2%` of scanned cells are flagged **`ALERT >2% CELLS`** (highlighted in rose on the chart and table).
- Rules below `2%` of cells but exceeding `2%` of mapped blocks are flagged **`ALERT >2% BLOCKS`** (highlighted in amber).

## 3. Per-Run Lineage Snapshots & Diff Viewer

Each `PipelineRunRecord` captures:
- `dataHash` (artifact/batch integrity fingerprint)
- `completenessPct`
- `duplicateCount`
- `elevatedRulesCount` (rules exceeding `>2%`)
- `p50Tonnes`

`computeRunDiff(baseRun, compareRun)` classifies any pair of runs as:
- **`UNCHANGED`**: zero metric or hash change.
- **`IMPROVED`**: completeness non-decreasing with no increase in duplicates, elevated rules, or repairs.
- **`REGRESSED`**: lower completeness, more duplicates, or more elevated `>2%` rules.
- **`CHANGED`**: other structural shift (e.g., new hash or row/tonnage update).

## 4. Append-Only Override & Harvest Audit Log

Stored in `localStorage` under `redsky86_override_audit_v1` (capped at the latest 250 immutable records), recording:
- `override_set` / `override_cleared` (manual block edits & daily scouting entries)
- `stage8_weighin` / `stage8_cleared` (Stage 8 harvest weigh-ins)
- `csv_batch` (bulk CSV/Excel batch imports)
- `baseline_reset` (restoring the verified baseline **does not** erase audit history; it appends a `baseline_reset` record instead)

Users can search, filter by action type, and export the log as **CSV** or **JSON** from **Data & Reports → Trust, Diff & Audit Log**.

## Verification

- Unit tests: `src/lib/dataTrust.test.ts` (Zod validation + duplicates, `>2%` rule threshold evaluation, run diff status classification, append-only audit entry creation).
- Guardrail: `node scripts/check-no-hardcoded-metrics.mjs` passes with zero hard-coded baseline metrics.
