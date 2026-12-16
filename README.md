# Red Sky 86 F1 Commercial Chili Farm (100 ha) — Full-Stack Enterprise Platform v5.1

Complete merged full-stack repository combining:
- **Backend & Data Pipeline (Python / FastAPI / PostgreSQL / SQLAlchemy 2.0):** Automated 15-rule Excel ETL cleaner (`40,590` cells audited, `1,597` anomalies repaired), ExtraTrees/RandomForest ML yield models, 10-month real-system cashflow engine, 6-tab Master Excel exporter, and 10 `/api/v1` PostgreSQL REST + SSE endpoints.
- **Executive Frontend (React 19 / TypeScript / Vite / Tailwind CSS / Recharts):** 6 guided workspaces (Executive Command, Data Cleaning Studio, 113-Block Explorer, ML Yield & Soil Lab, Cashflow & Stress Test, Sync & Reports) with automatic **PostgreSQL Connected** / **Offline Snapshot** switching.

---

## 1. Deploy Backend on Render (PostgreSQL + FastAPI)
1. Push this entire folder to your GitHub repository (`Yuth-rupp/Redsky-Field-Project`).
2. In Render, connect your PostgreSQL **Internal Database URL** to the Web Service environment variable `DATABASE_URL`.
3. Render build & start commands:
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `uvicorn src.server.app:app --host 0.0.0.0 --port $PORT`
4. Verify live health:
   - `https://<your-service>.onrender.com/api/v1/dashboard/summary`

## 2. Run Locally (VS Code PowerShell)

### Start FastAPI Backend (Port 8050)
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn src.server.app:app --host 127.0.0.1 --port 8050 --reload
```

### Start React + Vite Frontend (Port 3000)
```powershell
Copy-Item .env.example .env
npm install
npm run dev
```

Open `http://localhost:3000` for the React Enterprise UI (or `http://127.0.0.1:8050` for the built-in v5 dashboard).
