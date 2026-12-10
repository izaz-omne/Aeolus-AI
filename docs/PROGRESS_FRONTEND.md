# AEOLUS (WindAI) Frontend Progress

## Step Checklist
- [x] **F1** — Plan/progress files; repo inspection; API client & auth layer (`js/api.js` + `AeolusAi.html` wiring)
- [x] **F1b** — Mechanical split of `AeolusAi.html` into `/css/app.css`, `/js/app.js`, `/js/app-2.js`, `/js/app-3.js`, and `js/features/` (zero behavior change)
- [x] **F2** — Site selector for the 10 Bangladesh sites + resource panel (mean wind speed, Weibull A & k, quarterly speeds, dominant direction) + disclaimer
- [x] **F3** — Yield panel: physics yield and ML-corrected yield side by side, range, `extrapolating` warning badge, disclaimer
- [x] **F4** — Assistant tab: site-aware chat (`site_id`), streamed answers, error states, cited document source names
- [x] **F5** — AI summary with English/Bangla switch + add to browser-generated report section
- [ ] **F6** — Ranking of the 10 sites + non-mutating what-if simulation
- [ ] **F7** — Polish and demo prep (loading/empty states, mobile check, consistent labels, 3-minute demo path, final live Vercel test)

## Manual Tasks (Pallab Only)
- [x] Copy `FRONTEND_CHANGES.md` and `TEAM_MANUAL.md` from the backend repo into `docs/backend/` (needed before starting F2)
- [ ] Push each step branch (`git push -u origin <branch>`)
- [ ] Merge PRs into `main`
- [ ] Confirm Vercel project Git settings deploy from `main`
- [ ] Test on the live Vercel site (`https://aeolusai.vercel.app/dashboard`) after merge
- [ ] (Optional for local dev / preview testing against Render) Add `http://localhost:5500` or Vercel preview origin to backend `CORS_ORIGINS`
- [ ] Inspect `GET /api/v1/sites` in Postman after signing in and delete any of the 5 `DEFAULT_SITES` dummy names (`Kutubdia Coast (study)`, `Bay of Bengal Offshore (study)`, `Rangpur Plains (study)`, `Kuakata Coast (study)`, `Sonagazi, Feni (study)`) if created by earlier login runs

### F5 Bilingual AI Executive Summary & Report Integration
- **Feature Module & Minimal HTML Wiring:**
  - Created `js/features/ai-summary.js` (loaded after `/js/features/assistant-chat.js` in `AeolusAi.html`) with scoped styles injected once under `#aeolus-f5-styles` using existing theme CSS variables (plus local dark-surface variable overrides on `.f5-report-summary` so `#reportDialog` remains legible regardless of app light/dark theme).
  - Added minimal DOM container `<div id="aiSummarySec"></div>` inside `#summarySec` and `<script type="module" src="/js/features/ai-summary.js"></script>` in `AeolusAi.html`. `css/app.css`, `js/api.js`, `js/app.js`, `js/app-2.js`, `js/app-3.js`, and F2–F4 feature files (`sites-resource.js`, `yield-panel.js`, `assistant-chat.js`) remain untouched.
- **Bilingual AI Executive Summary (`POST /api/v1/sites/{site_id}/summary`):**
  - Adds an **English / বাংলা** toggle (`language`: `"en"` | `"bn"`) and on-demand **Generate / Refresh / Cancel** controls in `#aiSummarySec` (Site overview tab) and `.f5-report-summary` (`#dashboardView` `overview` view inside `#reportDialog`), sharing state and a per-site/config/language cache (`remoteId:model:count:lat,lon:lang`) to avoid redundant calls against the `20/min` rate limit.
  - Renders `summary` as sanitized Markdown via `marked` + `DOMPurify` (with UTF-8 Bengali font stack and `lang="bn"` spacing), `model_used` badge, site/resource reference strip, every string item in `warnings[]` (`string[]`), embedded side-by-side `physics_yield` (`Conservative Lower Estimate`) and `ml_yield` (`Upper-range scenario learned from US wind farms`) with `EXTRAPOLATING` banner/badge when `ml_yield.extrapolating === true`, `n_turbines === 0` handling, and mandatory `disclaimer` (`"demo screening data, not bankable"`).
  - Handles signed-out/sample site, pending `SiteSync` (`syncing`), stale-after-edit banner, loading/waking server, `401` (closes `#reportDialog` before opening `#settingsMenu` popover), `404`, `422`, `429` (`Retry-After` countdown timer), `502`/`503 CHAT_UNAVAILABLE`, timeout, and network errors cleanly without breaking other tabs or the report dialog.

---

## Decisions and Findings

### F1 Codebase Inspection
- **Stack & layout:** Plain static HTML/CSS/vanilla ES modules (`index.html`, `AeolusAi.html`, `dev-server.mjs`, `vercel.json`, `package.json`). No bundler, React, or framework. `dev-server.mjs` serves the repo on port `5500` and mirrors `vercel.json` rewrites (`/dashboard` and `/dashboard/` -> `/AeolusAi.html`).
- **Pre-existing API & auth handling:**
  - `AeolusAi.html` previously contained an inline `Api` IIFE (`HOSTED_API_BASE = 'https://aeolus-api.onrender.com/api/v1'`, `API_BASE` switching to `http://localhost:8000/api/v1` on localhost), storing `{ accessToken, refreshToken }` in `sessionStorage['aeolusSession']`.
  - Had single-flight `/auth/refresh` on `401`, `POST /auth/login` in the Settings popover (`#settingsMenu`), and `POST /auth/logout`.
  - **Gaps fixed in F1:** Extracted API client into `/js/api.js`; made base URL configurable (`AEOLUS_CONFIG.apiBase`, `<meta name="aeolus-api-base">`, `sessionStorage['aeolusApiBase']`, or hostname default); fixed `Api.fetch` header merging (no longer overwrites `options.headers` or sends `Authorization: Bearer undefined` when signed out); added waking-server status tracking (`>4s` to headers shows `#wakingBanner` + login status message, `125s` header timeout that clears once headers arrive so SSE streams stay open); added structured `ApiError` and friendly status handling for `401`, `404`, `422` (FastAPI `detail` + custom `error.details.fields`), `429` (`Retry-After` + login 5/min message), `503` (including `chat`-specific unavailable message), `502`/`504`; added top-bar `#authStatusBtn` pill and `GET /auth/me` user hydration.
- **Dummy / Client-Only Data Inventory (To Be Replaced in Later Steps):**
  1. `DEFAULT_SITES` (5 hardcoded Bangladesh study sites in `AeolusAi.html`: Kutubdia Coast, Bay of Bengal Offshore, Rangpur Plains, Kuakata Coast, Sonagazi Feni) -> **Fixed before F2:** disabled `SiteSync.load()` auto-creation on the backend; `DEFAULT_SITES` are now strictly offline/signed-out sample sites (`isSample: true`) labeled in `#sitesSec` via `SiteSync.mode` (`sample` / `loading` / `live` / `offline-fallback`). Signing in loads the real backend sites from `GET /sites` only. **F2** will integrate the 10 seeded Bangladesh site selector / reference metadata.
  2. Wind Conditions (`windReadout`, `windCharts`, `PROVIDERS.wind`) -> currently only fetches 48-hour Open-Meteo forecasts (`api.open-meteo.com`). **F2** will add the long-term backend resource panel (`GET /sites/{id}/resource`) with mean wind speed, Weibull A & k, quarterly speeds, dominant direction, and disclaimer.
  3. Yield & Assessment Report (`#summarySec`, `renderAssessmentDashboard` in `#dashboardView` inside `#reportDialog`) -> `10-year AEP analysis` and `Climate adjustment` sections are currently hardcoded `"Not calculated"` / `"Not available"` placeholders, and instantaneous output uses generic client-side `powerKW()`. **F3** will add live side-by-side physics (`GET /sites/{id}/yield`) and ML-corrected (`GET /sites/{id}/yield/ml`) yields with range, `extrapolating` warning badge, and disclaimer.
  4. Assistant (`Assistant` in `#assistantSec`) -> signed-out mode uses browser-only rule-based `layoutIntent`/`siteQueryIntent`/`answer()`; signed-in mode calls `POST /chat/stream` with `{ messages }` only (no `site_id`, no document source display). **F4** will pass `site_id`, handle 503/429/waking errors cleanly, and show cited document source names.
  5. Executive Summary & Sample PDF (`resolveReportPdf` looks for missing `./AeolusAI_Sample_Report.pdf`, no AI summary) -> **F5** will wire `POST /sites/{id}/summary` (`en`/`bn`) and include it in the browser-rendered `#dashboardView` report.
  6. Site Ranking & What-If -> not present yet. **F6** will wire `GET /reference-sites/rank` and `POST /sites/{id}/what-if`.
  7. `MODELS` (3 generic turbine classes `g36`, `g45`, `g62`) -> already synced from `GET /turbine-classes` when signed in via `SiteSync.load()`.

### F1b Mechanical HTML Split
- **File Layout:**
  - `AeolusAi.html`: HTML markup (`#app` + `#reportDialog`) and `<script type="importmap">` only; links `/css/app.css` and loads `/js/app.js` (`type="module"`), `/js/app-2.js`, and `/js/app-3.js` via absolute `/` paths.
  - `css/app.css`: Verbatim concatenation of the 3 `<head>` `<style>` blocks (variables, dark/light themes, layout, broken-image placeholder, and report modal/PDF viewer styles).
  - `js/api.js`: Existing API client & auth module (from F1).
  - `js/app.js`: Verbatim main application ES module (`Store`, `MapView`, `SceneView`, `SiteSync`, `Assistant`, `UI`, report viewer, `boot()`).
  - `js/app-2.js`: Verbatim classic script handling `Escape` key `postMessage` when embedded in an iframe.
  - `js/app-3.js`: Verbatim classic script for the broken-image retry/placeholder handler (`window.__brokenImgHandler`).
  - `js/features/`: Directory for new feature modules (`js/features/*.js`), loaded after `/js/app.js`.
- **Rule from F2 onward:** New feature code goes into `js/features/*.js`, and `AeolusAi.html` receives only minimal edits (e.g., a `<script>` tag and a container element).

### F2 Bangladesh Site Selector & Wind Resource Panel
- **Feature Module & Minimal Hooks:**
  - Created `js/features/sites-resource.js` (loaded after `/js/app.js` in `AeolusAi.html`) with scoped styles injected once under `#aeolus-f2-styles` using existing theme CSS variables.
  - Added minimal containers in `AeolusAi.html` (`#siteExtrasSec` in the left panel, `#windResourceSec` in `#windSec`) and minimal hooks in `js/app.js` (`warnings` preservation in `SiteSync.load`/`push`, `sites:synced` event emission, `SiteSync.getRemoteId` / `isPending`, `ui:sites` emission in `UI.sites()`, and `app.siteSync` exposure in `boot()`). `css/app.css`, `js/api.js`, `js/app-2.js`, and `js/app-3.js` remain untouched.
- **10 Bangladesh Sites Selector & Warnings:**
  - Enhances `#sitesSec` with a client-side filter input (`#f2SiteFilter`, shown when `>5` sites), scrollable `.site-list` (`>6` sites), live sync status note when signed in, and inline warning pills (e.g., `OUTSIDE_STUDY_REGION` -> `Outside region` on Sirajganj).
  - `#siteExtrasSec` surfaces full `site.warnings[]` (`code` + `message`) for the active site and provides a collapsible **BD reference sites** browser calling `GET /api/v1/reference-sites?state=BD`, displaying `mean_ws_ms`, `weibull_a`/`weibull_k`, `air_density`, `physics_cf`, `actual_cf` (`"Unlabelled (no measured generation)"` when `null` / `is_labelled === false`), click-to-select matching site, and API `disclaimer`.
- **Long-Term Wind Resource Panel:**
  - `#windResourceSec` fetches `GET /api/v1/sites/{site_id}/resource` (re-fetching on site selection or coordinate relocation sync) and renders `matched_reference` (`name`, `code`, `state`, `distance_m` formatted in `m` / `km`), `mean_ws_ms`, `dominant_dir_deg` (compass dial + 16-point direction), `weibull_a`, `weibull_k`, `monthly_std_ms`, `air_density`, a 4-quarter bar chart (`quarterly_mean_ws.q1`–`q4`), and the mandatory `disclaimer` returned by the API.
  - Clearly separated from the live 48-hour Open-Meteo forecast (`#windReadout`, `#windControls`, `#windCharts`) via a labelled divider, with explicit loading, waking-server, signed-out/sample, `401`, `404`, `429`, timeout, and network error states.

### F3 Yield Screening Panel
- **Feature Module & Minimal Hooks:**
  - Created `js/features/yield-panel.js` (loaded after `/js/features/sites-resource.js` in `AeolusAi.html`) with scoped styles injected once under `#aeolus-f3-styles` using existing theme CSS variables.
  - Added minimal DOM container split in `AeolusAi.html` (`#summarySec` -> `<div id="summaryMain"></div><div id="yieldSec"></div>`) and 2 one-line hooks in `js/app.js` (`UI.summary()` targeting `#summaryMain || #summarySec`, and `ui:dashboard` emission in `renderAssessmentDashboard()`). `css/app.css`, `js/api.js`, `js/app-2.js`, `js/app-3.js`, and `js/features/sites-resource.js` remain untouched.
- **Side-by-Side Physics & ML Screening Yield:**
  - `#yieldSec` fetches `GET /api/v1/sites/{site_id}/yield/ml` on site selection, initial load, and after `sites:synced` (for config, location, radius, count, turbine class, or turbine move updates), cached by remote site ID, turbine class, turbine count, and rounded coordinates.
  - Always renders **Physics screening** (`Conservative Lower Estimate`: `physics_aep_mwh`, `physics_cf`) side by side with **ML upper-range** (`Upper-range scenario learned from US wind farms`: `corrected_aep_mwh`, `corrected_cf`, `factor`, `range_cf.low`–`range_cf.high`), plus a visual CF spread bar, `n_turbines × turbine_class_id` (`rated_power_kw`), `matched_reference`, `mean_ws_ms`, `model` provenance (`trained_on`, `physics_mae_cf`, `loo_mae_cf`), `caveat`, and mandatory `disclaimer`.
  - Handles `extrapolating === true` with a prominent `EXTRAPOLATING` warning banner (`role="alert"`) and card badge, handles `n_turbines === 0` explicitly (`0 MWh/yr` with per-turbine CF note), and handles signed-out/sample, `syncing`, `loading` (with waking-server message), `401`, `404`, `422`, `429`, timeout, and network error states.
- **Report Dialog Integration:**
  - Subscribes to `ui:dashboard` inside `#reportDialog` (`#dashboardContent`) to render the side-by-side screening yield panel on the `10-year AEP analysis` (`aep`) view and live `overview` view while leaving bankable P50/P75/P90 exceedance fields unpopulated.

### F4 Site-Aware Assistant Chat & RAG Docs Search
- **Feature Module & Minimal Hooks:**
  - Created `js/features/assistant-chat.js` (loaded after `/js/features/yield-panel.js` in `AeolusAi.html`) with scoped styles injected once under `#aeolus-f4-styles` using existing theme CSS variables.
  - Added minimal containers in `AeolusAi.html` (`#aiSiteContextBar`, `#aiDocsDrawer`, `#aiDisclaimerStrip` inside `#assistantSec`) and minimal signed-in delegation hooks inside `Assistant` and `boot()` (`app.assistant = Assistant`) in `js/app.js`. Signed-out built-in planning guide remains completely intact. `css/app.css`, `js/api.js`, `js/app-2.js`, `js/app-3.js`, `js/features/sites-resource.js`, and `js/features/yield-panel.js` remain untouched.
- **Site-Aware Chat (`POST /api/v1/chat/stream`):**
  - Routes all signed-in Assistant queries directly to `POST /api/v1/chat/stream` (bypassing client-side `layoutIntent`/`siteQueryIntent` interception so backend tools run on real DB data) with `site_id` set to the active backend site UUID (omitted when no saved site UUID is active) and `messages` capped to `1..50` items (`1..8000` chars).
  - Preserves adaptive SSE character pacing, smart auto-scroll, `Stop` abort handling, and throttled `marked` + `DOMPurify` + `katex` rendering while displaying `"Checking site data…"` / `"Checking site data & methodology…"` and waking-server indicators prior to the first `token`.
  - Handles `401` (preserves input + **Sign in** button), `404` (**Retry without site context** / **Retry**), `422`, `429` (`Retry-After` countdown + **Retry**), `502`/`503` (`CHAT_UNAVAILABLE` without crashing), timeout, and network errors cleanly, plus a screening disclaimer strip in `#aiDisclaimerStrip`.
- **Cited Document Sources & RAG Search (`GET /api/v1/docs/search`):**
  - Extracts cited `.md` filenames (e.g., `05_data_notes_and_caveats.md`) from streamed answers and renders clickable source chips below the bubble that open `#aiDocsDrawer` and query `GET /api/v1/docs/search?q=&limit=4`.
  - Renders retrieved chunks with `source`, similarity `score`, sanitized Markdown (`marked` + `DOMPurify`), `"Ask in chat"` shortcuts, empty-result handling, and graceful `503 RAG_UNAVAILABLE` handling.

### F5 Bilingual AI Executive Summary & Report Integration
- **Feature Module & Minimal HTML Wiring:**
  - Created `js/features/ai-summary.js` (loaded after `/js/features/assistant-chat.js` in `AeolusAi.html`) with scoped styles injected once under `#aeolus-f5-styles` using existing theme CSS variables (plus local dark-surface variable overrides on `.f5-report-summary` so `#reportDialog` remains legible regardless of app light/dark theme).
  - Added minimal DOM container `<div id="aiSummarySec"></div>` inside `#summarySec` and `<script type="module" src="/js/features/ai-summary.js"></script>` in `AeolusAi.html`. `css/app.css`, `js/api.js`, `js/app.js`, `js/app-2.js`, `js/app-3.js`, and F2–F4 feature files (`sites-resource.js`, `yield-panel.js`, `assistant-chat.js`) remain untouched.
- **Bilingual AI Executive Summary (`POST /api/v1/sites/{site_id}/summary`):**
  - Adds an **English / বাংলা** toggle (`language`: `"en"` | `"bn"`) and on-demand **Generate / Refresh / Cancel** controls in `#aiSummarySec` (Site overview tab) and `.f5-report-summary` (`#dashboardView` `overview` view inside `#reportDialog`), sharing state and a per-site/config/language cache (`remoteId:model:count:lat,lon:lang`) to avoid redundant calls against the `20/min` rate limit.
  - Renders `summary` as sanitized Markdown via `marked` + `DOMPurify` (with UTF-8 Bengali font stack and `lang="bn"` spacing), `model_used` badge, site/resource reference strip, every string item in `warnings[]` (`string[]`), embedded side-by-side `physics_yield` (`Conservative Lower Estimate`) and `ml_yield` (`Upper-range scenario learned from US wind farms`) with `EXTRAPOLATING` banner/badge when `ml_yield.extrapolating === true`, `n_turbines === 0` handling, and mandatory `disclaimer` (`"demo screening data, not bankable"`).
  - Handles signed-out/sample site, pending `SiteSync` (`syncing`), stale-after-edit banner, loading/waking server, `401` (closes `#reportDialog` before opening `#settingsMenu` popover), `404`, `422`, `429` (`Retry-After` countdown timer), `502`/`503 CHAT_UNAVAILABLE`, timeout, and network errors cleanly without breaking other tabs or the report dialog.

---

## Open Questions
1. ~~`docs/backend/FRONTEND_CHANGES.md` and `docs/backend/TEAM_MANUAL.md` are not in the repo yet — Pallab needs to copy them into `docs/backend/` before F2 so F2–F6 never guess API field names.~~ **Resolved:** Both docs are now in `docs/backend/`, and every F2–F6 endpoint was verified read-only against live `https://aeolus-api.onrender.com/openapi.json` and recorded under `## Verified endpoints` in `docs/PLAN_FRONTEND.md`.
2. ~~Once the 10 seeded BD sites are integrated in F2, should `SiteSync.load()` stop auto-creating the 5 `DEFAULT_SITES` via `POST /sites` when signed in?~~ **Resolved (pre-F2):** Auto-creation disabled; `DEFAULT_SITES` are kept solely as labeled offline/signed-out sample sites.
3. Does Render's `CORS_ORIGINS` only allow `https://aeolusai.vercel.app`, or also Vercel preview deployment URLs (`https://*.vercel.app`)?

### F5 Bilingual AI Executive Summary & Report Integration
- **Feature Module & Minimal HTML Wiring:**
  - Created `js/features/ai-summary.js` (loaded after `/js/features/assistant-chat.js` in `AeolusAi.html`) with scoped styles injected once under `#aeolus-f5-styles` using existing theme CSS variables (plus local dark-surface variable overrides on `.f5-report-summary` so `#reportDialog` remains legible regardless of app light/dark theme).
  - Added minimal DOM container `<div id="aiSummarySec"></div>` inside `#summarySec` and `<script type="module" src="/js/features/ai-summary.js"></script>` in `AeolusAi.html`. `css/app.css`, `js/api.js`, `js/app.js`, `js/app-2.js`, `js/app-3.js`, and F2–F4 feature files (`sites-resource.js`, `yield-panel.js`, `assistant-chat.js`) remain untouched.
- **Bilingual AI Executive Summary (`POST /api/v1/sites/{site_id}/summary`):**
  - Adds an **English / বাংলা** toggle (`language`: `"en"` | `"bn"`) and on-demand **Generate / Refresh / Cancel** controls in `#aiSummarySec` (Site overview tab) and `.f5-report-summary` (`#dashboardView` `overview` view inside `#reportDialog`), sharing state and a per-site/config/language cache (`remoteId:model:count:lat,lon:lang`) to avoid redundant calls against the `20/min` rate limit.
  - Renders `summary` as sanitized Markdown via `marked` + `DOMPurify` (with UTF-8 Bengali font stack and `lang="bn"` spacing), `model_used` badge, site/resource reference strip, every string item in `warnings[]` (`string[]`), embedded side-by-side `physics_yield` (`Conservative Lower Estimate`) and `ml_yield` (`Upper-range scenario learned from US wind farms`) with `EXTRAPOLATING` banner/badge when `ml_yield.extrapolating === true`, `n_turbines === 0` handling, and mandatory `disclaimer` (`"demo screening data, not bankable"`).
  - Handles signed-out/sample site, pending `SiteSync` (`syncing`), stale-after-edit banner, loading/waking server, `401` (closes `#reportDialog` before opening `#settingsMenu` popover), `404`, `422`, `429` (`Retry-After` countdown timer), `502`/`503 CHAT_UNAVAILABLE`, timeout, and network errors cleanly without breaking other tabs or the report dialog.

---

## Last Step Summary
- **Step F5 (on branch `f5-ai-summary`):**
  - Created `js/features/ai-summary.js` implementing bilingual (`"en"` | `"bn"`) `POST /api/v1/sites/{site_id}/summary` generation, English / বাংলা toggle, shared per-site/config/language caching, sanitized Markdown rendering (`marked` + `DOMPurify`) with Bengali UTF-8 font styling, `model_used` badge, `warnings[]` (`string[]`) list, embedded side-by-side `physics_yield` and `ml_yield` cards (`EXTRAPOLATING` warning banner/badge when `ml_yield.extrapolating === true`, `n_turbines === 0` notice), mandatory API `disclaimer`, and `#dashboardView` (`overview` view) integration inside `#reportDialog` with full error/cooldown/waking/signed-out states.
  - Added `<div id="aiSummarySec"></div>` inside `#summarySec` and `<script type="module" src="/js/features/ai-summary.js"></script>` in `AeolusAi.html`; left `css/app.css`, `js/api.js`, `js/app.js`, `js/app-2.js`, `js/app-3.js`, and F2–F4 modules untouched.
  - Verified with `node --check js/features/ai-summary.js`, Node ESM unit assertions covering all exported F5 helpers (`isUuid`, `normalizeLanguage`, `buildSummaryPayload`, `normalizeWarnings`, `renderSummaryMarkdown`, `classifySummaryError`, `buildSummaryMarkup` for Cox's Bazar EN, Sirajganj BN + `extrapolating: true` + `n_turbines: 0` + `warnings[]`, and XSS sanitization), `dev-server.mjs` HTTP `200` checks for `/dashboard` and `/js/features/ai-summary.js`, and live Chrome end-to-end verification against the local backend (`http://localhost:8000`): verified signed-out `#aiSummarySec` & `#reportDialog` (`Sign in` inside `#reportDialog` closes dialog and opens `#settingsMenu`), Cox's Bazar `POST /api/v1/sites/{id}/summary` `200` in `"en"` (`model_used: openai/gpt-oss-120b`, Markdown, side-by-side Physics + ML cards, disclaimer) and `"bn"` (clean Bengali UTF-8 rendering + cache hit back to `"en"` with 0 extra POSTs), `#dashboardView` Overview `.f5-report-summary` sync + language toggle, Sirajganj `warnings[]` + `EXTRAPOLATING` banner/pill + side-by-side yield + disclaimer, and Light/Dark theme contrast (zero uncaught JS errors; confirmed F4 Assistant mounts cleanly on fresh reload).
- **Step F4 (on branch `f4-site-aware-chat`):**
  - Created `js/features/assistant-chat.js` implementing signed-in site-aware `POST /api/v1/chat/stream` (`site_id` UUID injection, `1..50` / `1..8000` message capping, SSE `thinking`/`token`/`error`/`[DONE]` parsing, `"Checking site data…"` & waking-server pre-token status, Stop/abort, `401`/`404`/`422`/`429` countdown/`502`/`503 CHAT_UNAVAILABLE` error cards, screening disclaimer strip, and clickable cited `.md` source chips) plus the collapsible RAG `GET /api/v1/docs/search?q=&limit=4` Methodology & Docs drawer (`503 RAG_UNAVAILABLE` and empty-results handling).
  - Added minimal `#aiSiteContextBar`, `#aiDocsDrawer`, `#aiDisclaimerStrip`, and `<script>` tag in `AeolusAi.html`, plus minimal `Assistant` delegation hooks (`setSignedInHandler` hoisted to `Assistant` IIFE scope, `app.assistant`) in `js/app.js`.
  - Verified with `node --check` on `js/app.js` and `js/features/assistant-chat.js`, Node unit assertions covering all F4 helpers, `dev-server.mjs` HTTP `200` checks, and live Chrome verification against the local backend (`http://localhost:8000`) with zero JS errors: confirmed `site_id` sent for Cox's Bazar, streamed Markdown yield/caveat table + `.f4-source-chip` pills (`04_ml_correction_model.md`, `05_data_notes_and_caveats.md`), `GET /api/v1/docs/search` (`count: 4`, scored Markdown chunks), and Sirajganj `Outside region` + `Site context: Sirajganj` divider. (Minor UI polish noted for F7: `#f4DocsDrawer` Search button contrast against dark panel background.)
- **Step F3 (on branch `f3-yield-panel`):**
  - Created `js/features/yield-panel.js` implementing the side-by-side Physics Screening Yield (`Conservative Lower Estimate`) and ML-Corrected Upper-Range Scenario (`GET /api/v1/sites/{site_id}/yield/ml`), uncertainty band (`range_cf.low`–`range_cf.high`), CF spread bar, `EXTRAPOLATING` warning banner/badge, `n_turbines === 0` handling, model provenance (`trained_on`, `physics_mae_cf`, `loo_mae_cf`), `caveat`, mandatory API `disclaimer`, and signed-out/syncing/loading/waking/`401`/`404`/`422`/`429`/timeout/network error states.
  - Added minimal `#summaryMain` + `#yieldSec` containers and script tag in `AeolusAi.html`, plus two one-line hooks (`#summaryMain` fallback and `ui:dashboard` event) in `js/app.js`, and wired side-by-side screening yield into `#dashboardView` (`aep` and live `overview` views) without populating bankable P50/P75/P90 fields.
  - Verified with `node --check` on `js/app.js` and `js/features/yield-panel.js`, Node unit assertions covering formatters, CF bar positioning, error classification, Cox's Bazar (`extrapolating: false`), Sirajganj (`extrapolating: true`), `n_turbines: 0`, and XSS escaping, plus `dev-server.mjs` HTTP `200` checks on `/dashboard`, `/js/app.js`, `/js/features/sites-resource.js`, and `/js/features/yield-panel.js`.
- **Step F2 (on branch `f2-bd-sites-resource`, merged to `dev`):**
  - Created `js/features/sites-resource.js` implementing the 10-site Bangladesh selector enhancements (filter, scrollable list, `site.warnings[]` pills + active-site warnings card), collapsible `GET /api/v1/reference-sites?state=BD` browser, and `GET /api/v1/sites/{site_id}/resource` Wind Resource panel (mean wind speed, Weibull A & k, quarterly Q1–Q4 speeds, dominant direction dial, monthly std dev, air density, matched reference, API disclaimer, and loading/waking/`401`/`404`/`429` error states) clearly separated from the 48-hour Open-Meteo forecast.
  - Added minimal DOM containers/script tag in `AeolusAi.html` and minimal `SiteSync`/`UI.sites()` hooks in `js/app.js`.
  - Verified with `node --check` on `js/app.js` and `js/features/sites-resource.js`, Node unit assertions on exported F2 helpers, and `dev-server.mjs` HTTP `200` checks across `/dashboard` and all feature/core assets.
- **Step F1b (on branch `f1b-split-html`):**
  - Mechanically moved all 3 inline `<head>` `<style>` blocks verbatim into `css/app.css` and replaced them with `<link rel="stylesheet" href="/css/app.css">`.
  - Mechanically moved the 3 inline `<body>` `<script>` blocks verbatim into `js/app.js` (`type="module"`), `js/app-2.js` (classic), and `js/app-3.js` (classic), preserving exact attributes and order with absolute `/` paths.
  - Created `js/features/README.md` establishing `js/features/*.js` for F2+ feature code.
  - Verified exact content match against `dev:AeolusAi.html` (SHA-256 & LF-normalized byte lengths), `node --check` on `js/app.js`, `js/app-2.js`, `js/app-3.js`, and `dev-server.mjs` HTTP `200` serving for `/dashboard`, `/dashboard/`, `/css/app.css`, `/js/app.js`, `/js/app-2.js`, `/js/app-3.js`, and `/js/api.js`.
  - Updated `docs/PLAN_FRONTEND.md` and `docs/PROGRESS_FRONTEND.md` with the new file layout and F2+ feature-file rule.
- **Step F1 + Pre-F2 `SiteSync` Fix (on branch `f1-api-client-auth`):**
  - Created `docs/PLAN_FRONTEND.md` and `docs/PROGRESS_FRONTEND.md`.
  - Inspected `AeolusAi.html`, `index.html`, `dev-server.mjs`, `vercel.json`, `package.json`, `docs/chat_streaming_report.md`, and checked live `https://aeolus-api.onrender.com/openapi.json` + `/health` + `401`/`404` envelopes read-only.
  - Created `js/api.js` with configurable API base URL, `sessionStorage` token storage, single-flight refresh token rotation, `login`/`logout`/`me`/`health`/`request` helpers, waking-server threshold tracking (`4s`), header timeout (`125s`), and structured `ApiError` formatting (`401`, `404`, `422`, `429`, `503`, `502`/`504`).
  - Wired `/js/api.js` into `AeolusAi.html`, added `#authStatusBtn` pill, `#wakingBanner`, `#loginStatus`, `Api.me()` hydration, and `'chat'` context error formatting for `sendAi()`.
  - Disabled `DEFAULT_SITES` backend auto-creation in `SiteSync.load()`; added `isSample` / `SiteSync.mode` (`sample`, `loading`, `live`, `offline-fallback`) and UI sample-site labels in `#sitesSec`.
  - Verified every F2–F6 endpoint read-only against live `https://aeolus-api.onrender.com/openapi.json` and `docs/backend/FRONTEND_CHANGES.md`; documented the verified contracts, casing rules, and 5 subtle gotchas under `## Verified endpoints` in `docs/PLAN_FRONTEND.md`.
  - Verified with `node --check`, `js/api.js` unit tests, `SiteSync` transition checks, and live `dev-server.mjs` HTTP route checks.
