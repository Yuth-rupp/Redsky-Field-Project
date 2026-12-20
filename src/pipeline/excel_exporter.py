"""
Live 9-Sheet Excel Financial & Agronomic Workbook Exporter.
Synchronizes exports/RedSky86_Master_Cashflow_Workbook.xlsx directly with
cleaned data, ML block forecasts, zone summaries, forecast reconciliation,
soil lab evidence, data quality audit, and active cashflow parameters.
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Dict

import openpyxl
import pandas as pd
from openpyxl.chart import BarChart, LineChart, Reference
from openpyxl.formatting.rule import CellIsRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

BASE_DIR = Path(__file__).resolve().parent.parent.parent
CONFIG_DIR = BASE_DIR / "config"
CLEAN_DIR = BASE_DIR / "data" / "cleaned"
PROC_DIR = BASE_DIR / "data" / "processed"
ART_DIR = BASE_DIR / "models" / "artifacts"
EXPORT_XLSX = BASE_DIR / "exports" / "RedSky86_Master_Cashflow_Workbook.xlsx"


def build_excel_workbook() -> Path:
    EXPORT_XLSX.parent.mkdir(parents=True, exist_ok=True)

    fin_cfg = json.loads((CONFIG_DIR / "financial_defaults.json").read_text(encoding="utf-8"))
    dq = json.loads((CLEAN_DIR / "data_quality_report.json").read_text(encoding="utf-8"))
    meta = json.loads((ART_DIR / "model_metadata.json").read_text(encoding="utf-8"))

    full = pd.read_csv(PROC_DIR / "block_predictions.csv")
    unplanted = pd.read_csv(PROC_DIR / "unplanted_blocks.csv")
    monthly = pd.read_csv(PROC_DIR / "monthly_cashflow.csv")
    cv_df = pd.read_csv(PROC_DIR / "cv_metrics.csv")
    fi_df = pd.read_csv(PROC_DIR / "feature_importance.csv")

    ctrl = fin_cfg["scenario_controls"]
    p = fin_cfg["active_parameters"]
    is_flat = ctrl.get("pricing_mode", "").startswith("Flat")
    eff_grade_a_pct = 1.0 if is_flat else float(p["grade_a_share_pct"]) / 100.0
    eff_grade_b_pct = 0.0 if is_flat else float(p["grade_b_share_pct"]) / 100.0

    wb = openpyxl.Workbook()
    DARK_HDR = PatternFill("solid", fgColor="103828")
    SUB_HDR = PatternFill("solid", fgColor="1F5C45")
    SEC_FILL = PatternFill("solid", fgColor="DCEAE3")
    ZEBRA_FILL = PatternFill("solid", fgColor="F6FAF8")
    TOTAL_FILL = PatternFill("solid", fgColor="E3EFE9")
    INPUT_FILL = PatternFill("solid", fgColor="E0F2FE")
    WARN_FILL = PatternFill("solid", fgColor="FEE2E2")
    AMBER_FILL = PatternFill("solid", fgColor="FEF3C7")
    GREEN_FILL = PatternFill("solid", fgColor="DCFCE7")
    WHITE_FILL = PatternFill("solid", fgColor="FFFFFF")

    FF = "Calibri"
    F_TITLE = Font(name=FF, size=14, bold=True, color="103828")
    F_SUB = Font(name=FF, size=10, italic=True, color="4B5563")
    F_HDR = Font(name=FF, size=10, bold=True, color="FFFFFF")
    F_SEC = Font(name=FF, size=10, bold=True, color="103828")
    F_BOLD = Font(name=FF, size=10, bold=True, color="111827")
    F_REG = Font(name=FF, size=10, bold=False, color="1F2937")
    F_INPUT = Font(name=FF, size=10, bold=True, color="075985")
    F_NOTE = Font(name=FF, size=9, italic=True, color="6B7280")

    THIN = Side(style="thin", color="CBD5E1")
    MED_T = Side(style="medium", color="103828")
    DBL_B = Side(style="double", color="103828")
    B_CELL = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
    B_TOT = Border(top=MED_T, bottom=DBL_B, left=THIN, right=THIN)
    B_INP = Border(
        left=Side(style="thin", color="38BDF8"),
        right=Side(style="thin", color="38BDF8"),
        top=Side(style="thin", color="38BDF8"),
        bottom=Side(style="thin", color="38BDF8"),
    )

    AL_L = Alignment(horizontal="left", vertical="center")
    AL_R = Alignment(horizontal="right", vertical="center")
    AL_C = Alignment(horizontal="center", vertical="center")

    def style_range(ws, c1, r1, c2, r2, font=None, fill=None, border=None, alignment=None, num_fmt=None):
        for r in range(r1, r2 + 1):
            for c in range(c1, c2 + 1):
                cell = ws.cell(r, c)
                if font:
                    cell.font = font
                if fill:
                    cell.fill = fill
                if border:
                    cell.border = border
                if alignment:
                    cell.alignment = alignment
                if num_fmt:
                    cell.number_format = num_fmt

    def autofit_cols(ws, min_w=11, max_w=42):
        for col_cells in ws.columns:
            col_ltr = get_column_letter(col_cells[0].column)
            best = min_w
            for c in col_cells[:60]:
                val_s = str(c.value or "")
                if not val_s.startswith("="):
                    best = max(best, min(len(val_s) + 3, max_w))
            ws.column_dimensions[col_ltr].width = best

    ws_dash = wb.active
    ws_dash.title = "01_Executive_Dashboard"
    ws_cf = wb.create_sheet("02_Real_System_Cashflow")
    ws_inp = wb.create_sheet("03_Assumptions_Inputs")
    ws_blk = wb.create_sheet("04_Block_Yield_Forecast")
    ws_val = wb.create_sheet("05_ML_Model_Validation")
    ws_dq = wb.create_sheet("06_Data_Cleaning_Audit")
    ws_zone = wb.create_sheet("07_Zone_Summary")
    ws_rec = wb.create_sheet("08_Forecast_Reconciliation")
    ws_soil = wb.create_sheet("09_Soil_Lab_DSSA")

    # ---------------- SHEET 03: ASSUMPTIONS & INPUTS ----------------
    ws = ws_inp
    ws["A1"] = f"RED SKY 86 F1 — REAL-SYSTEM FINANCIAL & AGRONOMIC INPUTS (Preset: {fin_cfg.get('active_preset', 'Custom')})"
    ws["A1"].font = F_TITLE
    ws["A2"] = "Auto-synced with Web Application & config/financial_defaults.json. Blue cells remain live-editable inside Excel."
    ws["A2"].font = F_SUB

    ws["A4"] = "A. SCENARIO & AGRONOMIC CONTROLS"
    style_range(ws, 1, 4, 5, 4, font=F_SEC, fill=SEC_FILL, alignment=AL_L)
    for ci, h in enumerate(["Parameter", "Active Value", "Options / Unit", "Source", "System Effect"], 1):
        ws.cell(5, ci, h)
    style_range(ws, 1, 5, 5, 5, font=F_HDR, fill=DARK_HDR, alignment=AL_C, border=B_CELL)

    ctrl_rows = [
        ("Row Layout / Density Mode", ctrl["density_mode"], "Double Row | Single Row", "Planting Guide p.2", "48,000 vs 36,000 plants/ha"),
        ("Yield Calibration Scenario", ctrl["yield_scenario"], "Base | Conservative | Optimistic", "ML v5 + Guide", "Scales harvest volume"),
        ("Fertilizer Regime", ctrl["fertilizer_regime"], "Soil-Adjusted | Guide Standard", "DSSA Soil Lab", "Eliminates 130.1 t Lime + Super-P"),
    ]
    for i, rv in enumerate(ctrl_rows, 6):
        for ci, val in enumerate(rv, 1):
            c = ws.cell(i, ci, val)
            c.border = B_INP if ci == 2 else B_CELL
            c.font = F_INPUT if ci == 2 else F_REG
            c.fill = INPUT_FILL if ci == 2 else WHITE_FILL
            c.alignment = AL_C if ci == 2 else AL_L
    for addr, opts in [
        ("B6", '"Double Row,Single Row"'),
        ("B7", '"Base,Conservative,Optimistic"'),
        ("B8", '"Soil-Adjusted,Guide Standard"'),
    ]:
        dv = DataValidation(type="list", formula1=opts, allow_blank=False)
        ws.add_data_validation(dv)
        dv.add(addr)

    ws["A10"] = "B. FARM SCALE & CALIBRATION CONSTANTS"
    style_range(ws, 1, 10, 5, 10, font=F_SEC, fill=SEC_FILL, alignment=AL_L)
    for ci, h in enumerate(["Parameter", "Value", "Unit", "Basis", "Notes"], 1):
        ws.cell(11, ci, h)
    style_range(ws, 1, 11, 5, 11, font=F_HDR, fill=DARK_HDR, alignment=AL_C, border=B_CELL)

    agro_rows = [
        ("Total Commercial Farm Area", 100.0, "ha", "Field Guide p.1", "100-ha Commercial Chili Farm", "0.00", True),
        ("Total Farm Blocks", int(meta["TOTAL_BLOCKS_ALL"]), "blocks", "Cleaned Dataset", f"{meta['N_PLANTED']} planted + {meta['N_UNPLANTED']} idle", "#,##0", True),
        ("Area per Block (Auto)", "=B12/B13", "ha/block", "Computed", "0.8850 ha per block", "0.0000", False),
        ("Double-Row Density", 48000, "plants/ha", "Planting Guide p.2", "4,100–5,500 / 1,000 m2", "#,##0", True),
        ("Single-Row Density", 36000, "plants/ha", "Planting Guide p.2", "3,100–4,100 / 1,000 m2", "#,##0", True),
        ("Active Density (Auto)", '=IF(B6="Double Row",B15,B16)', "plants/ha", "Formula", "Drives block & cashflow sheets", "#,##0", False),
        ("Active Yield Multiplier (Auto)", '=IF(B7="Conservative",0.82258,IF(B7="Optimistic",1.18710,1.0))', "ratio", "Formula", "Scales harvest volume", "0.0000", False),
        ("Blended Realized Price (Auto)", "=B22*B24+B23*B25", "USD/kg", "Graded Market", "Effective USD per gross harvested kg", "$#,##0.000", False),
    ]
    for i, (pn, val, unit, src, note, nf, ed) in enumerate(agro_rows, 12):
        for ci, v in enumerate([pn, val, unit, src, note], 1):
            c = ws.cell(i, ci, v)
            c.border = B_INP if (ci == 2 and ed) else B_CELL
            c.fill = INPUT_FILL if (ci == 2 and ed) else (ZEBRA_FILL if i % 2 else WHITE_FILL)
            c.font = F_INPUT if (ci == 2 and ed) else (F_BOLD if ci == 2 else F_REG)
            c.alignment = AL_R if ci == 2 else AL_L
            if ci == 2:
                c.number_format = nf

    ws["A20"] = "C. REAL-SYSTEM COMMERCIAL PRICES, GRADING & OPERATING COSTS"
    style_range(ws, 1, 20, 5, 20, font=F_SEC, fill=SEC_FILL, alignment=AL_L)
    for ci, h in enumerate(["Financial Line Item", "Active Value", "Unit", "Timing", "Notes"], 1):
        ws.cell(21, ci, h)
    style_range(ws, 1, 21, 5, 21, font=F_HDR, fill=DARK_HDR, alignment=AL_C, border=B_CELL)

    fin_rows = [
        ("Grade A Fresh Chili Selling Price", float(p["selling_price_grade_a"]), "USD / kg", "75-150 DAT", "Primary wholesale / contract price", "$#,##0.00"),
        ("Grade B Secondary Selling Price", float(p["selling_price_grade_b"]), "USD / kg", "75-150 DAT", "Processing / local market tier", "$#,##0.00"),
        ("Grade A Packout Share", eff_grade_a_pct, "% of gross", "Packhouse", "100% if Flat Price mode", "0.0%"),
        ("Grade B Packout Share", eff_grade_b_pct, "% of gross", "Packhouse", "Remainder is post-harvest cull/shrink", "0.0%"),
        ("Urea Fertilizer Unit Cost", float(p["urea_cost_kg"]), "USD / kg", "10-90 DAT", "26.5 kg / 1,000 m2", "$#,##0.00"),
        ("NPK 16-16-8 Unit Cost", float(p["npk_cost_kg"]), "USD / kg", "0-90 DAT", "60.0 kg / 1,000 m2", "$#,##0.00"),
        ("DAP Fertilizer Unit Cost", float(p["dap_cost_kg"]), "USD / kg", "7-30 DAT", "10.0 kg / 1,000 m2", "$#,##0.00"),
        ("KCl (Potash) Unit Cost", float(p["kcl_cost_kg"]), "USD / kg", "0 & 40-90 DAT", "40.0 kg / 1,000 m2", "$#,##0.00"),
        ("Composted Manure Unit Cost", float(p["manure_cost_m3"]), "USD / m3", "0 DAT basal", "2.5 m3 / 1,000 m2", "$#,##0.00"),
        ("Agricultural Lime Unit Cost", float(p["lime_cost_kg"]), "USD / kg", "-7 DAT", "Avoided when Soil-Adjusted", "$#,##0.00"),
        ("Super Phosphate Unit Cost", float(p["super_p_cost_kg"]), "USD / kg", "0 DAT", "Avoided when Soil-Adjusted", "$#,##0.00"),
        ("Seed Pouches & 25-Day Nursery", float(p["seed_nursery_ha"]), "USD / ha", "Planting month", "Red Sky 86 F1 trays & media", "$#,##0.00"),
        ("Land Prep, Mulch & Drip Tape", float(p["land_prep_mulch_drip_ha"]), "USD / ha", "Planting month", "Tillage, raised beds, mulch", "$#,##0.00"),
        ("IPM Crop Protection, Ca(NO3)2 & Water", float(p["crop_protection_irrigation_ha"]), "USD / ha", "3-Mo active spread", "Fungicide, vector IPM, foliar Ca", "$#,##0.00"),
        ("Field Maintenance Labor & QA Scouting", float(p["field_maintenance_labor_ha"]), "USD / ha", "3-Mo active spread", "Weeding, staking, scouting", "$#,##0.00"),
        ("Harvest Picking, Grading & Packing", float(p["harvest_picking_packing_kg"]), "USD / kg", "75-150 DAT", "Per gross kg picked", "$#,##0.00"),
        ("Fixed Monthly Farm & Packhouse Overhead", float(p["fixed_monthly_overhead_usd"]), "USD / month", "Monthly", "Management, security, admin", "$#,##0"),
        ("Opening Treasury Working Capital", float(p["opening_cash_usd"]), "USD", "Start Jun 2026", "Initial operating cash reserve", "$#,##0"),
    ]
    # B22..B39
    for i, (lbl, val, unit, tim, note, nf) in enumerate(fin_rows, 22):
        for ci, v in enumerate([lbl, val, unit, tim, note], 1):
            c = ws.cell(i, ci, v)
            c.border = B_INP if ci == 2 else B_CELL
            c.fill = INPUT_FILL if ci == 2 else (ZEBRA_FILL if i % 2 else WHITE_FILL)
            c.font = F_INPUT if ci == 2 else F_REG
            c.alignment = AL_R if ci == 2 else AL_L
            if ci == 2:
                c.number_format = nf

    # ---------------- SHEET 02: REAL-SYSTEM MONTHLY CASHFLOW ----------------
    ws = ws_cf
    m_cols = list(monthly["month"])
    n_m = len(m_cols)
    tot_col = 3 + n_m
    tot_ltr = get_column_letter(tot_col)
    last_m_ltr = get_column_letter(2 + n_m)

    ws["A1"] = "REAL-SYSTEM COMMERCIAL PRODUCTION, TREASURY & CASHFLOW STATEMENT"
    ws["A1"].font = F_TITLE
    ws["A2"] = "Live Excel formula model synchronized with Red Sky 86 Enterprise Web Platform."
    ws["A2"].font = F_SUB

    for ci, h in enumerate(["Line Item", "Unit"] + m_cols + ["FULL CYCLE"], 1):
        ws.cell(4, ci, h)
    style_range(ws, 1, 4, tot_col, 4, font=F_HDR, fill=DARK_HDR, alignment=AL_C, border=B_CELL)

    def wcf(ri, lbl, unit, vals, nf="#,##0", bold=False, fill=None, is_tot=False, tot_f=None):
        ws.cell(ri, 1, lbl)
        ws.cell(ri, 2, unit)
        for mi, v in enumerate(vals):
            ws.cell(ri, 3 + mi, v)
        ws.cell(ri, tot_col, tot_f if tot_f else f"=SUM(C{ri}:{last_m_ltr}{ri})")
        style_range(
            ws,
            1,
            ri,
            tot_col,
            ri,
            font=F_BOLD if (bold or is_tot) else F_REG,
            fill=TOTAL_FILL if is_tot else (fill or WHITE_FILL),
            border=B_TOT if is_tot else B_CELL,
        )
        ws.cell(ri, 1).alignment = AL_L
        ws.cell(ri, 2).alignment = AL_C
        for c in range(3, tot_col + 1):
            ws.cell(ri, c).alignment = AL_R
            ws.cell(ri, c).number_format = nf

    SCALE = "('03_Assumptions_Inputs'!$B$17/48000)*'03_Assumptions_Inputs'!$B$18"
    ws["A5"] = "1. PLANTING SCHEDULE & GRADED HARVEST VOLUMES"
    style_range(ws, 1, 5, tot_col, 5, font=F_SEC, fill=SEC_FILL, alignment=AL_L)
    wcf(6, "Blocks Planted", "blocks", list(monthly["blocks_planted"]), "#,##0")
    wcf(7, "Area Planted", "ha", [round(float(x), 3) for x in monthly["ha_planted"]], "#,##0.00", fill=ZEBRA_FILL)
    wcf(8, "Category A Gross Harvest", "kg", [f"={round(float(v),2)}*{SCALE}" for v in monthly["catA_harvest_kg_base"]], "#,##0")
    wcf(9, "Category B Gross Harvest", "kg", [f"={round(float(v),2)}*{SCALE}" for v in monthly["catB_harvest_kg_base"]], "#,##0", fill=ZEBRA_FILL)
    wcf(10, "Total Gross Chili Harvest", "kg", [f"={get_column_letter(3+i)}8+{get_column_letter(3+i)}9" for i in range(n_m)], "#,##0", is_tot=True)
    wcf(11, "Total Gross Chili Harvest (Tonnes)", "tonnes", [f"={get_column_letter(3+i)}10/1000" for i in range(n_m)], "#,##0.0", bold=True, fill=GREEN_FILL)
    wcf(12, "Salable Packout (Grade A + Grade B)", "tonnes", [f"={get_column_letter(3+i)}11*('03_Assumptions_Inputs'!$B$24+'03_Assumptions_Inputs'!$B$25)" for i in range(n_m)], "#,##0.0")

    ws["A14"] = "2. PHYSICAL NUTRIENT & SOIL-ADJUSTED AMENDMENT SCHEDULE"
    style_range(ws, 1, 14, tot_col, 14, font=F_SEC, fill=SEC_FILL, alignment=AL_L)
    wcf(15, "Urea", "kg", [round(float(v), 1) for v in monthly["urea_kg"]])
    wcf(16, "NPK 16-16-8", "kg", [round(float(v), 1) for v in monthly["npk_kg"]], fill=ZEBRA_FILL)
    wcf(17, "DAP", "kg", [round(float(v), 1) for v in monthly["dap_kg"]])
    wcf(18, "KCl (Potash)", "kg", [round(float(v), 1) for v in monthly["kcl_kg"]], fill=ZEBRA_FILL)
    wcf(19, "Lime (0 kg if Soil-Adjusted)", "kg", [f'=IF(\'03_Assumptions_Inputs\'!$B$8="Soil-Adjusted",0,{round(float(v),1)})' for v in monthly["lime_guide_kg"]])
    wcf(20, "Super Phosphate (0 kg if Soil-Adjusted)", "kg", [f'=IF(\'03_Assumptions_Inputs\'!$B$8="Soil-Adjusted",0,{round(float(v),1)})' for v in monthly["super_p_guide_kg"]], fill=ZEBRA_FILL)
    wcf(21, "Total Applied Dry Fertilizers", "kg", [f"=SUM({get_column_letter(3+i)}15:{get_column_letter(3+i)}20)" for i in range(n_m)], is_tot=True)
    wcf(22, "Basal Organic Manure", "m3", [round(float(v), 1) for v in monthly["manure_m3"]], "#,##0.0")
    wcf(23, "Soil-Test Avoided Amendments (Lime + Super-P)", "kg", [f'=IF(\'03_Assumptions_Inputs\'!$B$8="Soil-Adjusted",{round(float(l+sp),1)},0)' for l, sp in zip(monthly["lime_guide_kg"], monthly["super_p_guide_kg"])], bold=True, fill=AMBER_FILL)

    ws["A25"] = "3. REAL-SYSTEM COMMERCIAL CASH FLOW & TREASURY STATEMENT (USD)"
    style_range(ws, 1, 25, tot_col, 25, font=F_SEC, fill=SEC_FILL, alignment=AL_L)
    wcf(26, "Gross Sales Revenue (Graded Cash Inflow)", "USD", [f"={get_column_letter(3+i)}10*'03_Assumptions_Inputs'!$B$19" for i in range(n_m)], "$#,##0", bold=True, fill=GREEN_FILL)
    wcf(
        27,
        "Chemical Fertilizers Outflow",
        "USD",
        [
            f"={get_column_letter(3+i)}15*'03_Assumptions_Inputs'!$B$26+{get_column_letter(3+i)}16*'03_Assumptions_Inputs'!$B$27+"
            f"{get_column_letter(3+i)}17*'03_Assumptions_Inputs'!$B$28+{get_column_letter(3+i)}18*'03_Assumptions_Inputs'!$B$29+"
            f"{get_column_letter(3+i)}19*'03_Assumptions_Inputs'!$B$31+{get_column_letter(3+i)}20*'03_Assumptions_Inputs'!$B$32"
            for i in range(n_m)
        ],
        "$#,##0",
    )
    wcf(28, "Basal Organic Manure Outflow", "USD", [f"={get_column_letter(3+i)}22*'03_Assumptions_Inputs'!$B$30" for i in range(n_m)], "$#,##0", fill=ZEBRA_FILL)
    wcf(29, "Seed Pouches & Nursery Production", "USD", [f"={get_column_letter(3+i)}7*'03_Assumptions_Inputs'!$B$33" for i in range(n_m)], "$#,##0")
    wcf(30, "Land Prep, Raised Beds, Mulch & Drip", "USD", [f"={get_column_letter(3+i)}7*'03_Assumptions_Inputs'!$B$34" for i in range(n_m)], "$#,##0", fill=ZEBRA_FILL)
    wcf(31, "IPM Crop Protection, Ca(NO3)2 & Irrigation", "USD", [f"={round(float(v),4)}*'03_Assumptions_Inputs'!$B$35" for v in monthly["spread_ha"]], "$#,##0")
    wcf(32, "Field Maintenance Labor & QA Scouting", "USD", [f"={round(float(v),4)}*'03_Assumptions_Inputs'!$B$36" for v in monthly["spread_ha"]], "$#,##0", fill=ZEBRA_FILL)
    wcf(33, "Harvest Picking, Sorting & Packing Labor", "USD", [f"={get_column_letter(3+i)}10*'03_Assumptions_Inputs'!$B$37" for i in range(n_m)], "$#,##0")
    wcf(34, "Fixed Farm Management & Packhouse Overhead", "USD", ["='03_Assumptions_Inputs'!$B$38" if i < 10 else 0 for i in range(n_m)], "$#,##0", fill=ZEBRA_FILL)
    wcf(35, "Total Operating & Establishment Outflows", "USD", [f"=SUM({get_column_letter(3+i)}27:{get_column_letter(3+i)}34)" for i in range(n_m)], "$#,##0", is_tot=True)
    wcf(36, "Monthly Net Operating Cash Flow", "USD", [f"={get_column_letter(3+i)}26-{get_column_letter(3+i)}35" for i in range(n_m)], '$#,##0;($#,##0);"-"', bold=True)
    op_cum = ["=C36"] + [f"={get_column_letter(2+i)}37+{get_column_letter(3+i)}36" for i in range(1, n_m)]
    wcf(37, "Self-Funded Cumulative Operating Cash", "USD", op_cum, '$#,##0;($#,##0);"-"', tot_f=f"={last_m_ltr}37")
    tr_cum = ["='03_Assumptions_Inputs'!$B$39+C36"] + [f"={get_column_letter(2+i)}38+{get_column_letter(3+i)}36" for i in range(1, n_m)]
    wcf(38, "Ending Treasury Cash Balance (incl. Reserve)", "USD", tr_cum, '$#,##0;($#,##0);"-"', is_tot=True, tot_f=f"={last_m_ltr}38")
    wcf(
        39,
        "Soil-Test Direct Cost Savings Avoided",
        "USD",
        [
            f'=IF(\'03_Assumptions_Inputs\'!$B$8="Soil-Adjusted",{round(float(l),1)}*\'03_Assumptions_Inputs\'!$B$31+{round(float(sp),1)}*\'03_Assumptions_Inputs\'!$B$32,0)'
            for l, sp in zip(monthly["lime_guide_kg"], monthly["super_p_guide_kg"])
        ],
        "$#,##0",
        bold=True,
        fill=AMBER_FILL,
    )

    ws["A41"] = "4. UNIT ECONOMICS & TREASURY BENCHMARKS"
    style_range(ws, 1, 41, 4, 41, font=F_SEC, fill=SEC_FILL, alignment=AL_L)
    for ri, lbl, u, frm, nf in [
        (42, "Break-Even Gross Selling Price", "USD / kg", f"=IF({tot_ltr}10>0,{tot_ltr}35/{tot_ltr}10,0)", "$#,##0.00"),
        (43, "Full-Cycle Operating Net Margin", "%", f"=IF({tot_ltr}26>0,{tot_ltr}36/{tot_ltr}26,0)", "0.0%"),
        (44, "Return on Operating Cost (ROI)", "%", f"=IF({tot_ltr}35>0,{tot_ltr}36/{tot_ltr}35,0)", "0.0%"),
        (45, "Peak Working Capital Drawdown (Self-Funded)", "USD", f"=MIN(C37:{last_m_ltr}37)", '$#,##0;($#,##0);"-"'),
        (46, "All-In Production Cost per Planted Hectare", "USD / ha", f"=IF({tot_ltr}7>0,{tot_ltr}35/{tot_ltr}7,0)", "$#,##0"),
    ]:
        ws.cell(ri, 1, lbl).font = F_BOLD
        ws.cell(ri, 2, u).alignment = AL_C
        c = ws.cell(ri, 3, frm)
        c.font = F_BOLD
        c.number_format = nf
        c.alignment = AL_R
        style_range(ws, 1, ri, 3, ri, border=B_CELL, fill=ZEBRA_FILL if ri % 2 else WHITE_FILL)

    # ---------------- SHEET 04: BLOCK YIELD FORECAST ----------------
    ws = ws_blk
    ws["A1"] = "BLOCK-LEVEL YIELD PREDICTION, QA STATUS & REVENUE SCHEDULE (113 BLOCKS)"
    ws["A1"].font = F_TITLE
    hdrs = [
        "Zone", "Category", "Block ID", "Planting Date", "Forecast Tier", "QC Band",
        "7-DAT Survival", "Area (ha)", "Mkt Fruits/Plt", "SFV (cm3)", "Yield Realization",
        "Base kg/Plt", "Live Plants", "Active Harvest (kg)", "Active Revenue ($)",
        "Harvest Start", "Harvest End",
    ]
    for ci, h in enumerate(hdrs, 1):
        ws.cell(4, ci, h)
    style_range(ws, 1, 4, len(hdrs), 4, font=F_HDR, fill=DARK_HDR, alignment=AL_C, border=B_CELL)

    rc = 5
    for _, r in full.iterrows():
        vals = [
            int(r["zone"]),
            str(r["category"]).replace("_", " "),
            r["block_id"],
            str(r["planting_date"])[:10],
            r["forecast_tier"],
            r["survival_qc_band"],
            round(float(r["survival_used_pct"]) / 100.0, 4),
            "='03_Assumptions_Inputs'!$B$14",
            round(float(r["final_mkt_fruits"]), 2),
            round(float(r["final_sfv_cm3"]), 3),
            round(float(r["yri_vs_guide"]), 4),
            round(float(r["kg_plt_base"]), 4),
            f"=H{rc}*'03_Assumptions_Inputs'!$B$17*G{rc}",
            f"=M{rc}*L{rc}*'03_Assumptions_Inputs'!$B$18",
            f"=N{rc}*'03_Assumptions_Inputs'!$B$19",
            str(r["harvest_start_dt"])[:10],
            str(r["harvest_end_dt"])[:10],
        ]
        for ci, v in enumerate(vals, 1):
            ws.cell(rc, ci, v)
        style_range(ws, 1, rc, len(hdrs), rc, font=F_REG, fill=ZEBRA_FILL if rc % 2 else WHITE_FILL, border=B_CELL)
        for ci, nf in [(7, "0.0%"), (8, "0.000"), (9, "0.00"), (10, "0.000"), (11, "0.0%"), (12, "0.000"), (13, "#,##0"), (14, "#,##0"), (15, "$#,##0")]:
            ws.cell(rc, ci).number_format = nf
        rc += 1

    for _, r in unplanted.sort_values(["zone", "block_id"]).iterrows():
        vals = [
            int(r["zone"]),
            str(r["category"]).replace("_", " "),
            r["block_id"],
            "Unplanted",
            "Idle / Expansion Reserve",
            "UNVERIFIED",
            0.0,
            "='03_Assumptions_Inputs'!$B$14",
            0.0, 0.0, 0.0, 0.0, 0, 0, 0, "Idle", "Idle",
        ]
        for ci, v in enumerate(vals, 1):
            ws.cell(rc, ci, v)
        style_range(ws, 1, rc, len(hdrs), rc, font=F_NOTE, fill=PatternFill("solid", fgColor="F3F4F6"), border=B_CELL)
        rc += 1

    last_r = rc - 1
    ws.cell(rc, 1, "TOTAL")
    ws.cell(rc, 3, f"=COUNTA(C5:C{last_r})")
    ws.cell(rc, 8, f"=SUM(H5:H{last_r})")
    ws.cell(rc, 13, f"=SUM(M5:M{last_r})")
    ws.cell(rc, 14, f"=SUM(N5:N{last_r})")
    ws.cell(rc, 15, f"=SUM(O5:O{last_r})")
    style_range(ws, 1, rc, len(hdrs), rc, font=F_BOLD, fill=TOTAL_FILL, border=B_TOT)
    for ci, nf in [(8, "0.00"), (13, "#,##0"), (14, "#,##0"), (15, "$#,##0")]:
        ws.cell(rc, ci).number_format = nf
    ws.conditional_formatting.add(f"F5:F{last_r}", CellIsRule(operator="equal", formula=['"GREEN"'], fill=GREEN_FILL, font=Font(color="166534", bold=True)))
    ws.conditional_formatting.add(f"F5:F{last_r}", CellIsRule(operator="equal", formula=['"YELLOW"'], fill=AMBER_FILL, font=Font(color="92400E", bold=True)))
    ws.conditional_formatting.add(f"F5:F{last_r}", CellIsRule(operator="equal", formula=['"RED"'], fill=WARN_FILL, font=Font(color="991B1B", bold=True)))
    ws.auto_filter.ref = f"A4:Q{last_r}"

    # ---------------- SHEET 05: ML VALIDATION ----------------
    ws = ws_val
    ws["A1"] = "PHYSICS-DECOMPOSED ML MODEL V5 — 5-FOLD CROSS-VALIDATION & FEATURE DRIVERS"
    ws["A1"].font = F_TITLE
    for ci, h in enumerate(["Category", "Model Horizon", "Algorithm", "Blocks (n)", "5-Fold CV R2", "CV MAE", "CV RMSE", "Unit"], 1):
        ws.cell(4, ci, h)
    style_range(ws, 1, 4, 8, 4, font=F_HDR, fill=DARK_HDR, alignment=AL_C, border=B_CELL)
    for idx, r in cv_df.iterrows():
        rr = 5 + idx
        for ci, v in enumerate([str(r["Category"]).replace("_", " "), r["Model_Horizon"], r["Algorithm"], int(r["n_Blocks"]), round(float(r["CV_R2"]), 4), round(float(r["CV_MAE"]), 3), round(float(r["CV_RMSE"]), 3), r["Unit"]], 1):
            ws.cell(rr, ci, v)
        style_range(ws, 1, rr, 8, rr, font=F_REG, fill=ZEBRA_FILL if rr % 2 else WHITE_FILL, border=B_CELL)

    ws["A13"] = "TOP EARLY-SEASON FEATURE IMPORTANCES (H1 MARKETABLE FRUITS/PLANT)"
    style_range(ws, 1, 13, 4, 13, font=F_SEC, fill=SEC_FILL, alignment=AL_L)
    for ci, h in enumerate(["Category", "Feature", "Importance (%)"], 1):
        ws.cell(14, ci, h)
    style_range(ws, 1, 14, 3, 14, font=F_HDR, fill=DARK_HDR, alignment=AL_C, border=B_CELL)
    for idx, r in fi_df.head(20).reset_index(drop=True).iterrows():
        rr = 15 + idx
        ws.cell(rr, 1, str(r["Category"]).replace("_", " "))
        ws.cell(rr, 2, r["Feature"])
        ws.cell(rr, 3, float(r["Importance_Pct"]))
        style_range(ws, 1, rr, 3, rr, font=F_REG, fill=ZEBRA_FILL if rr % 2 else WHITE_FILL, border=B_CELL)

    # ---------------- SHEET 06: DATA CLEANING AUDIT ----------------
    ws = ws_dq
    ws["A1"] = f"AUTOMATED DATASET CLEANING AUDIT — {dq['source_workbook']} ({dq['total_anomalies_repaired']} REPAIRED CELLS)"
    ws["A1"].font = F_TITLE
    ws["A2"] = f"Last Cleaned: {dq['cleaned_at']} | Planted: {dq['planted_blocks']} | Idle: {dq['unplanted_blocks']} | Quarantined Orphan Rows: {dq['orphan_rows_quarantined']}"
    ws["A2"].font = F_SUB

    dq_hdrs = ["Issue Code", "Severity", "Category", "Affected Cells", "Affected Rows", "Example Coordinates", "Automated Cleaning Action"]
    for ci, h in enumerate(dq_hdrs, 1):
        ws.cell(4, ci, h)
    style_range(ws, 1, 4, len(dq_hdrs), 4, font=F_HDR, fill=DARK_HDR, alignment=AL_C, border=B_CELL)
    for idx, r in enumerate(dq["issue_summary"]):
        rr = 5 + idx
        for ci, v in enumerate([r["issue_code"], r["severity"], r["category"], r["affected_cells"], r["affected_rows"], r["example_cells"], r["handling_action"]], 1):
            ws.cell(rr, ci, v)
        style_range(ws, 1, rr, len(dq_hdrs), rr, font=F_REG, fill=ZEBRA_FILL if rr % 2 else WHITE_FILL, border=B_CELL)

    # ---------------- SHEET 07: ZONE SUMMARY ----------------
    ws = ws_zone
    ws["A1"] = "ZONE-LEVEL YIELD SUMMARY & UNPLANTED POTENTIAL (Z01–Z10)"
    ws["A1"].font = F_TITLE
    ws["A2"] = "Source: data/processed/zone_summary.csv (fallback aggregation from block_predictions.csv)."
    ws["A2"].font = F_SUB
    z_hdrs = [
        "Zone", "Category", "Planted Blocks", "Idle Blocks", "Planted Ha",
        "Survival %", "Mkt Fruits/Plt", "Local Base (t)", "Local Cons (t)", "Local Opt (t)", "Mean (t/ha)"
    ]
    for ci, h in enumerate(z_hdrs, 1):
        ws.cell(4, ci, h)
    style_range(ws, 1, 4, len(z_hdrs), 4, font=F_HDR, fill=DARK_HDR, alignment=AL_C, border=B_CELL)
    zone_csv = PROC_DIR / "zone_summary.csv"
    if zone_csv.exists():
        z_df = pd.read_csv(zone_csv).sort_values("zone")
        for idx, r in enumerate(z_df.to_dict("records")):
            rr = 5 + idx
            area_ha = float(r.get("ha", 0.0))
            base_t = float(r.get("tot_tonnes_base", 0.0))
            row_vals = [
                f"Z{int(r['zone']):02d}",
                str(r["category"]).replace("_", " "),
                int(r.get("blocks", 0)),
                int(r.get("idle_blocks", 0)),
                round(area_ha, 2),
                round(float(r.get("surv_pct", 0.0)) / 100.0, 4),
                round(float(r.get("mkt_fruits", 0.0)), 2),
                round(base_t, 1),
                round(float(r.get("tot_tonnes_cons", 0.0)), 1),
                round(float(r.get("tot_tonnes_opt", 0.0)), 1),
                round(base_t / area_ha, 2) if area_ha > 0 else 0.0,
            ]
            for ci, v in enumerate(row_vals, 1):
                ws.cell(rr, ci, v)
            style_range(ws, 1, rr, len(z_hdrs), rr, font=F_REG, fill=ZEBRA_FILL if rr % 2 else WHITE_FILL, border=B_CELL)
            for ci, nf in [(5, "0.00"), (6, "0.0%"), (7, "0.00"), (8, "#,##0.0"), (9, "#,##0.0"), (10, "#,##0.0"), (11, "0.00")]:
                ws.cell(rr, ci).number_format = nf
    else:
        grouped = full.groupby(["zone", "category"], as_index=False).agg(
            blocks=("block_id", "count"),
            surv_pct=("survival_used_pct", "mean"),
            mkt_fruits=("final_mkt_fruits", "mean"),
            kg_base=("block_harvest_kg_base", "sum"),
        ).sort_values("zone")
        ha_per_blk = 100.0 / float(meta["TOTAL_BLOCKS_ALL"])
        for idx, r in enumerate(grouped.to_dict("records")):
            rr = 5 + idx
            area_ha = int(r["blocks"]) * ha_per_blk
            base_t = float(r["kg_base"]) / 1000.0
            row_vals = [
                f"Z{int(r['zone']):02d}",
                str(r["category"]).replace("_", " "),
                int(r["blocks"]),
                0,
                round(area_ha, 2),
                round(float(r["surv_pct"]) / 100.0, 4),
                round(float(r["mkt_fruits"]), 2),
                round(base_t, 1),
                round(base_t * 0.82258, 1),
                round(base_t * 1.18710, 1),
                round(base_t / area_ha, 2) if area_ha > 0 else 0.0,
            ]
            for ci, v in enumerate(row_vals, 1):
                ws.cell(rr, ci, v)
            style_range(ws, 1, rr, len(z_hdrs), rr, font=F_REG, fill=ZEBRA_FILL if rr % 2 else WHITE_FILL, border=B_CELL)

    # ---------------- SHEET 08: FORECAST RECONCILIATION ----------------
    ws = ws_rec
    ws["A1"] = "FORECAST RECONCILIATION — LOCAL VOLUME VS. EXTERNAL TRANSFER PRIOR"
    ws["A1"].font = F_TITLE
    agro_cfg = json.loads((CONFIG_DIR / "agronomic_standards.json").read_text(encoding="utf-8"))
    truth_path = BASE_DIR / "public" / "artifacts" / "truth.json"
    if truth_path.exists():
        truth_data = json.loads(truth_path.read_text(encoding="utf-8"))
        rec = truth_data["reconciliation"]
        sband = rec["sanity_band"]
        cf_imp = rec["cashflow_impact"]["reconciled_envelope"]
        data_hash = truth_data.get("data_hash", "unknown")
        ws["A2"] = f"Synchronized with public/artifacts/truth.json (data_hash: {data_hash})"
        ws["A2"].font = F_SUB
        rec_rows = [
            ("Method A — Local Decomposed Volume", rec["local_method"]["tonnes_base"], rec["local_method"]["mean_t_ha"], f"{rec['local_method']['tonnes_low']}–{rec['local_method']['tonnes_high']} t", rec["local_method"]["provenance"]["label"]),
            ("Method B — WorldVeg Transfer Prior", rec["transfer_method"]["tonnes_p50"], rec["transfer_method"]["mean_t_ha"], f"{rec['transfer_method']['tonnes_p10']}–{rec['transfer_method']['tonnes_p90']} t", rec["transfer_method"]["provenance"]["label"]),
            ("Method Gap Ratio (Local / Transfer)", rec["ratio_local_to_transfer"], "", "Multiplicative ratio", "Disagreement captured in union envelope"),
            ("Provisional Sanity Band", f"{sband['low_t_ha']}–{sband['high_t_ha']} t/ha", sband.get("typical_t_ha", ""), sband.get("label", ""), sband.get("citation_status", "needs source")),
            ("Reconciled P50 (50/50 Geometric Mean)", rec["reconciled"]["p50_tonnes"], rec["reconciled"]["p50_mean_t_ha"], f"{rec['reconciled']['p10_tonnes']}–{rec['reconciled']['p90_tonnes']} t", rec["reconciled"]["method_rule"]),
            ("Reconciled Cashflow P10 Net (USD)", cf_imp["P10"]["net_cashflow_usd"], cf_imp["P10"]["roi_pct"], f"Break-even ${cf_imp['P10']['break_even_price_kg']}/kg", "Scaled from P10 harvest"),
            ("Reconciled Cashflow P50 Net (USD)", cf_imp["P50"]["net_cashflow_usd"], cf_imp["P50"]["roi_pct"], f"Break-even ${cf_imp['P50']['break_even_price_kg']}/kg", "Scaled from P50 harvest"),
            ("Reconciled Cashflow P90 Net (USD)", cf_imp["P90"]["net_cashflow_usd"], cf_imp["P90"]["roi_pct"], f"Break-even ${cf_imp['P90']['break_even_price_kg']}/kg", "Scaled from P90 harvest"),
        ]
    else:
        sband = agro_cfg.get("sanity_band", {"low_t_ha": 8, "typical_t_ha": 13, "high_t_ha": 18, "citation_status": "needs source"})
        local_t = round(float(full["block_harvest_kg_base"].sum()) / 1000.0, 1)
        planted_ha = float(meta["N_PLANTED"]) * (100.0 / float(meta["TOTAL_BLOCKS_ALL"]))
        ws["A2"] = "Fallback calculation (public/artifacts/truth.json not found)."
        ws["A2"].font = F_SUB
        rec_rows = [
            ("Method A — Local Decomposed Volume", local_t, round(local_t / planted_ha, 2), f"{round(local_t * 0.82258, 1)}–{round(local_t * 1.18710, 1)} t", "Reproduced from repo data"),
            ("Provisional Sanity Band", f"{sband['low_t_ha']}–{sband['high_t_ha']} t/ha", sband.get("typical_t_ha", ""), "config/agronomic_standards.json", sband.get("citation_status", "needs source")),
        ]
    for ci, h in enumerate(["Metric", "Value (t / USD / Ratio)", "Mean t/ha / ROI %", "Range / Context", "Provenance / Status"], 1):
        ws.cell(4, ci, h)
    style_range(ws, 1, 4, 5, 4, font=F_HDR, fill=DARK_HDR, alignment=AL_C, border=B_CELL)
    for idx, rv in enumerate(rec_rows):
        rr = 5 + idx
        for ci, v in enumerate(rv, 1):
            ws.cell(rr, ci, v)
        style_range(ws, 1, rr, 5, rr, font=F_REG, fill=ZEBRA_FILL if rr % 2 else WHITE_FILL, border=B_CELL)

    # ---------------- SHEET 09: SOIL LAB DSSA ----------------
    ws = ws_soil
    ws["A1"] = "SOIL LAB DIAGNOSTICS — DSSA / RUPP CHEMISTRY EVIDENCE"
    ws["A1"].font = F_TITLE
    ws["A2"] = "Source: config/agronomic_standards.json (soil_evidence). Covers lab-verified Fields A1/A2."
    ws["A2"].font = F_SUB
    s_hdrs = ["Parameter", "Field A1", "Field A2", "Target", "Action", "Saving"]
    for ci, h in enumerate(s_hdrs, 1):
        ws.cell(4, ci, h)
    style_range(ws, 1, 4, len(s_hdrs), 4, font=F_HDR, fill=DARK_HDR, alignment=AL_C, border=B_CELL)
    for idx, r in enumerate(agro_cfg.get("soil_evidence", [])):
        rr = 5 + idx
        for ci, v in enumerate([r.get("param", ""), r.get("a1", ""), r.get("a2", ""), r.get("target", ""), r.get("action", ""), r.get("saving", "")], 1):
            ws.cell(rr, ci, v)
        style_range(ws, 1, rr, len(s_hdrs), rr, font=F_REG, fill=ZEBRA_FILL if rr % 2 else WHITE_FILL, border=B_CELL)

    # ---------------- SHEET 01: EXECUTIVE DASHBOARD ----------------
    ws = ws_dash
    ws["A1"] = "RED SKY 86 F1 — EXECUTIVE AGRONOMIC & REAL-SYSTEM CASHFLOW DASHBOARD"
    ws["A1"].font = F_TITLE
    ws["A2"] = f"Active Financial Preset: {fin_cfg.get('active_preset', 'Custom')} | Live Formulas Linked Across All 9 Sheets"
    ws["A2"].font = F_SUB

    kpis = [
        ("Planted Area (Active Blocks)", f"='02_Real_System_Cashflow'!{tot_ltr}7", '0.00" ha"'),
        ("Forecast Gross Harvest", f"='02_Real_System_Cashflow'!{tot_ltr}11", '#,##0.0" t"'),
        ("Applied Dry Fertilizer", f"='02_Real_System_Cashflow'!{tot_ltr}21/1000", '#,##0.0" t"'),
        ("Soil-Test Amendments Avoided", f"='02_Real_System_Cashflow'!{tot_ltr}23/1000", '#,##0.0" t"'),
        ("Gross Sales Cash Inflow", f"='02_Real_System_Cashflow'!{tot_ltr}26", "$#,##0"),
        ("Total Operating Cash Outflow", f"='02_Real_System_Cashflow'!{tot_ltr}35", "$#,##0"),
        ("Full-Cycle Net Cash Flow", f"='02_Real_System_Cashflow'!{tot_ltr}36", '$#,##0;($#,##0);"-"'),
        ("Break-Even Price ($/kg)", "='02_Real_System_Cashflow'!C42", "$#,##0.00"),
    ]
    for idx, (lbl, frm, nf) in enumerate(kpis):
        cs = (idx % 4) * 2 + 1
        rb = 5 if idx < 4 else 8
        ws.merge_cells(start_row=rb, start_column=cs, end_row=rb, end_column=cs + 1)
        ws.merge_cells(start_row=rb + 1, start_column=cs, end_row=rb + 1, end_column=cs + 1)
        ws.cell(rb, cs, lbl)
        ws.cell(rb + 1, cs, frm)
        style_range(ws, cs, rb, cs + 1, rb, font=F_HDR, fill=SUB_HDR, alignment=AL_C, border=B_CELL)
        style_range(ws, cs, rb + 1, cs + 1, rb + 1, font=Font(name=FF, size=14, bold=True, color="103828"), fill=ZEBRA_FILL, alignment=AL_C, border=B_CELL, num_fmt=nf)

    c1 = BarChart()
    c1.type = "col"
    c1.grouping = "stacked"
    c1.overlap = 100
    c1.title = "Monthly Gross Chili Harvest (kg) — Category A vs Category B"
    c1.add_data(Reference(ws_cf, min_col=1, min_row=8, max_col=2 + n_m, max_row=9), from_rows=True, titles_from_data=True)
    c1.set_categories(Reference(ws_cf, min_col=3, min_row=4, max_col=2 + n_m, max_row=4))
    c1.width = 15
    c1.height = 9.5
    ws_dash.add_chart(c1, "A12")

    c2 = LineChart()
    c2.title = "Ending Treasury Cash Balance ($ USD)"
    c2.add_data(Reference(ws_cf, min_col=1, min_row=38, max_col=2 + n_m, max_row=38), from_rows=True, titles_from_data=True)
    c2.set_categories(Reference(ws_cf, min_col=3, min_row=4, max_col=2 + n_m, max_row=4))
    c2.width = 15
    c2.height = 9.5
    ws_dash.add_chart(c2, "I12")

    for sheet in (ws_inp, ws_cf, ws_blk, ws_val, ws_dq, ws_zone, ws_rec, ws_soil):
        autofit_cols(sheet)
    for c_i in range(1, 10):
        ws_dash.column_dimensions[get_column_letter(c_i)].width = 18

    wb.save(EXPORT_XLSX)
    return EXPORT_XLSX


if __name__ == "__main__":
    out = build_excel_workbook()
    print(f"Synced live 9-sheet Excel workbook: {out}")
