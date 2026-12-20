# Offline ML Pipeline (`ml/`)

This directory contains the offline Python (`scikit-learn`) training and JSON export pipeline for Red Sky 86.
The Google AI Studio web runtime executes **Node.js + browser TypeScript only** and loads the exported JSON forest directly via `src/lib/forest.ts`.

## Local Reproduction

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r ml/requirements.txt

# 1. Train & run Leave-One-Zone-Out (LOZO) GroupKFold + baselines + planting_doy ablation
python3 ml/train_models.py

# 2. Export fitted ExtraTreesRegressor to public/artifacts/forest_model.json
python3 ml/export_forest_json.py
```

## Standalone Node Regeneration

When Python/`scikit-learn` is unavailable, regenerate deterministic artifacts directly from `data/processed/block_predictions.csv`:

```bash
npm run generate:models
```

Both exporters emit the exact same Zod-validated `forest_model.json` schema (`schema_version: "1.0.0"`).
