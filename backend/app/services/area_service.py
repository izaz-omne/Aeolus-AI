"""Checks an area drawn as GeoJSON before anyone plans turbines in it. Nothing is saved.

An area that crosses itself, lies outside Bangladesh or is far too large gives numbers that look
right and are wrong. So the shape is tested first, and the answer says in words what is wrong.
"""

import math
from typing import Any

from shapely.geometry import Point, Polygon
from shapely.validation import explain_validity

from app.physics.geo import frame
from app.schemas.area import AreaCheckOut, AreaIn
from app.services import study_grid

MIN_KM2, MAX_KM2 = 0.1, 5000.0
MW_PER_KM2 = 5.0  # assumption: a usual density for wind farms at sea, 3 to 8 in practice


def check_area(body: AreaIn) -> AreaCheckOut:
    rings = body.geometry.coordinates
    problems: list[str] = []
    for ring in rings:
        if ring[0] != ring[-1]:
            problems.append("The line does not end where it starts.")
        if len({tuple(p) for p in ring}) < 3:
            problems.append("An area needs at least three different corners.")
    if problems:
        return AreaCheckOut(valid=False, problems=problems)

    lon0, lat0 = rings[0][0]
    f = frame(lat0, lon0)
    shape = Polygon(
        [f.to_local(lat, lon) for lon, lat in rings[0]],
        [[f.to_local(lat, lon) for lon, lat in ring] for ring in rings[1:]],
    )
    if not shape.is_valid:
        reason = explain_validity(shape)
        crossed = reason.startswith(("Self-intersection", "Ring Self-intersection"))
        text = "The line crosses or touches itself." if crossed else f"The shape is wrong: {reason}"
        return AreaCheckOut(valid=False, problems=[text])

    km2 = shape.area / 1e6
    if km2 < MIN_KM2:
        problems.append(f"The area is smaller than {MIN_KM2} km2.")
    if km2 > MAX_KM2:
        problems.append(f"The area is larger than {MAX_KM2:.0f} km2.")
    if not all(study_grid.in_bangladesh(lat, lon) for lon, lat in rings[0]):
        problems.append("A corner is outside Bangladesh and its sea.")
    if problems:
        return AreaCheckOut(valid=False, problems=problems, area_km2=round(km2, 2))

    squares = _squares(rings, shape, f)
    notes = [] if squares else ["No sea square of our map lies in this area."]
    return AreaCheckOut(
        valid=True,
        area_km2=round(km2, 2),
        sea_squares=len(squares),
        mean_wind_ms=_mean(squares, "mean_ws_ms"),
        depth_m=_mean(squares, "depth_m"),
        most_storms_since_1980=int(max((c["cyclones"] for c in squares), default=0))
        if squares
        else None,
        room_for_mw=round(km2 * MW_PER_KM2) if squares else None,
        notes=notes,
    )


def _squares(rings: list[list[tuple[float, float]]], shape: Polygon, f: Any) -> list[dict]:
    """Sea squares with their middle in the area, or the one under its middle if it is small."""
    grid = study_grid.load()
    lats, lons = [p[1] for p in rings[0]], [p[0] for p in rings[0]]
    half = grid.meta["step_deg"] / 2
    lat, lon = grid.cols["lat"], grid.cols["lon"]
    near = (
        (lat >= min(lats) - half)
        & (lat <= max(lats) + half)
        & (lon >= min(lons) - half)
        & (lon <= max(lons) + half)
    )
    found = [
        grid.row(int(i))
        for i in near.nonzero()[0]
        if shape.contains(Point(f.to_local(float(lat[i]), float(lon[i]))))
    ]
    if found:
        return found
    middle = study_grid.cell_at(sum(lats[:-1]) / len(lats[:-1]), sum(lons[:-1]) / len(lons[:-1]))
    return [middle] if middle else []


def _mean(squares: list[dict], name: str) -> float | None:
    if not squares:
        return None
    value = sum(c[name] for c in squares) / len(squares)
    return round(value, 2) if math.isfinite(value) else None
