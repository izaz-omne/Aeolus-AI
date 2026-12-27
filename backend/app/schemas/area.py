"""An area as GeoJSON, and what is right or wrong with it (`area_service`)."""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

Lon = Annotated[float, Field(ge=-180, le=180, allow_inf_nan=False)]
Lat = Annotated[float, Field(ge=-90, le=90, allow_inf_nan=False)]
Ring = Annotated[list[tuple[Lon, Lat]], Field(min_length=4, max_length=500)]


class PolygonIn(BaseModel):
    type: Literal["Polygon"]
    coordinates: list[Ring] = Field(min_length=1, max_length=10)


class AreaIn(BaseModel):
    """A GeoJSON `Feature` with a `Polygon`. The first ring is the border, the others are holes."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "type": "Feature",
                "geometry": {
                    "type": "Polygon",
                    "coordinates": [
                        [[91.4, 21.2], [91.6, 21.2], [91.6, 21.4], [91.4, 21.4], [91.4, 21.2]]
                    ],
                },
            }
        }
    )
    type: Literal["Feature"]
    geometry: PolygonIn


class AreaCheckOut(BaseModel):
    valid: bool
    problems: list[str] = []
    area_km2: float | None = None
    sea_squares: int | None = None
    mean_wind_ms: float | None = None
    depth_m: float | None = None
    most_storms_since_1980: int | None = None
    room_for_mw: int | None = Field(
        default=None, description="5 MW per km2, our assumption. Not a permit and not a plan."
    )
    notes: list[str] = []
