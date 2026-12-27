# Aeolus AI

**Test wind power before anyone builds it: the right place, the right hour.**

Aeolus AI builds a virtual wind plant for Bangladesh and the Bay of Bengal and says early if a place is worth measuring.
Then it puts that plant into real days of the national grid and shows which electricity use could move to a better hour.
Made for the challenge *Energy Brain*: usage, forecast, control, savings.

It is a first check (pre-feasibility) and a simulation. It is connected to no power plant, meter or switch. The government and
its grid company decide.

## Open it

| | |
|---|---|
| Slides, proof and technical pages | https://aeolusai.vercel.app/docs |
| Grid Planner Dashboard (usage, forecast, plan, savings) | https://aeolusai.vercel.app/grid/ |
| Wind Power Dashboard (choose a place, build a virtual plant) | https://aeolusai.vercel.app/dashboard |
| API, with its description | https://aeolus-planner-api.onrender.com/docs |
| Video, under 3 minutes (the wind part; the Grid Planner came later) | https://youtu.be/SLEeXIhNtjs |
| Design | https://www.figma.com/proto/LNd8i5D1jEVo9YZRRoAGbH/AeolusAI-Cloudcamp |

The free server sleeps after 15 quiet minutes. The first page may take a minute.

## What was tested

| Question | Result | Kind of proof |
|---|---|---|
| Does the plan lower the highest hour? | 658 MW on average with 1,000 MW of virtual wind; wind alone 198, the best simple rule 515, one timetable a month 639 | Replay of 335 real days |
| Is the AI forecast better than simple ways? | Misses by 3.7 %, "same as yesterday" by 6.2 % | 340 days of 2026 it never learned from |
| Did it ever forecast before the day? | Sealed for 26 December 2026: missed by 2.7 %, "same as yesterday" by 8.1 % | One day only. Published 1.5 hours after that day began |
| Does it notice false data? | 97 of 100 whole days that are 15 % wrong; a plain formula at most 67 | Our own test |
| Does it work for one company? | Misses by 5.1 %, the best simple way by 5.9 % | 45 real meters it never saw, none from Bangladesh |

**What is missing:** no customer, no pilot, no check by an outside expert, no measured wind from the sea of Bangladesh.
Every claim with its code, its test and its limit: **[docs/EVIDENCE.md](docs/EVIDENCE.md)**. The submission form beside the code:
**[SUBMISSION_FORM_ANSWERS.md](backend/docs/SUBMISSION_FORM_ANSWERS.md)**.

## Run it

Needs Docker Desktop and Node.js.

```powershell
cd backend
Copy-Item .env.example .env      # set JWT_SECRET (32 characters or more) and POSTGRES_PASSWORD
docker compose up --build        # API on http://localhost:8000
```

```powershell
cd frontend
npm run dev                      # website on http://localhost:5500
```

Repeat the proof:

```powershell
docker compose exec api python -m pytest -q                      # over 1,100 tests, in backend/
docker compose exec api python -m app.cli demand-backtest        # the whole year again
npm test                                                         # page tests, in frontend/
```

## Where things are

| Folder or file | What |
|---|---|
| `backend/` | FastAPI server, forecast, planner, site design, AI agents, 5 MCP servers. Start with `backend/README.md` |
| `frontend/` | The website, plain JavaScript without a build step |
| `docs/EVIDENCE.md` | Claims, proof and limits |
| `backend/docs/SUBMISSION_FORM_ANSWERS.md` | What the submission form says, checked against the code |
| `docs/OPERATIONS.md` | Watching, alarms, backup, what to do when something fails |
| `backend/docs/SCALE_CASE.md` | What 100 million dollars a year would need |
| `docs/FIELD_TRIAL.md` | The plan for the first talks and the first measured evening |
| `docs/HOSTING.md`, `RUNBOOK.md` | How it is put online, and every step by hand |

Data: Power Grid Bangladesh PLC (hourly log), Open-Meteo, MET Norway, ERA5, GEBCO, Global Wind Atlas, OpenStreetMap (ODbL). Not in
this repository: `.env`, raw data sets and keys.
