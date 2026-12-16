"""
Physics-Decomposed Category-Separated ML Yield Prediction Engine (v5).
Trains Category A (Odd Zones 1,3,5,7,9 -> ExtraTrees) and Category B
(Even Zones 2,4,6,8,10 -> RandomForest) strictly on cleaned farm data,
supports actual harvest overrides, estimates idle block expansion capacity,
and exposes real-time single-block What-If inference.
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Dict, List, Optional

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import ExtraTreesRegressor, RandomForestRegressor
from sklearn.impute import SimpleImputer
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import KFold
from sklearn.pipeline import Pipeline

BASE_DIR = Path(__file__).resolve().parent.parent.parent
CONFIG_DIR = BASE_DIR / "config"
CLEAN_DIR = BASE_DIR / "data" / "cleaned"
PROC_DIR = BASE_DIR / "data" / "processed"
ART_DIR = BASE_DIR / "models" / "artifacts"

F_EARLY_CV = [
    "planting_doy",
    "s1_leaf_good_pct",
    "s1_healthy_pct",
    "s2_survival_pct",
    "s2_upright_pct",
    "vigor_score_mean",
    "height_cm_mean",
    "canopy_avg_cm_mean",
    "branches_mean",
    "flowers_per_plant_mean",
    "plants_flowering_pct",
    "height_cv",
    "canopy_cv",
    "vigor_cv",
    "branches_cv",
]
F_EARLY_BASE = F_EARLY_CV[:11]
F_MID_BASE = F_EARLY_BASE + ["young_fruits_mean", "s5_shape_ttt_pct", "s5_orient_upright_pct"]


def load_agronomic_standards() -> Dict[str, Any]:
    return json.loads((CONFIG_DIR / "agronomic_standards.json").read_text(encoding="utf-8"))


def engineer_features(bw: pd.DataFrame) -> pd.DataFrame:
    df = bw[bw["has_planting_date"] == True].copy().reset_index(drop=True)
    df["category"] = np.where(df["zone"] % 2 == 1, "Category_A", "Category_B")
    df["planting_dt"] = pd.to_datetime(df["planting_date"])
    df["planting_doy"] = df["planting_dt"].dt.dayofyear

    df["s1_leaf_good_pct"] = np.where(
        df["seedling_leaf_stage_sum"] > 0,
        100.0 * df["leaf_4_5_good"] / df["seedling_leaf_stage_sum"],
        np.nan,
    )
    df["s1_healthy_pct"] = np.where(
        df["seedling_health_sum"] > 0,
        100.0 * df["health_healthy"] / df["seedling_health_sum"],
        np.nan,
    )
    df["s2_survival_pct"] = df["verified_survival_pct"]
    df["s2_upright_pct"] = np.where(
        df["new_growth_sum"] > 0,
        100.0 * df["growth_upright"] / df["new_growth_sum"],
        np.nan,
    )
    df["s5_shape_ttt_pct"] = np.where(
        df["fruit_shape_sum"] > 0,
        100.0 * df["fruit_shape_true_type"] / df["fruit_shape_sum"],
        np.nan,
    )
    df["s5_orient_upright_pct"] = np.where(
        df["fruit_orientation_sum"] > 0,
        100.0 * df["fruit_orient_upright"] / df["fruit_orientation_sum"],
        np.nan,
    )

    df["height_cv"] = np.where(df["height_cm_mean"] > 0, df["height_cm_sd"] / df["height_cm_mean"], np.nan)
    df["canopy_cv"] = np.where(df["canopy_avg_cm_mean"] > 0, df["canopy_avg_cm_sd"] / df["canopy_avg_cm_mean"], np.nan)
    df["vigor_cv"] = np.where(df["vigor_score_mean"] > 0, df["vigor_score_sd"] / df["vigor_score_mean"], np.nan)
    df["branches_cv"] = np.where(df["branches_mean"] > 0, df["branches_sd"] / df["branches_mean"], np.nan)

    df["mkt_fruits_per_plant"] = df["young_fruits_mean"] * (df["s5_shape_ttt_pct"] / 100.0)
    df["single_fruit_vol_cm3"] = (np.pi / 12.0) * (df["fruit_diameter_cm_mean"] ** 2) * df["fruit_length_cm_mean"]
    df["mkt_yield_vol_cm3_per_plant"] = df["mkt_fruits_per_plant"] * df["single_fruit_vol_cm3"]
    return df


def _make_h1(cat: str) -> Pipeline:
    if cat == "Category_A":
        return Pipeline([
            ("imp", SimpleImputer(strategy="median")),
            ("m", ExtraTreesRegressor(n_estimators=300, max_depth=6, min_samples_leaf=2, random_state=42, n_jobs=-1)),
        ])
    return Pipeline([
        ("imp", SimpleImputer(strategy="median")),
        ("m", RandomForestRegressor(n_estimators=300, max_depth=5, min_samples_leaf=2, random_state=42, n_jobs=-1)),
    ])


def _make_sfv(cat: str) -> Pipeline:
    if cat == "Category_A":
        return Pipeline([
            ("imp", SimpleImputer(strategy="median")),
            ("m", ExtraTreesRegressor(n_estimators=300, max_depth=5, min_samples_leaf=2, random_state=42, n_jobs=-1)),
        ])
    return Pipeline([
        ("imp", SimpleImputer(strategy="median")),
        ("m", RandomForestRegressor(n_estimators=300, max_depth=5, min_samples_leaf=2, random_state=42, n_jobs=-1)),
    ])


def run_yield_model() -> Dict[str, Any]:
    PROC_DIR.mkdir(parents=True, exist_ok=True)
    ART_DIR.mkdir(parents=True, exist_ok=True)

    standards = load_agronomic_standards()
    bw = pd.read_csv(CLEAN_DIR / "blocks_wide_clean.csv")

    total_farm_ha = float(standards["total_farm_ha"])
    total_blocks_all = len(bw)
    ha_per_block = total_farm_ha / total_blocks_all
    dens_double = float(standards["densities_plants_per_ha"]["Double Row"])
    dens_single = float(standards["densities_plants_per_ha"]["Single Row"])

    specs = standards["guide_fruit_specs"]
    guide_sfv_mid = float((np.pi / 12.0) * (specs["diameter_cm_mid"] ** 2) * specs["length_cm_mid"])
    guide_y_mid = float(specs["yield_kg_per_plant_mid"])
    guide_y_low = float(specs["yield_kg_per_plant_low"])
    guide_y_high = float(specs["yield_kg_per_plant_high"])

    df = engineer_features(bw)
    unplanted = bw[bw["has_planting_date"] == False].copy().reset_index(drop=True)

    cv_records: List[Dict[str, Any]] = []
    fi_records: List[Dict[str, Any]] = []
    pred_frames: List[pd.DataFrame] = []
    cat_medians: Dict[str, float] = {}
    cat_feature_medians: Dict[str, Dict[str, float]] = {}

    for cat in ("Category_A", "Category_B"):
        sub = df[df["category"] == cat].copy()
        obs60 = sub[sub["mkt_fruits_per_plant"].notna()].copy()
        obs75 = sub[sub["mkt_yield_vol_cm3_per_plant"].notna()].copy()
        extra60 = sub[sub["mkt_fruits_per_plant"].notna() & sub["mkt_yield_vol_cm3_per_plant"].isna()].copy()
        kf = KFold(n_splits=5, shuffle=True, random_state=42)

        # 5-Fold CV: H1 Early
        p_h1 = np.zeros(len(obs60))
        for tr, te in kf.split(obs60):
            m = _make_h1(cat).fit(obs60.iloc[tr][F_EARLY_CV], obs60.iloc[tr]["mkt_fruits_per_plant"])
            p_h1[te] = m.predict(obs60.iloc[te][F_EARLY_CV])
        cv_records.append({
            "Category": cat,
            "Model_Horizon": "H1 Early (0-45 DAT -> Mkt Fruits/Plant)",
            "Algorithm": "ExtraTrees (+CV)" if cat == "Category_A" else "RandomForest (+CV)",
            "n_Blocks": int(len(obs60)),
            "CV_R2": float(r2_score(obs60["mkt_fruits_per_plant"], p_h1)),
            "CV_MAE": float(mean_absolute_error(obs60["mkt_fruits_per_plant"], p_h1)),
            "CV_RMSE": float(np.sqrt(mean_squared_error(obs60["mkt_fruits_per_plant"], p_h1))),
            "Unit": "fruits/plant",
        })

        # 5-Fold CV: H3 Mid-Season Decomposed
        p_h3 = np.zeros(len(obs75))
        for tr, te in kf.split(obs75):
            m = _make_sfv(cat).fit(obs75.iloc[tr][F_MID_BASE], obs75.iloc[tr]["single_fruit_vol_cm3"])
            p_h3[te] = obs75.iloc[te]["mkt_fruits_per_plant"].values * m.predict(obs75.iloc[te][F_MID_BASE])
        cv_records.append({
            "Category": cat,
            "Model_Horizon": "H3 Mid-Season Decomposed (60 DAT -> 75 DAT Mkt Vol)",
            "Algorithm": "Obs60 x ExtraTrees SFV" if cat == "Category_A" else "Obs60 x RandomForest SFV",
            "n_Blocks": int(len(obs75)),
            "CV_R2": float(r2_score(obs75["mkt_yield_vol_cm3_per_plant"], p_h3)),
            "CV_MAE": float(mean_absolute_error(obs75["mkt_yield_vol_cm3_per_plant"], p_h3)),
            "CV_RMSE": float(np.sqrt(mean_squared_error(obs75["mkt_yield_vol_cm3_per_plant"], p_h3))),
            "Unit": "cm3/plant",
        })

        # 5-Fold CV: H2 Early Decomposed
        p_h2 = np.zeros(len(obs75))
        for tr, te in kf.split(obs75):
            tr60 = pd.concat([obs75.iloc[tr], extra60], ignore_index=True)
            m1 = _make_h1(cat).fit(tr60[F_EARLY_CV], tr60["mkt_fruits_per_plant"])
            m2 = _make_sfv(cat).fit(obs75.iloc[tr][F_EARLY_BASE], obs75.iloc[tr]["single_fruit_vol_cm3"])
            p_h2[te] = m1.predict(obs75.iloc[te][F_EARLY_CV]) * m2.predict(obs75.iloc[te][F_EARLY_BASE])
        cv_records.append({
            "Category": cat,
            "Model_Horizon": "H2 Early Decomposed (0-45 DAT -> 75 DAT Mkt Vol)",
            "Algorithm": "H1 ExtraTrees x ET SFV" if cat == "Category_A" else "H1 RandomForest x RF SFV",
            "n_Blocks": int(len(obs75)),
            "CV_R2": float(r2_score(obs75["mkt_yield_vol_cm3_per_plant"], p_h2)),
            "CV_MAE": float(mean_absolute_error(obs75["mkt_yield_vol_cm3_per_plant"], p_h2)),
            "CV_RMSE": float(np.sqrt(mean_squared_error(obs75["mkt_yield_vol_cm3_per_plant"], p_h2))),
            "Unit": "cm3/plant",
        })

        # Fit final full-sample category models
        full_h1 = _make_h1(cat).fit(obs60[F_EARLY_CV], obs60["mkt_fruits_per_plant"])
        full_sfv_e = _make_sfv(cat).fit(obs75[F_EARLY_BASE], obs75["single_fruit_vol_cm3"])
        full_sfv_m = _make_sfv(cat).fit(obs75[F_MID_BASE], obs75["single_fruit_vol_cm3"])

        tag = "catA" if cat == "Category_A" else "catB"
        algo = "et" if cat == "Category_A" else "rf"
        joblib.dump(full_h1, ART_DIR / f"{tag}_h1_mkt_fruits_{algo}.joblib")
        joblib.dump(full_sfv_e, ART_DIR / f"{tag}_sfv_early_{algo}.joblib")
        joblib.dump(full_sfv_m, ART_DIR / f"{tag}_sfv_mid_{algo}.joblib")

        for feat, imp in zip(F_EARLY_CV, full_h1.named_steps["m"].feature_importances_):
            fi_records.append({
                "Category": cat,
                "Feature": feat,
                "Importance_Pct": round(float(imp * 100.0), 2),
            })

        sub["pred_mkt_fruits"] = full_h1.predict(sub[F_EARLY_CV])
        sub["pred_sfv_early"] = full_sfv_e.predict(sub[F_EARLY_BASE])
        sub["pred_sfv_mid"] = full_sfv_m.predict(sub[F_MID_BASE])

        tiers, f_fr, f_sfv, f_yv = [], [], [], []
        for _, r in sub.iterrows():
            if pd.notna(r["mkt_yield_vol_cm3_per_plant"]):
                tiers.append("Tier 0: Observed 75 DAT")
                f_fr.append(float(r["mkt_fruits_per_plant"]))
                f_sfv.append(float(r["single_fruit_vol_cm3"]))
                f_yv.append(float(r["mkt_yield_vol_cm3_per_plant"]))
            elif pd.notna(r["mkt_fruits_per_plant"]):
                tiers.append("Tier 1: H3 Mid-Season (60 DAT)")
                f_fr.append(float(r["mkt_fruits_per_plant"]))
                f_sfv.append(float(r["pred_sfv_mid"]))
                f_yv.append(float(r["mkt_fruits_per_plant"] * r["pred_sfv_mid"]))
            else:
                tiers.append("Tier 2: H2 Early-Season (0-45 DAT)")
                f_fr.append(float(r["pred_mkt_fruits"]))
                f_sfv.append(float(r["pred_sfv_early"]))
                f_yv.append(float(r["pred_mkt_fruits"] * r["pred_sfv_early"]))

        sub["forecast_tier"] = tiers
        sub["final_mkt_fruits"] = f_fr
        sub["final_sfv_cm3"] = f_sfv
        sub["final_mkt_yvol_cm3"] = f_yv

        cat_med_surv = float(sub["s2_survival_pct"].median())
        cat_medians[cat] = cat_med_surv
        cat_feature_medians[cat] = {
            f: float(sub[f].median()) if pd.notna(sub[f].median()) else 0.0
            for f in set(F_EARLY_CV + F_MID_BASE)
        }
        sub["survival_used_pct"] = sub["s2_survival_pct"].fillna(cat_med_surv)
        pred_frames.append(sub)

    full = pd.concat(pred_frames, ignore_index=True).sort_values(["zone", "excel_row"]).reset_index(drop=True)
    p95_fruits = float(full["mkt_fruits_per_plant"].dropna().quantile(0.95))
    ideal_ref_vol = p95_fruits * guide_sfv_mid

    full["yri_vs_guide"] = full["final_mkt_yvol_cm3"] / ideal_ref_vol
    full["kg_plt_base"] = full["yri_vs_guide"] * guide_y_mid
    full["kg_plt_cons"] = full["yri_vs_guide"] * guide_y_low * 0.85
    full["kg_plt_opt"] = full["yri_vs_guide"] * guide_y_high * 1.15
    full["area_ha"] = ha_per_block
    full["planted_plants_double"] = full["area_ha"] * dens_double
    full["live_plants_double"] = full["planted_plants_double"] * (full["survival_used_pct"] / 100.0)
    full["live_plants_single"] = full["area_ha"] * dens_single * (full["survival_used_pct"] / 100.0)

    # Support actual recorded cumulative harvest override if present on any block!
    has_actual_harvest = full["cumulative_harvest_kg"].notna() & (full["cumulative_harvest_kg"] > 0)
    full["has_actual_harvest"] = has_actual_harvest
    full["harvest_kg_base_double"] = np.where(
        has_actual_harvest,
        full["cumulative_harvest_kg"],
        full["live_plants_double"] * full["kg_plt_base"],
    )
    # Reconcile kg_plt_base if actual harvest override exists so UI & Excel match
    full["kg_plt_base"] = np.where(
        has_actual_harvest & (full["live_plants_double"] > 0),
        full["cumulative_harvest_kg"] / full["live_plants_double"],
        full["kg_plt_base"],
    )
    full.loc[has_actual_harvest, "forecast_tier"] = "Actual Recorded Harvest"

    full["harvest_kg_cons_double"] = full["live_plants_double"] * full["kg_plt_cons"]
    full["harvest_kg_opt_double"] = full["live_plants_double"] * full["kg_plt_opt"]
    full["harvest_kg_base_single"] = full["live_plants_single"] * full["kg_plt_base"]
    full["harvest_start_dt"] = full["planting_dt"] + pd.to_timedelta(75, unit="D")
    full["harvest_end_dt"] = full["planting_dt"] + pd.to_timedelta(150, unit="D")

    # Estimate Zone-benchmarked potential for the 15 unplanted blocks
    zone_bench = full.groupby("zone").agg(
        bench_surv=("survival_used_pct", "median"),
        bench_kg_plt=("kg_plt_base", "median"),
        bench_fruits=("final_mkt_fruits", "median"),
        bench_sfv=("final_sfv_cm3", "median"),
    ).to_dict(orient="index")

    unplanted["category"] = np.where(unplanted["zone"] % 2 == 1, "Category_A", "Category_B")
    unplanted["area_ha"] = ha_per_block
    unplanted["potential_surv_pct"] = unplanted["zone"].map(lambda z: zone_bench.get(z, {}).get("bench_surv", 88.0))
    unplanted["potential_kg_plt_base"] = unplanted["zone"].map(lambda z: zone_bench.get(z, {}).get("bench_kg_plt", 0.50))
    unplanted["potential_harvest_kg_double"] = (
        unplanted["area_ha"] * dens_double * (unplanted["potential_surv_pct"] / 100.0) * unplanted["potential_kg_plt_base"]
    )

    ztab = full.groupby(["category", "zone"]).agg(
        blocks=("block_id", "count"),
        ha=("area_ha", "sum"),
        surv_pct=("survival_used_pct", "mean"),
        mkt_fruits=("final_mkt_fruits", "mean"),
        sfv_cm3=("final_sfv_cm3", "mean"),
        mkt_yvol=("final_mkt_yvol_cm3", "mean"),
        yri_pct=("yri_vs_guide", lambda s: s.mean() * 100.0),
        kg_plt_base=("kg_plt_base", "mean"),
        tot_tonnes_base=("harvest_kg_base_double", lambda s: s.sum() / 1000.0),
        tot_tonnes_cons=("harvest_kg_cons_double", lambda s: s.sum() / 1000.0),
        tot_tonnes_opt=("harvest_kg_opt_double", lambda s: s.sum() / 1000.0),
    ).reset_index()

    idle_by_zone = unplanted.groupby("zone").agg(
        idle_blocks=("block_id", "count"),
        idle_ha=("area_ha", "sum"),
        idle_potential_tonnes=("potential_harvest_kg_double", lambda s: s.sum() / 1000.0),
    ).reset_index()
    ztab = ztab.merge(idle_by_zone, on="zone", how="left").fillna({"idle_blocks": 0, "idle_ha": 0.0, "idle_potential_tonnes": 0.0})
    ztab["idle_blocks"] = ztab["idle_blocks"].astype(int)

    cv_df = pd.DataFrame(cv_records)
    fi_df = pd.DataFrame(fi_records).sort_values(["Category", "Importance_Pct"], ascending=[True, False])

    full.to_csv(PROC_DIR / "block_predictions.csv", index=False)
    unplanted.to_csv(PROC_DIR / "unplanted_blocks.csv", index=False)
    ztab.to_csv(PROC_DIR / "zone_summary.csv", index=False)
    cv_df.to_csv(PROC_DIR / "cv_metrics.csv", index=False)
    fi_df.to_csv(PROC_DIR / "feature_importance.csv", index=False)

    meta = {
        "GUIDE_SFV_MID": guide_sfv_mid,
        "P95_MKT_FRUITS": p95_fruits,
        "IDEAL_REF_VOL_CM3": float(ideal_ref_vol),
        "HA_PER_BLOCK": float(ha_per_block),
        "PLANTED_HA": float(len(full) * ha_per_block),
        "IDLE_HA": float(len(unplanted) * ha_per_block),
        "IDLE_POTENTIAL_TONNES": float(unplanted["potential_harvest_kg_double"].sum() / 1000.0),
        "TOTAL_BLOCKS_ALL": int(total_blocks_all),
        "N_PLANTED": int(len(full)),
        "N_UNPLANTED": int(len(unplanted)),
        "BASE_HARVEST_TONNES": float(full["harvest_kg_base_double"].sum() / 1000.0),
        "CONS_HARVEST_TONNES": float(full["harvest_kg_cons_double"].sum() / 1000.0),
        "OPT_HARVEST_TONNES": float(full["harvest_kg_opt_double"].sum() / 1000.0),
        "SINGLE_ROW_HARVEST_TONNES": float(full["harvest_kg_base_single"].sum() / 1000.0),
        "CATEGORY_MEDIAN_SURVIVAL_PCT": cat_medians,
        "CATEGORY_FEATURE_MEDIANS": cat_feature_medians,
        "FEATURES_EARLY_CV": F_EARLY_CV,
        "FEATURES_EARLY_BASE": F_EARLY_BASE,
        "FEATURES_MID_BASE": F_MID_BASE,
    }
    (ART_DIR / "model_metadata.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")

    return {
        "meta": meta,
        "cv_records": cv_df.to_dict(orient="records"),
        "fi_records": fi_df.to_dict(orient="records"),
        "zone_summary": ztab.to_dict(orient="records"),
    }


def predict_single_block(
    zone: int,
    features: Dict[str, Any],
    area_ha: Optional[float] = None,
    density_mode: str = "Double Row",
    observed_mkt_fruits: Optional[float] = None,
) -> Dict[str, Any]:
    meta = json.loads((ART_DIR / "model_metadata.json").read_text(encoding="utf-8"))
    cat = "Category_A" if int(zone) % 2 == 1 else "Category_B"
    tag = "catA" if cat == "Category_A" else "catB"
    algo = "et" if cat == "Category_A" else "rf"

    m_h1 = joblib.load(ART_DIR / f"{tag}_h1_mkt_fruits_{algo}.joblib")
    m_sfv_e = joblib.load(ART_DIR / f"{tag}_sfv_early_{algo}.joblib")
    m_sfv_m = joblib.load(ART_DIR / f"{tag}_sfv_mid_{algo}.joblib")

    meds = meta.get("CATEGORY_FEATURE_MEDIANS", {}).get(cat, {})
    row_early_cv = pd.DataFrame([{k: features.get(k, meds.get(k, np.nan)) for k in meta["FEATURES_EARLY_CV"]}])
    row_early_base = pd.DataFrame([{k: features.get(k, meds.get(k, np.nan)) for k in meta["FEATURES_EARLY_BASE"]}])

    if observed_mkt_fruits is not None and observed_mkt_fruits > 0:
        row_mid = pd.DataFrame([{k: features.get(k, meds.get(k, np.nan)) for k in meta["FEATURES_MID_BASE"]}])
        mkt_fruits = float(observed_mkt_fruits)
        sfv_cm3 = float(m_sfv_m.predict(row_mid)[0])
        tier = "Tier 1: H3 Mid-Season (60 DAT)"
    else:
        mkt_fruits = float(m_h1.predict(row_early_cv)[0])
        sfv_cm3 = float(m_sfv_e.predict(row_early_base)[0])
        tier = "Tier 2: H2 Early-Season (0-45 DAT)"

    mkt_yvol = mkt_fruits * sfv_cm3
    yri = mkt_yvol / meta["IDEAL_REF_VOL_CM3"]
    kg_base = yri * 1.55
    kg_cons = yri * 1.50 * 0.85
    kg_opt = yri * 1.60 * 1.15

    surv = features.get("s2_survival_pct")
    if surv is None or pd.isna(surv):
        surv = meta["CATEGORY_MEDIAN_SURVIVAL_PCT"][cat]

    ha = meta["HA_PER_BLOCK"] if area_ha is None else float(area_ha)
    dens = 48000.0 if density_mode == "Double Row" else 36000.0
    live_plants = ha * dens * (float(surv) / 100.0)

    return {
        "category": cat.replace("_", " "),
        "zone": int(zone),
        "forecast_tier": tier,
        "predicted_mkt_fruits_per_plant": round(mkt_fruits, 2),
        "predicted_single_fruit_vol_cm3": round(sfv_cm3, 3),
        "predicted_mkt_yield_vol_cm3_per_plant": round(mkt_yvol, 2),
        "yield_realization_pct": round(yri * 100.0, 2),
        "kg_per_live_plant_base": round(kg_base, 3),
        "kg_per_live_plant_cons": round(kg_cons, 3),
        "kg_per_live_plant_opt": round(kg_opt, 3),
        "area_ha": round(ha, 4),
        "density_mode": density_mode,
        "survival_pct_used": round(float(surv), 2),
        "live_plants": int(round(live_plants)),
        "block_harvest_kg_base": round(live_plants * kg_base, 1),
        "block_harvest_kg_cons": round(live_plants * kg_cons, 1),
        "block_harvest_kg_opt": round(live_plants * kg_opt, 1),
    }


if __name__ == "__main__":
    res = run_yield_model()
    print(
        f"Yield Model v5 complete: Planted={res['meta']['N_PLANTED']}, "
        f"Base Harvest={res['meta']['BASE_HARVEST_TONNES']:.2f} t, "
        f"Idle Potential={res['meta']['IDLE_POTENTIAL_TONNES']:.2f} t"
    )
