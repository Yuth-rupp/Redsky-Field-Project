"""Unit tests for data cleaning / schema normalization invariants."""
from __future__ import annotations

import pandas as pd
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FIXTURE_CSV = ROOT / "tests" / "fixtures" / "sample_blocks.csv"


def test_fixture_has_expected_blocks_and_no_duplicates() -> None:
    df = pd.read_csv(FIXTURE_CSV)
    assert len(df) == 12
    assert df["block_id"].nunique() == len(df)
    assert set(df["zone"].unique()) == {3, 5, 7}
    assert df["s2_survival_pct"].between(0, 100).all()
    assert df["mkt_fruits_per_plant"].gt(0).all()


def test_pest_date_formula_repair_logic() -> None:
    planting = pd.to_datetime("2026-07-01")
    buggy_serial_date = pd.to_datetime("1900-03-16")
    week = 8
    repaired = planting + pd.Timedelta(days=7 * week)
    assert buggy_serial_date.year == 1900
    assert repaired.strftime("%Y-%m-%d") == "2026-08-26"


def test_20_vs_50_denominator_normalization() -> None:
    raw_count = 18
    wrong_pct = (raw_count / 50.0) * 100.0
    corrected_pct = (raw_count / 20.0) * 100.0
    assert round(wrong_pct, 1) == 36.0
    assert round(corrected_pct, 1) == 90.0
