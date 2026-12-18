# AEOLUS (WindAI) Frontend Implementation Plan

> Owner: Pallab · Contest mini-submission · Zero-dollar budget  
> Live Frontend: `https://aeolusai.vercel.app` (dashboard at `/dashboard`)  
> Live Backend: `https://aeolus-api.onrender.com` (FastAPI on Render free plan — first request after idle can take up to 2 minutes)

---

## SESSION RULE
Each step may run in a fresh session with no prior memory. **At the start of every session, read `docs/PLAN_FRONTEND.md` and `docs/PROGRESS_FRONTEND.md` first.** If backend changes or exact API contracts are needed, also read `docs/backend/FRONTEND_CHANGES.md` and `docs/backend/TEAM_MANUAL.md`.

---

## STANDING RULES (EVERY STEP)
1. **Secrets & credentials:** Never read, print, edit, or commit secrets or `.env` files. Never hardcode tokens, passwords, or API keys in code. Auth tokens live in memory or the storage the app already uses for them (`sessionStorage['aeolusSession']`).
2. **Budget & dependencies:** No paid services and no new heavy dependencies. Prefer what the app already uses. Before adding any library, ask Pallab.
3. **Preserve existing app:** Do not break the existing app. Keep the existing tabs (`Site overview`, `Wind conditions`, `Assistant`) and 2D/3D view working. Add features by extending the existing structure and styling; match the current design.
4. **API contract source of truth:** Never guess API shapes. The source of truth is `docs/backend/FRONTEND_CHANGES.md` and `docs/backend/TEAM_MANUAL.md` (copied from the backend repo). If a field name or behavior is unclear, test the live endpoint with a read-only request or ask Pallab. Note that the backend mixes JSON casing in places (`camelCase` vs `snake_case`); follow the docs exactly.
5. **Mandatory screening disclaimer:** Every screen that shows yield, ML, summary, or ranking results must show the disclaimer returned by the API (`"demo screening data, not bankable"`) in the UI.
6. **ML yield presentation rule:** The ML-corrected yield must ALWAYS be shown next to the physics yield, labelled as an upper-range scenario learned from US wind farms, with a clearly visible warning badge when `extrapolating` is `true`. Never show the ML number alone.
7. **Error & loading UX:** Handle errors in the UI: loading states, a friendly message when the server is waking up (first call can take up to 2 minutes), `401` (refresh the token or send the user to log in), `404`, `429` (wait and retry), `503` for chat when unavailable.
8. **Git discipline:** Work one step at a time on a git branch named for the step. Never push to `main` and do not run `git push`; tell Pallab the commands instead. After each step, tell Pallab exactly how to test it locally and then on the Vercel preview or production.
9. **Backend boundary:** Do not edit the backend repo. If the backend needs a change, tell Pallab what to ask for.
10. **Ask before guessing:** If something is unknown, ask Pallab before building.
11. **Feature file layout (from F2 onward):** New feature code goes into `js/features/*.js` as separate files loaded after `/js/app.js` using absolute `/` paths; `AeolusAi.html` receives only minimal edits (e.g., a `<script>` tag and a container element). Keep `css/app.css`, `js/app.js`, `js/app-2.js`, and `js/app-3.js` intact unless a minimal hook is strictly needed.

---

## PROJECT FACTS

### Existing Frontend Architecture (Inspected in F1)
- **Framework:** Zero-build static HTML/CSS/vanilla ES modules (`package.json` runs `node dev-server.mjs` on port `5500`; `vercel.json` rewrites `/dashboard` and `/dashboard/` to `/AeolusAi.html`).
- **Pages & Modules (Updated in F1b):**
  - `index.html`: Landing page linking to `/dashboard`.
  - `AeolusAi.html`: Shell HTML for the dashboard workspace (`#app` + `#reportDialog` markup) and `<script type="importmap">` for Three.js; loads `/css/app.css`, `/js/app.js` (`type="module"`), `/js/app-2.js`, and `/js/app-3.js` using absolute `/` paths.
  - `css/app.css` (extracted in F1b): All dashboard, theme, modal, and report styles.
  - `js/api.js` (added in F1): Modular API client & auth layer (`Api`, `ApiError`, `API_CONFIG`, `resolveApiBase`, `formatHttpError`).
  - `js/app.js` (extracted in F1b): Main dashboard ES module (`Store`, `MapView`, `SceneView`, `SiteSync`, `Assistant`, `UI`, PDF/assessment report viewer, `boot()`).
  - `js/app-2.js` (extracted in F1b): Classic script for iframe `Escape` key `close-fullscreen` `postMessage`.
  - `js/app-3.js` (extracted in F1b): Classic script for broken-image placeholder/retry handler (`__brokenImgHandler`).
  - `js/features/` (created in F1b): Directory for F2–F7 feature scripts (`js/features/*.js`), loaded after `/js/app.js`.
- **CDN Libraries Already Used:** MapLibre GL `4.7.1`, Three.js `0.160.0`, Lucide `0.460.0`, KaTeX `0.16.22`, Marked `12.0.2`, DOMPurify `3.2.6`, PDF.js `4.10.38`.
- **Auth & Token Storage:**
  - Base URL config: `http://localhost:8000/api/v1` on `localhost`/`127.0.0.1`, `https://aeolus-api.onrender.com/api/v1` otherwise, overridable via `window.AEOLUS_CONFIG.apiBase`, `<meta name="aeolus-api-base">`, or `sessionStorage['aeolusApiBase']`.
  - Bearer token auth stored in `sessionStorage['aeolusSession']` (`{ accessToken, refreshToken, tokenType, expiresIn, savedAt }`).
  - Access token lifetime: 30 minutes. Refresh token lifetime: 7 days with single-use rotation (`POST /api/v1/auth/refresh`). Login rate-limited to 5 attempts per minute (`429`).
  - **CORS Note:** Live Render CORS allows `https://aeolusai.vercel.app` only (verified in F1 via `OPTIONS` preflight; `http://localhost:5500` preflight was rejected). Local testing uses either a local backend on port `8000` or updated backend `CORS_ORIGINS` (ask Pallab if blocked).

### Seeded Bangladesh Sites & Live Backend Endpoints
- **10 seeded Bangladesh sites** on the live database, including:
  - Cox's Bazar: `2ebba85b-eec4-4b7a-b771-b9864289b6f9`
  - Sirajganj: `f8d05bec-477f-48d1-9bff-8053595d3615` (returns `extrapolating: true`)
- **Backend endpoints** (prefix `/api/v1`, verified from live `/openapi.json`; always check `docs/backend/FRONTEND_CHANGES.md` for exact request/response fields):
  - Auth: `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/change-password`
  - Health: `GET /health` (no `/api/v1` prefix)
  - Turbine classes & sites: `GET /turbine-classes`, `GET /sites`, `POST /sites`, `GET /sites/{site_id}`, `PATCH /sites/{site_id}`, `DELETE /sites/{site_id}`, `PUT /sites/{site_id}/turbines`, `POST /sites/{site_id}/layout/generate`, `PATCH /sites/{site_id}/turbines/{label}`
  - Reference sites & ranking: `GET /reference-sites`, `GET /reference-sites/rank`
  - Site resource, yields, simulation, summary: `GET /sites/{site_id}/resource`, `GET /sites/{site_id}/yield`, `GET /sites/{site_id}/yield/ml`, `POST /sites/{site_id}/what-if`, `POST /sites/{site_id}/summary`
  - Docs & Chat: `GET /docs/search?q=`, `POST /chat`, `POST /chat/stream`

---

## Verified endpoints

> **Source of truth:** Verified read-only against live `https://aeolus-api.onrender.com/openapi.json` (OpenAPI 3.1.0, API v0.1.0) and cross-checked with [docs/backend/FRONTEND_CHANGES.md](backend/FRONTEND_CHANGES.md) and [docs/backend/TEAM_MANUAL.md](backend/TEAM_MANUAL.md). If docs and `/openapi.json` ever disagree, **trust `/openapi.json`**.
>
> **Casing rule:**
> - Auth, `GET /api/v1/turbine-classes`, and Sites CRUD (`GET /api/v1/sites`, `GET /api/v1/sites/{site_id}`, `PATCH /api/v1/sites/{site_id}`) use **`camelCase`** (plus uppercase `D`, `H` on turbine classes) and name the turbine class field **`model`**.
> - All F2–F6 screening/ML/summary/docs/ranking/what-if endpoints and `ChatIn.site_id` use **`snake_case`** and name the turbine class field **`turbine_class_id`**.

| Step | Method & Path | Auth | Query / Path / Request Body | Key Response Fields (`200`) | Casing | Error Codes |
|---|---|---|---|---|---|---|
| F2, F6 | `GET /api/v1/turbine-classes` | Bearer | None | `[{ id, name, D, H, rated, vin, vr, vout, rpmMin, rpmMax }]` | `camelCase` + `D`, `H` | `401` |
| F2–F6 | `GET /api/v1/sites` | Bearer (owner) | None | `[{ id, name, lat, lon, radius, count, model, layoutDir, layoutAligned, color, layoutInfo: { spacing, placed, requested, relaxed }, turbines: [{ id, lat, lon, manual, outside }], warnings: [{ code, message }], createdAt, updatedAt }]` | `camelCase` | `401` |
| F2–F6 | `GET /api/v1/sites/{site_id}` | Bearer (owner) | Path: `site_id` (`uuid`) | Same single `SiteOut` object as above | `camelCase` | `401, 404, 422` |
| F2 | `GET /api/v1/reference-sites` | Bearer | Query: `state?` (`string` len `2..16` or `null`, e.g. `?state=BD`) | `{ count, sites: [{ code, name, state, is_labelled, lat, lon, plant_capacity_mw, n_turbines, hub_height_m, rated_power_kw, weibull_a, weibull_k, mean_ws_ms, dominant_dir_deg, quarterly_mean_ws: { q1, q2, q3, q4 }, monthly_std_ms, air_density, density_tier, physics_aep_mwh, physics_cf, actual_aep_mwh (number\|null), actual_cf (number\|null), correction_factor (number\|null), source }], disclaimer }` | `snake_case` | `401, 422` |
| F2 | `GET /api/v1/sites/{site_id}/resource` | Bearer (owner) | Path: `site_id` (`uuid`) | `{ site_id, matched_reference: { code, name, state, distance_m }, weibull_a, weibull_k, mean_ws_ms, dominant_dir_deg, quarterly_mean_ws: { q1, q2, q3, q4 }, monthly_std_ms, air_density, disclaimer }` | `snake_case` | `401, 404, 422` |
| F3 | `GET /api/v1/sites/{site_id}/yield` | Bearer (owner) | Path: `site_id` (`uuid`) | `{ site_id, matched_reference: { code, name, state, distance_m }, turbine_class_id, n_turbines, rated_power_kw, physics_aep_mwh, physics_cf, disclaimer }` | `snake_case` | `401, 404, 422` |
| F3 | `GET /api/v1/sites/{site_id}/yield/ml` | Bearer (owner) | Path: `site_id` (`uuid`) | `{ site_id, matched_reference: { code, name, state, distance_m }, turbine_class_id, n_turbines, rated_power_kw, mean_ws_ms, physics_aep_mwh, physics_cf, factor, corrected_aep_mwh, corrected_cf, range_cf: { low, high }, extrapolating, model: { trained_on, loo_mae_cf, physics_mae_cf }, caveat, disclaimer }` | `snake_case` | `401, 404, 422` |
| F4 | `POST /api/v1/chat/stream` | Bearer (`20/min`) | Body (`ChatIn`): `{ messages: [{ role: "user" \| "assistant", content (1..8000) }] (1..50, req), site_id?: uuid \| null }` | `text/event-stream` SSE events (`thinking`, `token`, `error`, `data: [DONE]`) | `snake_case` | `401, 404, 422, 429, 502, 503` |
| F4 | `POST /api/v1/chat` | Bearer (`20/min`) | Same `ChatIn` body as `/chat/stream` | `text/plain` streamed response | `snake_case` | `401, 404, 422, 429, 502, 503` |
| F4 | `GET /api/v1/docs/search` | Bearer | Query: `q` (req, `1..500`), `limit?` (`1..20`, default `4`) | `{ query, count, results: [{ source, content, score }] }` (no `disclaimer` field) | `snake_case` | `401, 422, 502, 503` |
| F5 | `POST /api/v1/sites/{site_id}/summary` | Bearer (owner, `20/min`) | Path: `site_id` (`uuid`); Body (optional/`null`): `{ language?: "en" \| "bn" }` (default `"en"`) | `{ site_id, site_name, language, summary, model_used, warnings: string[], resource: SiteResourceOut, physics_yield: SiteYieldOut, ml_yield: SiteYieldMLOut, disclaimer }` | `snake_case` | `401, 404, 422, 429, 502, 503` |
| F6 | `GET /api/v1/reference-sites/rank` | Bearer | Query: `sort_by?` (`physics_cf` \| `corrected_cf` \| `mean_ws_ms` \| `physics_aep_mwh` \| `corrected_aep_mwh`, default `physics_cf`), `turbine_class_id?` (`1..32`, default `g36`) | `{ count, sort_by, turbine_class_id, rated_power_kw, sites: [{ rank, code, name, state, lat, lon, n_turbines, turbine_class_id, rated_power_kw, mean_ws_ms, weibull_a, weibull_k, air_density, physics_aep_mwh, physics_cf, factor, corrected_aep_mwh, corrected_cf, range_cf: { low, high }, extrapolating }], model: { trained_on, loo_mae_cf, physics_mae_cf }, caveat, disclaimer }` | `snake_case` | `401, 404, 422` |
| F6 | `POST /api/v1/sites/{site_id}/what-if` | Bearer (owner) | Path: `site_id` (`uuid`); Body (`WhatIfIn`): `{ count (1..80, req), turbine_class_id?: string (1..32) \| null }` | `{ site_id, site_name, matched_reference: { code, name, state, distance_m }, mean_ws_ms, factor, extrapolating, baseline: WhatIfMetrics, scenario: WhatIfMetrics, delta: { n_turbines, installed_capacity_mw, physics_aep_mwh, corrected_aep_mwh, physics_aep_pct_change (number\|null), corrected_aep_pct_change (number\|null) }, model: { trained_on, loo_mae_cf, physics_mae_cf }, caveat, disclaimer }` (`WhatIfMetrics` = `{ turbine_class_id, n_turbines, rated_power_kw, installed_capacity_mw, physics_aep_mwh, physics_cf, corrected_aep_mwh, corrected_cf, range_cf: { low, high } }`) | `snake_case` | `401, 404, 422` |
| F6 (apply) | `PATCH /api/v1/sites/{site_id}` | Bearer (owner) | Path: `site_id` (`uuid`); Body (`SitePatch`, `additionalProperties: false`, no explicit `null` values): subset of `{ name, lat, lon, radius, count, model, layoutDir, layoutAligned, color }` | `SiteOut` (`camelCase`) | `camelCase` | `401, 404, 422` |

### OpenAPI vs Docs Check & Subtle Gotchas
- **Exact path & method match:** Every path and HTTP method in `docs/backend/FRONTEND_CHANGES.md` (including `POST /api/v1/chat/stream`, `GET /api/v1/reference-sites/rank`, and `POST /api/v1/sites/{site_id}/what-if`) matches live `/openapi.json` exactly.
- **Gotcha 1 (`warnings` shape differs):** `SiteOut.warnings` is `[{ code, message }]` (objects), whereas `SiteSummaryOut.warnings` is `string[]`.
- **Gotcha 2 (`model` vs `turbine_class_id`):** Sites CRUD uses `model` (`camelCase`), whereas `yield`, `yield/ml`, `rank`, and `what-if` use `turbine_class_id` (`snake_case`).
- **Gotcha 3 (`SitePatch` rejects unknown keys and explicit `null`):** When applying a what-if scenario via `PATCH /api/v1/sites/{site_id}`, send only changed keys (no `null` values, no `turbine_class_id`).
- **Gotcha 4 (Chat citations & limits):** `POST /api/v1/chat/stream` does not expose a structured `sources` JSON field in OpenAPI; RAG source filenames are injected into the prompt for inline citation and also searchable via `GET /api/v1/docs/search` (which has no `disclaimer` field). `ChatIn.messages` is capped at `1..50` items (`1..8000` chars per message).
- **Gotcha 5 (`429` declarations):** OpenAPI declares `429` on `/auth/login`, `/auth/change-password`, `/sites/{site_id}/summary`, `/chat`, and `/chat/stream`; `js/api.js` handles `429` globally across all endpoints.

---

## STEP LIST (ONE STEP PER SESSION)
- **F1:** Plan/progress files; inspect the repo; auth and API client layer (login, token storage, refresh, base URL as a config value, error handling, waking-server message).
- **F2:** Site selector for the 10 Bangladesh sites + resource panel (mean wind speed, Weibull A and k, quarterly speeds, dominant direction) with disclaimer.
- **F3:** Yield panel: physics yield and ML-corrected yield side by side, range, `extrapolating` warning badge, disclaimer.
- **F4:** Assistant tab: site-aware chat (send `site_id`), streamed answers, error states, and source names when the answer used documents.
- **F5:** AI summary with English/Bangla switch; add it to the PDF report section if the report is generated in the browser.
- **F6:** Ranking of the 10 sites and the what-if simulation.
- **F7:** Polish and demo prep: loading and empty states, mobile check, consistent labels, a demo path of the 3-minute script (resource, side-by-side yield, chat question about Cox's Bazar with a cited document, summary), final test on the live Vercel site.

### Manual Tasks (Only Pallab Can Do)
- Copy backend documentation into `docs/backend/FRONTEND_CHANGES.md` and `docs/backend/TEAM_MANUAL.md` (required before F2).
- Push step branches (`git push -u origin <branch>`).
- Merge PRs into `main`.
- Confirm Vercel deploys from `main` in Vercel project Git settings.
- Test on the live Vercel site (and update backend `CORS_ORIGINS` if testing locally or on Vercel preview URLs against Render).

---

## REQUIRED FINAL MESSAGE FORMAT (EVERY STEP)
1. What you did and which files changed.
2. How Pallab tests it (local first, then on Vercel), with exact commands and what a pass looks like.
3. What you could not verify or assumed.
4. A section titled `NEXT PROMPT` containing, inside one code block, a complete ready-to-paste prompt for the next step. It must restate the `SESSION RULE` and all 11 `STANDING RULES` in full, say which step it is, tell the agent to read `docs/PLAN_FRONTEND.md` and `docs/PROGRESS_FRONTEND.md` first, require updating `docs/PROGRESS_FRONTEND.md`, and require the same final-message format including another `NEXT PROMPT`, so the chain continues until F7.
