"""The 100 million dollar case must add up, and its document must show the same numbers."""

import json
from pathlib import Path

import pytest

from scripts import scale_case

BUSINESS = json.loads(scale_case.FILE.read_text(encoding="utf-8"))["business"]


def test_the_parts_add_up_to_about_100_million():
    case = scale_case.compute(BUSINESS)
    parts = case["enterpriseUsd"] + case["teamsUsd"] + case["studiesUsd"]
    assert parts == case["revenueUsd"] == pytest.approx(scale_case.TARGET_USD, rel=0.01)
    assert case["accountsIfOnlyTeams"] * 199 * 12 >= scale_case.TARGET_USD


def test_slower_growth_takes_longer_and_never_passes_the_final_number():
    paths = scale_case.compute(BUSINESS)["paths"]
    years = [paths[k]["yearsToTarget"] for k in ("Careful", "Middle", "Hopeful")]
    assert years == sorted(years, reverse=True)
    assert all(p["accountsYear5"] <= 17500 for p in paths.values())


def test_the_document_shows_the_computed_numbers():
    page = Path(__file__).resolve().parents[1] / "docs" / "SCALE_CASE.md"
    text, case = page.read_text(encoding="utf-8"), scale_case.compute(BUSINESS)
    for number in (case["accounts"], case["usdPerAccountYear"], case["mostUsdToWinOne"]):
        assert f"{number:,}" in text
    for path in case["paths"].values():
        assert f"{path['accountsYear5']:,}" in text and str(path["yearsToTarget"]) in text
