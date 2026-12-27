"""Losses between turbines, P50/P90, storms, the explanation of the AI factor, and origin."""

import math

import numpy as np
import pytest

from app.physics import wake
from app.physics.aep import GenericCurve
from app.physics.geo import frame
from app.services import ml_service, site_risk_service, study_grid

CURVE = GenericCurve(3.5, 11, 25, 6200)
D = 171


def _pair(metres_north: float):
    f = frame(21.2, 91.5)
    return [f.to_geo(0, 0), f.to_geo(0, -metres_north)]


def _loss(turbines, k=0.04, main=0.0):
    return wake.wake_loss(
        turbines,
        curve=CURVE,
        rotor_d_m=D,
        weibull_a=8,
        weibull_k=2,
        main_direction_deg=main,
        k=k,
    )


def test_one_turbine_or_two_far_apart_lose_nothing():
    assert _loss(_pair(0)[:1]).loss == 0.0
    assert _loss(_pair(200_000)).loss < 1e-3


def test_two_turbines_lose_only_along_their_line():
    out = _loss(_pair(5 * D))
    assert out.worst_direction_deg in (0, 180)
    assert out.loss_main_direction > 3 * out.loss > 0
    assert _loss(_pair(5 * D), main=90).loss_main_direction == 0.0


def test_wake_fades_with_distance_and_with_a_wider_cone():
    losses = [_loss(_pair(n * D)).worst_direction_loss for n in (4, 7, 12)]
    assert losses == sorted(losses, reverse=True)
    assert _loss(_pair(7 * D), k=0.075).worst_direction_loss < losses[1]


def test_jensen_number_by_hand():
    """Directly behind, the wind is slower by (1 - sqrt(1 - Ct)) * (r / (r + k x))^2."""
    f = frame(21.2, 91.5)
    pts = np.array([f.to_local(*p) for p in _pair(1000)])
    share = wake._geometry(pts[:, 0], -pts[:, 1], 85.5, 0.04, 0.0)  # wind from the north
    assert share.min() == 0.0
    assert share.max() == pytest.approx((85.5 / (85.5 + 0.04 * 1000)) ** 2, rel=1e-3)


def test_half_covered_rotor_counts_half():
    big = np.array([1e6])
    assert wake._covered(np.array([1e6]), 50.0, big)[0] == pytest.approx(0.5, abs=0.01)
    assert wake._covered(np.array([0.0]), 50.0, np.array([60.0]))[0] == 1.0
    assert wake._covered(np.array([200.0]), 50.0, np.array([60.0]))[0] == 0.0


def test_percentiles_are_ordered_repeatable_and_fall_with_losses():
    a, b = site_risk_service.percentiles(100_000, 0.08), site_risk_service.percentiles(100_000, 0.2)
    assert a == site_risk_service.percentiles(100_000, 0.08)
    assert a.p50_mwh > a.p75_mwh > a.p90_mwh > 0
    assert a.p50_mwh == pytest.approx(92_000, rel=0.03)
    assert b.p50_mwh < a.p50_mwh
    # over ten years good and bad years even out, so P90 moves a little closer to P50
    assert a.p90_mwh / a.p50_mwh < a.ten_year_mean_p90_mwh / a.ten_year_mean_p50_mwh < 1
    assert len(a.outlook) == 10 and a.outlook[-1].p50_mwh < a.outlook[0].p50_mwh


def test_leave_one_farm_out_the_slow_way_gives_the_same_r2():
    farms = [r for r in site_risk_service.resource_service.load_reference_sites() if r.is_labelled]
    x = np.array([f.mean_ws_ms for f in farms])
    y = np.log([f.correction_factor for f in farms])
    actual = np.array([f.actual_cf for f in farms])
    guess = []
    for i, farm in enumerate(farms):
        keep = np.arange(len(farms)) != i
        slope, start = np.polyfit(x[keep], y[keep], 1)
        guess.append(farm.physics_cf * math.exp(start + slope * x[i]))
    r2 = 1 - ((actual - guess) ** 2).sum() / ((actual - actual.mean()) ** 2).sum()
    assert site_risk_service.correction_check()["r2"] == pytest.approx(r2, abs=1e-9)


def test_the_two_parts_of_the_ai_factor_multiply_to_the_factor():
    model = ml_service.load_ml_correction()
    out = site_risk_service.explain_correction(5.2)
    assert out.factor == pytest.approx(math.exp(model.intercept + model.coefficient * 5.2), 1e-3)
    assert out.usual_factor * out.wind_speed_effect == pytest.approx(out.factor, rel=1e-3)
    assert out.verified is (out.validation_r2 >= 0.85)


def _make_site(client, headers, lat, lon):
    body = {
        "name": "Risk test",
        "lat": lat,
        "lon": lon,
        "radius": 2500,
        "count": 12,
        "model": "g45",
        "layoutDir": 270,
    }
    r = client.post("/api/v1/sites", json=body, headers=headers)
    assert r.status_code == 201, r.text
    return r.json()["id"]


def test_risk_endpoint(client, auth_headers):
    cell = study_grid.cell_at(21.3, 91.5)
    sid = _make_site(client, auth_headers, 21.3, 91.5)
    r = client.get(f"/api/v1/sites/{sid}/risk", headers=auth_headers)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["climate"]["storms_since_1980"] == int(cell["cyclones"])
    assert body["climate"]["depth_m"] == round(cell["depth_m"], 1)
    assert 0 < body["wake"]["loss_pct"] < 40
    assert body["wake"]["decay_constant"] == 0.04
    assert body["energy"]["p90_mwh"] < body["energy"]["p50_mwh"]
    assert len(body["provenance"]["ai_model_sha256"]) == 64
    again = client.get(f"/api/v1/sites/{sid}/risk", headers=auth_headers).json()
    assert again["provenance"]["inputs_sha256"] == body["provenance"]["inputs_sha256"]
    assert again["energy"] == body["energy"]
    assert client.get(f"/api/v1/sites/{sid}/risk").status_code == 401


def test_far_from_the_sea_there_is_no_storm_number(client, auth_headers):
    sid = _make_site(client, auth_headers, 25.0, 89.0)
    body = client.get(f"/api/v1/sites/{sid}/risk", headers=auth_headers).json()
    assert body["climate"]["level"] == "unknown" and body["climate"]["storms_since_1980"] is None
    assert body["wake"]["decay_constant"] == 0.075


def _area(client, headers, *ring):
    return client.post(
        "/api/v1/site-design/area-check",
        json={"type": "Feature", "geometry": {"type": "Polygon", "coordinates": [list(ring)]}},
        headers=headers,
    )


def test_area_check(client, auth_headers):
    a, b, c, d = [91.4, 21.2], [91.6, 21.2], [91.6, 21.4], [91.4, 21.4]
    good = _area(client, auth_headers, a, b, c, d, a).json()
    assert good["valid"] and good["area_km2"] == pytest.approx(461, rel=0.02)
    assert good["sea_squares"] >= 1 and good["mean_wind_ms"] > 3

    crossed = _area(client, auth_headers, a, c, b, d, a).json()
    assert not crossed["valid"] and "crosses" in crossed["problems"][0]
    assert not _area(client, auth_headers, a, b, c, d).json()["valid"]  # not closed
    assert not _area(client, auth_headers, a, a, a, a).json()["valid"]
    far = _area(client, auth_headers, [80, 10], [80.1, 10], [80.1, 10.1], [80, 10]).json()
    assert "outside Bangladesh" in far["problems"][0]
    assert _area(client, auth_headers, [191, 21], b, c, [191, 21]).status_code == 422
    assert _area(client, {}, a, b, c, d, a).status_code == 401
