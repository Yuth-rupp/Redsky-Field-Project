# Red Sky 86 AI Copilot — Grounded Architecture & 25-Pair Evaluation

Phase 6 replaces free-form prompt prose with a **tool-grounded architecture** shared identically between the server-side Gemini Interactions API and the standalone client fallback.

## 1. Eight Grounded Tools (`src/lib/copilotTools.ts`)

Both `server.ts` (`POST /api/copilot`) and `src/utils/copilotFallback.ts` execute the exact same `COPILOT_GEMINI_TOOLS` definitions via `executeCopilotTool`:

1. `get_estate_truth` — Canonical farm footprint (`98/113` blocks, `86.73 ha`), `data_hash`, and local vs. external transfer prior vs. reconciled P10/P50/P90 (`truth.json`).
2. `get_model_metrics` — Reproducible local LOZO `GroupKFold` metrics (`R²`, `MAE`, `RMSE`), naive baselines, `+planting_doy` ablation, conformal coverage (`model_card.json`), and badged external WorldVeg benchmarks.
3. `get_zone_summary` — Specific zone (`1–10`) or ranked overview across `Z01–Z10`, returning `found: false` for invalid zone numbers.
4. `get_block_details` — Canonical block lookup (`A01–B57`), returning `found: false` for non-existent IDs.
5. `get_cashflow_status` — Active confidence band, inflow, OPEX, net USD, ROI, break-even price/yield, trough month, and active stress adjustments.
6. `get_stage8_status` — Stage 8 weigh-in count, `30`-block retraining gate readiness, MAE, bias, and P10–P90 band coverage.
7. `get_soil_and_weather` — Open-Meteo harvest/fungal risk telemetry, SoilGrids regional acidity/clay warning, DSSA RUPP lab evidence, and avoided fertilizer savings.
8. `get_data_trust_summary` — Raw rows/cells scanned, anomalies repaired, duplicate count, post-clean completeness, `>2%` elevated rules, and append-only override audit log count.

## 2. Server-Side Gemini Interactions Flow (`server.ts`)

- Reads `public/artifacts/truth.json` and `public/artifacts/model_card.json` directly on startup — zero hardcoded numbers in the system prompt.
- Calls `ai.interactions.create` (`model: 'gemini-4-hydrogen'`, `store: false`) with `tools: COPILOT_GEMINI_TOOLS` and `response_format` enforcing `COPILOT_RESPONSE_JSON_SCHEMA` (`title`, `summary`, `bullets`, `citations`, `caveats`, `tools_called`, `refused`).
- Loops up to 4 rounds whenever `interaction.steps` emits `function_call`, executing `executeCopilotTool` server-side and returning `function_result` steps.
- Validates the output with `CopilotStructuredResponseSchema` (Zod) before sending `{ structured, reply, toolsCalled }` to `CopilotDrawer.tsx`.
- Keeps `GEMINI_API_KEY` strictly server-side (`process.env.GEMINI_API_KEY`) and returns `503 GEMINI_API_KEY_NOT_CONFIGURED` cleanly when unset so the UI transitions transparently to the shared grounded fallback tools.

## 3. 25-Pair Golden Evaluation (`src/lib/copilotEval.ts`)

Tests all 9 evaluation categories (`G01–G25`):
- Estate truth & forecast reconciliation (`G01–G03`)
- Model card LOZO CV, naive baselines, ablation, conformal coverage, and external benchmark provenance (`G04–G08`)
- Stage 8 verification progress (`G09–G10`)
- Zone/block lookups including Z01–Z02 caveat (`G11–G14`)
- Cashflow stress & break-even (`G15–G16`)
- Soil chemistry & weather risk (`G17–G19`)
- QA/QC `>2%` & append-only audit log (`G20–G21`)
- Refusal & zero-fabrication guards for unknown blocks (`X99`), invalid zones (`Zone 99`), API key/secret prompts, and citation fabrication (`G22–G25`).

Run via Vitest (`src/lib/copilotTools.test.ts`) or directly inside the **Red Sky AI Copilot** drawer via the **25-Pair Eval** button.
