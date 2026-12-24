# AEOLUS demo scripts

Two scripts: the 180-second pitch from the docs page, then the older wind-planning walkthrough.

## The 180-second pitch (docs page)

### Before you start

1. Open `/docs`, press **Admin**, sign in, and choose **On for everyone** (or today's dates).
2. Open `/health` on the API, then load `/docs` once. On the free plan the first visit can take a minute.
3. Open the demo once, so the first plan is ready.
4. Press **Present**. It shows all 13 slides. For this script press **Use the 3-minute version**: eight slides with a clock.
   Use the arrow keys. Click the clock to restart it when you begin to speak.
   The bar shows when to leave each slide.

| Time | Slide | Say | Do |
|---|---|---|---|
| 0:00 | 2 Problem | "Bangladesh lost 3,666 gigawatt-hours to power cuts this year. Each dark window is a day with cuts: 246 of 340. New wind should help, but our biggest plant makes 41 percent less than planned." | |
| 0:15 | 3 Solution | "AEOLUS finds the site, forecasts tomorrow, and plans which use can wait. A person decides." | |
| 0:25 | 5 Product Demo, Usage | "A real day, 23 September. The orange dots are ten new wind farms, at the best places on our Sea Atlas. The black line is what the country used." | |
| 0:40 | Forecast | "The evening before, the AI saw only earlier days and the weather forecast. It missed by 2.4 percent." | Press **Forecast** |
| 0:55 | Control | "Rickshaw charging, cooling and factories move out of the evening. Six grid rules are checked. And the control room can stop it." | Press **Control**, press **Stop**, press it again |
| 1:20 | Savings | "This was a windy day, better than most: almost all cuts avoided. Green is the wind, blue is the moved use. The result is scored on what the power plants really did." | Press **Savings** |
| 1:40 | 7 Business Model | "Wind developers pay first, from 49 dollars a month. Later a utility pays 600 taka a year for each kilowatt we help to move. Moving use pays back in about 6 years. These prices are our assumptions." | |
| 1:55 | 8 Traction | "One good day proves nothing, so we ran the whole year. Of 100 units cut off, 28 come back: blue from the wind, yellow from our plan. Today's fixed rule makes the peak worse on 63 days, ours on 4. This is a simulation, and the likely range is 22 to 36." | |
| 2:15 | 10 Unique Advantage | "We attack our own plan, live: false data, a changed plan, all wind farms gone. Nine of nine are stopped." | Press **Attack again** |
| 2:30 | 11 Go-To-Market | "We start with wind developers. With a utility we begin by only watching, then 10 megawatts. Nobody has signed yet." | |
| 2:45 | 12 Team | Names, and one sentence on what you ask for: one utility that lets us watch for a month. | |
| 2:55 | | Stop. | |

**All slides:** press **Show all 13 slides** in the bar to go back to the full deck. **Live demo** in the bar opens the platform in a new tab.

If the live demo is slow, press **Savings** at once and speak over that one picture.

### Where each judging point is answered

The slide labels are the 13 pitch sections, not the judging points. *Answers to the marking points*, the first section under
**Proof** on `/docs`, lists every point by name with our answer, a link to the proof, and what is still missing.

| Point | Slides | Sections on the page |
|---|---|---|
| Impact: energy, cost, peak | 1, 2, 8 | Who gains, The test year |
| Creativity: demand-response optimisation | 3, 5, 9 | What is new here, How a plan is made and checked |
| Validity: baseline, simulation, savings, payback | 7, 8 | The test year, Checked a second time, Savings cost and payback, First customers |
| Technical: grid limits, cyber and operational safety | 5, 10 | Security and safety of the grid, The control room is in charge |
| Presentation: usage, forecast, control, savings in 180 seconds | 3, 5 | One day, step by step |
| Environment, uncertainty, measuring, resilience | 1, 8, 13 | Nature and climate, How sure we are, How savings would be measured, When things go wrong |
| 100 million dollars | 6 | The 100 million dollar case |

### Likely questions

- **Is this real?** The software, the grid data and the forecast are real. The wind farms and the savings are simulated. There is no pilot or customer. Show *What we do not know yet*.
- **How much is the wind and how much is you?** Wind alone avoids 22 % of the cuts, with our plan 28 %. The lower peak is mostly the plan: 198 MW alone, 658 MW together.
- **Is it greener?** Only with the wind. Moving use alone adds CO2, because more people get power and night power is often coal or gas. Together it is 169,000 tonnes less.
- **Can it cause a blackout?** It has no connection to any switch. If people follow a bad plan the peak could rise. That is why there are seven rules, a limit and a stop button.
- **What if people do not follow?** With a quarter of them the cuts are still 24 % smaller. If everyone acts an hour late, 16 days get a worse peak. That is the biggest risk, so we start with 10 MW.
- **Do false numbers always get caught?** No. An hour that is wrong by 30 % is noticed 98 % of the time, by 15 % only 17 %.
- **100 million dollars?** One mix: 15,000 MW of managed use (73 million), 1,000 large companies (18), 3,000 teams (7) and 500 regional studies (2). On the yearly fee alone it is 20,500 MW. Bangladesh alone is too small. It is a sum, not a forecast.
- **Who buys first?** A company that develops wind farms, when it has a new site or must compare sites. Target for year one: 100 companies, 40 talks, 15 demos, 5 paid pilots, 3 customers.
- **Who checked your savings?** Nobody outside yet. One command repeats the whole test.
- **Which part is AI?** The demand forecast, the wind correction, the grouping of the sea, and the agents. The plan, the rules and the money are plain, tested code.
- **Does your wind estimate hold at a real plant?** Cox's Bazar makes 16 % of full power. We said 22, the owner 28. It is one plant and our range is wide.

If the network fails: use the PDF (**Share**, **Save as PDF**), saved before the talk.

---

## The older wind-planning walkthrough

> **Live Frontend:** `https://aeolusai.vercel.app/dashboard`  
> **Live Backend:** `https://aeolus-api.onrender.com` (`GET /health`, `/api/v1/*`)  
> **Scope Reminder:** Every screening output carries `"disclaimer": "demo screening data, not bankable"`. Physics yield is always presented as the conservative lower screening baseline alongside the US-trained AI upper-range scenario — never as bankable P50/P75/P90 predictions.

---

## 0. Pre-Demo Warm-Up (2 Minutes Before Presenting)

Render's free plan sleeps after 15 minutes of inactivity (~30–60 s cold start; up to 2 minutes worst case). Warm it up **before** starting the 3-minute timer:

1. Ping the backend health endpoint (in a browser tab or PowerShell):
   ```powershell
   Invoke-RestMethod https://aeolus-api.onrender.com/health
   ```
   Confirm `{ status: "ok", db: "ok", redis: "ok" }`.
2. Open `https://aeolusai.vercel.app/dashboard`.
3. Click **Sign in** (top right) -> enter the demo account credentials -> verify the top-right pill turns green (`is-signed-in`) and `#sitesSec` loads **10** saved Bangladesh sites (`Cox's Bazar`, `Sirajganj`, `Kutubdia Island`, `Teknaf`, etc.).
4. Select **Cox's Bazar** (`2ebba85b-eec4-4b7a-b771-b9864289b6f9`) so the 3D digital twin and cached resource/yield panels are ready.

---

## 1. Timed 3-Minute Demo Path

### 0:00 – 0:30 · 10 Bangladesh Sites & Cox's Bazar ERA5 Wind Resource
- **Click:** Point to the left **Sites** panel showing the **10 seeded Bangladesh sites** (plus the `Outside region` warning pill on **Sirajganj** and the optional **BD reference sites** drawer).
- **Click:** Select **Cox's Bazar** and open the **Wind conditions** tab in the right panel.
- **Show:**
  - **Long-term wind resource** (`GET /api/v1/sites/{id}/resource`): nearest ERA5 reference (`Cox's Bazar`, distance), mean wind speed, Weibull `A` & `k`, dominant wind direction dial, monthly std dev, air density, **Quarterly mean wind speed (Q1–Q4)** bar chart, and the mandatory `demo screening data, not bankable` disclaimer.
  - Clearly point out the divider separating long-term ERA5 screening data from the **Live 48-hour forecast · Open-Meteo** below it.
- **Talking point:** *"AEOLUS pairs a live 2D/3D digital twin with long-term ERA5 screening parameters across 10 Bangladesh wind sites, clearly separated from short-range 48-hour forecasts and marked as demo screening data, not bankable."*

### 0:30 – 1:15 · Side-by-Side Physics & AI Screening Yield + Sirajganj `EXTRAPOLATING` Warning
- **Click:** Switch to **Site overview** on **Cox's Bazar**.
- **Show:**
  - **Screening yield** (`GET /api/v1/sites/{id}/yield/ml`): **Physics screening** (`Conservative Lower Estimate`) side-by-side with **AI upper-range** (`Upper-range scenario learned from US wind farms`), correction factor, uncertainty band (`range_cf.low` – `range_cf.high`), capacity factor spread bar, model provenance (`30 US farms`, Physics MAE vs LOO AI MAE), and mandatory disclaimer.
- **Click:** Select **Sirajganj** (`f8d05bec-477f-48d1-9bff-8053595d3615`) in the left panel.
- **Show:**
  - `OUTSIDE_STUDY_REGION` warning card in `#siteExtrasSec` (`24.45°N` vs `15.5–23°N` coastal study box).
  - Prominent **`EXTRAPOLATING`** warning banner (`role="alert"`) and card pill in **Screening yield**, explaining that Sirajganj's mean wind speed (`3.75 m/s`) falls below the US training wind-speed range (`4.06–7.30 m/s`).
- **Talking point:** *"Because we have no measured generation labels in Bangladesh, we never show an AI yield alone: Physics sits side-by-side as the conservative baseline, the AI output is framed as an upper-range scenario learned from 30 US farms, and out-of-range sites like Sirajganj raise an explicit EXTRAPOLATING alert."*

### 1:15 – 2:00 · Site-Aware Assistant Chat with Cited RAG Document (Cox's Bazar)
- **Click:** Re-select **Cox's Bazar**, then click the **Assistant** tab.
- **Show:** Active site bar (`Cox's Bazar` green live dot) confirming `site_id` is attached to `POST /api/v1/chat/stream`.
- **Type / Click prompt:**
  > `What are the physics and AI yields for Cox's Bazar, and what data caveats apply?`
- **Show:**
  - Pre-token `"Checking site data & methodology…"` state while Groq executes backend tool calls (`get_resource`, `get_yield_ml`) + RAG context retrieval.
  - Streamed Markdown response showing Cox's Bazar physics & AI figures and caveats, followed by clickable **Sources** chips (e.g., `04_ml_correction_model.md`, `05_data_notes_and_caveats.md`).
  - Click a source chip to open the **Methodology & Docs** drawer (`GET /api/v1/docs/search`) showing the scored Markdown chunk and similarity score.
- **Talking point:** *"The assistant queries real database metrics via tool calling and cites our methodology markdown docs via pgvector semantic search."*

### 2:00 – 2:30 · Bilingual (`en` / `bn`) AI Executive Summary & Print-to-PDF Report
- **Click:** Switch back to **Site overview** on **Cox's Bazar** and scroll to **AI executive summary**.
- **Action:** Click **Generate English summary**, wait for the `POST /api/v1/sites/{id}/summary` response, then click **বাংলা** to switch to Bangla (`"bn"`).
- **Show:** Clean Bengali UTF-8 summary narrative, `model_used` badge, embedded side-by-side Physics + AI snapshot, and `"demo screening data, not bankable"` disclaimer.
- **Click:** Scroll to top of **Site overview** -> click **View report** (`#reportDialog`) -> show the synced `#dashboardView` report (including AI Executive Summary, Screening Yield, and unpopulated bankable P50/P75/P90 fields) -> point out **Print / Save PDF** (`#f7PrintReportBtn`) and close the dialog.
- **Talking point:** *"Stakeholders can generate grounded executive briefs in English or Bangla and export a clean screening report directly from the browser."*

### 2:30 – 3:00 · 10-Site BD Ranking & Non-Mutating What-If Preview
- **Click:** In **Site overview**, scroll to **BD 10-site ranking** (`GET /api/v1/reference-sites/rank`).
- **Show:** All 10 Bangladesh sites ranked side-by-side (switch `Rank by` to `AI Upper-Range CF` or `Turbine class` to `6.2 MW (g62)`), highlighting Sirajganj's `EXTRAPOLATING` badge.
- **Click:** Scroll up slightly to **What-if simulator** (`POST /api/v1/sites/{id}/what-if`) and click a quick preset such as **`+50% count`** or **`Try 6.2 MW (g62)`**.
- **Show:** **"Preview only — saved site layout is unchanged"** banner, baseline vs scenario side-by-side Physics & AI deltas, and point out that the left-panel configuration stays untouched unless the user explicitly clicks **Apply Scenario to Site -> Confirm & Save**.
- **Closing line:** *"What-if lets planners test turbine counts and rotor classes non-destructively in seconds while keeping screening caveats front and center."*

---

## 2. Contingency & Graceful Degradation Notes

| Condition | Expected UI Behavior | Demo Recovery |
|---|---|---|
| Render cold start (`>4s`) | Top `#wakingBanner` + panel waking message appear automatically (up to 125 s header timeout). | Mention free-tier cold start; wait for automatic completion or click **Retry**. |
| `429 RATE_LIMITED` (`20/min` on chat/summary) | Countdown timer (`Retry available in Ns`) + disabled Retry until cooldown clears. | Use cached `en`/`bn` summary or switch to Ranking / What-If while cooldown ticks down. |
| `503 CHAT_UNAVAILABLE` (`GROQ_API_KEY` missing/down) | Assistant or AI summary shows friendly warning box; map, 3D twin, resource, yield, ranking, and what-if continue working normally. | Show Wind Resource, Screening Yield, Ranking, and What-If without interruption. |
| `503 RAG_UNAVAILABLE` (`GEMINI_API_KEY` missing) | `#aiDocsDrawer` shows clear RAG unavailable notice; chat and all other panels remain functional. | Continue with site-aware chat or screening panels. |
| Legacy PDF missing (`AeolusAI_Sample_Report.pdf`) | Clicking **Open PDF** inside **View report** shows a calm `"No legacy PDF attached"` notice with **Back to Dashboard** and **Print / Save PDF** buttons. | Click **Back to Dashboard** or **Print / Save PDF**. |

---

## 3. Final Live Vercel Verification Checklist (`https://aeolusai.vercel.app/dashboard`)

Run this checklist after merging `f7-polish-demo-prep` to `main` and confirming Vercel deployment:

- [ ] **Page & Assets:** `https://aeolusai.vercel.app/dashboard` loads with HTTP `200`, `0` console errors, 2D map & 3D scene both render.
- [ ] **Auth & Cold Start:** Signing in via top-right **Sign in** succeeds (`GET /api/v1/auth/me` hydrated, green dot); if Render was asleep, `#wakingBanner` appears after 4 s and clears on response.
- [ ] **F2 Sites & Resource:** All 10 Bangladesh sites load in `#sitesSec`; **Sirajganj** shows `Outside region` pill & warning card; **Cox's Bazar** Wind conditions tab shows ERA5 Weibull `A`/`k`, Q1–Q4 chart, direction dial, and `"demo screening data, not bankable"` disclaimer above the Open-Meteo divider.
- [ ] **F3 Screening Yield:** Cox's Bazar shows Physics (`Conservative Lower Estimate`) side-by-side with AI (`Upper-range scenario learned from US wind farms`), CF spread bar, provenance, and disclaimer; Sirajganj shows prominent `EXTRAPOLATING` banner & badge.
- [ ] **F4 Site-Aware Chat & Docs:** Cox's Bazar chat sends `site_id`, streams Markdown reply, renders clickable `.md` source chips, and **Docs** drawer Search button has crisp readable contrast in both **Dark** and **Light** themes.
- [ ] **F5 Bilingual AI Summary & Report:** **English** and **বাংলা** summaries render cleanly with embedded side-by-side yields and disclaimer; **View report** (`#reportDialog`) renders cleanly in both **Dark** and **Light** themes; **Print / Save PDF** opens a clean light-mode printable report; **Open PDF** shows the calm `"No legacy PDF attached"` fallback notice with **Back to Dashboard** and **Print / Save PDF** actions; bankable P50/P75/P90 fields remain `"Not calculated"`.
- [ ] **F6 Ranking & What-If:** **BD 10-site ranking** lists all 10 sites, supports `sort_by` & `turbine_class_id` changes, and shows Sirajganj `EXTRAPOLATING`; **What-if simulator** runs non-mutating previews (`"Preview only — saved site layout is unchanged"`) and optional confirmed `PATCH` save.
- [ ] **Mobile (`375×812`) Check:** Topbar **Sign in** and **Settings** buttons remain visible and clickable; opening left/right drawers offsets `#toggleLeft` / `#toggleRight` so neither overlaps **Sites** or **Assistant**; all F2–F6 cards stack cleanly without horizontal clipping.
