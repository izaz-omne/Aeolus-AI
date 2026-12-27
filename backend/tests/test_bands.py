"""The wind source against measured sites, and how often each range really held."""

import pytest

from app.db.session import get_sessionmaker
from app.services import demand_service, mast_service, plant_test, site_risk_service, wind_facts


def test_the_nine_sites_and_their_misses_by_hand():
    r, rows = mast_service.result(), mast_service.saved()["sites"]
    assert r["count"] == len(rows) == 9
    assert r["tooLow"] == sum(s["era5Ms"] < s["measuredMs"] for s in rows) == 8
    assert r["missMs"] == pytest.approx(
        sum(abs(s["era5Ms"] - s["measuredMs"]) for s in rows) / 9, abs=0.006
    )
    assert r["missAfterPct"] < r["missPct"]
    assert all(20 < s["lat"] < 27 and 88 < s["lon"] < 93 and s["pdfPage"] for s in rows)


def test_a_site_outside_bangladesh_gets_no_local_range():
    assert mast_service.covers(21.5, 91.6)
    assert not mast_service.covers(56.0, 7.5)


def test_the_local_range_holds_the_real_plant_that_it_never_saw():
    same = plant_test.result()["sameYear"]
    low, middle, high = same["localPct"]
    assert low < same["realPct"] < high
    # Closer than physics alone and than the AI from US farms, on the weather of the same days
    miss = abs(middle - same["realPct"])
    assert miss < abs(same["physicsPct"] - same["realPct"])
    assert miss < abs(same["usAiPct"] - same["realPct"])


def test_the_app_shows_the_local_range_in_order():
    with get_sessionmaker()() as db:
        ours = wind_facts.plant_check(db)["ours"]
    assert ours["localLowPct"] < ours["localPct"] < ours["localHighPct"]


def test_each_day_of_the_plant_has_a_range_and_the_page_says_how_often_it_held():
    band = plant_test.result()["band"]
    assert band["promisePct"] == 80 and 70 <= band["heldPct"] <= 85


def test_the_range_of_the_country_forecast_holds_what_it_promises():
    b = demand_service.band_check()
    assert b["days"] == 340
    assert abs(b["heldPct"] - b["promisePct"]) <= 3
    assert b["firstBandHeldPct"] == 70  # what the first, fixed range really did


def test_the_range_of_a_day_looks_only_at_days_before(monkeypatch):
    days = demand_service._outside()
    day = sorted(days)[200]
    wide = demand_service.band_width.__wrapped__(day)
    monkeypatch.setattr(
        demand_service, "_outside", lambda: {d: v for d, v in days.items() if d < day}
    )
    assert demand_service.band_width.__wrapped__(day) == wide


def test_the_range_from_us_farms_is_too_narrow_and_we_say_so():
    check = site_risk_service.correction_check()
    assert check["insideUsual"] == 17 and check["farms"] == 30
    assert check["for8of10Points"] == pytest.approx(10.5, abs=0.1)
