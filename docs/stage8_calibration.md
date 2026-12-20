# Stage 8 Live Calibration & Offline-First PWA

This document describes the **Phase 3** statistical calibration engine (`src/lib/calibration.ts`), offline-first IndexedDB storage (`src/lib/stage8Db.ts`), immutable frozen forecast snapshots, and Progressive Web App (PWA) workflow for **Red Sky 86 — Damnak Troyoeung (DNTY-UKMAC)**.

## 1. Immutable Frozen Forecast Snapshots

Evaluating packhouse scale weights against a moving forecast introduces hindsight bias. Before harvest begins, agronomists lock all **98 planted blocks'** pre-harvest `P10 / P50 / P90` forecasts in IndexedDB:

- Each snapshot generates a deterministic hex `integrityHash` over `data_hash` + every block's `(blockId, p10Kg, p50Kg, p90Kg)` tuple.
- Once a snapshot is active, live stress sliders, scouting overrides, and weather refreshes **never modify** the frozen evaluation benchmark.
- Users can lock multiple snapshots, switch the active benchmark, or unlock back to the dynamic baseline under **Blocks & Harvest → Stage 8 Verification → Frozen Snapshots**.

## 2. Hierarchical Empirical Bayes Shrinkage

Because early harvest seasons have sparse packhouse weigh-ins per zone, raw sample ratios ($r_i = y_{\text{actual},i} / y_{\text{frozen\_p50},i}$) are noisy. We shrink estimates hierarchically:

1. **Farm-level posterior multiplier** (shrunk toward prior $m_0 = 1.0$, default $\kappa_{\text{farm}} = 8$):
   $$w_{\text{farm}} = \frac{n}{n + \kappa_{\text{farm}}}, \quad \hat{m}_{\text{farm}} = w_{\text{farm}} \cdot \bar{r} + (1 - w_{\text{farm}}) \cdot 1.0$$
2. **Zone-level posterior multiplier** (shrunk toward $\hat{m}_{\text{farm}}$, default $\kappa_{\text{zone}} = 5$):
   $$w_z = \frac{n_z}{n_z + \kappa_{\text{zone}}}, \quad \hat{m}_z = w_z \cdot \bar{r}_z + (1 - w_z) \cdot \hat{m}_{\text{farm}}$$
3. Unobserved zones ($n_z = 0$) inherit $\hat{m}_{\text{farm}}$. All multipliers are safely clamped inside $[0.4, 2.2]$ to prevent extreme single-entry typos from corrupting estate totals.

## 3. EWMA Bias Drift Monitor

Residuals $e_t = y_{\text{actual},t} - y_{\text{frozen\_p50},t}$ (kg/ha) are ordered chronologically by `harvestDate` and tracked via an Exponentially Weighted Moving Average ($\lambda = 0.30$ default):

$$Z_t = \lambda e_t + (1 - \lambda) Z_{t-1}$$

Dynamic control limits use a prior-blended residual standard deviation ($\sigma_{\text{prior}} = 1{,}500\text{ kg/ha}$):

$$\pm L \cdot \sigma_{\text{blended}} \sqrt{\frac{\lambda}{2 - \lambda}\left(1 - (1 - \lambda)^{2t}\right)}, \quad L = 2.5$$

- `in_control`: $Z_t$ remains inside `[LCL, UCL]`.
- `under_predicting_drift`: $Z_t > \text{UCL}$ (actual harvests consistently exceed frozen P50).
- `over_predicting_drift`: $Z_t < \text{LCL}$ (actual harvests consistently fall short of frozen P50).

## 4. Proper Scoring & Readiness Gate

Alongside MAE, RMSE, signed bias, and `±15%` hit rate, Stage 8 reports:
- **P10–P90 band coverage** vs. the **80% nominal target** (`coverageGapPct`).
- **Average Pinball Loss** across quantiles $q \in \{0.1, 0.5, 0.9\}$.
- **Retraining Readiness Gate**: requires **30 verified packhouse weigh-ins** before local residual model retraining is unlocked.

## 5. Offline-First IndexedDB & PWA

- **Database**: `redsky86_stage8_v1` with object stores `weighins`, `frozen_snapshots`, and `meta`.
- **Automatic migration**: existing `localStorage['rs86_stage8_weighins']` entries migrate seamlessly into IndexedDB on first load; falls back gracefully to `localStorage` if IndexedDB is blocked.
- **Portable JSON backup**: Zod-validated `redsky86-stage8-backup-v1` export/restore shares weigh-ins, frozen snapshots, and hyperparameters without requiring a cloud server.
- **Service Worker (`vite-plugin-pwa`)**: precaches app shell, bundled JSON artifacts, and fonts; caches Open-Meteo weather requests with `NetworkFirst` strategy (4s timeout) for intermittent rural connectivity in Pursat, Cambodia.
- **Installability**: includes Web App Manifest (`RedSky 86`), standard `192×192` / `512×512` icons, safe-zone padded `maskable` icon, `180×180` PNG `apple-touch-icon`, in-app `PWAInstallButton`, and `OfflineIndicator` banner.

## 6. Airplane-Mode Offline PWA Verification Steps

Follow this checklist before field deployment to verify true offline readiness (no live backend required):

1. **Build and serve the production PWA shell:**
   ```bash
   npm run build
   npx vite preview --host 127.0.0.1 --port 4173
   ```
2. **Register the Service Worker online:** Open `http://127.0.0.1:4173` in Chrome/Edge, enter the platform, and confirm in **DevTools → Application → Service Workers** that the Workbox worker is `activated and is running`. Confirm **Application → IndexedDB** lists `redsky86_stage8_v1` with `weighins`, `frozen_snapshots`, and `meta`.
3. **Lock a pre-harvest snapshot** under **Blocks & Harvest → Stage 8 Verification → Frozen Snapshots** so an integrity hash is stored locally before disconnecting.
4. **Enable Airplane Mode / Offline:** In **DevTools → Network**, switch throttling to **Offline** (or toggle airplane mode on a mobile device). Confirm the offline indicator banner appears in **Field Mode** and the app remains interactive without error screens.
5. **Log a packhouse weigh-in offline:** Open **Field Mode** (or **Stage 8 Verification**), enter a test weigh-in (e.g., block `A01`, actual kg, picker crew, grade), and save. Verify the record appears immediately in the Stage 8 list and shifts the zone Empirical Bayes multiplier and EWMA control chart.
6. **Reload while still offline:** Hard-reload the page (`Ctrl+R` / pull-to-refresh). Confirm the app shell boots from the Workbox precache, the frozen snapshot hash is unchanged, and the offline weigh-in persists in `redsky86_stage8_v1`.
7. **Reconnect & export:** Turn Offline mode back off, confirm the online banner clears, and export either **`weighins_for_retraining.csv`** (for `python3 ml/run_all.py`) or the Zod-validated JSON backup (`redsky86-stage8-backup-v1`).
8. **Optional cloud sync:** When `VITE_FIREBASE_PROJECT_ID` and `VITE_FIREBASE_API_KEY` are configured, the `FirestoreStorageAdapter` in `src/services/storage.ts` syncs queued offline records automatically once connectivity returns.

