"""The test on the real Cox's Bazar plant: scores come from saved days and the operator's log."""

import json

import pytest

from app.services import plant_test
from app.services.study_grid import DATA


def test_the_test_days_were_never_used_to_teach():
    t = plant_test.result()
    assert t["taughtFrom"] < t["taughtTo"] < t["from"] < t["to"]
    assert t["taughtDays"] > 150 and t["days"] > 150


def test_every_test_day_is_a_complete_day_of_the_log():
    saved = json.loads((DATA / "plant_test.json").read_text(encoding="utf-8"))
    real = plant_test._real_days()
    assert set(saved["days"]) <= set(real)
    assert all(0 <= v <= 100 for row in saved["days"].values() for v in row)


def test_score_of_known_answers():
    assert plant_test.score([10, 20, 30], [10, 20, 30]) == {"meanPct": 20, "missPoints": 0, "r2": 1}
    assert plant_test.score([10, 20, 30], [20, 20, 20])["r2"] == 0
    assert plant_test.score([10, 20, 30], [12, 22, 32])["missPoints"] == 2


def test_what_the_slide_says_is_true():
    t = plant_test.result()
    s = t["scores"]
    assert s["ai"]["r2"] == pytest.approx(0.88, abs=0.01)
    assert t["r2Range"][0] <= s["ai"]["r2"] <= t["r2Range"][1]
    assert all(s["ai"]["missPoints"] < v["missPoints"] for k, v in s.items() if k != "ai")
    assert abs(s["ai"]["meanPct"] - t["realPct"]) < 1.5
    assert sum(m["days"] for m in t["months"]) == t["days"]


def test_the_weak_result_is_not_hidden():
    """The correction for new sites is too high with the wind of the same year. The page says it."""
    same = plant_test.result()["sameYear"]
    assert same["physicsPct"] < same["realPct"] < same["usAiPct"]
    page = json.loads((DATA / "showcase_default.json").read_text(encoding="utf-8"))
    body = next(s["body"] for s in page["sections"] if s["id"] == "plant-test")
    assert "{{w.sameUsAiPct}} %" in body and "Too high" in body and "simpleAi" in body
