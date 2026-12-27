# Storms, losses, P50/P90 and origin of the numbers

Both need `Authorization: Bearer <token>`. Nothing is saved.

## GET /api/v1/sites/{site_id}/risk

| Part | What it holds |
|---|---|
| `wind` | Mean wind, main direction, strongest and weakest quarter, whether the AI has learned from such wind |
| `climate` | `level` (`low`, `medium`, `high`, `unknown`), storms since 1980, chance in 20 years, depth, coast |
| `wake` | Jensen loss in %, also for the main and the worst direction |
| `energy` | `p50_mwh`, `p75_mwh`, `p90_mwh`, ten-year mean, one row for each year, the assumptions |
| `explanation` | The AI factor split in two parts that multiply to it. For a model with one input this is the exact Shapley value. `verified` is false while R2 on unseen farms is below 0.85 |
| `provenance` | Time, code version, SHA-256 of each data file, of the AI and of the inputs |

401 without a sign-in, 404 for a site that is not yours. The same numbers are in the advisor's report (`POST /api/v1/advisor`).

## POST /api/v1/site-design/area-check

Send a GeoJSON `Feature` with a `Polygon` (longitude first). The answer has `valid` and `problems` in words: not closed, too few corners,
crosses itself, outside Bangladesh, too small or too large. A good area gets its size, mean wind, depth, storms and room for turbines
(5 MW for each km2, our assumption). At most 500 corners and 9 holes; more is a 422.

**Tests:** `tests/test_site_risk.py`. **Code:** `app/physics/wake.py`, `app/services/site_risk_service.py`, `app/services/area_service.py`.
