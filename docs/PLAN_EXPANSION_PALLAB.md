# AEOLUS (WindAI) Frontend Expansion Plan — Pallab (PF1–PF2)

> **Owner:** Pallab · **Repo:** `windai-frontend` (static HTML/CSS/vanilla ES modules)  
> **Source of truth:** [AEOLUS_BLUEPRINT_V2.md](AEOLUS_BLUEPRINT_V2.md) (section 7) and [API_CONTRACT_EXPANSION.md](backend/API_CONTRACT_EXPANSION.md)  
> **Active/live base branch:** `dev` (Pallab confirmed `dev` is the priority/live branch; `main`/`origin/main` are behind at `766e37c` / `c48a4f2`)  
> **Context-only docs (never edit):** [PLAN_FRONTEND.md](PLAN_FRONTEND.md), [PROGRESS_FRONTEND.md](PROGRESS_FRONTEND.md)

---

## 1. Fixed Step List (Copied As Given — Do Not Add, Drop, or Reorder)

**Common to both steps:**
- Read the named sections of `docs/AEOLUS_BLUEPRINT_V2.md` first.
- The backend contract is in `docs/backend/API_CONTRACT_EXPANSION.md` (copied from the backend repo). If that file is missing or does not list the endpoint you need, stop and tell Pallab; do not guess the contract.
- Use `js/api.js` and its configurable base URL; add no framework and no new library.
- Put new code in a new file under `js/features/` and wire it in with the smallest possible change to existing files.
- Never inject model or API text as HTML; use `textContent` or the existing safe rendering (`escapeHtml` / `marked` + `DOMPurify` with forbidden tags).
- Never hard-code secrets or tokens.
- No Postman work in this repo.
- The landing page at `/` (`index.html`, `js/demo-form.js`, `js/faq-bot.js`, `css/faq-bot.css`) is finished and frontend-only: do not touch it.

### Step List
1. **PF1: Advisor panel, execution trace, financial results, Download report PDF** (`branch: feat/advisor-panel`) — Blueprint section 7 (PF1)
   - A question box and site selection (reuse the existing site selector where possible).
   - Execution trace built ONLY from the response's `actions`: pending while waiting, then completed, failed or skipped.
   - Technical results with physics and ML side by side, the `EXTRAPOLATING` badge, and the disclaimer always visible.
   - Financial results (LCOE and NPV in BDT) for both physics and ML, with the assumptions shown and the label `"illustrative assumption, not Bangladesh market data"`.
   - The answer text, in English or Bangla according to the language the user chose.
   - `"Download report (PDF)"` button: opens the browser print dialog with a clean print stylesheet (Save as PDF). No new library. Extend the existing report view with the advisor's report sections when an advisor result exists; the existing report must keep working when there is none.
   - Handle: waking server (existing banner), 429 rate limit, expired token (existing refresh), empty and error states. No retry loops.
   - Checks: `node --check` on every JS file; show Pallab exactly how to test it in the browser against the local backend, and that `/dashboard` still loads and refreshes.

2. **PF2: Forecast panel** (`branch: feat/forecast-panel`) — Blueprint section 7 (PF2)
   - Panel in the selected-site view: 24, 48 and 72 hour control; wind speed chart and estimated generation chart with units labelled; total expected energy; forecast source and generated-at time; stale flag; assumptions popover; loading, no-data and error states.
   - Selecting another site reloads the forecast for that site.
   - Use the same charting approach the dashboard already uses (inspect first). Label values as estimates and show the disclaimer.
   - Checks: `node --check` on every JS file; browser test steps; the dashboard stays usable when the forecast fails.

---

## 2. Facts Found by Inspection (`dev` at `5497505`)

- **Repo & runtime:** Plain static HTML/CSS/vanilla ES modules (`index.html`, `AeolusAi.html`, `css/app.css`, `js/api.js`, `js/app.js`, `js/app-2.js`, `js/app-3.js`, 7 modules in `js/features/`, `dev-server.mjs`, `package.json`, `vercel.json`). `npm run dev` runs `node dev-server.mjs` on port `5500` and mirrors `vercel.json` rewrites (`/dashboard` and `/dashboard/` -> `/AeolusAi.html`). Installed Node.js is `v24.18.0`. Baseline `node --check` passes across all 13 existing `.js` files under `js/`. No automated test files currently exist in the repo.
- **CDN libraries already loaded in `AeolusAi.html`:** MapLibre GL `4.7.1`, Three.js `0.160.0`, Lucide `0.460.0`, KaTeX `0.16.22`, Marked `12.0.2`, DOMPurify `3.2.6`, and PDF.js (loaded on demand inside `js/app.js`). Zero charting libraries (no Chart.js, D3, or ECharts).
- **API client (`js/api.js`):** Exports `Api`, `ApiError`, `API_CONFIG`, `resolveApiBase`, `formatHttpError`. Configurable base URL priority: `AEOLUS_CONFIG.apiBase` -> `<meta name="aeolus-api-base">` -> `sessionStorage['aeolusApiBase']` -> `http://localhost:8000/api/v1` on `localhost`/`127.0.0.1`, or `https://aeolus-api.onrender.com/api/v1` otherwise. Tokens live in `sessionStorage['aeolusSession']` with single-flight `POST /auth/refresh` on `401`; waking-server status emits after `4000ms` (`#wakingBanner`); header timeout is `125000ms`; `Retry-After` is parsed on `429`.
- **Dashboard layout & hooks (`AeolusAi.html`, `css/app.css`, `js/app.js`):**
  - Right rail `#analysisTabs` buttons (`data-analysis-tab`): `overview`, `wind`, `yield`, `finance`, `#reportRailBtn`, `assistant`. `activateAnalysisTab()` (`js/app.js:4416`) toggles `#analysisContent` (`data-view`), `#summarySec`, `#windSec`, and `#assistantSec`.
  - Exposed globals and store events (`js/app.js`): `window.app`, `window.store` (`store.site()`, `store.sites`, `store.selSite`, `store.on`), `app.siteSync.getRemoteId(id)`, `app.siteSync.isPending(id)`, `app.capacityMW(site)`; events `site:selected`, `sites`, `sites:synced`, `turbine:moved`, `ui:sites`, and `ui:dashboard` (`{ site, view, el }`).
  - Existing `#financeSec` (`js/features/finance.js`) is a client-side USD estimator; it stays untouched and visually distinct from Advisor BDT financial results.
  - Landing page (`index.html`, `js/demo-form.js`, `js/faq-bot.js`, `css/faq-bot.css`) is finished and frontend-only; do not touch.
- **Report & print-to-PDF (`AeolusAi.html`, `js/app.js`, `js/features/polish-demo.js`):**
  - `#reportDialog` (`#dashboardView` -> `#dashboardContent`) emits `ui:dashboard` whenever a view renders (`yield-panel.js` and `ai-summary.js` subscribe to inject panels).
  - `js/features/polish-demo.js` adds `#f7PrintReportBtn` (**Print / Save PDF**) to `#reportDialog` and exports `buildPrintableReportHtml(...)` with a clean light-background print stylesheet, UTF-8 Bengali font stack (`"IBM Plex Sans", "Noto Sans Bengali", "Nirmala UI", ...`), `@page` margin rules, `@media print` fallback, and mandatory `"demo screening data, not bankable"` header/footer.
- **Charting approach (`js/app.js`, `css/app.css`):**
  - Hand-crafted inline `<svg viewBox="...">` inside `.chart` containers (`windChart()` at `js/app.js:4038`, `dashboardMonthChart()` at `js/app.js:2945`) styled with existing CSS variables (`--chart-grid`, `--muted`, `--text`, `--accent`, `--warn`, `--panel`, `IBM Plex Mono`).
  - `#windSec` currently contains `<div id="windResourceSec"></div>` (F2 ERA5 resource), `<div id="windReadout"></div>`, `<div id="windControls"></div>`, and `<div id="windCharts"></div>` (legacy browser-direct 48h Open-Meteo driving 3D wind playback — keep intact).
- **Backend contract:** `docs/backend/API_CONTRACT_EXPANSION.md` is verified against live FastAPI `/openapi.json` for `POST /api/v1/advisor` (PB1–PB3) and `GET /api/v1/sites/{site_id}/forecast` (PB4).

---

## 2.1 Finalized Decisions (Approved by Pallab)

1. **PF1 Advisor placement:** Use a **mode switch (`Chat | Advisor`) inside the existing AI tab (`#assistantSec`)**, beside Chat, with **zero edits to `js/app.js`**. Chat remains the default mode, and switching back to Chat leaves it exactly as it is today. Do **not** add a new tab in `#analysisTabs`. Edit existing HTML/JS only as much as the switch itself needs, and list those exact lines for Pallab before changing them during PF1.
2. **PF1 Financial assumptions:** After the first run, display the echoed assumptions. Add a collapsed **"Edit assumptions and re-run"** section with the 7 numeric fields prefilled from the echoed values. Send **only the fields the user changed** in `assumptions`. The backend is the authority on valid ranges: show its error message, and use browser-side limits only for convenience. Perform **no financial calculation in the browser**. Keep `"illustrative assumption, not Bangladesh market data"` next to the values.
3. **PF1 `"Download report (PDF)"` button:** Keep the button text **`"Download report (PDF)"`**. Clicking it opens `#reportDialog` (already extended with the advisor's `report.sections` via `ui:dashboard` and its existing **Print / Save PDF** flow). Do **not** trigger `window.print()` directly on the dashboard. The existing report must still work unchanged when no advisor result exists.
4. **PF2 Forecast placement & title:** Place `<div id="windForecastSec"></div>` inside `#windSec` directly below `#windResourceSec`. Change nothing in `#windReadout`, `#windControls`, `#windCharts`, or the 3D wind playback. Label the panel clearly as **`"Forecast (Open-Meteo)"`** so it is not confused with the playback.
5. **Unit tests (`tests/*.test.mjs`):** `node --test` files in `tests/*.test.mjs` are approved in addition to `node --check`. Rules: no new dependency, no `package.json` changes, test **pure logic only** (building trace rows, formatting, assumption-override diffing, error classification, SVG builders), no DOM, no restructuring existing code to make it testable, and no changing how the browser loads scripts. If a feature file is a classic script, use a guarded export such as `if (typeof module !== 'undefined') module.exports = ...` (ES modules in `js/features/` already use named exports). Report the pass count.
6. **Git workflow (`dev`):** Branch PF1 and PF2 from the latest **`dev`**. `dev` is confirmed as the live branch on Vercel and the integration branch for this repo. Run `git fetch origin` first; if `dev` has uncommitted or unpushed work, stop and tell Pallab. Open all pull requests into `dev`, not `main`.

---

## 3. Step PF1 — Advisor Panel, Execution Trace, Financial Results, Download Report PDF

- **Goal:** Build the Advisor panel in the dashboard consuming `POST /api/v1/advisor`, displaying question input, site selection, honest execution trace built from `actions[]`, side-by-side technical (physics + ML + `EXTRAPOLATING` badge) and financial (BDT LCOE & NPV + echoed assumptions + `"illustrative assumption, not Bangladesh market data"`) results, EN/BN answer text, mandatory `"demo screening data, not bankable"` disclaimer, and a **"Download report (PDF)"** button using the browser print dialog / clean print stylesheet while extending `#reportDialog` (`#dashboardView`) with `report.sections` when an advisor result exists (and keeping existing reports working when none exists).
- **Branch name:** `feat/advisor-panel` (branch from latest `dev` after `git fetch origin`; open PR into `dev`)
- **Files likely touched (verified):**
  - **New:** `js/features/advisor-panel.js` (ES module, scoped `<style id="aeolus-pf1-styles">`, pure exported helpers + DOM mount).
  - **Minimal wiring:** `AeolusAi.html` (add minimal `Chat | Advisor` mode switch + Advisor container inside `#assistantSec` and `<script type="module" src="/js/features/advisor-panel.js"></script>`; exact lines to be listed for Pallab before editing).
  - **Explicitly untouched:** **Zero edits to `js/app.js`**, `#analysisTabs`, `#financeSec` (`js/features/finance.js`), `js/api.js`, `css/app.css`, and the landing page (`index.html`, `js/demo-form.js`, `js/faq-bot.js`, `css/faq-bot.css`).
  - **Conditional print styling (unverified until PF1 implementation):** `js/features/polish-demo.js` ONLY if shared `.pf1-*` print rules cannot be supplied cleanly from `advisor-panel.js` / `#reportDialog` (prefer zero edits to `polish-demo.js` if possible).
  - **Unit tests (pure logic only, no DOM, no `package.json` changes):** `tests/advisor-panel.test.mjs` (zero-dependency Node built-in `node --test`).
- **API & UI Contract (from `docs/backend/API_CONTRACT_EXPANSION.md`):**
  - **Endpoint:** `POST /api/v1/advisor` (Bearer JWT via `Api.post('/advisor', payload, { signal, context: 'chat' })`; `CHAT_RATE_LIMIT` default `20/minute`).
  - **Request (`AdvisorIn`, `additionalProperties: false`):**
    - `question`: string (required, stripped non-empty, `1..1000` chars)
    - `site_ids`: `list[uuid] | null` (optional, max `5` UUIDs; omitted/`null` lets LLM pick from question)
    - `language`: `"en" | "bn" | null` (optional language override; reused EN/BN toggle)
    - `assumptions`: `FinancialAssumptionsOverride | null` (optional partial overrides, `additionalProperties: false`: `capex_bdt_per_mw`, `fixed_opex_bdt_per_mw_year`, `variable_opex_bdt_per_mwh`, `tariff_bdt_per_mwh`, `discount_rate`, `project_life_years`, `degradation_per_year`)
  - **Response (`200 OK`, `AdvisorOut`):**
    - `answer`: string (LLM explanation generated from grounded numbers only)
    - `language`: `"en" | "bn"`
    - `sites[]` (`AdvisorSiteOut`): `site_id`, `name`, `extrapolating`, `technical.{resource, physics, ml}`, `financial.{currency:"BDT", capacity_mw, physics.{lcoe_bdt_per_mwh, npv_bdt, lcoe_note, scenario_label}, ml.{lcoe_bdt_per_mwh, npv_bdt, lcoe_note, scenario_label}, assumptions, assumption_label, ml_caveat, disclaimer}` (or `null` if financial node failed)
    - `ranking[]` (`AdvisorRankingRowOut`): `rank`, `total`, `site_id`, `name`, `sort_metric` (`"physics_cf"`), `physics_aep_mwh`, `physics_cf`, `ml_aep_mwh`, `ml_cf`, `ml_correction_factor`, `extrapolating`, `note`
    - `report` (`AdvisorReportOut`): `language`, `sections[]` (`{key, title, data}` — keys: `site_overview`, `wind_resource`, `yield_comparison`, `financial`, `forecast`, `data_sources`, `limitations`, `disclaimer`, emitted only when data exists), `disclaimer`
    - `actions[]` (`AdvisorActionOut`): `{name, kind: "llm"|"service"|"node", status: "completed"|"failed"|"skipped", summary, duration_ms}`
    - `sources[]`: `string[]`
    - `disclaimer`: `"demo screening data, not bankable"`
  - **UI behavior & safety contract:**
    - **Mode switch in `#assistantSec`:** Render a `Chat | Advisor` mode toggle inside `#assistantSec` beside Chat; **Chat remains the default mode**, and switching back to Chat leaves `#assistantSec` chat UI/history untouched. Reuse the active selected site / existing multi-site context (`aiContext` / `store.sites`) and allow 0–5 site selection (0 selected = let backend LLM pick from question).
    - **Execution trace:** While awaiting `POST /advisor`, show a single honest `"Running advisor workflow…"` pending state (never invent fake per-node progress). On response, render the exact `response.actions[]` list showing `name`, `kind`, `status` (`completed`, `failed`, `skipped`), `summary`, and `duration_ms`.
    - **Technical & Financial cards + Assumptions override:** Render physics and ML side by side (`aep_mwh`, `capacity_factor`, `correction_factor`, `range_cf`, `caveat`), prominent `EXTRAPOLATING` badge when `site.extrapolating === true`, BDT `lcoe_bdt_per_mwh` (showing `lcoe_note` when `null`, e.g. 0 turbines) and `npv_bdt` for both physics and ML, `ml_caveat`, echoed `assumptions` after the first run, `"illustrative assumption, not Bangladesh market data"` next to the values, and `"demo screening data, not bankable"` always visible. Include a collapsed **"Edit assumptions and re-run"** section with the 7 numeric fields prefilled from the echoed values, sending **only changed fields** (no browser-side financial calculation; backend validates ranges and returns errors).
    - **Safe rendering:** Render all model/API strings via `textContent` or `escapeHtml`; for `answer` narrative only, use existing `marked.parse` + `DOMPurify.sanitize(..., { FORBID_TAGS: ['img', 'style', 'form', 'input', 'script', 'iframe'] })` matching `ai-summary.js`.
    - **Report & Print-to-PDF:** Subscribe to `ui:dashboard` on `#reportDialog` (`#dashboardContent`) so when an advisor result exists, its `report.sections` are rendered into `#dashboardView` (omitting missing sections; never inventing `P50`/`P75`/`P90`, `IRR`, or `DSCR`). When no advisor result exists, existing `#reportDialog` views remain completely unchanged. Provide a **`"Download report (PDF)"`** button that opens `#reportDialog` (already extended with `report.sections` and its **Print / Save PDF** flow) — do **not** trigger `window.print()` directly on the dashboard.
    - **Errors & resilience:** Handle signed-out state, `401 NOT_AUTHENTICATED` (existing `Api` refresh + sign-in prompt), `422 VALIDATION_ERROR`, `429 RATE_LIMITED` (`Retry-After` countdown, no automatic retry loops), `502`/`503 CHAT_UNAVAILABLE`, waking-server banner (`Api.onStatus` / `#wakingBanner`), network/timeout errors, and partial per-site failures (`200 OK` with `failed` actions).
- **Tests & checks required:**
  - `node --check` on every `.js` file under `js/`.
  - `node --test tests/advisor-panel.test.mjs` (pure logic only, no DOM, no `package.json` changes) covering payload builder (`question` trim/1000-char bound, `site_ids` dedupe/max 5, `language`, changed-only `assumptions` diffing), trace row normalization, error classifier (`401`, `422`, `429`, `502`, `503`, timeout, network), null-LCOE & `extrapolating` & partial-failure formatting, and XSS escaping. Report the pass count.
  - Browser manual checks against local backend (`http://localhost:8000`) via `npm run dev` (`http://localhost:5500/dashboard`): single-site + multi-site comparison (Cox's Bazar & Teknaf; Sirajganj `EXTRAPOLATING`), EN and BN output, execution trace statuses, BDT LCOE/NPV + assumption labels, Download report (PDF) both with and without an advisor result, `/dashboard` reload/refresh, `429`/error states.
- **Acceptance checks:**
  - All Blueprint section 7 (PF1) & standing rules satisfied: physics + ML always together, `EXTRAPOLATING` badge shown, `"demo screening data, not bankable"` always visible, `"illustrative assumption, not Bangladesh market data"` visible, no retry loops, no new library/framework, landing page untouched, no Postman work in this repo.
- **Risks & dependencies:**
  - *Risks:* Render cold-start latency (`#wakingBanner` + AbortController cancel); `429` shared `20/min` limit with `/chat` (`Retry-After` cooldown); XSS in LLM `answer` or `actions[].summary`; light/dark contrast inside `#rightPanel` and `#reportDialog`; Bengali UTF-8 font rendering in print-to-PDF.
  - *Dependencies:* Backend PB1–PB3 (`POST /api/v1/advisor`) running locally/live, `js/api.js`, `js/features/polish-demo.js` (print styling), `docs/backend/API_CONTRACT_EXPANSION.md`.

---

## 4. Step PF2 — Forecast Panel

- **Goal:** Add the site wind & generation Forecast panel in the selected-site wind view (`#windSec`) consuming `GET /api/v1/sites/{site_id}/forecast?hours=24|48|72`, built with the dashboard's existing vanilla inline `<svg>` charting approach, showing 24/48/72h selector, wind speed and estimated generation charts with units labelled as estimates, total expected energy, `forecast_source`, `generated_at`, `stale` flag, assumptions popover, disclaimer, and resilient error/no-data states so the dashboard stays usable when forecast fails.
- **Branch name:** `feat/forecast-panel` (branch from latest `dev` after `git fetch origin`; open PR into `dev`)
- **Files likely touched (verified):**
  - **New:** `js/features/forecast-panel.js` (ES module, scoped `<style id="aeolus-pf2-styles">`, pure SVG builders + error classifier + DOM mount).
  - **Minimal wiring:** `AeolusAi.html` (add `<div id="windForecastSec"></div>` inside `#windSec` directly below `#windResourceSec` and `<script type="module" src="/js/features/forecast-panel.js"></script>`).
  - **Explicitly untouched:** `js/app.js`, `css/app.css`, `js/api.js`, `js/features/sites-resource.js`, `#windReadout`, `#windControls`, `#windCharts`, 3D wind playback, and landing page files.
  - **Unit tests (pure logic only, no DOM, no `package.json` changes):** `tests/forecast-panel.test.mjs` (zero-dependency Node built-in `node --test`).
- **API & UI Contract (from `docs/backend/API_CONTRACT_EXPANSION.md`):**
  - **Endpoint:** `GET /api/v1/sites/{site_id}/forecast?hours=24|48|72` (Bearer JWT, owner-scoped).
  - **Response (`200 OK`, `SiteForecastOut`):**
    - `site_id`, `forecast_source`, `generated_at` (UTC ISO-8601), `forecast_hours` (`24 | 48 | 72`), `wind_height_m` (`10 | 80 | 120 | 180`), `hub_height_m`, `height_difference_m`, `turbine_class_id`, `n_turbines`, `rated_capacity_kw`, `assumptions` (`string[]`), `series[]` (`{timestamp, wind_speed_ms, wind_direction_deg, estimated_power_kw, interval_energy_kwh}`), `total_estimated_energy_kwh`, `estimated_capacity_factor` (`number | null`), `stale` (`boolean`), `disclaimer` (`"demo screening data, not bankable"`).
  - **UI & Error Contract:**
    - Panel heading clearly labelled **`"Forecast (Open-Meteo)"`** inside `#windForecastSec` (directly below `#windResourceSec`, leaving `#windReadout`, `#windControls`, `#windCharts`, and 3D playback untouched).
    - `24 h` / `48 h` / `72 h` segmented control (default `24`).
    - Two inline `<svg>` charts matching `.chart` (`js/app.js:4038` style):
      1. Forecast wind speed (`m/s`) at `wind_height_m` vs UTC time.
      2. Estimated farm generation (`kW` or `MW`, with interval `kWh` hover/summary) clearly labelled as an estimate from the generic power curve.
    - Summary metrics: `total_estimated_energy_kwh` (with MWh equivalent when large), `estimated_capacity_factor` (or `"N/A (0 turbines)"` when `null`), `n_turbines × turbine_class_id`, `wind_height_m` vs `hub_height_m` (`height_difference_m`).
    - Attribution & freshness: `forecast_source`, formatted `generated_at` UTC timestamp, and prominent `STALE CACHE` warning badge/banner when `stale === true` (never labelled live).
    - **Assumptions popover:** Native HTML `popover` (matching `#settingsMenu` pattern in `AeolusAi.html`) or toggleable detail card listing all `assumptions[]` strings (including no silent vertical shear scaling).
    - Mandatory `"demo screening data, not bankable"` disclaimer always visible.
    - Reloads automatically on `site:selected` and `sites:synced` (for `location`, `model`, `count`, `layout` changes), aborting stale requests via `AbortController` + sequence counter.
    - Error/empty states keeping the rest of the dashboard usable: signed-out/sample site, pending sync, `401`, `404 SITE_NOT_FOUND`, `422 VALIDATION_ERROR` / `FORECAST_MISSING_COORDINATES` / `FORECAST_MISSING_POWER_CURVE`, `503 FORECAST_UNAVAILABLE`, `429`, waking-server/timeout/network errors, empty `series[]`. No retry loops.
- **Tests & checks required:**
  - `node --check` on every `.js` file under `js/`.
  - `node --test tests/forecast-panel.test.mjs` (pure logic only, no DOM, no `package.json` changes) for query builder (`24|48|72` validation), inline SVG chart builders (normal series, single-point/0-kW/empty series), `estimated_capacity_factor: null`, `stale: true` formatting, error classifier (`401`, `404`, `422` missing coords/power curve, `503 FORECAST_UNAVAILABLE`, network/timeout), and HTML escaping. Report the pass count.
  - Browser manual checks against local backend (`http://localhost:8000`): switch 24/48/72h, switch sites (confirm reload and abort of previous request), open Assumptions popover, simulate/verify `503`/offline failure and verify map, 3D scene, and other tabs stay usable, verify `/dashboard` reload.
- **Acceptance checks:**
  - All Blueprint section 7 (PF2) & standing rules satisfied: units labelled, values labelled as estimates, disclaimer always visible, existing inline SVG charting approach, no framework/new library, dashboard stays usable on failure, landing page untouched, no Postman work in this repo.
- **Risks & dependencies:**
  - *Risks:* Rapid site/hour switching race conditions (`AbortController` + sequence guard); `0`-turbine sites returning `estimated_capacity_factor: null` and flat `0 kW` series; long `forecast_source` / `assumptions[]` overflowing narrow panel; Open-Meteo `503` outage; visual confusion between backend power-curve `#windForecastSec` and legacy browser-side `#windCharts` (3D playback wind).
  - *Dependencies:* Backend PB4 (`GET /api/v1/sites/{site_id}/forecast`) running locally/live, `js/api.js`, `docs/backend/API_CONTRACT_EXPANSION.md`.
