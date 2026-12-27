"""Teach an AI on half a year of the real Cox's Bazar plant and test it on the next one.

    python scripts/validate_plant.py <folder>

The folder holds two answers of the Open-Meteo archive API for 21.45 N, 91.98 E, in Bangladesh time
and in m/s, with wind_speed_100m and wind_direction_100m: `era5.json` (models=era5) and `ifs.json`
(models=ecmwf_ifs). The real output is the column "wind" of app/data/grid_log.json.
Needs scikit-learn (not part of the app). Writes app/data/plant_test.json: for each test day the
share of full power that each method gives. The app works out every score from these days.

The weather is the weather that really came, not a forecast. The test days are never used to teach.
"""

import json
import sys
from datetime import date, timedelta
from pathlib import Path

import numpy as np
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.linear_model import RidgeCV
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

DATA = Path(__file__).resolve().parents[1] / "app" / "data"
CUT_IN, RATED, CUT_OUT = 3.0, 11.5, 25.0  # class g36, as in the turbine table
FIRST_TEST_DAY = date(2026, 7, 1)
BLOCK, DRAWS = 14, 2000  # weather comes in spells, so whole fortnights are drawn
PROMISE = 0.8  # part of the days that the band should hold


def share(v: np.ndarray) -> np.ndarray:
    rising = (v**3 - CUT_IN**3) / (RATED**3 - CUT_IN**3)
    return np.where((v < CUT_IN) | (v >= CUT_OUT), 0.0, np.minimum(rising, 1.0))


def signs(era: np.ndarray, ifs: np.ndarray) -> np.ndarray:
    """What the AI sees: wind of two weather models, its direction, and the hour. No date."""
    parts = []
    for speed, turn in (era.T, ifs.T):
        a = np.radians(turn)
        parts += [speed, speed**2, share(speed), speed * np.sin(a), speed * np.cos(a)]
    hour = np.arange(len(era)) % 24 * np.pi / 12
    return np.column_stack([*parts, np.sin(hour), np.cos(hour)])


def r2(real: np.ndarray, said: np.ndarray) -> float:
    return 1 - ((real - said) ** 2).sum() / ((real - real.mean()) ** 2).sum()


def half_width(model: HistGradientBoostingRegressor, x: np.ndarray, y: np.ndarray) -> float:
    """How far the AI is off on days it was not taught, inside the taught months only: each
    fortnight is judged by an AI that saw all the others. The test days play no part."""
    fortnight = np.arange(len(y)) // (24 * BLOCK)
    off = np.zeros(len(y))
    for f in np.unique(fortnight):
        out = fortnight == f
        off[out] = y[out] - np.clip(model.fit(x[~out], y[~out]).predict(x[out]), 0, 1)
    days = np.sort(np.abs(off.reshape(-1, 24).mean(axis=1)))
    return float(days[min(int(np.ceil(PROMISE * (len(days) + 1))), len(days)) - 1])


def main(folder: Path) -> None:
    log = json.loads((DATA / "grid_log.json").read_text(encoding="utf-8"))
    mw = json.loads((DATA / "cox_bazar_plant.json").read_text(encoding="utf-8"))["capacityMw"]
    col, start = log["columns"].index("wind"), date.fromisoformat(log["start"])
    air = {}
    for name in ("era5", "ifs"):
        h = json.loads((folder / f"{name}.json").read_text(encoding="utf-8"))["hourly"]
        pairs = zip(h["wind_speed_100m"], h["wind_direction_100m"], strict=True)
        air[name] = dict(zip(h["time"], pairs, strict=True))
    days, real, era, ifs = [], [], [], []
    for n, (ok, hours) in enumerate(zip(log["complete"], log["hours"], strict=True)):
        day = start + timedelta(n)
        a, b = ([air[k].get(f"{day}T{h:02d}:00") for h in range(24)] for k in ("era5", "ifs"))
        if ok and all(x and None not in x for x in a + b):
            days.append(day)
            real += [h[col] / mw for h in hours]
            era += a
            ifs += b
    y, e, i = np.array(real), np.array(era, float), np.array(ifs, float)
    x, test = signs(e, i), np.repeat([d >= FIRST_TEST_DAY for d in days], 24)
    trees = HistGradientBoostingRegressor(
        max_depth=3, max_iter=120, learning_rate=0.05, min_samples_leaf=60, random_state=0
    )
    band = half_width(trees, x[~test], y[~test])
    lines = make_pipeline(StandardScaler(), RidgeCV(np.logspace(-1, 4, 11)))
    said = {
        n: np.clip(m.fit(x[~test], y[~test]).predict(x[test]), 0, 1).reshape(-1, 24).mean(axis=1)
        for n, m in (("ai", trees), ("simpleAi", lines))
    }
    said["physics"] = share(e[test, 0]).reshape(-1, 24).mean(axis=1)
    # The simplest way to learn from the plant: one number for all winds
    one = y[~test].mean() / share(e[~test, 0]).mean()
    said["scaled"] = np.minimum(one * share(e[test, 0]), 1).reshape(-1, 24).mean(axis=1)
    truth, rng, k = y[test].reshape(-1, 24).mean(axis=1), np.random.default_rng(0), test.sum() // 24
    scores = []
    for _ in range(DRAWS):
        at = rng.integers(0, k, k // BLOCK + 1)[:, None] + np.arange(BLOCK)
        at = at.ravel()[:k] % k
        scores.append(r2(truth[at], said["ai"][at]))
    kept = [d for d in days if d >= FIRST_TEST_DAY]
    # The nine measured sites (validate_masts.py) say how far this wind source is off here.
    masts = json.loads((DATA / "masts.json").read_text(encoding="utf-8"))["sites"]
    factor = sorted(s["measuredMs"] / s["era5Ms"] for s in masts)
    local = [
        100 * float(share(e[:, 0] * f).mean()) for f in (factor[0], np.mean(factor), factor[-1])
    ]
    out = {
        "source": "Open-Meteo archive (CC BY 4.0): ERA5 of Copernicus, and ECMWF IFS",
        "taughtFrom": days[0].isoformat(),
        "taughtTo": max(d for d in days if d < FIRST_TEST_DAY).isoformat(),
        "taughtDays": len(days) - len(kept),
        "r2Range": [round(float(v), 2) for v in np.percentile(scores, [5, 95])],
        "year": {
            "days": len(days),
            "windMs": round(float(e[:, 0].mean()), 3),
            "realPct": round(100 * float(y.mean()), 2),
            "physicsPct": round(100 * float(share(e[:, 0]).mean()), 2),
            "localPct": [round(v, 2) for v in local],
        },
        "bandPoints": round(100 * band, 1),
        "bandPromisePct": round(100 * PROMISE),
        "methods": list(said),
        "days": {
            d.isoformat(): [round(100 * float(v[n]), 2) for v in said.values()]
            for n, d in enumerate(kept)
        },
    }
    (DATA / "plant_test.json").write_text(json.dumps(out) + "\n", encoding="utf-8")
    print({k: v for k, v in out.items() if k != "days"}, len(kept), "test days")
    inside = np.abs(truth - said["ai"]) <= band
    print(f"band {100 * band:.1f} points, holds {100 * inside.mean():.0f} % of the test days")
    for n, v in said.items():
        print(n, "R2", round(r2(truth, v), 3), "miss", round(100 * abs(truth - v).mean(), 2))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
