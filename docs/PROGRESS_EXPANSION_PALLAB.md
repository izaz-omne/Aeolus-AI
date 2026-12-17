# AEOLUS (WindAI) Frontend Expansion Progress — Pallab

- **Repo:** `windai-frontend`
- **Active base branch:** `dev`
- **Source of truth:** [AEOLUS_BLUEPRINT_V2.md](AEOLUS_BLUEPRINT_V2.md) (section 7), [PLAN_EXPANSION_PALLAB.md](PLAN_EXPANSION_PALLAB.md), [API_CONTRACT_EXPANSION.md](backend/API_CONTRACT_EXPANSION.md)

## Step Checklist

Allowed states: `not started` | `built, awaiting commit` | `done`

- **STEP 0** — Plan & progress docs (`docs/expansion-plan-pallab-frontend`): **done**
- **PF1** — Advisor panel, execution trace, financial results, Download report PDF (`feat/advisor-panel`): **done**
- **PF2** — Forecast panel (`feat/forecast-panel`): **built, awaiting commit**
- **FIX1** — Route signed-in layout/create-site commands to `layoutIntent` (A1 + B2) while preserving backend AI chat (`fix/chat-layout-create-site`): **built, awaiting commit**
  - Files changed: `js/app.js`, `tests/chat-layout-routing.test.mjs`, `docs/PROGRESS_EXPANSION_PALLAB.md`

## Fixes made during testing

- **PF2 (`js/features/forecast-panel.js`):**
  - *What failed during live browser testing:* (1) The 2×2 `.metrics` grid was pushed to ~75%/25% column widths by long `total_estimated_energy_kwh` strings, squeezing `Est. capacity factor` and `Turbine fleet`; (2) `Forecast (Open-Meteo)` heading used muted uppercase styling instead of matching sibling `#windSec` headings; (3) the generation chart stats footer wrapped onto two lines.
  - *What changed:* Added `.pf2-metrics` (`grid-template-columns: repeat(2, minmax(0, 1fr))` with `min-width: 0` and wrapped `.v`), applied `.sec-h` to `.pf2-head` and removed the custom `h3` style override, and tightened `.pf2-chart-stats` spacing/labels (`Avg` / `Peak` / `Rated`).
