"""The forecast for the next six months: honest, repeatable and written before the months begin."""

import json
from datetime import UTC, datetime

import pytest

from app.core.errors import AppError
from app.services import month_service as m

NOW = datetime(2026, 12, 27, 8, 0, tzinfo=UTC)


def test_it_never_looks_at_later_months():
    log, now = m.months(), m.number(2026, 3)
    past = {n: v for n, v in log.items() if n <= now}
    for ahead in range(1, m.AHEAD + 1):
        assert m.forecast(log, now, now + ahead, 0) == m.forecast(past, now, now + ahead, 0)


def test_the_numbers_on_the_page_come_from_the_saved_log():
    t = m.test()
    assert t["cases"] == 72 and t["months"] == 12
    assert t["missPct"] == pytest.approx(6.4, abs=0.1)
    assert t["missPct"] < t["lastYearMissPct"] < t["lastMonthMissPct"]
    # The first band failed in 2026. The page must go on saying so.
    assert t["firstBandHeldPct"] < 50


def test_steady_growth_is_continued():
    log = {n: (100 * 1.05 ** (n / 12 - 2020), 80 * 1.05 ** (n / 12 - 2020))
           for n in range(m.number(2020, 1), m.number(2024, 12) + 1)}  # fmt: skip
    now = max(log)
    for ahead in (1, 6):
        right = 100 * 1.05 ** ((now + ahead) / 12 - 2020)
        assert m.forecast(log, now, now + ahead, 0) == pytest.approx(right, rel=0.01)


def test_the_file_is_written_once_and_a_change_is_seen(tmp_path, monkeypatch):
    log = {n: v for n, v in m.months().items() if n <= m.number(2026, 12)}
    monkeypatch.setattr(m, "months", lambda: log)  # the saved log grows each month
    monkeypatch.setattr(m, "FOLDER", tmp_path / "months")
    m.outlook.cache_clear()
    made = m.seal(NOW)
    assert [r["month"] for r in made["months"]][0] == "2027-01" and len(made["months"]) == 6
    assert all(r["lowMw"] < r["peakMw"] < r["highMw"] for r in made["months"])
    with pytest.raises(AppError):
        m.seal(NOW)
    row = m.outlook()["sealed"][0]
    assert row["unchanged"] and row["beforeTheMonths"]
    assert all(r["realPeakMw"] is None for r in row["months"])
    path = next((tmp_path / "months").glob("*.json"))
    content = json.loads(path.read_text(encoding="utf-8"))
    content["months"][0]["peakMw"] += 1
    path.write_text(json.dumps(content), encoding="utf-8")
    m.outlook.cache_clear()
    assert not m.outlook()["sealed"][0]["unchanged"]
    m.outlook.cache_clear()


def test_an_old_log_gives_an_error_and_no_guess():
    with pytest.raises(AppError, match="does not reach"):
        m.make(datetime(2039, 2, 3, tzinfo=UTC))


def test_every_public_outlook_was_made_before_and_is_unchanged(client):
    r = client.get("/api/v1/demand/months")
    assert r.status_code == 200
    body = r.json()
    assert len(body["past"]) == 12
    assert body["sealed"], "the first outlook is part of the project"
    assert all(s["unchanged"] and s["beforeTheMonths"] for s in body["sealed"])
