# Evidence: every claim, its code, its test and its limit

Checked on 27 December 2026. "Repeated" means that the number is computed again by an automatic test. All paths start at the top
of this repository.

## 1. The challenge, part by part

| The challenge asks for | What runs | Where | Test | State | What is missing |
|---|---|---|---|---|---|
| **Usage** | Hourly use of the country, live from the grid operator's public log | `backend/app/services/demand_service.py` (`_fetch_live`, `parse_page`) | `test_reads_the_operator_page_with_its_hidden_column`, `test_a_row_that_does_not_add_up_is_dropped` | Works, tested | One number an hour for the whole country; for nine zones one value a day |
| **Forecast** | One linear model and six small neural networks, averaged | `forecast()`, model in `backend/app/data/demand_model.json` | `test_published_forecast_error_is_what_the_shipped_model_really_does`, `test_the_model_never_trained_on_the_test_year` | Works, tested on 340 days | The range holds 80 % of the hours since 27 December 2026; the first one held 70 % |
| **Control** | A plan for tomorrow. A signed-in person approves, rejects, closes hours or stops it | `build_plan()`, `backend/app/services/decision_service.py` | `test_plan_is_the_best_one_not_only_a_good_one`, `backend/tests/test_demand_proof.py` | Works as a simulation | Connected to no switch or meter. No grid company has used it |
| **Savings** | Highest hour, power cuts, fuel, CO2 and payback of every plan | `_savings()`, `_economics()` | `test_scoring_by_hand`, `test_payback_arithmetic` | Works, simulated | Not measured. How much use can move is an assumption |
| **Grid limits** | Seven rules, checked by separate code; a plan that breaks one is made smaller | `backend/app/physics/flex.py` and `build_plan()` | `test_the_checker_catches_each_kind_of_bad_plan`, `test_every_plan_of_the_year_passes_the_independent_checks` | Works, tested | No single lines or stations |
| **Cyber and operational safety** | Signed plans that end at midnight, false data waits for a person, a decision log that shows changes | `sign()`, `data_check()`, `decision_service.py` | Nine drills on each of 335 days; live at `GET /api/v1/demand/drills` | Works, tested by us | No outside security test. Errors under 10 % often pass |

## 2. The numbers on the slides

| Claim | Result | Repeat it | Honest limit |
|---|---|---|---|
| The plan takes 658 MW off the highest hour, with 1,000 MW of virtual wind | Repeated on every push | `python -m app.cli demand-backtest` | One timetable a month reaches 639 MW. The same planner without AI reaches 657 on average |
| The AI matters on unusual days | It misses by 5.8 %, a plain formula by 8.2, "same as yesterday" by 9.7 (67 days) | `unusualDays` in `backend/app/data/demand_wind_backtest.json` | The days are chosen by how far the AI is from the last week |
| The AI guards against false data | 97 of 100 whole days that are 15 % wrong are noticed, a plain formula at most 67, with the same number of false alarms | `guard` in the same file | Data that drifts slowly over a week is almost never noticed (2 to 13 %) |
| 28 % fewer power cuts with wind and moved use | Wind alone gives 22 | `methods` in the same file | Only if oil plants have power to spare; if not, 19 |
| Works for a company it never saw | 5.1 % against 5.9 % for the best simple way, better on 42 of 45 meters | `backend/tests/test_meter.py` | Meters from Portugal and Korea |
| The Cox's Bazar plant makes 29 to 41 % less than planned | Counted from the operator's log | `backend/app/data/cox_bazar_plant.json` | The reason is not known for sure |
| An AI that learned from half a year of the Cox's Bazar plant misses the next 168 days by 5.0 points (physics 7.1, yesterday 9.4); R² 0.88 | Taught until 30 June 2026, tested from 1 July; scores are worked out from saved days and the operator's log | `backend/app/services/plant_test.py`, `backend/scripts/validate_plant.py`, `backend/tests/test_plant_test.py` | One plant, one year, with the weather that really came. A simpler AI got R² 0.72. It needs a plant that runs: the correction for new sites is another one, and with the wind of the same year it is too high (25.8 % against 16.4 %) |

### Is the data right, and do the ranges hold? (since 27 December 2026)

| Claim | How we know | Limit |
|---|---|---|
| Our wind source is 0.7 m/s (16 %) off at nine measured sites in Bangladesh, too low at 8 | [NREL/TP-5000-71077](https://docs.nlr.gov/docs/fy18osti/71077.pdf) beside ERA5 in the same months: `backend/scripts/validate_masts.py`, `backend/app/data/masts.json`, `backend/tests/test_bands.py` | All nine are on land or on the beach, 2014 to 2017 |
| Corrected by these nine, the Cox's Bazar plant gets 15.1 % (6.4 to 21.8); 16.4 % was real | `backend/app/services/mast_service.py`; the plant is not used in the correction | One plant. With the wind of many years, as the app does, 12.1 % (5.0 to 17.9) |
| Each day of the plant has a range of ± 6.3 points; the real value was inside on 76 % of 168 days (80 % wanted) | Width from the taught months only: `plant_test.py` | One plant |
| The range of tomorrow's use holds 80 % of the hours on 340 days | Its width comes from the last 28 days: `band_width()` and `band_check()` in `demand_service.py` | It does not change the plans |
| The range of the AI holds 8 of 10 US farms | ± 10.5 points: 24 of 30 farms inside, each judged without itself: `correction_check()`. Until 27 December 2026 it was ± 6.2 and held 17 of 30 | US farms on land. The one plant in Bangladesh is inside |
| Six months ahead: 6.4 % off in 2026, "same month last year" 7.5 | Chosen on 2024 and 2025, tested once on 2026: `backend/app/services/month_service.py`, `backend/tests/test_months.py` | 12 months only. **The range failed: 28 % inside, not 80.** It now looks at the last 12 months (38 % in the same test) |
| The chat reads 22 % fewer tokens: 38,042 before, 29,637 after, for ten usual questions | Counted by Groq, two runs each: `backend/scripts/token_report.py`; the same tools were used and no answer failed | Our own ten questions, 27 December 2026 |
| The pitch, both demos and the proof work when the server is away | Saved copy, looked at with the server switched off: `frontend/js/docs/saved.js`, `frontend/tests/saved-copy.test.mjs` | A copy with its date. Not the app with your own sites |
| Attacks: 27 of our own, one gap found and closed | `backend/tests/test_attacks.py` | Not an outside test |
| Load: 100 visitors at the same time, no error, 95 % within 1.8 s; on a server as small as the free one 20 visitors, 95 % within 2.1 s | `backend/scripts/load_test.py`, 27 December 2026 | On our own computer. The public server was not loaded |

## 3. Forecasts written down before the day

| Day | Written, by our clock | Public on GitHub | Missed by | "Same as yesterday" |
|---|---|---|---|---|
| 26 December 2026 | 25 December, 5:51 pm | 26 December, 1:33 am | **2.7 %** | 8.1 % |

One day proves little. And this file became public 1.5 hours after its day had begun, so for this day only our own clock says
"before". There is no file for 27 December: the computer that writes it was off. Since then `.github/workflows/seal.yml` is meant to
write the forecast on GitHub every evening, so that an outside clock shows the time. All days, also the bad ones, stay in the table:
`GET /api/v1/demand/sealed`.

**Months:** January to June 2027 were written down on 27 December 2026 (`backend/app/data/sealed/months/2027-01.json`,
`GET /api/v1/demand/months`). `.github/workflows/seal-months.yml` is meant to write the next six on the 28th of each month.

## 4. AI: what it does, and what it does not

| Task | Kind | Checked against |
|---|---|---|
| Forecast of the country's use | Linear model and small neural networks | Four ways without AI |
| Forecast for one meter | 150 small decision trees | Four simple ways; the tool takes the closest one of the last four weeks |
| Noticing false data | The gap between forecast and data | "Yesterday", 7-day average, plain formula |
| Correcting the wind energy | Trained on 30 US wind farms | Farm by farm, always one left out |
| Chat, agents and reports | Language models (Groq), with tools and document search | A number that is not in our own results is refused in comments and agent answers. The free chat has no such check |
| **Without AI, on purpose** | The plan, the rules, energy, cost and payback are plain tested code | Fixed results and sums by hand |

### The report's newer numbers (since 27 December 2026)

| Claim | How we know | Limit |
|---|---|---|
| Losses between turbines | Jensen model, checked by hand for two turbines (`tests/test_site_risk.py`) | All wind directions count the same. Only in the AI report; the main numbers leave these losses out |
| P50, P75, P90 | 500 draws from the AI's error on unseen farms, the loss and the wind years | The spread of years (6 %) and of the loss (25 %) are assumptions. Not a bank study |
| The AI correction is marked "unverified" | On farms it had not seen its R2 is -0.59: it misses by 6.2 points on average, physics alone by 10.2. But guessing the average of the 30 farms misses by only 5.1 | So use it as an upper estimate, never as proof of one place |
| Storm risk | Storms since 1980 within 100 km, 64 knots or more (IBTrACS) | The limits between low, medium and high are ours |
| Loan cover (DSCR) | Sum by hand in `tests/test_financial_service.py` | The loan is an example. The energy is before the losses between turbines |
| Trick check of questions | 12 sentences on 27 December: 5 of 6 tricks found, 2 false alarms in 6 normal ones | A very small test. A finding makes the rules stricter; it blocks nobody |

## 5. Tests that run on every push

`.github/workflows/proof.yml`: the planner's year is computed again and must match the published numbers; all other server tests;
all page tests; a search for known security holes in the libraries. `.github/workflows/watch.yml` looks at the live service every
30 minutes. `.github/workflows/browser.yml` opens each page in a real Chrome, large and small, every day.

## 6. The video of 15 December 2026

https://youtu.be/SLEeXIhNtjs is older than the Grid Planner. It shows the wind part and not usage, forecast, control and savings; for
those open https://aeolusai.vercel.app/grid/. Three things in it need a word:

| The video says | What the code does |
|---|---|
| Five agents: wind resource, climate risk, technical, financial, reporting | True since 27 December 2026. When the video was made, wind and climate were not separate agents. Only the first and the last step may use a language model |
| The Bay of Bengal holds a 200 billion dollar opportunity | Our own estimate for all countries on the bay. We found no public study with this number |
| Five servers for other AI assistants | All five answer online, but the graph one has no graph database connected and says so |

## 7. What we do not have

No customer, no signed letter, no pilot, no measured saving. No check by a grid engineer or wind engineer. No outside security
test. No tested willingness to pay. The next steps are in [FIELD_TRIAL.md](FIELD_TRIAL.md): five talks and one measured evening.
