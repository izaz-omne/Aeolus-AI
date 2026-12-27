"""Answers of the wind, climate and technical agents (`site_risk_service`)."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

RANGE_NOTE = (
    "P90 is exceeded in 9 of 10 draws. A first check with errors learned from US wind farms, "
    "not a bank study."
)
WAKE_NOTE = (
    "Jensen model. All wind directions count the same, because we have no measured wind rose. "
    "Other wind farms are not included."
)
RISK_NOTE = (
    "Storms of 64 knots or more within 100 km. Our own limits: 0 or 1 is low, 2 to 4 medium, "
    "5 or more high. It is a count of the past, not a forecast."
)


class WindProfileOut(BaseModel):
    mean_ws_ms: float
    main_direction_deg: float
    strongest_quarter: str
    strongest_quarter_ms: float
    weakest_quarter: str
    weakest_quarter_ms: float
    monthly_spread_ms: float
    reference: str
    reference_distance_km: float
    inside_ai_training_range: bool
    notes: list[str] = []


class ClimateRiskOut(BaseModel):
    level: Literal["low", "medium", "high", "unknown"]
    covered: bool
    storms_since_1980: int | None = None
    storms_a_year: float | None = None
    chance_in_plant_life: float | None = Field(
        default=None, description="Chance of at least one such storm in the plant's life, 0 to 1."
    )
    plant_years: int | None = None
    depth_m: float | None = None
    coast_km: float | None = None
    monsoon_wind_ms: float | None = None
    nearest_sea_square_km: float | None = None
    notes: list[str] = []
    method: str = RISK_NOTE


class WakeOut(BaseModel):
    loss_pct: float
    loss_main_direction_pct: float
    worst_direction_deg: int
    worst_direction_loss_pct: float
    decay_constant: float
    n_turbines: int
    note: str = WAKE_NOTE


class EnergyYearOut(BaseModel):
    year: int
    p50_mwh: float
    p90_mwh: float


class EnergyRangeOut(BaseModel):
    p50_mwh: float
    p75_mwh: float
    p90_mwh: float
    ten_year_mean_p50_mwh: float
    ten_year_mean_p90_mwh: float
    physics_after_wake_mwh: float | None = None
    outlook: list[EnergyYearOut]
    samples: int
    assumptions: dict[str, float]
    note: str = RANGE_NOTE


class AiExplanationOut(BaseModel):
    usual_factor: float
    wind_speed_effect: float
    factor: float
    mean_wind_of_training_farms_ms: float
    validation_r2: float
    verified: bool = Field(description="False while the check on unseen farms is below R2 0.85.")
    text: str


class ProvenanceOut(BaseModel):
    made_at: datetime
    code_version: str
    data_files: dict[str, str] = Field(description="SHA-256 of each data file.")
    wind_years: str
    storm_years: str
    ai_model: str
    ai_model_sha256: str
    inputs: dict[str, Any]
    inputs_sha256: str


class SiteRiskOut(BaseModel):
    """Everything above for one site (`GET /sites/{id}/risk`)."""

    wind: WindProfileOut
    climate: ClimateRiskOut
    wake: WakeOut
    energy: EnergyRangeOut
    explanation: AiExplanationOut
    provenance: ProvenanceOut
