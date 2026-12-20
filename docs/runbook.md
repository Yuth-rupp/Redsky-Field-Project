# Operations & Retraining Runbook

This runbook explains how to update Red Sky 86 after collecting new packhouse weigh-ins, optional WorldVeg trial CSVs, or updated supplier pricing — with full reproducibility and verification.

## 1. Prerequisites

- Node.js `>= 22` and npm
- Python `3.12` with offline ML dependencies:
  ```bash
  pip install -r ml/requirements.txt
  ```

## 2. Retraining After ≥ 30 Stage 8 Packhouse Weigh-Ins

1. **Export field weigh-ins from the app:**
   - Open **Blocks & Harvest → Stage 8 Verification**.
   - Once the progress bar reaches `30 / 30` verified blocks (or earlier for exploratory runs), click **`Export for next ML run`** to download `weighins_for_retraining.csv`.
2. **Merge into the offline training dataset:**
   - Review the exported CSV for outliers or unit mistakes (kg vs. tonnes) and validate via **Data & Reports → File Import**.
   - Back up the previous `data/processed/block_predictions.csv` before appending realized harvest weights (`actual_harvest_kg`).
3. **(Optional) Replace WorldVeg external benchmarks:**
   - Place the raw WorldVeg trial CSV(s) into `data/raw/worldveg/` and run:
     ```bash
     python3 ml/worldveg/train_models.py
     ```
   - Without `--allow-missing`, this script exits with code `2` if CSVs are absent — it will **never** generate synthetic stand-in data.
4. **Update financial or agronomic assumptions (optional):**
   - Edit `config/financial_defaults.json` (`active_parameters` and `assumption_metadata`: set `source`, `date`, `confidence`, and `needs_source: false` only once an invoice/quote is archived).
   - Edit `config/agronomic_standards.json` (`sanity_band`) only with a peer-reviewed citation.

## 3. Regenerate Single-Source-of-Truth & ML Artifacts

Run these commands **in order** so `public/artifacts/manifest.json` hashes the final `truth.json`:

```bash
npm run generate:truth
python3 ml/run_all.py
```

Check the printed summary:
- `data_hash` and `manifest_hash` updated in `public/artifacts/manifest.json`
- Confirm whether `ExtraTrees (No Date)` now beats the naive LOZO global mean and median baselines (`beats_lozo_baselines: true/false` in `public/artifacts/metrics.json`).
- Check per-zone conformal coverage in `public/artifacts/calibration.json` (target: within `±8 pp` of `80%` nominal).

## 4. Mandatory Quality Verification Before Release

```bash
npm run check:metrics      # Zero hardcoded headline literals or UI INITIAL_TRUTH imports
npm run lint               # ESLint (incl. jsx-a11y) + strict tsc --noEmit
npm run test:coverage      # Vitest + v8 coverage (must stay >= 80% lines on src/lib & src/utils)
npm run eval:copilot       # 25 golden grounded-Copilot checks (target >= 23/25)
npm run build              # Production Vite bundle + PWA service worker
npm run check:bundle       # Initial JS <= 350 kB gzip
npm run test:e2e           # Playwright smoke tests across all 5 pillars + Khmer + Field Mode
python3 -m pytest          # Python unit + tmp_path E2E pipeline tests
npm audit --audit-level=high
```

> If `truth.json` or `model_card.json` metrics changed, update `evals/copilot_golden.json` expectations and `docs/model_card.md` / `README.md` tables to match the newly generated artifacts, then re-run `npm run eval:copilot`.

## 5. Inspect & Deploy

1. Record the new `manifest_hash` displayed in the Sidebar footer.
2. Verify `.env` keeps `GEMINI_API_KEY` strictly server-side (never prefixed with `VITE_`).
3. Commit code and updated JSON artifacts in `public/artifacts/` (binary `.joblib` files stay tracked via Git LFS or ignored under `ml/out/`).
4. Push to `main` — `.github/workflows/ci.yml` automatically runs Node and Python verification jobs.
