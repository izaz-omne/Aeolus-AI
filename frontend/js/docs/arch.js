/**
 * The architecture figures: one set of parts, shown in several pictures.
 * Buttons on top change the picture. Each box shows an icon and plain words; pressing it says what it does,
 * which tool does it, where the code is, and which points of the product matrix it answers.
 * Full screen makes one picture large and walks through its steps.
 */
import { APART, icon, KINDS, LOOK, SAY } from './arch-look.js';
import { esc } from './util.js';

const STATE = { on: 'Runs', ready: 'Built, switched off', lab: 'Runs in our lab', build: 'Used while building' };

/** id: [plain name, tool, what it does, code, matrix points, state] */
export const PARTS = {
  person: ['A person', 'Any browser', 'Asks a question, moves a turbine or presses a place on the map. A person always makes the decision.', '', ['Insights delivery']],
  hosts: ['Other AI assistants', 'Claude, Antigravity, MCP Inspector', 'Can use Aeolus AI through its own door, after signing in. They see only the sites of that user.', 'backend/docs/MCP_CONNECT_ANTIGRAVITY.md', ['MCP clients / hosts', 'MCP reuse / architecture notes']],
  robot: ['Morning report robot', 'n8n', 'Every day at 07:00 it signs in, asks for the ranking of all sites and sends it to Telegram. If something fails it sends nothing. The file is ready; the team must start n8n.', 'backend/docs/n8n/aeolus_daily_screening.workflow.json', ['Workflow automation tools', 'n8n workflow automation', 'Scheduling / triggers', 'Webhooks & exports'], 'ready'],
  dash: ['Map and 3D app', 'MapLibre, Three.js, own SVG charts', 'Shows the sea map, the turbines in 3D, wind by month, energy and money.', 'frontend/js/app.js', ['Visualization tools', 'Visualization details', 'Dashboards & reports']],
  page: ['This page', 'JavaScript, SVG, Mermaid', 'The pitch, the live demo and the documents, with live numbers from the server.', 'frontend/js/docs/', ['Visualization tools', 'Insights delivery']],
  report: ['Reports', 'PDF, Markdown, English and Bangla', 'A person can save the result as a PDF, or read a short text written by AI.', 'frontend/js/features/report-pdf.js', ['Dashboards & reports', 'Webhooks & exports', 'Insights delivery']],
  api: ['Main door', 'API with FastAPI, Pydantic', 'Every screen asks the server here. Wrong input is refused with a clear reason.', 'backend/app/api/routers/', ['Outbound APIs', 'Schema validation', 'Frameworks & libraries']],
  auth: ['Sign-in and limits', 'Argon2, JWT, slowapi', 'Passwords are scrambled. A sign-in lasts 30 minutes. A visitor can ask the AI 20 times a minute.', 'backend/app/core/security.py', ['Privacy & compliance', 'Guardrails, safety & privacy']],
  mcp: ['Door for AI assistants', '5 MCP servers, Streamable HTTP', 'Sites, map graph, data lake, forecast and money. The database tools only read.', 'backend/app/mcp_server.py and app/mcp_servers/', ['MCP servers we built', 'MCP servers for data access', 'MCP tools exposed', 'MCP permissions', 'MCP transports used']],
  agents: ['AI agent team', 'Groq language models', 'A main agent picks one to three specialists. They ask our tools for real numbers and then answer.', 'backend/app/services/chat_agents.py', ['Agent frameworks & orchestration', 'LLMs / Models used']],
  advisor: ['AI report writer', 'LangGraph', 'Five fixed steps: understand, energy, money, compare, write.', 'backend/app/services/advisor_service.py', ['Agentic frameworks used', 'Orchestration details']],
  sums: ['Energy calculation', 'Python, Weibull wind curve', 'Wind and turbine give the energy of a year. This is the careful number.', 'backend/app/physics/', ['Non-AI analytics']],
  fix: ['AI correction', 'Trained on 30 US wind farms', 'Turns the careful number into an upper estimate with its usual error.', 'backend/app/services/ml_service.py', ['AI and analytics methods', 'AI details', 'Embeddings / model serving']],
  money: ['Cost and profit', 'Python', 'Cost per unit, value today, yearly return and nine what-if cases.', 'backend/app/services/financial_service.py', ['Non-AI analytics']],
  search: ['Site search', '3,615 sea squares, k-means groups', 'Ranks every place in our sea by wind, depth, distance, storms and borders.', 'backend/app/services/site_design_service.py', ['AI and analytics methods', 'Non-AI analytics']],
  rag: ['Document search', 'RAG: Gemini + pgvector', 'Finds the four pieces of our documents that fit a question best, so the AI can answer from them.', 'backend/app/services/rag_service.py', ['RAG techniques used', 'RAG architecture details', 'Vector DB used']],
  forecast: ['Forecast, 1 to 3 days', 'Open-Meteo + our turbine curve', 'Turns the weather forecast into expected output. Kept for 30 minutes, then asked again.', 'backend/app/services/forecast_service.py', ['Streaming / real-time details']],
  planner: ['Demand planner', 'Forecast by small AI models, plan by tested code', 'A simulation. Puts the virtual wind farms into a real day and shows which use could move. The government decides; nothing is sent.', 'backend/app/services/demand_service.py', ['AI and analytics methods', 'Non-AI analytics']],
  agrid: ['Grid agent', 'plan_demand', 'Explains the simulated demand plan: which use could move, and what it would change. It switches nothing.', 'backend/app/services/chat_agents.py', ['Agent / orchestration notes']],
  tgrid: ['Simulate a day', 'plan_demand', 'Forecasts the use of a day and suggests better hours, checked against seven rules.', 'backend/app/services/demand_service.py', ['Agent / orchestration notes', 'Non-AI analytics']],
  faults: ['Fault practice lab', 'Median and spread test', 'Makes up turbine faults and shows how well they are found. Never real faults.', 'backend/app/services/anomaly_service.py', ['AI and analytics methods']],
  pg: ['Main database', 'PostgreSQL 16 + PostGIS', 'Users, sites, turbines and map positions.', 'backend/app/models/', ['Storage targets used', 'Storage details']],
  vec: ['Texts by meaning', 'pgvector, 768 numbers per text', 'Keeps each piece of text as numbers, so that texts with a similar meaning can be found.', 'backend/app/models/doc_chunk.py', ['Vector DB used', 'Embeddings / model serving']],
  redis: ['Short memory', 'Redis', 'Keeps the forecast ready, so the weather service is not asked for every click.', 'backend/app/services/forecast_service.py', ['Storage targets used', 'Cost & performance']],
  lake: ['Tables with history', 'Data lake: Delta Lake, DuckDB, Parquet', 'Tables with a history: any old version can be opened again and compared.', 'backend/app/lake/', ['Lakehouse / Warehouse', 'Lineage & observability']],
  graph: ['Links between sites', 'Neo4j', 'Knows which site uses which turbine and which reference place. The loader and four tools are written and tested against a stand-in; no graph server is connected yet.', 'backend/app/graph/', ['Graph DB used', 'Graph RAG / Knowledge Graph'], 'ready'],
  files: ['Prepared files', 'CSV, JSON', 'The sea grid, 40 reference places and the AI weights, made once and saved with the code.', 'backend/app/data/', ['Storage targets used', 'Formats handled']],
  groq: ['Language models', 'Groq: gpt-oss-120b, qwen3.8-27b, gpt-oss-20b', 'Read the question and write the text. If one is busy, the next takes over.', 'backend/app/core/config.py', ['LLMs / Models used', 'LLM usage commentary', 'Local / open-weight models']],
  gemini: ['Text to numbers', 'Google gemini-embedding-001', 'Turns text into 768 numbers that stand for its meaning.', 'backend/app/services/rag_service.py', ['Embeddings / model serving']],
  era5: ['Wind of every hour', 'ERA5, Copernicus and Google Cloud', '2000 to 2018 for our sea. Two download scripts: the official queue, and a direct read from the cloud.', 'download_era5_arco.py (lab folder on the team computer)', ['Data sources selected', 'Acquisition methods', 'Scrapers / crawlers used'], 'lab'],
  gebco: ['Sea depth', 'GEBCO 2023', 'One depth every 450 metres.', 'backend/scripts/build_study_grid.py', ['Data sources selected', 'Data source details'], 'lab'],
  storms: ['Storms since 1980', 'IBTrACS, NOAA', 'The path of every cyclone in our region.', 'backend/scripts/build_study_grid.py', ['Data sources selected', 'Data source details'], 'lab'],
  eia: ['Real wind farms', 'EIA-860 and EIA-923', 'What US wind farms really made. This teaches the AI correction.', 'build_eia_plant_list.py (lab folder on the team computer)', ['Data sources selected', 'Acquisition details'], 'lab'],
  plantlog: ['Real output here', 'Power Grid Bangladesh web page', 'A reader takes the hourly table from the public page, to compare our estimate with the Cox\'s Bazar plant and for the simulated demand planner.', 'backend/app/services/demand_service.py', ['Scrapers / crawlers used', 'Multiple advanced scrapers / extractors']],
  meteo: ['Weather forecast', 'Open-Meteo', 'Wind of the next 1 to 3 days, asked live.', 'backend/app/services/forecast_service.py', ['Data sources selected', 'Streaming / real-time details']],
  gwa: ['Wind map picture', 'Global Wind Atlas', 'The live platform only shows it on the map. Our lab uses it in step 3 of the method.', 'backend/app/services/gwa_service.py', ['Data sources selected', 'Parsers used']],
  rweather: ['Weather file reader', 'xarray, h5py', 'Opens large weather and depth files and takes only our area.', 'backend/scripts/build_study_grid.py', ['Parsers used', 'Advanced parsing'], 'lab'],
  rtable: ['Table reader', 'pandas, zipfile', 'Opens the zipped Excel files of the US government.', 'build_eia_plant_list.py (lab folder on the team computer)', ['Parsers used'], 'lab'],
  rweb: ['Web page reader', 'Own HTML reader', 'Takes the numbers out of a public web table. A row that does not add up is left out.', 'backend/app/services/demand_service.py', ['Parsers used', 'Scrapers / crawlers used']],
  rmap: ['Map picture reader', 'tifffile, zstandard, NumPy', 'Opens the wind atlas map and draws it as a picture.', 'backend/app/services/gwa_service.py', ['Parsers used', 'Formatters / converters']],
  rdoc: ['Document splitter', 'Own Python code', 'Cuts a text at its headings and paragraphs, up to 900 letters a piece.', 'backend/app/services/rag_service.py', ['Parsers used', 'Variable / Semantic chunking']],
  cunits: ['Same units, same height', 'NumPy, SciPy', 'All wind is moved to 100 metres and all squares to 5 km.', 'backend/scripts/build_study_grid.py', ['Data cleaning & enrichment', 'Formatters / converters'], 'lab'],
  cbad: ['Wrong rows out', 'pandas', 'A broken column was dropped. Ten places without real output are marked as "not measured".', 'backend/scripts/prepare_data.py', ['Data cleaning & enrichment', 'Data quality'], 'lab'],
  cadd: ['Useful facts added', 'NumPy, scikit-learn', 'Each square gets depth, distance to the coast, storms, borders and its group.', 'backend/scripts/build_sea_atlas.py', ['Data cleaning & enrichment'], 'lab'],
  kform: ['Right type and size', 'Pydantic, PostgreSQL rules', 'Each value needs the right type and a sensible size.', 'backend/app/schemas/', ['Schema validation', 'Data quality']],
  ktest: ['Automatic tests', 'pytest, more than 1,000', 'Run before each change is saved.', 'backend/tests/', ['Data quality', 'Evaluation & quality measurement']],
  kgap: ['No invented numbers', 'Clear error messages', 'If data is missing the user sees the reason, not a guess.', 'backend/app/core/errors.py', ['Data quality', 'Guardrails, safety & privacy']],
  trace: ['Request number', 'JSON log lines', 'Each question to the server gets a number, so an error can be followed.', 'backend/app/core/logging.py', ['Lineage & observability']],
  versions: ['Old versions kept', 'Delta Lake, database, git', 'Data tables, the database shape, this page and the code all keep their history.', 'backend/app/lake/, backend/alembic/', ['Lineage & observability']],
  health: ['Live status', '/health, answer times', 'Shows which parts work and how fast the server answers.', 'backend/app/services/showcase_live.py', ['Lineage & observability', 'Cost & performance']],
  ask: ['A question', 'English or Bangla', '"Best place for 60 MW near the coast". Only the latest ten messages go along.', 'backend/app/services/chat_service.py', ['Prompt usage', 'Token optimization']],
  router: ['Main agent', 'The smallest language model', 'Chooses one to three specialists. If it fails, fixed word rules choose.', 'backend/app/services/chat_agents.py', ['Agent frameworks & orchestration', 'Prompt strategy', 'Token optimization']],
  asite: ['Site agent', '6 tools', 'Wind, energy, turbine types and what-if for saved sites.', 'backend/app/services/chat_agents.py', ['Agent frameworks & orchestration']],
  adesign: ['Design agent', 'Site search and create', 'Finds places in the sea, creates and changes sites. Deleting needs a click by a person.', 'backend/app/services/design_tools.py', ['Agent frameworks & orchestration', 'Guardrails, safety & privacy']],
  afin: ['Finance agent', 'Money tool', 'Cost, return and price of a site.', 'backend/app/services/chat_agents.py', ['Agent frameworks & orchestration']],
  arank: ['Analytics agent', 'Ranking tool', 'Ranks and compares places.', 'backend/app/services/chat_agents.py', ['Agent frameworks & orchestration']],
  adocs: ['Knowledge agent', 'Document search', 'Explains methods, sources and limits.', 'backend/app/services/chat_agents.py', ['RAG techniques used']],
  anav: ['Dashboard agent', 'App buttons', 'Opens a map, a panel or a report for the user.', 'backend/app/services/assistant_tools.py', ['Frontend AI / visual builder notes']],
  agen: ['General agent', 'No tools', 'Greetings and simple questions.', 'backend/app/services/chat_agents.py', ['Agent frameworks & orchestration']],
  tools: ['The same tools for all', 'Python functions', 'Agents, screens and other AI assistants all call the same tested code. At most four rounds for one specialist, six for several.', 'backend/app/agents/tools.py', ['MCP reuse / architecture notes', 'Token optimization']],
  guard: ['Number check', 'Plain code, no AI', 'A comment or an agent answer with a number that no tool returned is rejected. The free chat has no such check; it shows the tools it used instead.', 'backend/app/agents/common.py', ['Guardrails, safety & privacy', 'Evaluation & quality measurement']],
  stream: ['Answer, word by word', 'Server-sent events', 'The user sees the steps and the text while it is written.', 'backend/app/api/routers/chat.py', ['Streaming / real-time details']],
  fpyd: ['Fixed form', 'PydanticAI', 'Fills a site form. Each number must equal a tool result.', 'backend/app/agents/pydantic_agent.py', ['Agentic frameworks used']],
  foai: ['Hand over', 'OpenAI Agents SDK', 'A first agent hands the question to a specialist. Runs on Groq, nothing goes to OpenAI.', 'backend/app/agents/handoff_agent.py', ['Agentic frameworks used']],
  fsmol: ['Explain a fault', 'smolagents', 'Explains the fault practice lab in simple words.', 'backend/app/agents/anomaly_agent.py', ['Agentic frameworks used']],
  fdspy: ['Better prompts', 'DSPy', 'A script that tries better prompts and keeps one only if it scores higher on unseen sites. Not run yet.', 'backend/scripts/optimize_summary.py', ['Fine-tuning / adaptation', 'Evaluation & quality measurement'], 'ready'],
  s1: ['1. Understand', 'Language model', 'Which sites, which turbine, which question?', 'backend/app/services/advisor_service.py', ['Prompt strategy']],
  s2: ['2. Energy', 'Plain code', 'Careful number and AI number for each site.', 'backend/app/services/yield_service.py', ['Non-AI analytics']],
  s3: ['3. Money', 'Plain code', 'Cost per unit, value today and return. The deep version adds nine what-if cases.', 'backend/app/services/financial_service.py', ['Non-AI analytics']],
  s4: ['4. Compare', 'Plain code', 'Ranks the sites and puts them beside 40 reference places.', 'backend/app/services/advisor_insight.py', ['Non-AI analytics']],
  s5: ['5. Write', 'Language model', 'Writes the report in English or Bangla, only from the results above.', 'backend/app/reports/advisor_report.py', ['Insights delivery', 'Prompt usage']],
  docs10: ['Our 10 documents', 'Markdown', 'How we calculate, where data comes from, what we do not know.', 'backend/rag_docs/', ['RAG architecture details', 'Formats handled']],
  near: ['Closest 4 pieces', 'Cosine distance', 'The question also becomes numbers. The four nearest pieces are taken.', 'backend/app/services/rag_service.py', ['RAG techniques used', 'Retrieval & RAG techniques']],
  cite: ['Answer with its source', 'Groq', 'The AI answers from these pieces and shows which document they came from. If the search is down, the chat still works without it.', 'backend/app/services/chat_service.py', ['RAG techniques used', 'Insights delivery']],
  push: ['Code is saved', 'GitHub', 'A new version on GitHub starts a new build.', 'backend/render.yaml', ['Deployment method', 'Scheduling / triggers']],
  vercel: ['Screens', 'Vercel', 'Hosts the web pages.', 'frontend/vercel.json', ['Deployment method', 'Publish local environment to internet']],
  render: ['Server', 'Render, Docker', 'Runs the API. Free plan: it sleeps when nobody uses it.', 'backend/render.yaml', ['Deployment method', 'Cost & performance']],
  neon: ['Hosted database', 'Neon PostgreSQL', 'Holds users, sites and the meaning index.', 'backend/render.yaml', ['Storage details']],
  keys: ['Secret keys', 'Only on the server', 'Keys for the AI services are never in the code or in the browser.', 'backend/app/core/config.py', ['Privacy & compliance']],
  owner: ['Your sites are yours', 'Checked on every request', 'Nobody can open the site of another user, also not through the AI.', 'backend/app/services/site_service.py', ['Privacy & compliance', 'MCP permissions']],
  worker: ['Work in the background', 'Job queue: Celery + Redis', 'Ready for long jobs. Today it only runs a test job; everything else is fast enough without it.', 'backend/app/worker/celery_app.py', ['Orchestration details'], 'ready'],
  plan: ['Plan', 'Design file and step list', 'One design file, small steps, a progress log after each step.', 'backend/docs/PROGRESS.md', ['AI-DLC process notes', 'Context / memory files'], 'build'],
  coder: ['Write', 'Claude Code, Antigravity', 'AI coding assistants write code after reading our rules file.', 'backend/CLAUDE.md', ['IDE and editor', 'Tooling / IDE listed', 'AI Development Lifecycle'], 'build'],
  check: ['Check', 'pytest, Node test, Ruff', 'Automatic tests for the server and the page, and a style check.', 'backend/tests/, frontend/tests/', ['Evaluation & quality measurement'], 'build'],
  tryit: ['Try by hand', 'Postman, MCP Inspector', 'A person tries each new part before the next one starts.', 'backend/docs/postman/', ['MCP servers we used'], 'build'],
  point: ['One point', 'Latitude and longitude', 'The only thing a person must give. Size and turbine are optional.', '', ['Data lifecycle']],
  climate: ['Ocean cycles', 'Nino 3.4 and Indian Ocean Dipole', 'Public tables about warm and cold years in two oceans. They move the wind of a whole year.', 'download_climate_indices.py (lab folder on the team computer)', ['Data source details'], 'lab'],
  n1: ['1. Kind of place', 'Fixed rules', 'Sea, coast, flat land, hills or highland. This decides cost, foundation and the later steps.', 'backend/scripts/build_study_grid.py', ['Non-AI analytics', 'Data cleaning & enrichment']],
  n2: ['2. Past wind', 'Hour by hour, many years', 'Wind at 10 m and 100 m, temperature and pressure. 19 years for each square of our sea.', 'backend/scripts/build_study_grid.py', ['Acquisition details', 'Data source details']],
  n3: ['3. Local wind', 'One multiplication', 'Fits the coarse archive to the finer Global Wind Atlas.', 'assess_site.py (lab folder on the team computer)', ['Data cleaning & enrichment'], 'lab'],
  n4: ['4. Wind at the turbine', 'AI model 3', 'Finds for each hour how the wind grows with height. The live platform uses a measured ratio instead.', 'train_model3_alpha.py (lab folder on the team computer)', ['AI and analytics methods', 'AI details'], 'lab'],
  n5: ['5. Weight of the air', 'Standard IEC 61400-12', 'Warm, wet air is lighter and gives less power. About 7 % less at Cox\'s Bazar.', 'backend/app/physics/aep.py', ['Non-AI analytics']],
  n6: ['6. Best turbine', 'Three typical classes', 'Tries each class and takes the one with the best result. In the lab an AI model for this is trained, but not connected.', 'backend/app/services/site_design_service.py', ['Non-AI analytics', 'AI details']],
  n7: ['7. Energy of a year', 'Physics, then AI model 1', 'Adds up the energy and corrects it with what 30 real wind farms delivered. Both numbers are shown.', 'backend/app/services/ml_service.py', ['AI and analytics methods', 'AI details']],
  n8: ['8. Storms', 'Counting past cyclones', 'Strong cyclones within 100 km since 1980. The lab also estimates the hours of standstill.', 'backend/scripts/build_study_grid.py', ['Non-AI analytics']],
  n9: ['9. Next ten years', 'AI model 4', 'A normal, a poor and a bad year, from the ocean cycles.', 'train_model4_forecast.py (lab folder on the team computer)', ['AI and analytics methods', 'AI details'], 'lab'],
  tplace: ['Find or check a place', 'suggest_site_locations, check_location', 'Reads the sea squares: depth, coast, borders, storms, wind, best turbine and energy.', 'backend/app/services/design_tools.py', ['Agent / orchestration notes', 'Data sources selected']],
  tyield: ['Wind and energy of a site', 'get_resource, get_yield_ml, simulate_what_if', 'Wind, careful energy and AI energy of a site that the person has saved.', 'backend/app/services/chat_service.py', ['Agent / orchestration notes']],
  trank: ['Rank places', 'rank_bd_sites', 'Ten reference places in Bangladesh, best first.', 'backend/app/services/chat_service.py', ['Agent / orchestration notes']],
  tmoney: ['Money of a site', 'get_financials', 'Takes the energy of step 7 and the cost assumptions.', 'backend/app/services/financial_service.py', ['Agent / orchestration notes', 'Non-AI analytics']],
  tcast: ['Wind of the next days', 'get_forecast', 'The only tool that asks a live weather service.', 'backend/app/services/forecast_service.py', ['Streaming / real-time details']],
  ship: ['Publish', 'Docker, GitHub', 'The same box runs on our computers and on the web.', 'backend/Dockerfile', ['Deployment method'], 'build'],
};

/** Each picture: [id, button, one sentence, rows [title, parts], links] */
export const VIEWS = [
  ['system', 'Whole system', 'From a person at the top to stored data at the bottom.', [
    ['Who uses it', ['person', 'hosts', 'robot']], ['What they see', ['dash', 'page', 'report']], ['Doors', ['auth', 'api', 'mcp']],
    ['The work', ['agents', 'advisor', 'search', 'sums', 'fix', 'money', 'rag', 'forecast', 'planner', 'faults']], ['Memory', ['pg', 'vec', 'redis', 'lake', 'files', 'graph']], ['Outside help', ['groq', 'gemini', 'meteo', 'gwa']]],
  'person-dash person-page person-report dash-auth page-auth hosts-mcp robot-api auth-api api-agents api-search api-sums api-rag api-planner planner-files mcp-search mcp-money agents-pg advisor-pg search-files sums-files fix-files rag-vec forecast-redis agents-groq rag-gemini forecast-meteo mcp-graph mcp-lake'],
  ['data', 'Data flow', 'The life of our data: collect, read, clean, check, store, calculate, show. Dashed boxes ran once, on our own computers.', [
    ['1. Collect', ['era5', 'gebco', 'storms', 'eia', 'plantlog', 'meteo', 'gwa']], ['2. Read', ['rweather', 'rtable', 'rweb', 'rmap', 'rdoc']], ['3. Clean', ['cunits', 'cbad', 'cadd']], ['4. Check', ['kform', 'ktest', 'kgap']],
    ['5. Store', ['files', 'pg', 'vec', 'lake', 'redis']], ['6. Calculate', ['search', 'sums', 'fix', 'money']], ['7. Show', ['dash', 'report', 'api', 'mcp']], ['8. Trace back', ['trace', 'versions', 'health']]],
  'era5-rweather gebco-rweather storms-rtable eia-rtable plantlog-rweb gwa-rmap rweather-cunits rtable-cbad cunits-kform cbad-kform cadd-kform kform-files kform-pg kgap-redis files-search files-sums pg-sums sums-dash money-report search-api fix-dash dash-trace api-trace'],
  ['steps', 'Nine steps', 'From one point to a report. Dashed steps run only in our lab.', [
    ['Start', ['point']], ['Data', ['gebco', 'era5', 'gwa', 'climate', 'eia', 'storms']], ['Know the place', ['n1', 'n2', 'n3']], ['Wind that reaches the turbine', ['n4', 'n5']], ['Energy', ['n6', 'n7']], ['Risk', ['n8', 'n9']], ['Result', ['money', 'report', 'dash', 'api']]],
  'point-n1 gebco-n1 era5-n2 gwa-n3 n1-n2 n2-n3 n3-n4 n4-n5 n5-n6 n6-n7 eia-n7 storms-n8 climate-n9 n7-n8 n8-n9 n7-money n9-report n8-report n7-dash n7-api'],
  ['feed', 'Data for the agents', 'What each agent asks for, and where the numbers come from. The agents never see the raw archive.', [
    ['1. Question', ['ask']], ['2. Choose', ['router']], ['3. Specialist', ['adesign', 'asite', 'arank', 'afin', 'agrid', 'adocs']], ['4. Tool it calls', ['tplace', 'tyield', 'trank', 'tmoney', 'tcast', 'tgrid', 'near']],
    ['5. Steps behind the numbers', ['n1', 'n2', 'n5', 'n6', 'n7', 'n8']], ['6. Saved data', ['files', 'pg', 'redis', 'vec']], ['7. Answer', ['stream']]],
  'ask-router router-adesign router-asite router-arank router-afin router-agrid router-adocs agrid-tgrid tgrid-files adesign-tplace asite-tyield asite-tcast arank-trank afin-tmoney adocs-near tplace-n1 tplace-n2 tplace-n8 tplace-n6 tyield-n2 tyield-n5 tyield-n7 trank-n7 tmoney-n7 n1-files n2-files n7-files n8-files tyield-pg tcast-redis near-vec files-stream pg-stream vec-stream'],
  ['agents', 'AI agents', 'What happens after a question. The AI chooses and explains. The numbers come from code.', [
    ['1. Ask', ['ask']], ['2. Choose', ['router']], ['3. Specialists', ['asite', 'adesign', 'afin', 'arank', 'agrid', 'adocs', 'anav', 'agen']], ['4. Get real numbers', ['tools', 'search', 'sums', 'money', 'rag']], ['5. Answer', ['guard', 'stream']], ['Other agents, for one job each', ['advisor', 'fpyd', 'foai', 'fsmol', 'fdspy']], ['Models', ['groq', 'gemini']]],
  'ask-router router-asite router-adesign router-afin router-arank router-agrid agrid-tools router-adocs router-anav router-agen asite-tools adesign-search afin-money arank-tools adocs-rag rag-stream tools-stream sums-stream money-guard search-stream'],
  ['report', 'AI report', 'Five fixed steps. Only the first and the last use a language model.', [
    ['Start', ['ask']], ['Read', ['s1']], ['Calculate', ['s2', 's3', 's4']], ['Write', ['s5']], ['Check the comments', ['guard']], ['Give', ['report', 'dash', 'robot']]],
  'ask-s1 s1-s2 s2-s3 s3-s4 s4-s5 s5-guard guard-report guard-dash guard-robot'],
  ['docs', 'Document search', 'How the AI answers from our own documents (called RAG).', [
    ['1. Write', ['docs10']], ['2. Cut in pieces', ['rdoc']], ['3. Text to numbers', ['gemini']], ['4. Store', ['vec']], ['5. Find', ['ask', 'near']], ['6. Answer', ['cite']]],
  'docs10-rdoc rdoc-gemini gemini-vec vec-near ask-near near-cite'],
  ['live', 'Live and automatic', 'What starts work: a person, a clock, or new code.', [
    ['What starts it', ['person', 'robot', 'push']], ['Way in', ['api', 'render']], ['What runs', ['forecast', 'agents', 'advisor', 'worker']], ['Kept for a while', ['redis']], ['Sent back', ['stream', 'dash', 'page', 'report']]],
  'person-api robot-api push-render api-forecast api-agents api-advisor forecast-redis agents-stream redis-dash advisor-report'],
  ['safe', 'Hosting and safety', 'Where it runs, and what protects it.', [
    ['On the web', ['vercel', 'render', 'neon']], ['At the door', ['auth', 'owner', 'keys', 'kform']], ['AI rules', ['guard', 'kgap', 'tools']], ['We can see', ['trace', 'health', 'versions']]],
  'vercel-render render-neon vercel-auth render-owner render-keys auth-kgap owner-tools guard-trace'],
  ['build', 'How we built it', 'People decide, AI assistants write, tests check.', [
    ['1. Plan', ['plan']], ['2. Write', ['coder']], ['3. Check', ['check', 'tryit']], ['4. Publish', ['ship', 'push']], ['5. Runs on', ['vercel', 'render', 'neon']]],
  'plan-coder coder-check coder-tryit check-ship tryit-ship ship-push push-render push-vercel render-neon'],
];
const OWN = ['data', 'steps', 'feed', 'agents', 'docs']; // pictures that have their own section on the page
export const pairs = links => links.split(' ').map(l => l.split('-'));
const plain = title => title.replace(/^\d+\. /, ''); // the round number is drawn beside it

const box = id => {
  const [name, tool, , , , state = 'on'] = PARTS[id], [pic, kind, hint] = LOOK[id];
  return `<button type="button" class="ab k-${kind} is-${state}" data-n="${id}" aria-pressed="false"><i>${icon(pic)}</i><span><b>${esc(name)}</b><em>${esc(hint)}</em><small>${esc(tool)}</small>${{ ready: '<u>not on yet</u>', lab: '<u>in our lab</u>' }[state] || ''}</span></button>`;
};
const rows = view => `<ol class="ar${view[3].flatMap(r => r[1]).length <= 16 ? ' is-roomy' : ''}">${view[3].map(([title, ids], i) => `<li data-row="${i}" class="${APART[view[0]]?.includes(i) ? 'is-apart' : ''}"><div class="who"><i>${i + 1}</i><h4>${esc(plain(title))}</h4><p>${esc(SAY[view[0]][i])}</p></div><div class="boxes" style="--n:${ids.length < 7 ? ids.length : Math.ceil(ids.length / 2)}">${ids.map(box).join('')}</div></li>`).join('')}</ol>`;
const about = (id, view) => {
  const [name, tool, does, code, points, state = 'on'] = PARTS[id], [pic, kind] = LOOK[id];
  const near = [...new Set(pairs(view[4]).filter(l => l.includes(id)).flat())].filter(x => x !== id);
  return `<div class="ab-head k-${kind}"><i>${icon(pic)}</i><div><h4>${esc(name)}</h4>${state === 'on' ? '' : `<span class="st is-${state}">${STATE[state]}</span>`}</div></div><p>${esc(does)}</p>${near.length ? `<p class="with">Works with ${near.map(x => `<button type="button" data-n="${x}">${esc(PARTS[x][0])}</button>`).join(' ')}</p>` : ''}
    <details><summary>Tool, code and matrix points</summary><dl><dt>Tool</dt><dd>${esc(tool)}</dd>${code ? `<dt>In the code</dt><dd><code>${esc(code)}</code></dd>` : ''}<dt>Answers these matrix points</dt><dd><ul>${points.map(p => `<li>${esc(p)}</li>`).join('')}</ul></dd></dl></details>`;
};

function figure(first) {
  return el => {
    let view = VIEWS.find(v => v[0] === first), on = null, step = -1, full = null;
    el.innerHTML = `<div class="arch"><div class="a-top"><div class="seg" role="group" aria-label="Choose a figure">${VIEWS.map(([id, name]) => `<button type="button" data-v="${id}" aria-pressed="${id === first}">${name}</button>`).join('')}</div>
        <p class="a-do"><label class="check"><input type="checkbox" data-tools> Tool names</label><button type="button" class="b is-main" data-full>⛶ Full screen</button></p></div>
      <p class="say"></p>
      <div class="af"><div class="draw"><svg aria-hidden="true"></svg><div class="hold"></div></div><aside aria-live="polite" hidden></aside></div>
      <div class="walk"><button type="button" class="b" data-w="-1" aria-label="Step back">←</button><ol></ol><button type="button" class="b is-main" data-w="1" aria-label="Next step">→</button></div>
      <p class="key">${Object.entries(KINDS).map(([k, name]) => `<span class="k-${k}"><i></i>${name}</span>`).join('')}<span class="is-dash"><i></i>Not part of the live app</span></p></div>`;
    const arch = el.firstElementChild, $ = q => arch.querySelector(q), draw = $('.draw'), hold = $('.hold'), svg = $('.draw > svg'), side = $('aside');
    const wide = () => full && innerWidth > 900; // room for a side panel and for lines

    const lines = () => {
      svg.innerHTML = '';
      if (!on || !wide()) return;
      const at = draw.getBoundingClientRect(), scale = at.width / draw.offsetWidth || 1; // the drawing may be zoomed
      const spot = id => { const r = hold.querySelector(`[data-n="${id}"]`).getBoundingClientRect(); return { x: (r.left + r.width / 2 - at.left) / scale, top: (r.top - at.top) / scale, bottom: (r.bottom - at.top) / scale, l: (r.left - at.left) / scale, r: (r.right - at.left) / scale }; };
      svg.setAttribute('viewBox', `0 0 ${draw.offsetWidth} ${draw.offsetHeight}`);
      svg.innerHTML = pairs(view[4]).filter(l => l.includes(on) && l.every(id => hold.querySelector(`[data-n="${id}"]`).offsetParent)).map(([a, b]) => {
        const p = spot(a), q = spot(b);
        if (Math.abs(p.top - q.top) < 8) { const [s, t] = p.x < q.x ? [p.r, q.l] : [p.l, q.r], y = (p.top + p.bottom) / 2; return `<path d="M${s} ${y}L${t} ${y}"/>`; }
        const [s, t] = p.bottom <= q.top ? [p.bottom, q.top] : [p.top, q.bottom], m = (s + t) / 2;
        return `<path d="M${p.x} ${s}C${p.x} ${m} ${q.x} ${m} ${q.x} ${t}"/>`;
      }).join('');
    };
    /** In full screen the drawing fills the height. Its steps stand below or beside each other, whichever is larger. */
    const fit = () => {
      draw.style.zoom = ''; draw.style.minHeight = '';
      const list = hold.firstElementChild;
      list.classList.remove('is-cols');
      if (!wide()) return lines();
      const room = $('.af').clientHeight, width = draw.offsetWidth;
      const largest = from => { let z = from; do { z -= 0.05; draw.style.zoom = z; } while (z > 0.5 && draw.getBoundingClientRect().height > room); return z; };
      let z = largest(step >= 0 ? 2.8 : 1.9);
      if (step < 0) {
        list.classList.add('is-cols');
        const beside = largest(Math.min(1.9, width / view[3].length / 160) + 0.05);
        if (beside > z) z = beside; else { list.classList.remove('is-cols'); draw.style.zoom = z; }
      }
      draw.style.minHeight = `${Math.floor(room / z) - 1}px`;
      lines();
    };
    /** Mark the chosen box or step. In full screen a step has the whole screen; the panel opens for a box. */
    const say = () => {
      const n = view[3].length;
      hold.firstElementChild.classList.toggle('has-pick', !!on); hold.firstElementChild.classList.toggle('has-step', step >= 0);
      hold.querySelectorAll('[data-row]').forEach(li => li.classList.toggle('is-step', Number(li.dataset.row) === step));
      const near = new Set(on ? pairs(view[4]).filter(l => l.includes(on)).flat() : []);
      hold.querySelectorAll('.ab').forEach(b => { b.setAttribute('aria-pressed', b.dataset.n === on); b.classList.toggle('is-near-by', near.has(b.dataset.n) && b.dataset.n !== on); });
      $('.walk ol').innerHTML = view[3].map(([title], i) => `<li><button type="button" data-g="${i}" ${i === step ? 'aria-current="step"' : ''}><i>${i + 1}</i>${esc(plain(title))}</button></li>`).join('');
      $('[data-w="-1"]').disabled = step < 0; $('[data-w="1"]').disabled = step >= n - 1;
      side.innerHTML = on ? about(on, view) : '';
      side.hidden = !on; $('.af').classList.toggle('has-side', !!on);
      if (on && !wide()) hold.querySelector(`[data-n="${on}"]`).closest('li').append(side); else $('.af').append(side); // on the page the answer opens under its row
      fit();
    };
    const choose = id => { on = on === id ? null : id; say(); };
    const go = i => { step = Math.max(-1, Math.min(view[3].length - 1, i)); on = null; say(); };
    const show = id => {
      $('.af').append(side);
      view = VIEWS.find(v => v[0] === id); on = null; step = -1;
      arch.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === id));
      $('.say').textContent = view[2]; hold.innerHTML = rows(view); say();
    };

    async function open() {
      if (full) return full.close();
      const had = document.fullscreenElement, place = document.createComment('figure'), y = scrollY;
      if (!had) await Promise.race([document.documentElement.requestFullscreen?.().catch(() => {}), new Promise(done => setTimeout(done, 700))]); // where it is not allowed, the figure still fills the window
      full = document.createElement('dialog'); full.className = 'arch-full'; full.setAttribute('aria-label', 'Architecture in full screen');
      arch.before(place); full.append(arch); document.body.append(full); full.showModal();
      arch.classList.add('is-full'); $('[data-full]').textContent = 'Close';
      const left = () => { if (!document.fullscreenElement) full?.close(); };
      document.addEventListener('fullscreenchange', left); addEventListener('resize', fit);
      full.onkeydown = e => {
        e.stopPropagation(); // the page has its own keys
        const move = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[e.key];
        if (move) { e.preventDefault(); go(step + move); }
      };
      full.onclose = () => {
        document.removeEventListener('fullscreenchange', left); removeEventListener('resize', fit);
        place.replaceWith(arch); full.remove(); full = null;
        arch.classList.remove('is-full'); $('[data-full]').textContent = '⛶ Full screen';
        if (!had && document.fullscreenElement) document.exitFullscreen();
        show(view[0]); scrollTo({ top: y, behavior: 'instant' }); $('[data-full]').focus({ preventScroll: true });
      };
      show(view[0]); $('[data-w="1"]').focus();
    }

    arch.onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      const d = b.dataset;
      if (d.v) show(d.v); else if (d.n) choose(d.n); else if (d.w) go(step + Number(d.w)); else if (d.g) go(Number(d.g)); else if ('full' in d) open();
    };
    $('[data-tools]').onchange = e => { arch.classList.toggle('with-tools', e.target.checked); fit(); };
    show(first);
    // On paper nobody can press a button: each figure prints its own picture, the first one also those without a section.
    el.finish = () => { el.querySelector('.on-paper')?.remove(); el.insertAdjacentHTML('beforeend', `<div class="on-paper">${(first === 'system' ? VIEWS.filter(v => !OWN.includes(v[0])) : [VIEWS.find(v => v[0] === first)]).map(v => `<figure><h3>${esc(v[1])}</h3><p>${esc(v[2])}</p>${rows(v)}</figure>`).join('')}</div>`); };
  };
}

// --- the product matrix ----------------------------------------------------------------------
export const ANSWER = [['Runs', 'on'], ['Filled in', 'done'], ['Built, switched off', 'ready'], ['Lab', 'lab'], ['While building', 'build'], ['Team adds', 'add'], ['Not used', 'no']];
/** Buttons over the matrix tables. They read the tables, so the text stays the only source. */
function matrix(el) {
  const all = [...document.querySelectorAll('article[id^="matrix-"] tbody tr')].map(tr => {
    const cell = tr.lastElementChild, word = cell.textContent.trim(), kind = ANSWER.find(a => a[0] === word)?.[1];
    if (!kind) return null;
    cell.innerHTML = `<span class="st is-${kind}">${esc(word)}</span>`;
    return { tr, kind, text: tr.textContent.toLowerCase() };
  }).filter(Boolean);
  const n = kind => all.filter(r => r.kind === kind).length;
  let only = '';
  el.innerHTML = `<div class="mx"><p class="mx-bar" role="img" aria-label="${ANSWER.map(([w, k]) => `${w}: ${n(k)}`).join(', ')}">${ANSWER.map(([, k]) => `<i class="is-${k}" style="flex:${n(k)}"></i>`).join('')}</p>
    <div class="seg" role="group" aria-label="Show only"><button type="button" data-k="" aria-pressed="true">All ${all.length}</button>${ANSWER.map(([w, k]) => `<button type="button" data-k="${k}" aria-pressed="false"><span class="st is-${k}">${w} ${n(k)}</span></button>`).join('')}</div>
    <label class="filter">Find a point <input type="search" placeholder="for example: vector"></label><p class="small" role="status"></p></div>`;
  const apply = () => {
    const q = el.querySelector('input').value.trim().toLowerCase(); let seen = 0;
    for (const r of all) { r.tr.hidden = !!(only && r.kind !== only) || !!(q && !r.text.includes(q)); if (!r.tr.hidden) seen++; }
    // a table without a hit goes away together with its heading
    for (const t of new Set(all.map(r => r.tr.closest('table')))) { const gone = ![...t.tBodies[0].rows].some(tr => !tr.hidden), block = t.closest('article > * > *') || t; block.hidden = gone; if (block.previousElementSibling?.tagName === 'H3') block.previousElementSibling.hidden = gone; }
    el.querySelector('[role=status]').textContent = only || q ? `${seen} of ${all.length} points are shown in the tables below.` : 'The tables are below.';
  };
  el.querySelector('input').oninput = apply;
  el.querySelector('.seg').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; only = b.dataset.k; el.querySelectorAll('[data-k]').forEach(x => x.setAttribute('aria-pressed', x === b)); apply(); };
  apply();
}

/** [name, label in the admin panel, draw] */
export const ARCH = [
  ['arch', 'Architecture, all figures with buttons', figure('system')],
  ['arch-data', 'Architecture, opens on the data flow', figure('data')],
  ['arch-agents', 'Architecture, opens on the AI agents', figure('agents')],
  ['arch-steps', 'Architecture, opens on the nine steps', figure('steps')],
  ['arch-feed', 'Architecture, opens on the data for the agents', figure('feed')],
  ['arch-docs', 'Architecture, opens on document search', figure('docs')],
  ['matrix', 'Product matrix: counts, filter and search', matrix],
];
