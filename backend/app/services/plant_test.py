"""The test on the real Cox's Bazar plant, worked out from saved days (scripts/validate_plant.py).

An AI learned from the plant's own output until June 2026 and then said each day from July on,
from the weather that really came. This is not the correction that the app uses for a new site.
"""

import json
from datetime import date, timedelta
from functools import lru_cache
from typing import Any

from app.services import ml_service
from app.services.study_grid import DATA

WIND_COLUMN = "wind"


def _real_days() -> dict[str, float]:
    """Share of full power for each complete day of the operator's log, in percent."""
    log = json.loads((DATA / "grid_log.json").read_text(encoding="utf-8"))
    mw = json.loads((DATA / "cox_bazar_plant.json").read_text(encoding="utf-8"))["capacityMw"]
    col, start = log["columns"].index(WIND_COLUMN), date.fromisoformat(log["start"])
    return {
        (start + timedelta(n)).isoformat(): 100 * sum(h[col] for h in hours) / len(hours) / mw
        for n, (ok, hours) in enumerate(zip(log["complete"], log["hours"], strict=True))
        if ok
    }


def _mean(values: list[float]) -> float:
    return sum(values) / len(values)


def score(real: list[float], said: list[float]) -> dict[str, float]:
    middle = _mean(real)
    left = sum((a - b) ** 2 for a, b in zip(real, said, strict=True))
    return {
        "meanPct": round(_mean(said), 1),
        "missPoints": round(_mean([abs(a - b) for a, b in zip(real, said, strict=True)]), 1),
        "r2": round(1 - left / sum((a - middle) ** 2 for a in real), 2),
    }


@lru_cache(maxsize=1)
def result() -> dict[str, Any]:
    saved = json.loads((DATA / "plant_test.json").read_text(encoding="utf-8"))
    log, days = _real_days(), list(saved["days"])
    real = [log[d] for d in days]
    said = {m: [saved["days"][d][n] for d in days] for n, m in enumerate(saved["methods"])}
    taught = [v for d, v in log.items() if saved["taughtFrom"] <= d <= saved["taughtTo"]]
    before = [log[max(x for x in log if x < d)] for d in days]
    lines = {**said, "yesterday": before, "average": [_mean(taught)] * len(days)}
    months = []
    for m in sorted({d[:7] for d in days}):
        at = [n for n, d in enumerate(days) if d.startswith(m)]
        row = {k: round(_mean([v[n] for n in at]), 1) for k, v in said.items()}
        months.append({"month": m, "days": len(at), "real": _mean([real[n] for n in at])} | row)
    year = saved["year"]
    us = ml_service.predict_ml_correction(
        physics_cf=year["physicsPct"] / 100, mean_ws_ms=year["windMs"]
    )
    wide = saved["bandPoints"]
    inside = [abs(a - b) <= wide for a, b in zip(real, said["ai"], strict=True)]
    return {
        "from": days[0],
        "to": days[-1],
        "days": len(days),
        "taughtFrom": saved["taughtFrom"],
        "taughtTo": saved["taughtTo"],
        "taughtDays": saved["taughtDays"],
        "source": saved["source"],
        "realPct": round(_mean(real), 1),
        "r2Range": saved["r2Range"],
        "scores": {k: score(real, v) for k, v in lines.items()},
        # A range for each day. Its width comes from the taught months, not from the tested ones.
        "band": {
            "points": wide,
            "promisePct": saved["bandPromisePct"],
            "heldPct": round(100 * _mean(inside)),
        },
        "months": [m | {"real": round(m["real"], 1)} for m in months],
        # The correction of the app (learned from US farms) on the weather of the same year
        "sameYear": {
            "days": year["days"],
            "realPct": round(year["realPct"], 1),
            "physicsPct": round(year["physicsPct"], 1),
            "usAiPct": round(100 * us.corrected_cf, 1),
            # Physics with the wind corrected by nine measured sites; this plant was not used
            "localPct": [round(v, 1) for v in year["localPct"]],
        },
    }
