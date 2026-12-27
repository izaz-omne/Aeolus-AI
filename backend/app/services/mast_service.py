"""Our wind source against nine sites in Bangladesh where wind was really measured (2014 to 2017).

ERA5 is too low at most of them. So the careful number is careful for a reason, and the nine
measured differences give a local band: the same physics with the wind raised or lowered as it was
at these nine sites. No AI here, and nothing learned from the Cox's Bazar plant, so that plant can
test it. All nine sites stand on land or on the beach; at sea nobody has checked it.
"""

import json
import math
from functools import lru_cache
from typing import Any

from app.physics import aep
from app.services.study_grid import DATA

# Where the nine sites can speak for: Bangladesh and its sea
AREA = (17.5, 26.8, 88.0, 92.8)


@lru_cache(maxsize=1)
def saved() -> dict[str, Any]:
    return json.loads((DATA / "masts.json").read_text(encoding="utf-8"))


def covers(lat: float, lon: float) -> bool:
    south, north, west, east = AREA
    return south <= lat <= north and west <= lon <= east


@lru_cache(maxsize=1)
def factors() -> tuple[float, ...]:
    """Measured wind divided by ERA5, one for each site, lowest first."""
    return tuple(sorted(s["measuredMs"] / s["era5Ms"] for s in saved()["sites"]))


def middle() -> float:
    return sum(factors()) / len(factors())


def promise_pct() -> int:
    """How often a tenth site like these would lie between the lowest and the highest of nine."""
    n = len(factors())
    return round(100 * (n - 1) / (n + 1))


def local_band(*, curve: Any, weibull_a: float, weibull_k: float, air_density: float) -> dict:
    """Share of full power with the wind of the lowest, the average and the highest site."""

    def cf(factor: float) -> float:
        return aep.compute_physics_yield(
            n_turbines=1,
            curve=curve,
            weibull_a=weibull_a * factor,
            weibull_k=weibull_k,
            air_density=air_density,
        ).physics_cf

    low, high = factors()[0], factors()[-1]
    return {"low": cf(low), "middle": cf(middle()), "high": cf(high)}


def result() -> dict[str, Any]:
    sites = [s | {"diffMs": round(s["era5Ms"] - s["measuredMs"], 2)} for s in saved()["sites"]]
    off = [s["era5Ms"] - s["measuredMs"] for s in saved()["sites"]]
    raw = [1 / f for f in factors()]
    # Each site judged by the other eight, so none marks itself
    others = [(sum(factors()) - f) / (len(factors()) - 1) / f for f in factors()]
    n = len(off)
    return {
        **{k: saved()[k] for k in ("source", "url", "wind")},
        "sites": sites,
        "count": n,
        "tooLow": sum(d < 0 for d in off),
        "biasMs": round(sum(off) / n, 2),
        "missMs": round(sum(abs(d) for d in off) / n, 2),
        "missPct": round(100 * sum(abs(r - 1) for r in raw) / n, 1),
        "missAfterPct": round(100 * sum(abs(r - 1) for r in others) / n, 1),
        "rmseMs": round(math.sqrt(sum(d * d for d in off) / n), 2),
        "factorLow": round(factors()[0], 2),
        "factorMiddle": round(middle(), 2),
        "factorHigh": round(factors()[-1], 2),
        "promisePct": promise_pct(),
    }
