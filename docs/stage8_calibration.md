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
