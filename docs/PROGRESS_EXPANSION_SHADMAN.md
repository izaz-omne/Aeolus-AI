# AEOLUS (WindAI) Frontend Expansion Progress — Shadman

- **Repo:** `windai-frontend`
- **Branch:** `feat/shadman-frontend`
- **Source of truth:** [AEOLUS_BLUEPRINT_V2.md](AEOLUS_BLUEPRINT_V2.md) (section 7), [PLAN_EXPANSION_SHADMAN.md](PLAN_EXPANSION_SHADMAN.md)

## Step Checklist

Allowed states: `not started` | `built` | `done`

- **STEP 0** — Plan & progress docs (`feat/shadman-frontend`): **built**
  - Files changed: `docs/PLAN_EXPANSION_SHADMAN.md`, `docs/PROGRESS_EXPANSION_SHADMAN.md`
  - Open questions 1–4 answered and recorded in `docs/PLAN_EXPANSION_SHADMAN.md`.
- **SF1** — Hide the "Not calculated" P50/P75/P90 lines (`feat/shadman-frontend`): **built**
  - Files changed: `js/app.js`, `docs/PLAN_EXPANSION_SHADMAN.md`, `docs/PROGRESS_EXPANSION_SHADMAN.md`
- **SF2** — What-if presets (`feat/shadman-frontend`): **built**
  - Files changed: `js/features/ranking-whatif.js`, `css/app.css`, `tests/whatif-presets.test.mjs`, `docs/PLAN_EXPANSION_SHADMAN.md`, `docs/PROGRESS_EXPANSION_SHADMAN.md`

## Fixes made during testing
- **css/app.css (line 583):** During live browser QA for SF2, `#whatIfSec` was hidden with `display: none !important` across all right-panel tabs because `#analysisContent[data-view="yield"] #summarySec>:not(#yieldSec)` excluded it. With user approval (Option 1), updated line 583 to `#analysisContent[data-view="yield"] #summarySec>:not(#yieldSec,#whatIfSec)` so the What-if simulator renders on the Yield tab.
