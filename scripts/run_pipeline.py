"""CLI Entrypoint: Runs full Red Sky 86 F1 Cleaning -> ML -> Cashflow -> Excel sync."""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from src.pipeline.orchestrator import run_pipeline

if __name__ == "__main__":
    st = run_pipeline(mode="full", trigger_source="cli:run_pipeline")
    t = st["cashflow"]["totals"]
    dq = st["data_quality"]
    print("=" * 72)
    print("RED SKY 86 F1 — ENTERPRISE PIPELINE COMPLETED")
    print("=" * 72)
    print(f"Cleaned Source    : {dq['source_workbook']} ({dq['total_anomalies_repaired']} anomalies repaired)")
    print(f"Farm Blocks       : {dq['valid_farm_blocks']} ({dq['planted_blocks']} planted, {dq['unplanted_blocks']} idle)")
    print(f"Forecast Harvest  : {t['gross_harvest_tonnes']:,.1f} tonnes ({t['yield_tonnes_per_ha']:.1f} t/ha)")
    print(f"Active Preset     : {st['cashflow']['active_preset']}")
    print(f"Gross Cash Inflow : ${t['cash_inflow_usd']:,.0f}")
    print(f"Operating Outflow : ${t['total_outflow_usd']:,.0f}")
    print(f"Net Cash Flow     : ${t['net_cashflow_usd']:,.0f} (Margin {t['net_margin_pct']:.1f}%, ROI {t['roi_on_cost_pct']:.1f}%)")
    print(f"Break-Even Price  : ${t['break_even_price_kg']:.3f} / kg")
    print(f"Tracked Files     : {len(st['files_manifest'])} synced (incl. live Excel workbook)")
    print("=" * 72)
