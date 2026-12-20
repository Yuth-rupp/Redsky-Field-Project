"""
Real-System Commercial Agribusiness Cashflow, Working Capital & Treasury Engine.
Synchronizes block-level planting dates, -7 to 90 DAT soil-adjusted nutrient schedules,
75-135 DAT 5-pick harvest curves, packhouse Grade A/B/Cull sorting, buyer receivable
collection lags, itemized establishment & field OPEX, fixed overhead, sensitivity
matrices, and actual ledger reconciliation.
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd

BASE_DIR = Path(__file__).resolve().parent.parent.parent
CONFIG_DIR = BASE_DIR / "config"
PROC_DIR = BASE_DIR / "data" / "processed"


def load_financial_config() -> Dict[str, Any]:
    return json.loads((CONFIG_DIR / "financial_defaults.json").read_text(encoding="utf-8"))


def save_financial_config(cfg: Dict[str, Any]) -> None:
    (CONFIG_DIR / "financial_defaults.json").write_text(json.dumps(cfg, indent=2), encoding="utf-8")


def load_cash_ledger() -> List[Dict[str, Any]]:
    path = CONFIG_DIR / "cash_ledger.json"
    if not path.exists():
        return []
    try:
        return json.loads(path.read_text(encoding="utf-8")).get("transactions", [])
    except Exception:
        return []


def run_cashflow_engine(override_cfg: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    standards = json.loads((CONFIG_DIR / "agronomic_standards.json").read_text(encoding="utf-8"))
    fin_cfg = override_cfg if override_cfg is not None else load_financial_config()
    ledger_txs = load_cash_ledger()

    ctrl = fin_cfg["scenario_controls"]
    p = fin_cfg["active_parameters"]

    density_mode = ctrl.get("density_mode", "Double Row")
    yield_scenario = ctrl.get("yield_scenario", "Base")
    fert_regime = ctrl.get("fertilizer_regime", "Soil-Adjusted")
    harvest_curve_name = ctrl.get("harvest_curve", "Equal 5-Pick (20% x 5)")
    payment_terms = ctrl.get("payment_terms", "Spot Cash (0-Day)")
    pricing_mode = ctrl.get("pricing_mode", "Graded Commercial (Grade A + B + Cull)")
    simulate_idle = bool(ctrl.get("simulate_idle_blocks", False))

    full = pd.read_csv(PROC_DIR / "block_predictions.csv")
    unplanted = pd.read_csv(PROC_DIR / "unplanted_blocks.csv")

    full["planting_dt"] = pd.to_datetime(full["planting_date"])
    ha_per_block = float(standards["total_farm_ha"]) / (len(full) + len(unplanted))
    thousand_m2_per_block = ha_per_block * 10.0

    dens_mult = 1.0 if density_mode == "Double Row" else (36000.0 / 48000.0)
    scen_mult = (
        (1.50 * 0.85) / 1.55
        if yield_scenario == "Conservative"
        else ((1.60 * 1.15) / 1.55 if yield_scenario == "Optimistic" else 1.0)
    )
    active_scale = dens_mult * scen_mult

    pick_dats = standards["harvest_pick_dats"]
    pick_weights = standards["harvest_curves"].get(harvest_curve_name, [0.20, 0.20, 0.20, 0.20, 0.20])
    fert_sched = standards["fertilizer_schedule_per_1000m2"]

    end_period = "2027-04" if (simulate_idle or payment_terms != "Spot Cash (0-Day)") else "2027-03"
    months = [str(m) for m in pd.period_range("2026-06", end_period, freq="M")]

    cols = [
        "blocks_planted",
        "ha_planted",
        "catA_harvest_kg_base",
        "catB_harvest_kg_base",
        "idle_harvest_kg_base",
        "manure_m3",
        "urea_kg",
        "npk_kg",
        "dap_kg",
        "kcl_kg",
        "lime_guide_kg",
        "super_p_guide_kg",
    ]
    monthly = pd.DataFrame(0.0, index=months, columns=cols)

    def schedule_block(pdt: pd.Timestamp, area_ha: float, cat: str, base_double_kg: float, is_idle_sim: bool = False):
        pm = str(pdt.to_period("M"))
        if pm in monthly.index:
            monthly.loc[pm, "blocks_planted"] += 1.0
            monthly.loc[pm, "ha_planted"] += area_ha
        for item_row in fert_sched:
            am = str((pdt + pd.Timedelta(days=int(item_row["dat"]))).to_period("M"))
            if am in monthly.index:
                monthly.loc[am, item_row["item"]] += float(item_row["qty"]) * thousand_m2_per_block
        for pdat, w in zip(pick_dats, pick_weights):
            hm = str((pdt + pd.Timedelta(days=int(pdat))).to_period("M"))
            if hm in monthly.index:
                if is_idle_sim:
                    monthly.loc[hm, "idle_harvest_kg_base"] += base_double_kg * float(w)
                elif cat == "Category_A":
                    monthly.loc[hm, "catA_harvest_kg_base"] += base_double_kg * float(w)
                else:
                    monthly.loc[hm, "catB_harvest_kg_base"] += base_double_kg * float(w)

    for _, r in full.iterrows():
        schedule_block(r["planting_dt"], float(r["area_ha"]), str(r["category"]), float(r["harvest_kg_base_double"]), False)

    if simulate_idle and len(unplanted) > 0:
        # Stagger idle blocks as an October 2026 catch-up cohort
        sim_start = pd.Timestamp("2026-10-15")
        for idx_u, r in unplanted.iterrows():
            sim_dt = sim_start + pd.Timedelta(days=int(idx_u) % 14)
            schedule_block(sim_dt, float(r["area_ha"]), str(r["category"]), float(r["potential_harvest_kg_double"]), True)

    # 3-month active ha spread for crop protection, irrigation, and maintenance labor
    ha_arr = monthly["ha_planted"].values
    spread_ha = np.zeros(len(months))
    for i in range(len(months)):
        if ha_arr[i] > 0:
            for offset in (0, 1, 2):
                if i + offset < len(months):
                    spread_ha[i + offset] += ha_arr[i] / 3.0
    monthly["spread_ha"] = spread_ha

    is_soil_adj = fert_regime == "Soil-Adjusted"
    is_flat_price = pricing_mode.startswith("Flat")

    grade_a_pct = 100.0 if is_flat_price else float(p.get("grade_a_share_pct", 88.0))
    grade_b_pct = 0.0 if is_flat_price else float(p.get("grade_b_share_pct", 8.0))
    shrink_pct = 0.0 if is_flat_price else max(0.0, 100.0 - grade_a_pct - grade_b_pct)

    price_a = float(p.get("selling_price_grade_a", 0.0))
    price_b = float(p.get("selling_price_grade_b", 0.0))

    # Build accrued revenue array first so buyer payment terms lag can be applied cleanly
    accrued_rev_arr = np.zeros(len(months))
    raw_rows: List[Dict[str, Any]] = []

    for i, m_str in enumerate(months):
        m = monthly.loc[m_str]
        catA_kg = float(m["catA_harvest_kg_base"]) * active_scale
        catB_kg = float(m["catB_harvest_kg_base"]) * active_scale
        idle_kg = float(m["idle_harvest_kg_base"]) * active_scale
        gross_kg = catA_kg + catB_kg + idle_kg

        grade_a_kg = gross_kg * (grade_a_pct / 100.0)
        grade_b_kg = gross_kg * (grade_b_pct / 100.0)
        cull_kg = gross_kg * (shrink_pct / 100.0)
        salable_kg = grade_a_kg + grade_b_kg

        rev_a = grade_a_kg * price_a
        rev_b = grade_b_kg * price_b
        accrued_rev = rev_a + rev_b
        accrued_rev_arr[i] = accrued_rev

        lime_active_kg = 0.0 if is_soil_adj else float(m["lime_guide_kg"])
        super_p_active_kg = 0.0 if is_soil_adj else float(m["super_p_guide_kg"])
        chem_fert_soil_adj_kg = float(m["urea_kg"] + m["npk_kg"] + m["dap_kg"] + m["kcl_kg"])
        dry_fert_active_kg = chem_fert_soil_adj_kg + lime_active_kg + super_p_active_kg
        avoided_kg = (float(m["lime_guide_kg"]) + float(m["super_p_guide_kg"])) if is_soil_adj else 0.0

        chem_fert_cost = (
            float(m["urea_kg"]) * float(p["urea_cost_kg"])
            + float(m["npk_kg"]) * float(p["npk_cost_kg"])
            + float(m["dap_kg"]) * float(p["dap_cost_kg"])
            + float(m["kcl_kg"]) * float(p["kcl_cost_kg"])
            + lime_active_kg * float(p["lime_cost_kg"])
            + super_p_active_kg * float(p["super_p_cost_kg"])
        )
        manure_cost = float(m["manure_m3"]) * float(p["manure_cost_m3"])
        fert_and_manure_cost = chem_fert_cost + manure_cost

        seed_nursery_cost = float(m["ha_planted"]) * float(p["seed_nursery_ha"])
        land_prep_cost = float(m["ha_planted"]) * float(p["land_prep_mulch_drip_ha"])
        establishment_cost = seed_nursery_cost + land_prep_cost

        crop_prot_cost = float(m["spread_ha"]) * float(p["crop_protection_irrigation_ha"])
        maint_labor_cost = float(m["spread_ha"]) * float(p["field_maintenance_labor_ha"])
        harvest_labor_cost = gross_kg * float(p["harvest_picking_packing_kg"])
        fixed_overhead_cost = float(p.get("fixed_monthly_overhead_usd", 0.0)) if (i < 10) else 0.0

        total_outflow = (
            fert_and_manure_cost
            + establishment_cost
            + crop_prot_cost
            + maint_labor_cost
            + harvest_labor_cost
            + fixed_overhead_cost
        )

        soil_savings_usd = (
            float(m["lime_guide_kg"]) * float(p["lime_cost_kg"])
            + float(m["super_p_guide_kg"]) * float(p["super_p_cost_kg"])
        ) if is_soil_adj else 0.0

        raw_rows.append({
            "month": m_str,
            "blocks_planted": int(round(m["blocks_planted"])),
            "ha_planted": round(float(m["ha_planted"]), 4),
            "spread_ha": round(float(m["spread_ha"]), 4),
            "catA_harvest_kg_base": round(float(m["catA_harvest_kg_base"]), 2),
            "catB_harvest_kg_base": round(float(m["catB_harvest_kg_base"]), 2),
            "catA_kg": round(catA_kg, 2),
            "catB_kg": round(catB_kg, 2),
            "idle_kg": round(idle_kg, 2),
            "gross_harvest_kg": round(gross_kg, 2),
            "grade_a_kg": round(grade_a_kg, 2),
            "grade_b_kg": round(grade_b_kg, 2),
            "cull_kg": round(cull_kg, 2),
            "salable_harvest_kg": round(salable_kg, 2),
            "urea_kg": round(float(m["urea_kg"]), 2),
            "npk_kg": round(float(m["npk_kg"]), 2),
            "dap_kg": round(float(m["dap_kg"]), 2),
            "kcl_kg": round(float(m["kcl_kg"]), 2),
            "lime_guide_kg": round(float(m["lime_guide_kg"]), 2),
            "super_p_guide_kg": round(float(m["super_p_guide_kg"]), 2),
            "manure_m3": round(float(m["manure_m3"]), 2),
            "dry_fert_active_kg": round(dry_fert_active_kg, 2),
            "soil_avoided_kg": round(avoided_kg, 2),
            "accrued_revenue_usd": round(accrued_rev, 2),
            "chem_fert_cost_usd": round(chem_fert_cost, 2),
            "manure_cost_usd": round(manure_cost, 2),
            "fert_and_manure_cost_usd": round(fert_and_manure_cost, 2),
            "seed_nursery_cost_usd": round(seed_nursery_cost, 2),
            "land_prep_cost_usd": round(land_prep_cost, 2),
            "establishment_cost_usd": round(establishment_cost, 2),
            "crop_prot_cost_usd": round(crop_prot_cost, 2),
            "maint_labor_cost_usd": round(maint_labor_cost, 2),
            "harvest_labor_cost_usd": round(harvest_labor_cost, 2),
            "fixed_overhead_cost_usd": round(fixed_overhead_cost, 2),
            "total_outflow_usd": round(total_outflow, 2),
            "soil_savings_usd": round(soil_savings_usd, 2),
        })

    # Apply buyer receivable collection schedule
    cash_inflow_arr = np.zeros(len(months))
    if payment_terms.startswith("15-Day"):
        for i in range(len(months)):
            cash_inflow_arr[i] += 0.50 * accrued_rev_arr[i]
            if i + 1 < len(months):
                cash_inflow_arr[i + 1] += 0.50 * accrued_rev_arr[i]
            else:
                cash_inflow_arr[i] += 0.50 * accrued_rev_arr[i]
    elif payment_terms.startswith("30-Day"):
        for i in range(len(months)):
            if i + 1 < len(months):
                cash_inflow_arr[i + 1] += accrued_rev_arr[i]
            else:
                cash_inflow_arr[i] += accrued_rev_arr[i]
    else:
        cash_inflow_arr = accrued_rev_arr.copy()

    # Reconcile actual ledger transactions by month
    ledger_by_month: Dict[str, Dict[str, float]] = {m: {"actual_inflow": 0.0, "actual_outflow": 0.0} for m in months}
    for tx in ledger_txs:
        tm = str(tx.get("date", ""))[:7]
        amt = float(tx.get("amount_usd", 0.0))
        if tm in ledger_by_month:
            if tx.get("type") == "INFLOW":
                ledger_by_month[tm]["actual_inflow"] += amt
            else:
                ledger_by_month[tm]["actual_outflow"] += amt

    opening_cash = float(p.get("opening_cash_usd", 0.0))
    cum_cash = opening_cash
    op_drawdown = 0.0
    ar_balance = 0.0
    payback_month = "Not Reached"
    has_dipped_negative = False

    for i, r in enumerate(raw_rows):
        inflow = float(cash_inflow_arr[i])
        ar_balance = max(0.0, ar_balance + r["accrued_revenue_usd"] - inflow)
        net_cf = inflow - r["total_outflow_usd"]
        cum_cash += net_cf
        op_drawdown += net_cf
        if op_drawdown < -1.0:
            has_dipped_negative = True
        if has_dipped_negative and op_drawdown >= 0.0 and payback_month == "Not Reached":
            payback_month = r["month"]

        act = ledger_by_month[r["month"]]
        r["cash_inflow_usd"] = round(inflow, 2)
        r["accounts_receivable_usd"] = round(ar_balance, 2)
        r["net_cashflow_usd"] = round(net_cf, 2)
        r["cumulative_cash_usd"] = round(cum_cash, 2)
        r["operating_cum_cash_usd"] = round(op_drawdown, 2)
        r["actual_inflow_usd"] = round(act["actual_inflow"], 2)
        r["actual_outflow_usd"] = round(act["actual_outflow"], 2)
        r["actual_net_usd"] = round(act["actual_inflow"] - act["actual_outflow"], 2)

    # Aggregate full-cycle KPIs
    s = lambda k: float(sum(r[k] for r in raw_rows))
    tot_gross_kg = s("gross_harvest_kg")
    tot_salable_kg = s("salable_harvest_kg")
    tot_ha = s("ha_planted")
    tot_accrued_rev = s("accrued_revenue_usd")
    tot_cash_inflow = s("cash_inflow_usd")
    tot_outflow = s("total_outflow_usd")
    tot_net_cf = tot_cash_inflow - tot_outflow
    min_op_row = min(raw_rows, key=lambda r: r["operating_cum_cash_usd"])
    min_treasury_row = min(raw_rows, key=lambda r: r["cumulative_cash_usd"])
    peak_harvest_row = max(raw_rows, key=lambda r: r["gross_harvest_kg"])

    blended_price = (tot_accrued_rev / tot_gross_kg) if tot_gross_kg > 0 else 0.0
    break_even_price = (tot_outflow / tot_gross_kg) if tot_gross_kg > 0 else 0.0
    var_cost_per_kg = float(p["harvest_picking_packing_kg"])
    fixed_and_area_costs = tot_outflow - (tot_gross_kg * var_cost_per_kg)
    net_contrib_per_kg = blended_price - var_cost_per_kg
    break_even_tonnes = (fixed_and_area_costs / net_contrib_per_kg / 1000.0) if net_contrib_per_kg > 0 else 0.0
    break_even_t_per_ha = (break_even_tonnes / tot_ha) if tot_ha > 0 else 0.0

    # 2D Sensitivity Matrix: Price [-20%, -10%, Base, +10%, +20%] x Yield [-20%, -10%, Base, +10%, +20%]
    deltas = [-0.20, -0.10, 0.0, 0.10, 0.20]
    sensitivity_matrix = []
    for y_d in deltas:
        row_cells = []
        sim_kg = tot_gross_kg * (1.0 + y_d)
        sim_outflow = fixed_and_area_costs + sim_kg * var_cost_per_kg
        for p_d in deltas:
            sim_rev = tot_accrued_rev * (1.0 + y_d) * (1.0 + p_d)
            sim_net = sim_rev - sim_outflow
            sim_margin = (sim_net / sim_rev * 100.0) if sim_rev > 0 else 0.0
            row_cells.append({
                "yield_delta_pct": int(round(y_d * 100)),
                "price_delta_pct": int(round(p_d * 100)),
                "revenue_usd": round(sim_rev, 0),
                "net_cash_usd": round(sim_net, 0),
                "margin_pct": round(sim_margin, 1),
            })
        sensitivity_matrix.append({
            "yield_label": f"{int(round(y_d * 100)):+d}% Yield ({sim_kg/1000:.0f} t)" if y_d != 0 else f"Base Yield ({sim_kg/1000:.0f} t)",
            "cells": row_cells,
        })

    totals = {
        "blocks_planted": int(s("blocks_planted")),
        "ha_planted": round(tot_ha, 2),
        "catA_tonnes": round(s("catA_kg") / 1000.0, 2),
        "catB_tonnes": round(s("catB_kg") / 1000.0, 2),
        "idle_tonnes": round(s("idle_kg") / 1000.0, 2),
        "gross_harvest_kg": round(tot_gross_kg, 1),
        "gross_harvest_tonnes": round(tot_gross_kg / 1000.0, 2),
        "salable_harvest_tonnes": round(tot_salable_kg / 1000.0, 2),
        "grade_a_tonnes": round(s("grade_a_kg") / 1000.0, 2),
        "grade_b_tonnes": round(s("grade_b_kg") / 1000.0, 2),
        "cull_tonnes": round(s("cull_kg") / 1000.0, 2),
        "yield_tonnes_per_ha": round((tot_gross_kg / 1000.0) / tot_ha, 2) if tot_ha > 0 else 0.0,
        "dry_fert_active_tonnes": round(s("dry_fert_active_kg") / 1000.0, 2),
        "soil_avoided_tonnes": round(s("soil_avoided_kg") / 1000.0, 2),
        "soil_avoided_pct": round(
            100.0 * s("soil_avoided_kg") / max(s("dry_fert_active_kg") + s("soil_avoided_kg"), 1.0), 1
        ),
        "manure_m3": round(s("manure_m3"), 1),
        "accrued_revenue_usd": round(tot_accrued_rev, 2),
        "cash_inflow_usd": round(tot_cash_inflow, 2),
        "chem_fert_cost_usd": round(s("chem_fert_cost_usd"), 2),
        "manure_cost_usd": round(s("manure_cost_usd"), 2),
        "fert_and_manure_cost_usd": round(s("fert_and_manure_cost_usd"), 2),
        "seed_nursery_cost_usd": round(s("seed_nursery_cost_usd"), 2),
        "land_prep_cost_usd": round(s("land_prep_cost_usd"), 2),
        "establishment_cost_usd": round(s("establishment_cost_usd"), 2),
        "crop_prot_cost_usd": round(s("crop_prot_cost_usd"), 2),
        "maint_labor_cost_usd": round(s("maint_labor_cost_usd"), 2),
        "harvest_labor_cost_usd": round(s("harvest_labor_cost_usd"), 2),
        "fixed_overhead_cost_usd": round(s("fixed_overhead_cost_usd"), 2),
        "total_outflow_usd": round(tot_outflow, 2),
        "net_cashflow_usd": round(tot_net_cf, 2),
        "opening_cash_usd": round(opening_cash, 2),
        "ending_cash_usd": round(raw_rows[-1]["cumulative_cash_usd"], 2),
        "min_treasury_cash_usd": round(min_treasury_row["cumulative_cash_usd"], 2),
        "peak_working_capital_deficit_usd": round(min(0.0, min_op_row["operating_cum_cash_usd"]), 2),
        "working_capital_trough_month": min_op_row["month"],
        "payback_month": payback_month,
        "peak_harvest_month": peak_harvest_row["month"],
        "peak_harvest_tonnes": round(peak_harvest_row["gross_harvest_kg"] / 1000.0, 2),
        "blended_selling_price_kg": round(blended_price, 3),
        "break_even_price_kg": round(break_even_price, 3),
        "break_even_yield_t_ha": round(break_even_t_per_ha, 2),
        "cost_per_ha_usd": round(tot_outflow / tot_ha, 2) if tot_ha > 0 else 0.0,
        "net_profit_per_ha_usd": round(tot_net_cf / tot_ha, 2) if tot_ha > 0 else 0.0,
        "net_margin_pct": round((tot_net_cf / tot_cash_inflow * 100.0), 1) if tot_cash_inflow > 0 else 0.0,
        "roi_on_cost_pct": round((tot_net_cf / tot_outflow * 100.0), 1) if tot_outflow > 0 else 0.0,
        "soil_savings_usd": round(s("soil_savings_usd"), 2),
        "actual_inflow_total_usd": round(s("actual_inflow_usd"), 2),
        "actual_outflow_total_usd": round(s("actual_outflow_usd"), 2),
        "actual_net_total_usd": round(s("actual_net_usd"), 2),
    }

    pd.DataFrame(raw_rows).to_csv(PROC_DIR / "monthly_cashflow.csv", index=False)

    return {
        "active_preset": fin_cfg.get("active_preset", "Custom"),
        "scenario_controls": ctrl,
        "active_parameters": p,
        "presets": fin_cfg.get("presets", {}),
        "monthly_rows": raw_rows,
        "totals": totals,
        "sensitivity_price_deltas": [-20, -10, 0, 10, 20],
        "sensitivity_matrix": sensitivity_matrix,
        "ledger_transactions": ledger_txs,
    }


if __name__ == "__main__":
    cf = run_cashflow_engine()
    t = cf["totals"]
    print(
        f"Cashflow Engine [{cf['active_preset']}]: Harvest={t['gross_harvest_tonnes']} t, "
        f"Revenue=${t['cash_inflow_usd']:,.0f}, Outflow=${t['total_outflow_usd']:,.0f}, "
        f"Net=${t['net_cashflow_usd']:,.0f}, Break-Even=${t['break_even_price_kg']:.2f}/kg, "
        f"WC Trough=${t['peak_working_capital_deficit_usd']:,.0f} ({t['working_capital_trough_month']}), "
        f"Payback={t['payback_month']}"
    )
