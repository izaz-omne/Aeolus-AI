# AEOLUS (`windai-frontend`) Progress & Status Report

> Audited read-only on `2026-12-10` (checked out branch: `dev` at `1eda347`, `origin/main` at `766e37c`).

## 1. Summary

- **F1–F7 Status Counts (against `origin/main`, presumed deploy branch):** `0` VERIFIED · `1` PRESENT (`F1`) · `6` BRANCH-ONLY (`F2`–`F7`; `F1b` split is also `BRANCH-ONLY`) · `0` CLAIMED · `0` MISSING.
- **Primary Blocker:** `origin/dev` (`1eda347`) is 15 commits ahead of `origin/main` (`766e37c`); `F1b` and `F2`–`F7` are merged into `origin/dev` only, while `origin/main` still serves the 5,779-line monolith `AeolusAi.html` with only `F1` (`js/api.js`).
- **Live OpenAPI Endpoint Audit:** `GET https://aeolus-api.onrender.com/openapi.json` returned HTTP `200` after a 42 s cold start (`AEOLUS API 0.1.0`, 24 paths); all `19/19` endpoints called by frontend JS exist with matching methods (`0` missing paths).
- **Automated Checks:** `node --check` exited `0` on all `11/11` JS/MJS files; `0` hard-coded tokens/passwords/API keys or `.env` files found; `package.json` has no `test` script (automated tests **NOT VERIFIED**).
- **Browser Verification:** No UI flow was executed in a live browser in this audit; all F1–F7 UI behaviors **need manual browser test** (and live Vercel verification in `docs/PROGRESS_FRONTEND.md:16-18` & `docs/DEMO_SCRIPT.md:85-94` remains unchecked).

## 2. Step Status Table & Audit Evidence

| Step | Label | Evidence (files, functions, commits) |
|---|---|---|
| **F1** API client & auth | `PRESENT` | Merged in `origin/main` (`766e37c`, `a9a9d46`, `f1395ed`) & `origin/dev`; `js/api.js` (identical on both) has `createApiClient`, `resolveApiBase`, `sessionStorage['aeolusSession']`, single-flight `refresh()`, `WAKING_THRESHOLD_MS` (`4000`), `formatHttpError` (`401/404/422/429/503/502/504`); `#wakingBanner` & `#authStatusBtn` wired in `js/app.js:4148-4213`. `node --check` EXIT=0; needs manual browser test. |
| **F1b** HTML/CSS/JS split | `BRANCH-ONLY` | Merged in `origin/dev` (`ba991f3`, `a5f770e`), **not** `origin/main`. On `dev`, `AeolusAi.html` is **314 lines** (`0` inline `<style>`, `0` inline logic `<script>`, only 6-line `importmap`); split into `css/app.css` (988), `js/app.js` (4,440), `js/app-2.js` (6), `js/app-3.js` (64), `js/features/*.js` (6 files, 6,109 lines). On `origin/main`, `AeolusAi.html` is still **5,779 lines** with no `css/` or `js/features/`. |
| **F2** 10 BD sites & resource | `BRANCH-ONLY` | Merged in `origin/dev` (`a42cc2a`, `c58bb20`), **not** `origin/main`. `SiteSync.load()` (`js/app.js:1627-1643`) never auto-creates `DEFAULT_SITES` (`isSample: true` at `js/app.js:4024`). `js/features/sites-resource.js` implements site filter + `OUTSIDE_STUDY_REGION` pills, `fetchReferenceSites` (`GET /reference-sites?state=BD`), and `loadWindResource` (`GET /sites/{id}/resource`: `mean_ws_ms`, `weibull_a`/`k`, `renderQuarterlyBars` `q1`–`q4`, `dominant_dir_deg`, `disclaimer`). `node --check` EXIT=0; needs manual browser test. |
| **F3** Physics + ML yield | `BRANCH-ONLY` | Merged in `origin/dev` (`487bc53`, `25d0e8a`), **not** `origin/main`. `js/features/yield-panel.js` (`loadYield`, `buildYieldMarkup`) calls `GET /sites/{id}/yield/ml` (returns both physics & ML fields; `/yield` not called separately), renders Physics (`Conservative Lower Estimate`) side-by-side with ML (`Upper-range scenario learned from US wind farms`), `range_cf.low/high`, `f3-extrap-banner` + `EXTRAPOLATING` pill, `disclaimer`; ML never shown alone. `node --check` EXIT=0; needs manual browser test. |
| **F4** Site-aware Assistant | `BRANCH-ONLY` | Merged in `origin/dev` (`30cdccc`, `92d7ba5`, `031e295`), **not** `origin/main`. `js/features/assistant-chat.js` (`buildChatPayload`, `parseSseBuffer`, `classifyChatError`, `extractDocSources`, `runDocsSearch`) attaches `site_id` UUID to `POST /chat/stream`, parses SSE `thinking`/`token`/`error`/`[DONE]`, handles `401/404/422/429/502/503`, renders cited `.md` chips querying `GET /docs/search?q=&limit=4`. `node --check` EXIT=0; needs manual browser test. |
| **F5** Bilingual AI summary | `BRANCH-ONLY` | Merged in `origin/dev` (`f9430f6`, `4882c1d`), **not** `origin/main`. `js/features/ai-summary.js` (`buildSummaryPayload`, `handleLanguageSwitch`, `buildSummaryMarkup`, `generateSummary`) calls `POST /sites/{id}/summary` (`en`/`bn`), sanitizes Markdown (`marked`+`DOMPurify`), renders `warnings[]`, side-by-side yield, `disclaimer`, and hooks `#reportDialog` (`ui:dashboard` at line 1032). `node --check` EXIT=0; needs manual browser test. |
| **F6** Ranking & What-If | `BRANCH-ONLY` | Merged in `origin/dev` (`aacbed6`, `501d235`), **not** `origin/main`. `js/features/ranking-whatif.js` (`buildRankQueryPath`, `buildWhatIfPayload`, `buildSitePatch`, `runWhatIf`, `applyScenarioToSite`) wires `GET /turbine-classes`, `GET /reference-sites/rank`, non-mutating `POST /sites/{id}/what-if`, and confirmed `PATCH /sites/{id}` (`{ count, model }` only). `node --check` EXIT=0; needs manual browser test. |
| **F7** Polish & demo prep | `BRANCH-ONLY` | Merged in `origin/dev` (`1eda347`, `7139769`), **not** `origin/main`. `js/features/polish-demo.js` adds `@media (max-width: 640px/520px/900px)` mobile fixes, `#f7PrintReportBtn` (`buildPrintableReportHtml`), calm `"No legacy PDF attached"` fallback, and `.f7-report-disclaimer`; `docs/DEMO_SCRIPT.md` has 3-min path. `node --check` EXIT=0; live Vercel test unchecked & needs manual browser test. |

### Git State & Vercel Branch

- **Vercel production branch:** **Unknown** from repo files (`vercel.json` contains only `/dashboard` rewrites; no `.vercel/project.json`). `origin/HEAD -> origin/main` and `docs/PROGRESS_FRONTEND.md:16-18` indicate `main` is intended (confirm in Vercel settings). Local `main` (`c48a4f2`) is 3 commits behind `origin/main` (`766e37c`).
- **Non-`main`/`dev` branches** (after `git fetch origin`):
  - Merged into **both** `origin/dev` and `origin/main`: `dev-v2` (`feece51`), `dev-v3` (`c48a4f2`), `reshape` (`766e37c`), `f1-api-client-auth` (`f1395ed`).
  - Merged into `origin/dev` **only** (NOT `origin/main`): `f1b-split-html` (`a5f770e`), `f2-bd-sites-resource` (`c58bb20`), `f3-yield-panel` (`25d0e8a`), `f4-site-aware-chat` (`031e295`), `f5-ai-summary` (`4882c1d`), `f6-ranking-whatif` (`501d235`), `f7-polish-demo-prep` (`7139769`).
  - Merged into **neither** `origin/dev` nor `origin/main`: `origin/ml` (`a844417`, `2026-12-08`, `model complete 8 dec`).
- **Last 25 commits on `origin/dev` (36 total):**
  - `1eda347` `2026-12-10` Merge PR #14 `f7-polish-demo-prep` (**F7**) · `7139769` `2026-12-10` chore(f7): polish mobile/contrast/PDF/demo (**F7**)
  - `aacbed6` `2026-12-10` Merge PR #13 `f6-ranking-whatif` (**F6**) · `501d235` `2026-12-10` feat(f6): verify BD ranking & what-if E2E (**F6**)
  - `f9430f6` `2026-12-10` Merge PR #12 `f5-ai-summary` (**F5**) · `4882c1d` `2026-12-10` feat(f5): bilingual AI summary & report view (**F5**)
  - `30cdccc` `2026-12-10` Merge PR #11 `f4-site-aware-chat` (**F4**) · `031e295` `2026-12-10` fix(f4): hoist `signedInHandler` (**F4**) · `92d7ba5` `2026-12-10` feat(f4): site-aware chat & RAG search (**F4**)
  - `487bc53` `2026-12-10` Merge PR #10 `f3-yield-panel` (**F3**) · `25d0e8a` `2026-12-10` feat(f3): physics + ML screening yield panel (**F3**)
  - `a42cc2a` `2026-12-10` Merge PR #9 `f2-bd-sites-resource` (**F2**) · `c58bb20` `2026-12-10` feat(f2): BD site selector & resource panel (**F2**)
  - `ba991f3` `2026-12-10` Merge PR #7 `f1b-split-html` (**F1b**) · `a5f770e` `2026-12-10` refactor(f1b): split `AeolusAi.html` (**F1b**)
  - `766e37c` `2026-12-10` Merge PR #6 `f1-api-client-auth` (**F1**) · `f1395ed` `2026-12-10` docs(f1): verify F2–F6 OpenAPI (**F1**) · `a9a9d46` `2026-12-10` feat(f1): API client, auth UX, plan docs (**F1**)
  - Pre-F1 (7 commits): `c48a4f2` (PR #5), `feece51` (streaming effect), `be0c6b2` (PR #4), `5b1d9d9` (browser layout chat), `e65a8a8` (PR #3), `8498f45` (point live site at Render), `0a93b78` (PR #2) — `2026-12-01`..`12-03`.
- **All 21 commits on `origin/main` (<25 exist):**
  - **F1:** `766e37c`, `f1395ed`, `a9a9d46` (`2026-12-10`).
  - **Pre-F1 (18 commits):** `c48a4f2`, `feece51`, `be0c6b2`, `5b1d9d9`, `e65a8a8`, `8498f45`, `0a93b78`, `fd29cda` (PR #1), `883b804` (save sites/LaTeX/5500), `2c3b039` (AI chat/dev-server), `5fdaeac`/`2dbead2`/`257f95e`/`a81b959` (`2026-11-22`, tour), `1979eff` (`2026-11-18`), `20fb108`/`d555bb7`/`9671fb1` (`2026-11-10`, initial site).

### Backend Endpoints Called vs Live OpenAPI (`200 OK`, 24 paths, `0` mismatches)

| Method & Path | Frontend File & Line | Live OpenAPI |
|---|---|---|
| `GET /health` | `js/api.js:554` (`deriveHealthUrl` `:57-67`) | Exists |
| `POST /api/v1/auth/login`, `/refresh`, `/logout`, `GET /me` | `js/api.js:516`, `:365`, `:535`, `:549` | All 4 exist |
| `GET /api/v1/turbine-classes` | `js/app.js:1633`, `js/features/ranking-whatif.js:730` | Exists |
| `GET`, `POST /api/v1/sites` | `js/app.js:1633`, `:1595` | Both exist |
| `PATCH`, `DELETE /api/v1/sites/{site_id}` | `js/app.js:1599`, `:1618`; `js/features/ranking-whatif.js:1042` | Both exist |
| `PUT /api/v1/sites/{site_id}/turbines` | `js/app.js:1601` | Exists |
| `GET /api/v1/reference-sites` (`?state=BD`) | `js/features/sites-resource.js:390` | Exists |
| `GET /api/v1/sites/{site_id}/resource` | `js/features/sites-resource.js:596` | Exists |
| `GET /api/v1/sites/{site_id}/yield/ml` | `js/features/yield-panel.js:629` | Exists |
| `POST /api/v1/chat/stream` | `js/features/assistant-chat.js:1180`, `js/app.js:2404` | Exists |
| `GET /api/v1/docs/search` (`?q=&limit=4`) | `js/features/assistant-chat.js:804` | Exists |
| `POST /api/v1/sites/{site_id}/summary` | `js/features/ai-summary.js:903-904` | Exists |
| `GET /api/v1/reference-sites/rank` | `js/features/ranking-whatif.js:785` (`:85`) | Exists |
| `POST /api/v1/sites/{site_id}/what-if` | `js/features/ranking-whatif.js:994-995` | Exists |

### Automated Checks Run

- **`node --check` (all 11 JS/MJS files):** `EXIT=0` with no errors on `dev-server.mjs`, `js/api.js`, `js/app.js`, `js/app-2.js`, `js/app-3.js`, and `js/features/{ai-summary,assistant-chat,polish-demo,ranking-whatif,sites-resource,yield-panel}.js`.
- **Package tests:** `package.json` defines only `"dev": "node dev-server.mjs"` (no `test` script) — automated tests **NOT VERIFIED**.
- **Secret scan:** `0` `.env` files and `0` hard-coded API keys, JWTs, Bearer tokens, connection strings, or passwords across the repo.

## 3. Manual Browser Test Checklist (Human Required)

Run on `https://aeolusai.vercel.app/dashboard` after merging `dev` -> `main` (and warming Render via `GET /health`):

1. **Auth & Cold Start (F1):** Open `/dashboard` (DevTools Console = 0 errors) -> click top-right **Sign in** -> enter demo credentials -> verify green signed-in pill (`GET /auth/me`), and if Render was asleep confirm `#wakingBanner` appears after ~4 s and clears on response. Reload page and verify session persists (`sessionStorage`).
2. **BD Sites & Resource (F2):** Confirm **10** seeded Bangladesh sites load in **Sites** with no duplicate `(study)` entries; confirm **Sirajganj** shows `Outside region` pill & warning card; open **BD reference sites** drawer and check `Unlabelled` label. Select **Cox's Bazar** -> click **Wind conditions** -> confirm mean wind speed (~`4.31 m/s`), Weibull `A`/`k`, dominant direction dial, Q1–Q4 bars, and `"demo screening data, not bankable"` disclaimer appear above the `Live 48-hour forecast · Open-Meteo` divider.
3. **Physics + ML Yield (F3):** On **Cox's Bazar** -> **Site overview** -> confirm **Physics screening** (`Conservative Lower Estimate`) and **ML upper-range** (`Upper-range scenario learned from US wind farms`) appear side by side with `range_cf`, CF bar, provenance, and disclaimer. Select **Sirajganj** -> confirm prominent **`EXTRAPOLATING`** warning banner and card pill appear.
4. **Site-Aware Assistant & Docs (F4):** Select **Cox's Bazar** -> click **Assistant** -> confirm green active site context bar -> send `"What are the physics and ML yields for Cox's Bazar, and what data caveats apply?"` -> verify streamed Markdown answer, cited `.md` source chips below bubble, and clicking a chip opens **Methodology & Docs** with scored chunks (verify button contrast in Dark & Light themes).
5. **Bilingual Summary & Report (F5/F7):** On **Cox's Bazar** -> **Site overview** -> click **Generate English summary** -> then click **বাংলা** -> verify Bengali UTF-8 text, side-by-side yield snapshot, and disclaimer. Click **View report** -> confirm synced AI summary & yield, unpopulated P50/P75/P90 (`"Not calculated"`), **Print / Save PDF** opens clean light printable report, and **Open PDF** shows calm `"No legacy PDF attached"` notice (not a red error).
6. **Ranking & What-If (F6):** In **Site overview** -> check **BD 10-site ranking** lists 10 sites, switches `Rank by` (`ML Upper-Range CF`) & `Turbine class` (`g62`), and flags Sirajganj `EXTRAPOLATING`. In **What-if simulator**, click **`+50% count`** -> confirm `"Preview only — saved site layout is unchanged"` banner, baseline vs scenario deltas, and left-panel **Config** stays unchanged.
7. **Mobile (`375×812`) & Theme Check (F7):** Toggle **Light** / **Dark** mode in Settings; resize to `375×812` -> confirm **Sign in** & **Settings** stay unclipped in topbar, zero horizontal scroll, and `#toggleLeft`/`#toggleRight` do not overlap.

## 4. Gaps and Risks (Ordered by Contest-Demo Threat)

1. **CRITICAL — `F1b` and `F2`–`F7` are NOT merged into `origin/main`:** `origin/main` (`766e37c`) only has F1 and the 5,779-line monolith `AeolusAi.html`. If Vercel deploys `main`, live `https://aeolusai.vercel.app/dashboard` lacks every Bangladesh/ML/chat/summary/ranking/polish feature.
2. **HIGH — Live Vercel deployment, Vercel branch, and CORS unverified:** `docs/PROGRESS_FRONTEND.md:11` checks off F7 (including *"final live Vercel test"*), contradicting unchecked items at lines 16–18 and `docs/DEMO_SCRIPT.md:85-94`; repo has no Vercel branch config; `docs/PLAN_FRONTEND.md:47` notes Render `CORS_ORIGINS` only allows `https://aeolusai.vercel.app` (preview URLs/localhost blocked).
3. **HIGH — Zero automated tests in `package.json`:** No `npm test` script exists; all UI state, streaming, and report interactions depend on manual testing.
4. **MEDIUM — Render cold start (42 s observed; up to 2 min) & AI rate/availability limits (`20/min`, `503`):** Presenting without pre-warming `GET /health` or hitting `20/min` during Q&A risks an awkward pause.
5. **MEDIUM — Legacy DB clutter, unmerged `origin/ml`, and stale local `main`:** Earlier login runs may have left 5 `(study)` sites in Neon DB (`docs/PROGRESS_FRONTEND.md:20`); `origin/ml` (`a844417`) is unmerged into `dev` and `main`; local `main` is 3 commits behind `origin/main`.
6. **LOW — Missing `AeolusAI_Sample_Report.pdf` & relative URL (`js/app.js:3339`):** After F1b extraction, `new URL('./AeolusAI_Sample_Report.pdf', import.meta.url)` points to `/js/AeolusAI_Sample_Report.pdf` (absent in repo); mitigated by F7's calm fallback notice, needs browser check.

## 5. Next Actions (Priority Order)

1. **Verify Vercel production branch** in Vercel Project Git Settings (`main` vs `dev`). *(~2 min)*
2. **Merge `dev` (`1eda347`) into `main`** via PR (and fast-forward local `main`) so `F1b` and `F2`–`F7` deploy to `https://aeolusai.vercel.app/dashboard`. *(~5 min)*
3. **Warm up Render (`GET /health`) and execute Section 3's manual browser checklist** on live `https://aeolusai.vercel.app/dashboard` (desktop Dark/Light + `375×812` mobile). *(~20 min)*
4. **Audit saved DB sites & CORS:** Check `GET /api/v1/sites` after sign-in and delete any leftover `(study)` sample sites (`PROGRESS_FRONTEND.md:20`); confirm `CORS_ORIGINS` on Render if testing Vercel previews. *(~10 min)*
5. **Dry-run the 3-minute contest walkthrough** in `docs/DEMO_SCRIPT.md` end-to-end against live Vercel + Render. *(~15 min)*
6. **Housekeeping:** Confirm whether `origin/ml` (`a844417`) is obsolete and optionally add a `test` script in `package.json` for `node --check` + pure helper checks. *(~10 min)*
