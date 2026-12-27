"""Losses between turbines with the Jensen (Park) wake model. Pure functions, no I/O.

Behind a turbine the wind is slower. Jensen's model draws that slow air as a cone:

    wake radius after x metres     r_w = r + k * x
    slower by                      d   = (1 - sqrt(1 - Ct)) * (r / r_w)^2      inside the cone

Several wakes on one turbine are added as the root of the sum of squares (Katic, 1986). A rotor
that is only partly inside a cone counts with the covered part of its area.

`k` is how fast the cone widens: 0.04 at sea, 0.075 on land (the usual published values). We know
the main wind direction of a place but not a full wind rose, so the result is given twice: wind
from all directions equally often (`loss`), and only from within 15 degrees of the main direction
(`loss_main_direction`). Not modelled: other wind farms, turbulence, blockage.
"""

import math
from collections.abc import Sequence
from dataclasses import dataclass

import numpy as np

from app.physics.aep import weibull_pdf
from app.physics.geo import frame
from app.physics.power import TurbineCurve, ct, power_kw

K_OFFSHORE = 0.04
K_ONSHORE = 0.075
DIRECTION_STEP_DEG = 10
MAIN_DIRECTION_HALF_WIDTH_DEG = 15
SPEEDS = np.arange(1.0, 30.0, 0.5)


@dataclass(frozen=True)
class WakeResult:
    loss: float  # share of the energy, 0..1, all directions equally often
    loss_main_direction: float
    worst_direction_deg: int
    worst_direction_loss: float
    k: float


def _covered(distance: np.ndarray, r: float, wake_r: np.ndarray) -> np.ndarray:
    """Part (0..1) of a rotor of radius `r` that lies in a wake circle `distance` away."""
    d = np.maximum(distance, 1e-9)
    c1 = np.clip((d**2 + r**2 - wake_r**2) / (2 * d * r), -1.0, 1.0)
    c2 = np.clip((d**2 + wake_r**2 - r**2) / (2 * d * wake_r), -1.0, 1.0)
    root = np.maximum(
        (-d + r + wake_r) * (d + r - wake_r) * (d - r + wake_r) * (d + r + wake_r), 0.0
    )
    lens = r**2 * np.arccos(c1) + wake_r**2 * np.arccos(c2) - 0.5 * np.sqrt(root)
    share = lens / (math.pi * r**2)
    return np.where(d <= wake_r - r, 1.0, np.where(d >= wake_r + r, 0.0, share))


def _geometry(x: np.ndarray, y: np.ndarray, r: float, k: float, wind_from_deg: float) -> np.ndarray:
    """For each turbine: root of the summed squares of coverage * (r / wake radius)^2."""
    a = math.radians(wind_from_deg)
    down = -(x * math.sin(a) + y * math.cos(a))  # metres along the wind
    side = x * math.cos(a) - y * math.sin(a)
    behind = down[:, None] - down[None, :]  # [i, j]: how far i stands behind j
    wake_r = r + k * np.maximum(behind, 0.0)
    part = _covered(np.abs(side[:, None] - side[None, :]), r, wake_r) * (r / wake_r) ** 2
    part[behind <= 1.0] = 0.0
    return np.sqrt((part**2).sum(axis=1))


def wake_loss(
    turbines: Sequence[tuple[float, float]],
    *,
    curve: TurbineCurve,
    rotor_d_m: float,
    weibull_a: float,
    weibull_k: float,
    main_direction_deg: float,
    k: float,
) -> WakeResult:
    """Share of the yearly energy that the turbines at (lat, lon) take from each other."""
    if len(turbines) < 2:
        return WakeResult(0.0, 0.0, 0, 0.0, k)
    f = frame(*turbines[0])
    local = np.array([f.to_local(lat, lon) for lat, lon in turbines])
    x, y = local[:, 0], -local[:, 1]  # east, north

    grid = np.arange(0.0, 30.01, 0.05)
    table = np.array([power_kw(curve, float(v)) for v in grid])
    weight = np.array([weibull_pdf(float(v), weibull_a, weibull_k) for v in SPEEDS])
    drop = np.array([1.0 - math.sqrt(1.0 - ct(curve, float(v))) for v in SPEEDS])
    free = float((np.interp(SPEEDS, grid, table) * weight).sum()) * len(turbines)
    if free <= 0.0:
        return WakeResult(0.0, 0.0, 0, 0.0, k)

    directions = np.arange(0, 360, DIRECTION_STEP_DEG)
    losses = []
    for direction in directions:
        slow = np.minimum(_geometry(x, y, rotor_d_m / 2, k, float(direction))[:, None] * drop, 1.0)
        made = np.interp(SPEEDS * (1.0 - slow), grid, table)
        losses.append(1.0 - float((made * weight).sum()) / free)
    loss = np.clip(np.array(losses), 0.0, 1.0)
    away = np.abs((directions - main_direction_deg + 180) % 360 - 180)
    worst = int(loss.argmax())
    return WakeResult(
        loss=float(loss.mean()),
        loss_main_direction=float(loss[away <= MAIN_DIRECTION_HALF_WIDTH_DEG].mean()),
        worst_direction_deg=int(directions[worst]),
        worst_direction_loss=float(loss[worst]),
        k=k,
    )
