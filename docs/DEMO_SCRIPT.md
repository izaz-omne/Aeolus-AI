# Aeolus AI demo scripts

Two scripts: the 180-second pitch from the docs page, then the older wind-planning walkthrough.

## The 180-second pitch (docs page)

### Before you start

1. Open `/docs`, press **Admin**, sign in, and choose **On for everyone** (or today's dates).
2. Open `/health` on the API, then load `/docs` once. On the free plan the first visit can take a minute.
3. Open the product demo and the demand planner once, so both are ready. In the planner press **Today, live** once: the first reading of the grid log takes some seconds. Then go back to **23 September**. The slide shows the real Grid Planner Dashboard, so it plays the day once by itself. If the grid's website is down during the talk, the planner says so: press **23 September** and go on with "On unusual days".
4. Open `/health` on the API first: it must say *ok*. Then look at **Forecasts sealed before the day** under *Proof*. If today is in the table, use the line about the sealed forecast. If not, use the other one. To seal tomorrow, leave Docker running in the evening (it happens at 8:10 pm), or run `docker compose exec api python -m app.cli seal-tomorrow` in `backend/`. The public website only knows files that were pushed.
5. If you practised the approval, open the planner, step 3, *Decision log*, and press **Reject**. Then the button **Approve this plan** is back for the talk.
6. Press **Present**. It opens on the cover (logo, name, team). Leave it on screen while people sit down. Press the right arrow to begin with slide 1. There are 20 slides after the cover; the last one says thank you and can stay on the screen during questions. Use the arrow keys. A link on a slide opens over the slide; **Back to the slide** closes it. Click the clock to restart it when you begin to speak.

Twenty slides in 180 seconds is fast, so the words are few. More than a third of the time belongs to slide 10. Never skip a slide; slides 13 to 16 share one sentence. The yellow button in the bar shows the question that the next slide answers: say it if you have a second, then press it. If a judge asks about companies, press **One business** on slide 10; it is not in the 180 seconds. Practise it with a clock.

| Time | Slide | Say | Do |
|---|---|---|---|
| 0:00 | 1 Background | "Bangladesh cut power on 246 of 340 days this year." |  |
| 0:05 | 2 Why Wind | "Most of these cuts come after dark. Wind at sea still blows then." |  |
| 0:10 | 3 Problem | "But our biggest wind plant makes 29 to 41 percent less than planned." |  |
| 0:14 | 4, 5 and 6 | "So there are two questions before anyone builds: which place, and which hour?" | Press the arrow key after "builds" and after "place" |
| 0:20 | 7 Product Demo | "The place. We compared over 3,600 squares of sea. Does this one pay? Maybe. So measure first." | Press **Decision** at "Does this one pay" |
| 0:30 | 8 and 9 | "Can you trust it? We checked it at a real plant and nine measured sites, and show a range." | Press the arrow key after "sites" |
| **0:36** | 10 Demand Planner, **Usage** | "Now the hour. This is our grid today, from the operator's own log." *Before the first reading of the day, say:* "The line is our grid yesterday." | Press **Today, live**, then **1 Usage** |
| 0:41 | **Forecast** | "This forecast was sealed last evening. Since then it has missed by ... percent. We also write down the next six months." *Read the number on the screen. No hour measured yet? Say: "Tonight the grid's own log will mark it."* No sealed day for today? Say: "Our first sealed forecast missed by 2.7 percent, 'same as yesterday' by 8. One day, not a proof." | Press **2 Forecast** |
| 0:50 | **Plan** | "Now a day with power cuts, and 1,000 megawatts of virtual wind. A simulation. Charging, cooling and factories could move to better hours." | Press **23 September**, then **3 Plan** |
| 1:01 | Plan | "Rules check the plan. Then a person decides, and it goes into a log. This one needs spare oil power." | Press **Approve this plan** |
| 1:09 | Plan | "A false meter, a changed plan, no wind: nine of our own tests, nine passed." | Press **Try to break it** |
| 1:15 | **Savings** | "The whole year, replayed. New wind takes 198 megawatts off the highest hour. With one timetable a month, 639. With a new plan each day, 658." | Press **4 Savings** |
| 1:30 | Savings | "One condition: oil plants must have some spare power. If not, both help less than wind alone." |  |
| 1:37 | 11 Market Opportunity | "Who needs this? Developers first, then consultants and investors. Later banks, government and the grid company." |  |
| 1:46 | 12 Business Model | "It starts free. 49 dollars a month opens five checks and the report, 199 opens the team." | Press **Pay for a year** |
| 1:54 | 13 Traction | "The software runs, nobody pays yet. In January we want 40 talks and one measured evening. From April, the first paid pilot." |  |
| 2:04 | 14 Competition | "Others choose wind sites with software too, and banks trust them more. But we found none that joins the place and the hour, and shows its own misses in public." |  |
| 2:14 | 15 and 16 | "Nine steps in one run. Bangladesh first, then India." | Press the arrow key after "run" |
| 2:19 | 17 SDG Goals | "This helps five goals of the United Nations, from clean energy to life below water." |  |
| 2:24 | 18 Team | "We ask for two people: a developer with a real site, and a grid engineer who checks us." |  |
| 2:30 | 19 Vision | "Bangladesh first: ten gigawatts at sea could give 19 percent of our electricity, once price and cost fit. Then the same check for every windy coast." |  |
| 2:40 | 20 Thank You | "Thank you." | Leave it on the screen |
| 2:41 | | Stop. 19 seconds are left for slow clicks. | |

The four steps start at 0:36 and take one minute. The times were measured on 27 December 2026: a computer voice read every line at its
normal speed, with a third of a second between lines. That is not a person with clicks: say it aloud twice with a clock before the talk.

**Questions about the technology:** close Present and open **Technical, System architecture**. The buttons on top change the figure.
Every point of the submission form is under **Product, Product matrix**, with a filter for what runs and what does not.

**Live demo** in the bar opens the platform in a new tab.

If the live demo is slow, stay on **Place** and speak over the map. If the map pictures do not load, the page draws its own map. If the planner is slow, stay on **23 September** and say what the plan adds: 460 megawatts.

**One sentence to remember:** Aeolus AI checks a wind plant that does not exist yet. It does not control electricity; the government
and its grid company do that. The demand planner is a simulation: say "could move", never "we moved". Say "virtual wind plant", not "virtual power plant": to an energy expert the second means many real
batteries and generators run together.

### Where each judging point is answered

The slide labels are the pitch sections, not the judging points. *Answers to the marking points*, the first section under
**Proof** on `/docs`, lists every point by name with our answer, a link to the proof, and what is still missing.

| Point | Slides | Sections on the page |
|---|---|---|
| Impact | 1, 2, 3, 4, 7, 9, 10, 17 | Who gains, Nature and climate |
| Creativity | 5, 7, 9, 10, 14, 15 | What is new here, The nine steps |
| Validity and business | 7, 8, 10, 11, 12, 13 | The same planner for one business, Check against the real plant, The planner tested on 340 real days, Forecasts sealed before the day, Checked a second time, How sure we are, First customers |
| Technical | 7, 8, 10, 15 | What we do and what we do not, Nine zones, Responsible AI, Security, How a pilot would check us |
| Presentation | all | The two live demos |
| Uncertainty, resilience, rules | 7, 8, 10 | How sure we are, When things go wrong, Rules and standards |
| 100 million dollars | 11, 16, 19 | The 100 million dollar case, Is there a demand? |
| Usage, forecast, plan, savings; grid limits; a person can stop it | 10 | The demand planner is a simulation, The planner tested on 340 real days, Virtual wind and moved use together, A plan must pass these checks first, What moving use would cost |

### Likely questions

- **Some words in your form are not right.** Say it first, before they do: "Yes. The form is closed, and some points in it are wrong. The AI learned from 30 farms, not 10,000, and there is no XGBoost. The addresses for AI assistants point to our old server; the new ones work and need a sign-in." Then show *Corrections to our submission form* on `/docs`.
- **Is your data right?** The grid data is the operator's own log. We set our wind source beside nine places in Bangladesh where wind was measured (NREL, 2018): 0.7 metres per second off, too low at 8 of 9. Corrected by them, the Cox's Bazar plant gets 15.1 percent, range 6.4 to 21.8; 16.4 was real. Physics alone says 9.4. None of the nine is at sea. Show *Is the data right?*
- **Does your range hold?** For tomorrow's use, yes: 80 of 100 hours. For one day of the plant 76 of 100. For six months ahead it failed: 28 of 100 instead of 80. We widened it, and 2027 will show. Show *With AI, without AI, and always a range*.
- **Do you forecast months?** Yes, six, sealed before they begin. In the test on 2026 it missed by 6.4 percent, "same month last year" by 7.5. January 2027: 12,300 megawatts in the highest hour of a usual day, between 11,034 and 13,566.
- **What comes after your check?** A year of measured wind, seabed, grid study, tender, permits. NREL and SREDA count 3 to 6 months for finding the site, which is our part, and years for the rest. Show *After the first check*.
- **Who does the same today?** Vortex, Youwind, Vind AI, Aegir Insights, WAsP, UL. They are stronger in trust and experience. Show *Similar companies today*.
- **Is it safe, and how many people can use it?** 27 attacks of our own, one gap found and closed. 100 visitors at the same time on our computer without an error; a server as small as our free one gets slow at about 20. No outside test yet.
- **Does the AI work at a real plant?** Yes at one, after it learned from it: 5.0 points off on a usual day, physics alone 7.1. That test used the weather that really came. For a new site the AI learned only from US farms; with the wind of the same year it says 25.8 % at Cox's Bazar and 16.4 % was real, so we mark it as unverified. Show *The AI, tested on the real Cox's Bazar plant*.
- **Where does 200 billion dollars come from?** It is our estimate for all countries on the bay. For Bangladesh alone we can show the sum: 538 open squares of 100 MW are 54 GW, and the first planned farm costs 1.3 billion for 500 MW. That makes about 140 billion.
- **The World Bank says Bangladesh has 0 GW at sea.** Its map counts only wind above 7 m/s. Ours is mostly 5 to 6.5. So the exact place and turbine decide if a farm can pay, and some places never will. That is why the first choice matters.
- **Do 6 to 7 of 10 sites really fail?** It is an estimate from our research paper. We found no public source.
- **WindAI sells a check for 49.99 dollars. Why you?** It checks a point that you give it. We search the whole sea, with storms, depth and borders, and show the cost in the same run. It learned from more than 300 farms, we from 30.
- **Do all nine steps work?** Six are live. Three run in our lab. The lab version gives 96 GWh for Cox's Bazar, the real plant about 86. An older version gave 181, because one correction was multiplied twice; we found and repaired it. One plant is not enough proof, so we do not use it live until it is checked on more. Show *The nine-step method*.
- **Do the AI agents collect the wind data?** No. Our programs collect and check it first. The agents ask our tools for it. Only the forecast is asked live. Show *How the AI agents get and use the data*.

- **Do you control the electricity?** No. The government and its grid company do. The planner is a simulation on the screen. It is connected to nothing.
- **What did the planner save?** Nothing yet; it is a replay. Over 340 real days, moved use alone cuts the highest hour by 463 MW on average, one timetable a month by 442, a simple fixed rule by 48. It makes the peak higher on 5 days, the rule on 143. With 1,000 MW of virtual wind it avoids 28 percent of the power cuts (likely 22 to 36), but only if oil plants can give a little more; if not, 19. The wind alone gives 22.
- **You see only national totals.** For the hours, yes. For the nine zones there is one value a day from the Power Development Board. If no zone could help another, 77 percent of the evening effect would be left, and 84 if we sign up users first where the cuts were worst. Single lines we do not know; the grid company does. Show *Nine zones, not one country*.
- **Where would you start?** In the Mymensingh zone. It uses 8.5 percent of the evening power and takes 25 percent of the cuts. It lost 12.5 percent of its own evening use, Dhaka 2.2.
- **Did you make any forecast before the day, or only replays?** Yes, sealed ones, with a fingerprint. GitHub is set to write one each evening, and our own computer is the reserve. The grid's own log marks it. The first, for 26 December 2026, missed by 2.7 percent, "same as yesterday" by 8.1. One day proves little, and that file became public only at 1:33 am of its day, so for it only our own clock says "before". There is none for 27 December: the computer was off. Show *Forecasts sealed before the day*. Over the year a forecast made that early (15 hours known) missed by 4.4 percent, one made at 8 pm by 4.1, one made at midnight by 3.7. The plan's effect is still a simulation, because nobody follows it.
- **Where does the AI really matter?** As the guard against false data: 97 of 100 false days noticed. A plain formula without AI, fitted on the same two years, notices 44 to 52, and 64 to 67 when we make it as strict as the AI (23 false alarms each). "Same as yesterday" notices 28 to 40, the 7-day average 7 to 17. And on unusual days. For a normal day a timetable is nearly as good, and we say so.
- **Then why a daily plan at all?** On top of a timetable it adds only BDT 0.15 billion a year, less than the 1.4 billion it costs to run. So it is not for every day. It is for days when oil is short, when an hour must be closed, or when the AI expects something unusual. If a new plan goes out only on those 149 of 335 days, 651 megawatts come off instead of 658.
- **Could you stop the plan during the day?** A person can. We also tried an automatic stop: higher peaks fall from 5 days to 3, but the plan takes 353 MW off instead of 463. So it costs more than it helps, and we do not use it.
- **What if false data is not noticed?** Ten percent too low is seen only every second time. Data that drifts slowly over a week is almost never noticed (2 to 13 percent), because the forecast learns from it. We let those days run: the plan still took more than 600 megawatts off, with a higher peak on two days at most. A whole day that is too high or too low keeps its shape, and the plan uses the shape.
- **Who can use the planner without the government?** Any company with a meter that is read every hour. Choose *One business*, then *Your own meter*. If a judge has a file, load it. If the last step says "Not worth it", say so: that is what the tool is for.
- **How good is the AI for one company?** On 45 real meters it never saw it misses by 5.1 percent, the best simple way by 5.9. It wins on 42 of 45. On an irregular steel factory it loses, so the tool tests all ways first. The meters come from Portugal and Korea; we found no open ones from Bangladesh.
- **Does the company plan help the grid too?** Yes, that is a rule. Electricity is cheap from 11 pm, but between midnight and 3 am the country had its worst power cuts of 2026. So nothing is moved to 11 pm to 3 am.
- **How much does the AI add on unusual days?** On those 67 days our plan takes 696 MW off the highest hour, with the 7-day average 676, with a timetable 658, with "same as yesterday" 594.
- **Is 10 percent realistic?** It was measured in Delhi in 2013: 144 customers used 10 percent less when they were asked a day before. In Bangladesh nobody has measured it. That is our next step.
- **What does a power cut cost?** A study of November 2026 (RAPID) says 227 taka for each unit, on average. For the same three months it counted 2,378.6 GWh of missing power; we count 2,380.8 from the same kind of log. At that price moving use is only right when oil plants have power to spare. If not, build new power first; the careful plan (416 MW) does hardly any harm meanwhile.
- **Does it save CO2?** Moved use alone does not. It adds about 594,000 tonnes and 4.2 billion taka of fuel, because more people get power. Virtual wind alone saves 472,000 tonnes; with moved use as well, 169,000 are left.
- **What if the forecast is wrong or the data is false?** Show *A plan must pass these checks first*. Nine tests run live, on the day that is shown. An error of 30 percent in one hour is always noticed in our test, one of 15 percent too, and so are two hours in a row that are wrong by 15 percent, a whole day of 15 percent in 97.
- **What does a managed kW cost?** About 5,323 taka a year, with set-up costs from the United States. It pays back in about 6 years; the range is 2.2 to 12.5.
- **How much use can move?** We assume 400 to 1,050 MW, depending on the month, from public statements. Not measured.
- **Is this real?** The software and the wind data are real. The plants on the screen are virtual. There is no pilot or customer. Show *What we do not know yet*.
- **Can a bank use it?** No. It is a first check. A bank needs a year of measured wind and an independent report.
- **How do you get 41 percent?** The plan was 145.7 GWh a year (The Business Standard). The national log gives 86.2. The gap, 59.5, is 41 percent of the plan. Show *Cox's Bazar: how we get 41 %*; each step has its link.
- **I read that 23 percent was expected.** Yes, an engineer of the plant said so in 2026 (The Daily Star). That is 121 GWh a year, and against it the plant makes 29 percent less. We use the 2024 plan because it is given in energy for a year. Both say the same: less than planned.
- **Why does Cox's Bazar make less than planned?** It is not proven. The engineer says the wind was weaker in recent years. The log shows only the output, so repairs or a full grid are possible too.
- **What is missing in the energy number?** Losses between turbines, in cables and during repairs. A real plant will make less.
- **Is the build cost right for the sea?** The slider starts at the world average for wind at sea, about 350 million taka per MW (IRENA). Cox's Bazar on land cost 238 million.
- **Does this wind plant pay?** Only maybe. At 14.7 taka, the price a plant on land gets, it pays on the AI number (13.5) and not on careful physics (23.3). Losses between turbines and in cables come on top. So measure before anyone builds.
- **Do you really avoid power cuts?** Wind does: 22 percent of them in our replay. Moving use helps only if oil plants can give a little more in those hours: then 28 percent, else 19, less than wind alone. For that case there is the careful plan: 22 percent, as with the wind alone, and 416 MW off the highest hour. The lower highest hour, 658 MW, does not depend on that.
- **What if the meter data is false?** The plan is not signed and not given out until a signed-in operator has looked. The decision goes into a log that shows any change.
- **Who can approve a plan?** Only a signed-in operator. Sign in under **Admin**, open the planner, step 3, and scroll to **Decision log**: approve, reject, or stop all plans. Everybody can read the log, without names. Each plan ends at midnight of its day.
- **What if a power cut costs people more than oil power?** If oil has no spare power, the normal plan gains nothing once a unit cut off costs more than 46 taka. The careful plan then does hardly any harm, but it pays back very slowly. The newest price we found is 227 taka (RAPID, 2026). At that price, without spare oil, build new power first. Show *What moving use would cost*.
- **How much of the planner is AI?** The forecast. It matters on unusual days: on the 67 days for which it expected the biggest change it missed by 5.8 percent, "same as yesterday" by 9.7, the 7-day average by 17.9, and our plan took 696 MW off the highest hour, a timetable 658. Over the whole year the gain comes mostly from choosing the hours well. One timetable a month, made by the same planner without AI, takes 442 MW off the highest hour; a new plan each day with the AI forecast 463; a simple rule 48. With virtual wind the same planner without AI, expecting the average of the last 7 days, gets 657 MW against 658. So: a timetable for normal days, the AI for unusual ones.
- **Is the plan always safe?** On the forecast, yes. On the real day the highest hour would have been a little higher on 5 of 340 days, and one hourly change steeper on 26. The checks use national totals, not single lines.
- **100 million dollars?** 2,500 large companies (45 million), 15,000 teams (36) and 5,500 regional studies a year (19). It needs many countries. It is a sum, not a forecast.
- **Who buys first?** A company that develops wind farms, when it has a new site or must compare sites. Target for year one: 100 companies, 40 talks, 15 demos, 5 paid pilots, 3 customers.
- **Who checked your numbers?** Nobody outside yet. A separate script repeats the main sums, and we compared with one real plant.
- **Which part is AI?** The wind correction, the grouping of the sea, the forecast of tomorrow's use, the forecast for one company, and the agents that search, design and explain. The physics and the money are plain, tested code.
- **Does your wind estimate hold at a real plant?** Cox's Bazar makes 16 % of full power. We said 22, the owner 28. It is one plant and our range is wide.

If the network fails: use the PDF (**Share**, **Save as PDF**), saved before the talk.

---

## The older wind-planning walkthrough

> **Live Frontend:** `https://aeolusai.vercel.app/dashboard`  
> **Live Backend:** `https://aeolus-planner-api.onrender.com` (`GET /health`, `/api/v1/*`)  
> **Scope Reminder:** Every screening output carries `"disclaimer": "demo screening data, not bankable"`. Physics yield is always presented as the conservative lower screening baseline alongside the US-trained AI upper-range scenario — never as bankable P50/P75/P90 predictions.

---

## 0. Pre-Demo Warm-Up (2 Minutes Before Presenting)

Render's free plan sleeps after 15 minutes of inactivity (~30–60 s cold start; up to 2 minutes worst case). Warm it up **before** starting the 3-minute timer:

1. Ping the backend health endpoint (in a browser tab or PowerShell):
   ```powershell
   Invoke-RestMethod https://aeolus-planner-api.onrender.com/health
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
- **Talking point:** *"Aeolus AI pairs a live 2D/3D digital twin with long-term ERA5 screening parameters across 10 Bangladesh wind sites, clearly separated from short-range 48-hour forecasts and marked as demo screening data, not bankable."*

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
  - Streamed Markdown response showing Cox's Bazar physics & AI figures and caveats, followed by clickable **Sources** chips (e.g., `04_ai_correction_model.md`, `05_data_notes_and_caveats.md`).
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
