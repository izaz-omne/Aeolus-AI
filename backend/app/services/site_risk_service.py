"""What the wind, climate and technical agents know about a site beyond its yearly energy.

`wind_profile`   season, direction, and whether the AI has learned from such wind
`climate_risk`   storms, depth and coast of the sea square, as counted, with fixed limits
`energy_range`   energy after losses between turbines, with P50, P75 and P90
`provenance`     which data, model, code and inputs a report was made with

Everything here is plain arithmetic on files in `app/data`. No language model.
"""

import hashlib
import json
import math
import os
import uuid
from datetime import UTC, datetime
from functools import lru_cache
from typing import Any

import numpy as np
from sqlalchemy.orm import Session

from app.models.site import Site
from app.models.user import User
from app.physics import wake
from app.schemas.site_risk import (
    AiExplanationOut,
    ClimateRiskOut,
    EnergyRangeOut,
    EnergyYearOut,
    ProvenanceOut,
    SiteRiskOut,
    WakeOut,
    WindProfileOut,
)
from app.services import (
    ml_service,
    resource_service,
    site_service,
    study_grid,
    turbine_service,
    yield_service,
)

SAMPLES = 500
SEED = 20261227
YEAR_TO_YEAR_SPREAD = 0.06  # assumption: wind energy of a year differs by about 6 % (1 sigma)
WAKE_SPREAD = 0.25  # assumption: the Jensen loss itself is right within about a quarter
DEGRADATION = 0.005  # a year, as in the money model
OUTLOOK_YEARS = 10
VERIFIED_FROM_R2 = 0.85
NEAREST_SEA_KM = 25.0
STORM_FROM, STORM_TO = 1980, 2026
PLANT_YEARS = 20
QUARTERS = ("January to March", "April to June", "July to September", "October to December")
DATA_FILES = (
    "reference_sites.json",
    "ml_correction.json",
    "study_grid.csv",
    "financial_assumptions.json",
)


# --- how good is the AI correction? ------------------------------------------------------------


@lru_cache(maxsize=1)
def correction_check() -> dict[str, float]:
    """Leave one farm out: spread of the errors and R2, from the 30 farms with real output."""
    farms = [r for r in resource_service.load_reference_sites() if r.is_labelled]
    x = np.array([f.mean_ws_ms for f in farms])
    y = np.log([f.correction_factor for f in farms])
    slope, start = np.polyfit(x, y, 1)
    lever = 1 / len(x) + (x - x.mean()) ** 2 / ((x - x.mean()) ** 2).sum()
    miss = (y - (start + slope * x)) / (1 - lever)
    actual = np.array([f.actual_cf for f in farms])
    guess = np.array([f.physics_cf for f in farms]) * np.exp(y - miss)
    off = np.sort(np.abs(actual - guess))
    usual = ml_service.load_ml_correction().loo_mae_cf  # half the range we showed at first
    at = math.ceil(0.8 * len(off)) - 1
    # Is this width more than luck? For each farm, the width comes from the other farms only.
    alone = [m <= np.delete(off, i)[math.ceil(0.8 * len(off)) - 1] for i, m in enumerate(off)]
    r2 = 1 - ((actual - guess) ** 2).sum() / ((actual - actual.mean()) ** 2).sum()
    return {
        "spread": float(miss.std(ddof=1)),
        "r2": float(r2),
        "mean_ws": float(x.mean()),
        "farms": float(len(farms)),
        "insideUsual": int((off <= usual).sum()),
        "insideRange": int(sum(alone)),
        "rangeHalf": float(off[at]),
        "for8of10Points": round(100 * float(off[at]), 1),
    }


def explain_correction(mean_ws_ms: float) -> AiExplanationOut:
    """Why the AI factor is what it is. For one straight line this is the exact Shapley value."""
    model, check = ml_service.load_ml_correction(), correction_check()
    base = model.intercept + model.coefficient * check["mean_ws"]
    part = model.coefficient * (mean_ws_ms - check["mean_ws"])
    return AiExplanationOut(
        usual_factor=round(math.exp(base), 4),
        wind_speed_effect=round(math.exp(part), 4),
        factor=round(math.exp(base + part), 4),
        mean_wind_of_training_farms_ms=round(check["mean_ws"], 2),
        validation_r2=round(check["r2"], 3),
        verified=check["r2"] >= VERIFIED_FROM_R2,
        text=(
            f"An average training farm ({check['mean_ws']:.1f} m/s) gets the factor "
            f"{math.exp(base):.2f}. The wind here ({mean_ws_ms:.1f} m/s) multiplies it by "
            f"{math.exp(part):.2f}, which gives {math.exp(base + part):.2f}."
        ),
    )


# --- the wind and climate agents ---------------------------------------------------------------


def _sea_square(lat: float, lon: float) -> tuple[dict[str, float] | None, float]:
    """The sea square of a point, or the nearest one within 25 km, with its distance in km."""
    cell = study_grid.cell_at(lat, lon)
    if cell is not None:
        return cell, 0.0
    away = study_grid.distance_km(lat, lon)
    i = int(np.argmin(away))
    return (study_grid.load().row(i), float(away[i])) if away[i] <= NEAREST_SEA_KM else (None, 0.0)


def wind_profile(site: Site) -> WindProfileOut:
    lat, lon = site_service.point_lat_lon(site.center)
    res = resource_service.get_resource_for_coords(lat, lon, site_id=site.id)
    q = res.quarterly_mean_ws
    quarters = [q.q1, q.q2, q.q3, q.q4]
    best, weak = int(np.argmax(quarters)), int(np.argmin(quarters))
    model = ml_service.load_ml_correction()
    known = model.training_ws_min_ms <= res.mean_ws_ms <= model.training_ws_max_ms
    return WindProfileOut(
        mean_ws_ms=res.mean_ws_ms,
        main_direction_deg=res.dominant_dir_deg,
        strongest_quarter=QUARTERS[best],
        strongest_quarter_ms=round(quarters[best], 2),
        weakest_quarter=QUARTERS[weak],
        weakest_quarter_ms=round(quarters[weak], 2),
        monthly_spread_ms=round(res.monthly_std_ms, 2),
        reference=res.matched_reference.name,
        reference_distance_km=round(res.matched_reference.distance_m / 1000, 1),
        inside_ai_training_range=known,
        notes=[]
        if known
        else ["The AI has not learned from such wind speeds, so its number is less certain here."],
    )


def climate_risk(site: Site) -> ClimateRiskOut:
    """Count storms and look up the sea. The limits are ours and are written in the answer."""
    lat, lon = site_service.point_lat_lon(site.center)
    cell, away = _sea_square(lat, lon)
    if cell is None:
        return ClimateRiskOut(
            level="unknown",
            covered=False,
            notes=["This place is more than 25 km from our sea map, so storms are not counted."],
        )
    storms = int(cell["cyclones"])
    a_year = storms / (STORM_TO - STORM_FROM + 1)
    level = "high" if storms >= 5 else "medium" if storms >= 2 else "low"
    notes = [f"The numbers are from the nearest sea square, {away:.0f} km away."] if away else []
    if cell["depth_m"] > 50 and not away:
        notes.append("Deeper than 50 m: turbines on fixed foundations are not usual here.")
    if storms:
        notes.append("Ask for turbines that are certified for tropical storms.")
    return ClimateRiskOut(
        level=level,
        covered=True,
        storms_since_1980=storms,
        storms_a_year=round(a_year, 3),
        chance_in_plant_life=round(1 - math.exp(-a_year * PLANT_YEARS), 3),
        plant_years=PLANT_YEARS,
        depth_m=None if away else round(cell["depth_m"], 1),
        coast_km=None if away else round(cell["coast_km"], 1),
        monsoon_wind_ms=round(cell["q3_ms"], 2),
        nearest_sea_square_km=round(away, 1),
        notes=notes,
    )


# --- losses and P50 / P90 ----------------------------------------------------------------------


def site_wake(db: Session, site: Site) -> WakeOut:
    lat, lon = site_service.point_lat_lon(site.center)
    res = resource_service.get_resource_for_coords(lat, lon, site_id=site.id)
    cls = turbine_service.get_class(db, site.turbine_class_id)
    at_sea = study_grid.cell_at(lat, lon) is not None
    out = wake.wake_loss(
        [site_service.point_lat_lon(t.position) for t in site.turbines],
        curve=cls,
        rotor_d_m=cls.rotor_d_m,
        weibull_a=res.weibull_a,
        weibull_k=res.weibull_k,
        main_direction_deg=res.dominant_dir_deg,
        k=wake.K_OFFSHORE if at_sea else wake.K_ONSHORE,
    )
    return WakeOut(
        loss_pct=round(100 * out.loss, 2),
        loss_main_direction_pct=round(100 * out.loss_main_direction, 2),
        worst_direction_deg=out.worst_direction_deg,
        worst_direction_loss_pct=round(100 * out.worst_direction_loss, 2),
        decay_constant=out.k,
        n_turbines=len(site.turbines),
    )


def percentiles(central_mwh: float, wake_share: float, *, seed: int = SEED) -> EnergyRangeOut:
    """500 draws: AI error, wake error and good or bad wind years. The same input, the same answer.

    `central_mwh` is the AI number before losses between turbines.
    """
    rng = np.random.default_rng(seed)
    ai = np.exp(rng.normal(0.0, correction_check()["spread"], SAMPLES))
    loss = np.clip(wake_share * rng.normal(1.0, WAKE_SPREAD, SAMPLES), 0.0, 0.9)
    level = central_mwh * ai * (1 - loss)
    weather = np.clip(rng.normal(1.0, YEAR_TO_YEAR_SPREAD, (OUTLOOK_YEARS, SAMPLES)), 0.0, None)
    years = [level * weather[y] * (1 - DEGRADATION) ** y for y in range(OUTLOOK_YEARS)]

    def exceeded(values: np.ndarray, share: int) -> float:
        return round(float(np.percentile(values, 100 - share)), 1)

    return EnergyRangeOut(
        p50_mwh=exceeded(years[0], 50),
        p75_mwh=exceeded(years[0], 75),
        p90_mwh=exceeded(years[0], 90),
        ten_year_mean_p50_mwh=exceeded(np.mean(years, axis=0), 50),
        ten_year_mean_p90_mwh=exceeded(np.mean(years, axis=0), 90),
        outlook=[
            EnergyYearOut(year=y + 1, p50_mwh=exceeded(v, 50), p90_mwh=exceeded(v, 90))
            for y, v in enumerate(years)
        ],
        samples=SAMPLES,
        assumptions={
            "ai_error_spread": round(correction_check()["spread"], 3),
            "year_to_year_spread": YEAR_TO_YEAR_SPREAD,
            "wake_spread": WAKE_SPREAD,
            "degradation_per_year": DEGRADATION,
        },
    )


def energy_range(db: Session, site: Site) -> tuple[WakeOut, EnergyRangeOut]:
    loss = site_wake(db, site)
    ai = ml_service.compute_site_yield_ml(db, site)
    physics = yield_service.compute_site_yield(db, site)
    out = percentiles(ai.corrected_aep_mwh, loss.loss_pct / 100)
    out.physics_after_wake_mwh = round(physics.physics_aep_mwh * (1 - loss.loss_pct / 100), 1)
    return loss, out


# --- where a report comes from -----------------------------------------------------------------


@lru_cache(maxsize=1)
def _file_prints() -> dict[str, str]:
    folder = study_grid.DATA
    return {
        name: hashlib.sha256((folder / name).read_bytes().replace(b"\r\n", b"\n")).hexdigest()
        for name in DATA_FILES
    }


def provenance(inputs: dict[str, Any]) -> ProvenanceOut:
    model = ml_service.load_ml_correction()
    text = json.dumps(inputs, sort_keys=True, ensure_ascii=False, default=str)
    return ProvenanceOut(
        made_at=datetime.now(UTC).replace(microsecond=0),
        code_version=(os.environ.get("RENDER_GIT_COMMIT") or "local")[:12],
        data_files=_file_prints(),
        wind_years="2000-2018 (ERA5)",
        storm_years=f"{STORM_FROM}-{STORM_TO} (IBTrACS)",
        ai_model=f"{model.model_type}, {model.trained_on} farms",
        ai_model_sha256=_file_prints()["ml_correction.json"],
        inputs=inputs,
        inputs_sha256=hashlib.sha256(text.encode()).hexdigest(),
    )


def get_site_risk(db: Session, owner: User, site_id: uuid.UUID) -> SiteRiskOut:
    site = site_service.get_site(db, owner, site_id)
    wind = wind_profile(site)
    loss, energy = energy_range(db, site)
    return SiteRiskOut(
        wind=wind,
        climate=climate_risk(site),
        wake=loss,
        energy=energy,
        explanation=explain_correction(wind.mean_ws_ms),
        provenance=provenance(
            {
                "site_id": str(site.id),
                "turbine_class_id": site.turbine_class_id,
                "n_turbines": len(site.turbines),
            }
        ),
    )
