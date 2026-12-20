# Legacy Python Server Reference

The web platform (`src/`, `server.ts`) is **Node-only** and reads versioned JSON artifacts from `public/artifacts/` produced offline by `python3 ml/run_all.py`.

The legacy FastAPI + PostgreSQL + Watchdog server under `src/server/` and the older `src/pipeline/` scripts are kept **for reference only** and are **not** required at runtime.

- `src/server/app.py` now guards its optional `web/` static mount with `if WEB_DIR.exists():` so importing it never crashes.
- Automated tests under `tests/unit/` and `tests/integration/` run completely offline against compact fixtures in `tests/fixtures/` using `ml/requirements.txt` only.
