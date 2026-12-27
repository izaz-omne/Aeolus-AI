"""Pydantic schemas for AI-corrected screening energy yield responses (snake_case)."""

import uuid

from pydantic import BaseModel, ConfigDict

from app.schemas.resource import DEMO_DISCLAIMER, MatchedReferenceOut


class MLCorrectionArtifact(BaseModel):
    model_config = ConfigDict(frozen=True)

    model_type: str
    feature: str
    target: str
    intercept: float
    coefficient: float
    trained_on: int
    total_reference_sites: int
    loo_mae_cf: float
    range_half_cf: float  # half the range: held 8 of 10 farms, each left out once
    physics_mae_cf: float
    training_ws_min_ms: float
    training_ws_max_ms: float
    caveat: str


class RangeCfOut(BaseModel):
    low: float
    high: float


class MLModelInfoOut(BaseModel):
    trained_on: int
    loo_mae_cf: float
    physics_mae_cf: float


class LocalBandOut(BaseModel):
    """Physics with the wind corrected as at nine measured sites in Bangladesh. Not AI."""

    low: float
    middle: float
    high: float
    sites: int
    promise_pct: int
    note: str


class SiteYieldMLOut(BaseModel):
    site_id: uuid.UUID
    matched_reference: MatchedReferenceOut
    turbine_class_id: str
    n_turbines: int
    rated_power_kw: float
    mean_ws_ms: float
    physics_aep_mwh: float
    physics_cf: float
    factor: float
    corrected_aep_mwh: float
    corrected_cf: float
    range_cf: RangeCfOut
    local_band: LocalBandOut | None = None
    extrapolating: bool
    model: MLModelInfoOut
    caveat: str
    disclaimer: str = DEMO_DISCLAIMER
