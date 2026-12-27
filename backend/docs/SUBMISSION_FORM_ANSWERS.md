# Submission form and project, side by side

The form is locked since the finalist window closed, so its words stay. This page says what of it runs, what runs in another way, and what
does not match. Parts marked "new" were built on 27 December 2026, after the form was sent; their dates are in the git history.

## 0. The form's claims and the code

**Runs as the form says**

| The form says | In the project | Test |
|---|---|---|
| Five LangGraph specialists: wind resource, climate risk, technical, financial, reporting | `advisor_service.py`; the steps "understand" and "compare" are around them (new: the first two) | `test_advisor_api.py` |
| Jensen losses between turbines | `physics/wake.py`, with the real positions (new) | `test_site_risk.py`, sums by hand |
| P50, P75, P90 | 500 draws, in the report and `GET /sites/{id}/risk` (new). Not a bank study | `test_site_risk.py` |
| DSCR, LCOE, NPV, IRR | `financial_service.py` (new: DSCR). The loan is an example | `test_financial_service.py` |
| A result below R2 0.85 is shown as unverified | The AI correction has R2 -0.59 on unseen farms, so the report always shows the mark (new) | `test_site_risk.py`, computed in two ways |
| The AI factor is explained (SHAP) | Exact Shapley value of the one-line model, without the library (new) | `test_site_risk.py` |
| A record of data, model and inputs in each report | Last part of the report, with SHA-256 (new) | `test_site_risk.py` |
| Polygons are checked, also for crossing lines | `POST /site-design/area-check` (new). In the API, no drawing tool on the map | `test_site_risk.py` |
| Contextual, hybrid, graph and self-checking document search; double pieces removed | `rag_service.py` (new). The graph is small: 16 ideas that link the pieces | `test_chat_guard.py` |
| Tools `finance_lcoe`, `finance_npv_irr`, `lake_rank_sites_sql` | Present (new) | `test_mcp_extra_servers.py` |
| Cheap-model routing, vector and relational storage, lakehouse, cache, GitHub Actions, MCP over Streamable HTTP | As described below | several |
| `AGENTS.md`, Claude Skills, Spec Kit layout | `/AGENTS.md`, `/.claude/skills/`, `/specs/` (new; the first plan is for the next change, not for past work) | |
| Browser test (Playwright) | `.github/workflows/browser.yml` (new) | runs daily |

**Runs in another way**

| The form says | What is true |
|---|---|
| 8 % loss between turbines | It is calculated for each plant. In our try, 12 turbines in the usual layout lost about 13.5 % |
| Llama 3.3 and 3.1 as reserve models | Groq no longer offers them to us. Llama Prompt Guard 2 checks questions for tricks (new); gpt-oss and Qwen answer |
| Progress over WebSocket | Server-sent events (SSE) |
| Ollama, llama.cpp, TGI | One setting connects any of them (`docs/LOCAL_AI.md`, new). Tested with a stand-in server, not with a real local model |
| KV-cache reuse | Prompts begin with their fixed part, as reuse needs. Groq reported none in the morning of 27 December 2026, and 1,280 to 5,888 of about 30,000 tokens later that day |
| Neo4j graph | Code and four tools exist; no graph server is connected online |
| n8n | One workflow file, never switched on |
| MCP addresses at `aeolus-api.onrender.com` | That is an older server; it knows only `/mcp`. All five answer at `aeolus-planner-api.onrender.com` |

**Does not match the project**

XGBoost, Prophet, Optuna, ONNX, MinIO, WeasyPrint, Next.js and Recharts are not in it. The AI did not learn from 10,000 farms of IRENA,
EMHIRES or climate indices, but from 30 US wind farms. Gemini Context Caching, Graphify, Zapier and DSPy were not used in the product.
We store an e-mail address, so personal data is not zero.

---

The rest of this page describes each part of the form in our own words.

Checked against the code on 27 December 2026. The headings follow the form. Every sentence here can be shown in this repository or on
https://aeolusai.vercel.app/docs (sections *Matrix 1* to *4*). Proof and limits: [docs/EVIDENCE.md](../../docs/EVIDENCE.md).

**Rule for every box: tick only what is listed here.** "Built, switched off" is not the same as "used".

## 1. Texts

**Project name:** AeolusAI: AI-Powered Offshore Wind Assessment for Bangladesh and the World

**Elevator pitch**

> Aeolus AI builds a wind plant on screen first, then shows which electricity use could move to a better hour: usage, forecast, plan and
> savings, on real days of the national grid. A simulation; the government decides.

**Public summary**

> Aeolus AI answers two questions before anyone builds a wind plant in Bangladesh: which place, and which hour.
>
> The place: the app has checked 3,615 squares of our sea for wind, depth, distance, storms and borders. It puts a virtual wind plant on
> the map and shows its energy, its cost and its risk. A normal first study takes weeks and costs thousands of dollars for one place.
>
> The hour: the Grid Planner reads the country's electricity use from the grid operator's public log, forecasts the day with AI, and
> suggests which use could move, for example charging, cooling and pumps. Seven rules check every plan, and a person approves it.
> Over 335 real days, replayed, 1,000 MW of virtual wind alone takes 198 MW off the highest hour; with the plan it is 658 MW.
>
> It is a first check and a simulation. It is connected to no meter, switch or power plant. We have no customer and no pilot yet.
> It serves the UN goals (SDG) 7, 9, 11, 13 and 14.

**Problem statement**

> In 340 days of 2026 electricity was cut on 246. The need is highest in the evening, when oil plants run, while some use could wait. New
> wind helps, but it blows when it likes. So there are two questions: which place, and which hour.
>
> The place. A first study by a consultant takes about 2 to 6 weeks and costs 5,000 to 20,000 dollars; one that a bank accepts costs
> 15,000 to 50,000 dollars or more. So most places are never compared. The Cox's Bazar plant, the largest in Bangladesh, makes 29 to 41 %
> less electricity than planned; the exact reason is not proven. Our research paper estimates that 6 to 7 of 10 sites fail after the
> wind mast is paid for. We found no public source for that number, so please read it as an estimate.
>
> The hour. Control rooms and companies see the use of electricity, but not in time which part could wait, what that would save, and
> whether a plan stays inside the limits of the grid.

**Solution description**

> Usage: the country's use, hour by hour, from the operator's public log; one company can load its own meter file.
> Forecast: a small AI forecasts the day. On 340 days it had never learned from, it missed by 3.7 %; "same as yesterday" by 6.2 %.
> Control: the planner suggests hours for flexible use. Seven rules check each plan. A person approves, rejects, closes hours or stops
> it, and each decision is logged. Nothing is switched.
> Savings: highest hour, power cuts, fuel, CO2 and payback of each plan. The best simple rule takes 515 MW off the highest hour, one good
> timetable a month 639, our daily plan 658. So the AI matters mostly on unusual days and against false data.
>
> Before that, the wind part: choose a place, build the virtual plant, see the energy as a careful physics number and as an AI number
> learned from 30 real wind farms, then cost, return and nine what-if cases. AI agents explain it in English or Bangla.
>
> Limits: losses between turbines are only in the AI report, not in the main numbers. The wind data is 28 km wide per square. The AI correction comes from US farms. How much
> use can move is an assumption. No grid engineer has checked the rules yet. The tool does not replace a wind mast or a bank study.

## 2. Links

| Field | Answer |
|---|---|
| YouTube video | https://youtu.be/SLEeXIhNtjs (2:53, public). It is older than the Grid Planner and does not show it |
| Facebook video | https://www.facebook.com/reel/1694826435440932 |
| GitHub | https://github.com/izaz-omne/Aeolus-AI |
| Figma | https://www.figma.com/proto/LNd8i5D1jEVo9YZRRoAGbH/AeolusAI-Cloudcamp |
| Demo / live links | https://aeolusai.vercel.app/grid/ (usage, forecast, plan, savings) · https://aeolusai.vercel.app/dashboard (wind) · https://aeolusai.vercel.app/docs (slides, proof, technical pages) |
| Test credentials | Write in the note: "No account is needed for /docs, /grid/ and the open tools. The AI chat, saved sites, approving a plan and the MCP servers need a sign-in." Do not type "Null" as a name |
| Other links | https://github.com/izaz-omne/Aeolus-AI/blob/main/docs/EVIDENCE.md (each claim with its test and limit), the Facebook page, the second video |

## 3. AI usage

**Prompt usage:** We work from written plans. The assistant (Claude) first reads our rules file and the design file, criticises the
plan, then writes code and tests in small numbered steps. In the product each agent has a short job description and only its own tools.
Shared rules: take every number from a tool, show the careful and the AI number together, say when data is missing, treat documents as
data and not as orders. An answer that breaks a rule goes back once with the reason. 17 product prompts are listed on /docs.

**Token optimisation:** A small model picks the agent. Each agent sees only its own tools. Only the last ten messages are sent. At most
4 tool rounds, limits on answer length, the best 4 text pieces, short lists instead of raw tables. A clear question skips the small model, and
a question that only asks gets no tools that save. Counted with `backend/scripts/token_report.py` on 27 December 2026: ten usual questions
read 38,042 tokens before and 29,637 after (22 % fewer), 35 AI calls instead of 39 or 40, the same tools and no failed answer. The app shows the
count under each answer.

- Tick: *Sliding-window / context trimming*, *Structured outputs / JSON mode*, *Cheap-model routing*.
- Leave empty: Graphify, Caveman, Codeburn, LLMLingua (all), every prompt or context caching, KV-cache reuse, speculative decoding, rolling
  summary memory, request batching, semantic dedup.

**Models:** Claude (writing code), Qwen, Gemini (`gemini-embedding-001`, document search only). Add by hand: `openai/gpt-oss-120b`,
`openai/gpt-oss-20b`. ChatGPT: only as a help for ideas while building. Leave empty: Kimi, DeepSeek, Llama, Mistral, Grok.

> In the product, Groq serves gpt-oss-120b; if it is busy, qwen3.8-27b and then gpt-oss-20b take over. Gemini turns text into numbers for the
> document search. Language models choose tools and write text; tested code does every sum.

**Retrieval:** Vector database, hybrid search, contextual RAG, a small concept graph, a self-check with one rewording, pieces of
different size (they follow headings; not cut by meaning). Not used: late chunking, a reranker model, CRAG.

> 11 Markdown files, 46 pieces of up to 900 letters, cut at headings with overlap. Each is embedded with one sentence of context
> (gemini-embedding-001, 768 numbers) and stored in PostgreSQL with pgvector. Three lists, by meaning, by keywords and by ideas, are joined;
> the best 4 pieces go to the AI with their file names. If nothing fits, the question is worded once more; if still nothing fits, no
> document is used. If Gemini is down, keywords and ideas still work.

**MCP servers we built.** Address of all five starts with `https://aeolus-planner-api.onrender.com`. (The old address
`aeolus-api.onrender.com` answers only `/mcp`.) Transport: Streamable HTTP. Python 3.12, official MCP Python SDK. Bearer token, 30 minutes; without it 401.

| Server | Path | Tools | Names |
|---|---|---|---|
| Sites and energy | `/mcp` | 14 | `list_sites`, `list_turbine_classes`, `create_site`, `get_site_resource`, `estimate_yield`, `search_docs`, `rank_sites`, `suggest_site_locations`, `check_location`, `suggest_site_changes`, `create_best_site`, `create_site_variant`, `merge_sites`, `propose_delete_site` |
| Site graph | `/mcp/graph` | 4 | `graph_site_context`, `graph_find_layout_conflicts`, `graph_nearest_reference_sites`, `graph_run_cypher_readonly`. **Built, no graph server is connected online**; the tools say so |
| Data lake | `/mcp/lakehouse` | 7 | `lake_list_tables`, `lake_table_history`, `lake_site_climatology`, `lake_rank_sites`, `lake_rank_sites_sql`, `lake_compare_versions`, `lake_query_readonly` |
| Wind forecast | `/mcp/forecast` | 2 | `forecast_site_wind`, `forecast_expected_generation` |
| Money | `/mcp/finance` | 5 | `finance_site_economics`, `finance_lcoe`, `finance_npv_irr`, `finance_scenario`, `finance_sensitivity` |

> The five servers have no sums of their own. They call the same functions as the web app, so an assistant outside gets the same number as
> a user on the screen. Only the site tools can create something, and none deletes a site by itself. Tested with MCP Inspector and
> Google Antigravity.

The data lake holds 40 reference places and their wind by quarter. It has no Bay of Bengal grid.

**MCP servers we used:** the browser and terminal tools of Claude Code, while building. Our own five are not called by our own agents: the
agents use the same functions directly. **Clients:** MCP Inspector, Antigravity. **Transport:** tick only *Streamable HTTP*.

**Open-source tools:** FastAPI, SQLAlchemy, Alembic, PostgreSQL, PostGIS, pgvector, Redis, Celery, LangGraph, PydanticAI, OpenAI Agents SDK,
smolagents, MCP Python SDK, DuckDB, Delta Lake, NumPy, MapLibre GL, Three.js, Mermaid, pytest, ruff. Offline: pandas, xarray, h5py,
SciPy, scikit-learn.

**Agent frameworks and orchestration**

> LangGraph runs the report with five specialists, always in the same order: wind resource, climate risk, technical, financial, reporting.
> At most two of its steps use a language model; the others are plain code. The chat is a team: a main agent
> chooses one to three of 8 specialists, at most 4 tool rounds. PydanticAI, OpenAI Agents SDK and smolagents do three small jobs and run on
> our own computer, because the free server is too small.

Tick: LangGraph, OpenAI Agents SDK, smolagents, Pydantic-AI. DSPy: a script exists but was not run, so leave it empty.

**Fine-tuning:** No language model was fine-tuned. We trained three small models: the wind correction (30 US wind farms), the forecast of the
country's use (grid log of 2024 and 2025) and the forecast for one company (110 meters).

**Evaluation**

> Country forecast: 340 days of 2026 it never learned from, 3.7 % against 6.2 % for "same as yesterday". One company: 45 meters it never saw,
> 5.1 % against 5.9 % for the best simple way. Wind correction: one farm left out at a time, average miss 6.2 instead of 10.2 points of
> full power. False data: 97 of 100 wrong days noticed, a plain formula at most 67. One forecast was sealed for 26 December 2026: 2.7 %
> against 8.1 %. That is one day, not a proof. Summaries get points by plain code; no AI judges another AI.

**Guardrails**

> Agent answers and comments with an unknown number are refused. The free chat is told to use only tool numbers, but has no such check. The AI
> cannot delete. A small Llama model looks for tricks in each question; if it finds one, stricter rules apply. Free queries only read. The planner has seven rules, signed plans, a stop button and a decision log. Outside 4.1 to 7.3 m/s
> the wind correction warns. A user sees only their own sites.

**Frontend AI builders:** tick only the ones that really were used. The team names Cursor, ChatGPT and Claude, and estimates that 60 to 70 % of the
screens began as AI drafts. The code itself cannot show this.

**Workflow automation:** tick *LangGraph*. Add by hand: *GitHub Actions* (tests on each push, deployment, an alarm every 30 minutes, a sealed
forecast each evening) and *Celery*. n8n: one workflow file is ready but was never switched on. No Zapier.

**Local / on-device LLM:** none online. A local one can be connected (`docs/LOCAL_AI.md`); no real one was tried. If a voice tool on a laptop made the voice of the video, write exactly that and no more:
"A local voice model made the narration of our video. The product runs no local model."

**AI development lifecycle:** own method; since 27 December also `AGENTS.md`, three Claude Skills and plans in the Spec Kit layout. Rules file (`backend/CLAUDE.md`), one design file, small numbered steps, tests, progress log.

**/docs module:** Yes. https://aeolusai.vercel.app/docs

## 4. Data

**Sources, tick:** Internal, External APIs, Public Web (scraping), Open Datasets, User Uploads. Leave empty: IoT / streaming, Synthetic.

> ERA5: hourly wind 2000 to 2018, squares of 28 km. GEBCO 2023: sea depth. IBTrACS: storms since 1980. EIA-860 and EIA-923: 30 US wind farms with
> real output. Power Grid Bangladesh: hourly use and output of the country. Open meter data from Portugal and Korea. Open-Meteo and MET Norway:
> weather. Global Wind Atlas: a map picture.

**Acquisition, tick:** Web scrapers, MCP servers, Bulk upload, Automated flows, API pull.

> One reader of our own for the operator's public page. It checks the certificate and skips a row that does not add up. Playwright only opens our own pages as a test.

**Formats, tick:** JSON, CSV, XLSX, PDF (written, not read), Parquet, Markdown, HTML, Images. Add: NetCDF, HDF5, GeoJSON, GeoTIFF.

**Parsers and cleaning:** xarray and h5py (weather, depth), pandas (tables), tifffile (maps), our own HTML reader. Ten places without real output
are marked and never teach the AI. Pydantic checks each request; the database has its own rules.

**Storage, tick:** Relational, Vector DB, Lakehouse, Cache. Graph DB: "built, not connected online".

> PostgreSQL with PostGIS and pgvector on Neon, 8 numbered migrations. Redis for forecasts. Delta Lake tables read with DuckDB. No MinIO, no S3.

**Visualisation:** none of the listed products in the app. Add: MapLibre GL, Three.js, our own SVG charts, Mermaid. (Plotly and Matplotlib only offline.)

**Insights, tick:** Classical, LLM / RAG, Forecasting, Anomaly Detection, Clustering, Rule Engine, Statistical Analysis.

> In the app: a linear model with six small neural networks (country's use), 150 small decision trees (one company's meter), a one-line
> correction from 30 wind farms, k-means groups of sea squares, a median test for strange values, search by meaning. Without AI, on purpose:
> energy, cost, the plan and its rules. Four more models exist only in our lab and are not in the app: one learned from made-up data, one was no
> better than a simple guess.

**Delivery:** website in plain JavaScript on Vercel; FastAPI on Render with 92 endpoints; report as PDF, Markdown or JSON; answers in English or Bangla.

**Orchestration, triggers, streaming**

> LangGraph runs the report, Celery and GitHub Actions the sealed forecast. A click starts almost everything. The AI answer arrives word by word
> (SSE). The grid log is read again when it is asked for. No live data from turbines, because the plants are virtual.

**Outbound:** REST API `/api/v1` with a public description, 28 endpoints open without an account. No webhooks for others. The demo form sends the name and
e-mail to the team through Web3Forms.

**Quality and governance**

> Over 1,100 server tests and over 220 page tests run on every push, and the planner's year is computed again. Missing data gives an error, never a
> guess. We store an e-mail address and a scrambled password, so personal data is not zero. Questions to the AI go to Groq and Google. Each request
> has a number in the log. Free hosting: the first visit after a quiet time can take a minute.

**Tunnels:** the hosted version needs none. Tick one only if it was really used.

## 5. Build provenance

**Data sources:** the list in part 4. Do not name data that is not used.

**AI models:** Claude Opus and Claude Sonnet (code), GitHub Copilot (a few commits), gpt-oss-120b, gpt-oss-20b and qwen3.8-27b on Groq (product),
gemini-embedding-001 (document search). Others only if a team member really used them.

**Responsible AI**

> Measured, calculated and assumed numbers are marked. We always show two energy numbers and the usual error. We say that the AI learned from US farms.
> The planner is a simulation; people decide. Each claim has its limit in docs/EVIDENCE.md. What is missing: a customer, a pilot, an outside check.

**Editor:** VS Code, Claude Code, Google Antigravity. **Deployment:** GitHub, Vercel, Render, Neon, Docker.

**Frameworks:** FastAPI, LangGraph, plain JavaScript (no React, no Next.js), Node.js for the page tests.

**Context files:** `AGENTS.md`, `backend/CLAUDE.md`, `backend/docs/AEOLUS_Backend_Design_and_Handoff.md`, `backend/docs/PROGRESS.md`, `backend/rag_docs/`, `docs/EVIDENCE.md`,
`docs/OPERATIONS.md`, `docs/DEMO_SCRIPT.md`, `README.md`.

**MCP usage:** five servers, 32 tools, addresses and rights as in part 3.
