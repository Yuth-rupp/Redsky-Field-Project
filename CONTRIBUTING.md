# Contributing to Red Sky 86

Thank you for contributing to the Red Sky 86 Yield Intelligence & Financial Stress Platform.

## Ground Rules

1. **Single Source of Truth:** Never hard-code headline metrics (`P50 tonnes`, `planted area`, `R²`, `MAE`, or `anomalies repaired`) in `src/`. Always read from `public/artifacts/truth.json` via `useTruth()`.
2. **Honest Provenance:** External trial metrics without committed raw data must carry `external_benchmark: true` and display `External benchmark (not reproduced here)`. Unsourced assumptions must show `needs source`.
3. **Node-Only Runtime:** Keep the web app free of runtime FastAPI or PostgreSQL requirements. All Python ML/ETL steps belong under `ml/` and write versioned JSON artifacts into `public/artifacts/`.
4. **No Secrets in Client Code:** `GEMINI_API_KEY` stays strictly server-side in `server.ts`.

## Development Checks

Before opening a PR, run:

```bash
npm run check:metrics
npm run lint
npm run test:coverage
npm run eval:copilot
npm run build && npm run check:bundle
python3 -m pytest
```
