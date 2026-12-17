# AEOLUS (WindAI) Frontend Expansion Plan — Shadman (SF1–SF2)

> **Owner:** Shadman · **Repo:** `windai-frontend` (static HTML/CSS/vanilla ES modules)  
> **Branch:** `feat/shadman-frontend` (single branch for both steps, created from latest `dev` at `51d7af8`)  
> **Source of truth:** [AEOLUS_BLUEPRINT_V2.md](AEOLUS_BLUEPRINT_V2.md) (section 7)  
> **Context-only docs (never edit):** [PLAN_FRONTEND.md](PLAN_FRONTEND.md), [PROGRESS_FRONTEND.md](PROGRESS_FRONTEND.md), [PLAN_EXPANSION_PALLAB.md](PLAN_EXPANSION_PALLAB.md), [PROGRESS_EXPANSION_PALLAB.md](PROGRESS_EXPANSION_PALLAB.md)

---

## 1. Fixed Step List (Copied As Given — Do Not Add, Drop, or Reorder)

### Extra Rules for Shadman
- Use plain words. Explain every command you ask me to run in one short sentence.
- Change as few lines as possible and only in the files the step needs. Never install a package, add a library or reformat existing code.
- Never touch the landing page at `/`, `js/api.js`, or any file the step does not mention unless the step cannot work without it; if so, tell me why first and wait.
- If anything is unclear, ask me before you build. No Postman work in this repo.

### Steps
- **SF1: Hide the "Not calculated" P50/P75/P90 lines (`branch: feat/shadman-frontend`)**
  Blueprint section 7 (SF1).
  - In the report view, hide the P50, P75 and P90 lines when there is no real value ("Not calculated"). When a real value exists, it must still show exactly as before.
  - Find the code by searching `js/features/*.js` and the report code first, and tell me which file and lines you will change before you change them.
  - Checks: `node --check` on every JS file; give me browser steps to confirm the lines are gone and everything else in the report is unchanged.

- **SF2: What-if presets (`branch: feat/shadman-frontend`)**
  Blueprint section 7 (SF2).
  - Add one-click presets to the existing what-if feature, ONLY for parameters the existing non-mutating what-if endpoint really supports. Read the request schema from the live `/openapi.json` and the current frontend caller, and show me the list of supported parameters BEFORE you build anything, then wait for my OK.
  - Show baseline versus scenario using the numbers the API returns. Never show a control for something the backend does not calculate. Never calculate numbers in the browser.
  - Physics and ML values together, extrapolating badge, and the disclaimer stay visible, as in the existing what-if view.
  - Checks: `node --check` on every JS file; give me browser steps to run each preset and confirm that saved site data does not change.

---

## 2. Facts Found by Inspection

- **Git & branch:** Active branch is `feat/shadman-frontend` at commit `51d7af8` (`Merge pull request #20 from izaz-omne/feat/forecast-panel`), 0 commits ahead/behind `dev` and `origin/dev`; working tree is clean.
- **Runtime & baseline checks:** Node.js `v24.18.0` is installed. `npm run dev` runs `node dev-server.mjs` (port `5500`, serving `/dashboard` -> `/AeolusAi.html`). Baseline `node --check` passes across all 15 `.js` files under `js/`. Existing unit tests (`node --test tests/*.test.mjs`) pass 18/18 (`tests/advisor-panel.test.mjs` and `tests/forecast-panel.test.mjs`).
- **Untouched / protected files:** Landing page (`index.html`, `js/demo-form.js`, `js/faq-bot.js`, `css/faq-bot.css`), `js/api.js`, and `#financeSec` (`js/features/finance.js`, `AeolusAi.html:175-176`, which is the client-side USD estimator, not the report view).
- **Report view inspection (for SF1):**
  - The report modal (`#reportDialog` -> `#dashboardView` -> `#dashboardContent`) is rendered by `renderAssessmentDashboard(site)` in `js/app.js` (loaded as `<script type="module" src="/js/app.js">` in `AeolusAi.html:337`).
  - Exact hardcoded `"Not calculated"` P50/P75/P90 lines in `js/app.js`:
    - `js/app.js:3237-3245` (`views.aep`, **"Exceedance outlook"** card):
      - Line 3240: `<dt>P50 · median annual energy estimate</dt><dd>Not calculated</dd>`
      - Line 3241: `<dt>P75 · conservative exceedance estimate</dt><dd>Not calculated</dd>`
      - Line 3242: `<dt>P90 · downside-risk estimate</dt><dd>Not calculated</dd>`
    - Additional P50/P90 `"Not calculated"` lines elsewhere in `renderAssessmentDashboard`:
      - `js/app.js:3262` (`views.aep`, **"10-year annual energy record"**): `<dt>P90-to-P50 ratio</dt><dd>Not calculated</dd>` (line 3259 also has `<dt>Annual history and P50 reference</dt><dd>Not available</dd>`)
      - `js/app.js:3285` (`views.climate`, **"Climate-adjusted yield"**): `<dt>Base P50 annual AEP</dt><dd>Not calculated</dd>`
      - `js/app.js:3286` (`views.climate`, **"Climate-adjusted yield"**): `<dt>Climate-adjusted P50</dt><dd>Not calculated</dd>`
  - `js/features/polish-demo.js` (`printDashboardReport`, line 519) clones `#dashboardContent`, so changes to `renderAssessmentDashboard` automatically apply to the printed/PDF report as well.
  - `js/features/yield-panel.js:546` and `js/features/polish-demo.js:43,57,331` only mention P50/P75/P90 inside screening disclaimer prose (not `"Not calculated"` metric lines).
  - `js/app.js` imports Three.js via the browser HTML import map and `/js/api.js` and calls `boot()` at top level, so Node cannot import `js/app.js` directly in unit tests.
- **What-if endpoint & frontend caller inspection (for SF2):**
  - Verified against live `http://localhost:8000/openapi.json`:
    - Endpoint: `POST /api/v1/sites/{site_id}/what-if` (Bearer JWT required, non-mutating).
    - Request schema (`WhatIfIn`, `additionalProperties: false`): supports **only two parameters**:
      1. `count` (`integer`, required, `minimum: 1`, `maximum: 80`) — hypothetical turbine count.
      2. `turbine_class_id` (`string | null`, optional, `minLength: 1`, `maxLength: 32`) — optional turbine class override (defaults to site's saved turbine class).
    - Available turbine classes (`GET /api/v1/turbine-classes`, schema `TurbineClassOut`, also fallback `DEFAULT_TURBINE_CLASSES` in `js/features/ranking-whatif.js:27-31`): `g36` (3.6 MW, D=120 m, H=90 m), `g45` (4.5 MW, D=145 m, H=105 m), `g62` (6.2 MW, D=170 m, H=125 m).
    - Response schema (`SiteWhatIfOut`): `site_id`, `site_name`, `matched_reference`, `mean_ws_ms`, `factor`, `extrapolating`, `baseline` (`WhatIfScenarioMetricsOut`), `scenario` (`WhatIfScenarioMetricsOut`), `delta` (`WhatIfDeltaOut`), `model` (`MLModelInfoOut`), `caveat`, `disclaimer` (`"demo screening data, not bankable"`).
    - `WhatIfScenarioMetricsOut`: `turbine_class_id`, `n_turbines`, `rated_power_kw`, `installed_capacity_mw`, `physics_aep_mwh`, `physics_cf`, `corrected_aep_mwh`, `corrected_cf`, `range_cf`.
    - `WhatIfDeltaOut`: `n_turbines`, `installed_capacity_mw`, `physics_aep_mwh`, `corrected_aep_mwh`, `physics_aep_pct_change`, `corrected_aep_pct_change`.
  - Existing frontend caller (`js/features/ranking-whatif.js`):
    - Calls `Api.post('/sites/' + encodeURIComponent(remoteId) + '/what-if', payload, { signal })` via `buildWhatIfPayload(count, turbineClassId)` (lines 89–99, 952–1013).
    - Already displays preview-only banner, `EXTRAPOLATING` banner/badge, baseline vs scenario side-by-side physics & ML metrics, deltas, and `"demo screening data, not bankable"` disclaimer (`buildWhatIfMarkup`, lines 439–549).
    - Already has 3 basic preset buttons at lines 1142–1146 (`+50% count`, `×2 count`, `Try 6.2 MW (g62)`) with click handler at lines 1271–1280; currently clicking one preset does not reset the other parameter to the site's saved baseline, and there is no active-preset indicator or reset button.
    - `js/features/ranking-whatif.js` uses relative import `../api.js` and guards DOM mounting with `if (typeof document !== 'undefined' && typeof window !== 'undefined')`, so its pure exported functions can be imported directly by Node `node --test`.

---

## 3. Step SF1 — Hide the "Not calculated" P50/P75/P90 Lines

- **Goal:** Remove the 6 hardcoded `"Not calculated"` P50/P75/P90 lines (and the empty `<dl>` in **Exceedance outlook**) in the report view, and clarify the **Exceedance outlook** note wording.
- **Branch name:** `feat/shadman-frontend`
- **Files likely touched:**
  - `js/app.js` (verified — `renderAssessmentDashboard`, lines 3239–3244, 3262, and 3285–3286 only; no helper file, no import line, and no SF1 test file per Shadman's confirmation).
  - Explicitly untouched: `/` landing page, `js/api.js`, `js/features/finance.js`, `AeolusAi.html`, `css/app.css`, `package.json`, and all other feature modules.
- **UI contract:**
  - Keep the **"Exceedance outlook"** card (`js/app.js:3237–3245`) with its heading and subtitle; remove the three P50/P75/P90 rows and the then-empty `<dl class="dashboard-reading">` (`3239–3243`), and update the note at line `3244` to: `"P50, P75 and P90 exceedance estimates require a representative wind record and quantified uncertainty; none can be derived from one year of wind data."`
  - Remove the other three hardcoded `"Not calculated"` P50/P90 rows: `P90-to-P50 ratio` (`js/app.js:3262`, leaving 3 rows in **"10-year annual energy record"** — not empty) and `Base P50 annual AEP` / `Climate-adjusted P50` (`js/app.js:3285–3286`, leaving 1 row `Combined climate adjustment` in **"Climate-adjusted yield"** — not empty).
  - Everything else in `#reportDialog` (all tabs, screening yield panel injected by `yield-panel.js`, AI summary, advisor report sections, print/PDF output via `polish-demo.js`, disclaimers) stays unchanged.
- **Tests or checks required:**
  - `node --check` on `js/app.js` and every `.js` file under `js/`.
  - Existing `node --test` files (`tests/advisor-panel.test.mjs`, `tests/forecast-panel.test.mjs`), reporting pass count.
  - Browser manual verification steps (open `/dashboard`, select a site, open Report -> **10-year AEP analysis** and **Climate adjustment**, confirm `"Not calculated"` P50/P75/P90 lines are gone, check Print / Save PDF preview, and verify all other tabs/sections are unchanged).
- **Acceptance checks:**
  - No `"Not calculated"` P50/P75/P90 lines shown in the report view.
  - All other report sections, screening disclaimers, and PDF print view continue to work unchanged.
  - No Postman work (frontend-only step, per Blueprint section 9).
- **Risks:**
  - `js/app.js` is large (4,777 lines); keep edits strictly scoped to the approved lines and do not reformat anything.
- **Dependencies:** Open Questions 1–5 answered and confirmed by Shadman.

---

## 4. Step SF2 — What-If Presets

- **Goal:** Provide clear, honest one-click what-if presets in `#whatIfSec` using ONLY the parameters supported by `POST /api/v1/sites/{site_id}/what-if` (`count` and `turbine_class_id`), showing baseline vs scenario from API-returned numbers with physics + ML side by side, `EXTRAPOLATING` badge, and `"demo screening data, not bankable"` disclaimer, without ever mutating saved site data.
- **Branch name:** `feat/shadman-frontend`
- **Files likely touched:**
  - `js/features/ranking-whatif.js` (verified — preset definitions, pure preset-resolver helper, preset button markup/active state around lines 1142–1146, click handlers around lines 1271–1280, and minimal scoped CSS for active preset pill inside `injectF6Styles`).
  - `css/app.css` (line 583 — approved during browser QA so `#whatIfSec` is visible on the Yield tab).
  - `tests/whatif-presets.test.mjs` (approved — zero-dependency `node --test`, no packages, no `package.json` edits, importing exported preset helpers from `../js/features/ranking-whatif.js`).
  - Explicitly untouched: `/` landing page, `js/api.js`, `js/app.js`, `AeolusAi.html`, `package.json`, and all other feature modules.
- **API & UI contract (verified from live `http://localhost:8000/openapi.json` and `js/features/ranking-whatif.js`):**
  - **Endpoint:** `POST /api/v1/sites/{site_id}/what-if` (Bearer JWT, non-mutating).
  - **Supported request parameters (`WhatIfIn`, `additionalProperties: false`, approved by Shadman):**
    - `count`: integer, `1..80`, required.
    - `turbine_class_id`: `string | null`, optional (`g36`, `g45`, `g62`, validated against `GET /api/v1/turbine-classes`).
  - **Approved preset rules:**
    - 5 one-click presets starting fresh from the saved site baseline (Half count `×0.5`, +50% count `×1.5`, Double count `×2`, Try 4.5 MW `g45`, Try 6.2 MW `g62`), plus active highlight and **Reset to baseline**.
    - Round counts to a whole number, minimum `1`, maximum `80`.
    - Show the actual resulting turbine count on each count button.
    - If the `80` limit changes a result (e.g. `Math.round(baseCount * 1.5) > 80` or `baseCount * 2 > 80`), the button label MUST NOT claim `×1.5` or `×2` without saying it is capped (e.g. `80 max (capped)`).
  - **Disallowed controls:** Never render controls or presets for parameters the backend does not support (no wind speed override, hub height override, wake loss, spacing, tariff, or CAPEX).
  - **No browser math for results:** No yield calculations in the browser. Every baseline, scenario, and delta yield/CF/MW number comes strictly from the API response (`SiteWhatIfOut`); preset buttons only compute the valid `(count, turbine_class_id)` request inputs (clamped to `1..80` and valid class IDs) and call `POST /api/v1/sites/{site_id}/what-if`.
  - **Preserved safeguards:** `"Preview only — saved site layout is unchanged"` banner, Physics & ML side-by-side values, `EXTRAPOLATING` badge/banner (e.g. Sirajganj), `"demo screening data, not bankable"` disclaimer, error/waking-server states, and keeping `"Apply Scenario to Site"` behind its existing explicit two-step confirmation (presets themselves never call `PATCH`).
- **Tests or checks required:**
  - `node --check` on every `.js` file under `js/`.
  - `node --test tests/*.test.mjs` (including `tests/whatif-presets.test.mjs` covering preset input resolution, clamping to `1..80`, invalid/missing turbine class fallback, payload validation with only `count` & `turbine_class_id`, and `buildWhatIfMarkup` preserving physics+ML, `EXTRAPOLATING` badge, and disclaimer), reporting pass count.
  - Browser manual verification steps (sign in on `/dashboard`, select Cox's Bazar and Sirajganj, click each preset button, verify baseline vs scenario updates from API, verify `EXTRAPOLATING` badge on Sirajganj and disclaimer on all sites, reload page and confirm saved site count and turbine class did NOT change).
- **Acceptance checks:**
  - Supported parameter list shown to Shadman and approved before coding.
  - Each preset sends only `{ count, turbine_class_id }` to `POST /api/v1/sites/{site_id}/what-if`.
  - Baseline vs scenario, physics + ML together, `EXTRAPOLATING` badge, and `"demo screening data, not bankable"` disclaimer remain visible.
  - Saved site data is unchanged after running presets (confirmed by page reload / network tab showing only `POST .../what-if`, no `PATCH`).
  - No Postman work (frontend-only step, per Blueprint section 9).
- **Risks:**
  - Clamping edge cases (e.g., site with `count = 1` for half-count preset, or `count >= 41` for `×2` preset — must clamp cleanly to `1..80`).
  - Rapidly clicking multiple presets in a row (already protected by `whatIfAbort` + `whatIfSeq` in `runWhatIf`, must keep active preset state consistent).
  - Sites already using `g45` or `g62` (preset matching saved baseline produces delta `0`, which the API and UI handle cleanly).
- **Dependencies:** Open Questions 3 and 4 answered; local or live backend running for browser testing.

---

## 5. Open questions and answers

1. **SF1 — What should happen to the "Exceedance outlook" card when P50, P75, and P90 are hidden?**
   In `js/app.js` (lines 3237–3245, inside the **10-year AEP analysis** tab of the report view), the **"Exceedance outlook"** card currently shows only the three `"Not calculated"` lines (`P50`, `P75`, `P90`) plus a short note explaining why they require a longer wind record. When none of `P50`, `P75`, or `P90` have a real value, should we:
   - **(a)** Keep the **"Exceedance outlook"** card with its heading and short note, and hide only the three P50/P75/P90 lines (and their empty `<dl>` list), OR
   - **(b)** Hide the entire **"Exceedance outlook"** card when none of `P50`, `P75`, or `P90` have a real value?
   Answer: 1. (a) Keep the "Exceedance outlook" card with its heading and short note. Hide the P50/P75/P90 lines and the empty <dl> when they have no real value. If the note reads wrong without the lines, show me the current text and your proposed wording before changing it.

2. **SF1 — Should we also hide the other three P50/P90 `"Not calculated"` lines in the report view?**
   Besides the three main lines in **"Exceedance outlook"** (`js/app.js:3240–3242`), `js/app.js` also has three other `"Not calculated"` lines in the report view that mention P50 or P90:
   - `P90-to-P50 ratio` (`js/app.js:3262`, in **"10-year annual energy record"**)
   - `Base P50 annual AEP` (`js/app.js:3285`, in **"Climate-adjusted yield"**)
   - `Climate-adjusted P50` (`js/app.js:3286`, in **"Climate-adjusted yield"**)
   Should SF1 hide **only** the three P50/P75/P90 lines in **"Exceedance outlook"**, or also hide those other three P50/P90 `"Not calculated"` lines?
   Answer: 2. Also hide the other three "Not calculated" lines (P90-to-P50 ratio, Base P50 annual AEP, Climate-adjusted P50) when they have no real value. If this leaves any card or list empty, tell me before changing it. Do not touch other lines in app.js.

3. **SF2 — Which one-click presets do you want, and should each preset start fresh from the saved site baseline?**
   From the live `/openapi.json` (`WhatIfIn`, `additionalProperties: false`), `POST /api/v1/sites/{site_id}/what-if` supports **only two parameters**: `count` (integer `1–80`, required) and `turbine_class_id` (optional string: `g36`, `g45`, or `g62`). Today `js/features/ranking-whatif.js` already has three buttons (`+50% count`, `×2 count`, `Try 6.2 MW (g62)`), and clicking one keeps whatever value was previously set for the other parameter. For SF2, do you approve updating the preset bar to these 5 one-click presets where **each preset starts fresh from the site's saved baseline** (plus an active highlight and a **Reset to baseline** button):
   - **Half count (`×0.5`)** — halves saved turbine count (min 1), saved turbine class
   - **+50% count (`×1.5`)** — 1.5× saved turbine count (max 80), saved turbine class
   - **Double count (`×2`)** — 2× saved turbine count (max 80), saved turbine class
   - **Try 4.5 MW (`g45`)** — saved turbine count, `g45` turbine class
   - **Try 6.2 MW (`g62`)** — saved turbine count, `g62` turbine class
   Or would you prefer a different list of presets (and do you confirm we may build SF2 using only `count` and `turbine_class_id`)?
   Answer: 3. Approved, using only count and turbine_class_id. Use your 5 presets, each starting from the saved site baseline, with an active highlight and Reset to baseline.
   - Round counts to a whole number, minimum 1, maximum 80.
   - Show the actual resulting turbine count on each count button.
   - If the 80 limit changes a result, the label must not claim ×1.5 or ×2 without saying it is capped.
   - No yield calculations in the browser. Results must still show physics and ML together, the disclaimer and the extrapolating flag.

4. **Unit tests (`tests/*.test.mjs`):**
   May we add small, zero-dependency pure-logic test files (`tests/report-exceedance.test.mjs` for SF1 and `tests/whatif-presets.test.mjs` for SF2, run with Node's built-in `node --test`, installing no packages and making no `package.json` edits), matching the existing `tests/advisor-panel.test.mjs` and `tests/forecast-panel.test.mjs`?
   Answer: 4. Yes. Add the two test files with node --test. No packages and no package.json edits.

5. **SF1 pre-edit confirmation (exact lines, note wording, and helper/test file):**
   1. Do you approve editing `js/app.js` at lines 3239–3244, 3262, and 3285–3286 (plus 1 `import` line at line 7 if #3 is approved)?
   2. In `js/app.js:3244` (Exceedance outlook card), should we replace `"These estimates require a representative wind record and quantified uncertainty; none can be derived from one year of wind data."` with `"P50, P75 and P90 exceedance estimates require a representative wind record and quantified uncertainty; none can be derived from one year of wind data."`, or keep line 3244 unchanged?
   3. Because `js/app.js` imports Three.js via the browser import map and calls `boot()` at top level, may we add one tiny helper file `js/features/report-exceedance.js` so `tests/report-exceedance.test.mjs` can import and test the same code?
   Answer:
   1. Approved: edit js/app.js only, at the lines you listed (3239-3244, 3262, 3285-3286).
   2. Use your proposed note wording: "P50, P75 and P90 exceedance estimates require a representative wind record and quantified uncertainty; none can be derived from one year of wind data."
   3. No helper file, no import line and no SF1 test file. The six values are hardcoded and have no data source, so simply remove those rows and the then-empty <dl>. Keep the card heading, subtitle and note. This replaces my earlier "hide when no real value" wording and the approval for tests/report-exceedance.test.mjs. SF2 tests are still approved.

6. **SF2 browser QA fix (`css/app.css` line 583):**
   During live browser QA, `#whatIfSec` was hidden with `display: none !important` across all right-panel tabs because `css/app.css` line 583 (`#analysisContent[data-view="yield"] #summarySec>:not(#yieldSec)`) excluded `#whatIfSec`. Options presented:
   1. **(Recommended)** Show `#whatIfSec` on the **Yield** tab only (`#analysisContent[data-view="yield"] #summarySec>:not(#yieldSec,#whatIfSec)`).
   2. Show both `#whatIfSec` and `#rankingSec` on the **Yield** tab.
   3. Show `#whatIfSec` on **Overview** (or both **Overview** and **Yield**).
   Answer: approved (Option 1 — show `#whatIfSec` on the Yield tab only).
