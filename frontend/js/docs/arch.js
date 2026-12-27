/**
 * The architecture figures: one set of parts, shown in several pictures.
 * Buttons on top change the picture. Each box shows an icon, plain words and the tool; pressing it says what it does,
 * which tool does it, where the code is, and which points of the product matrix it answers.
 * Full screen makes one picture large and walks through its steps.
 */
import { ICONS, KINDS, LOOK, SAY, icon, tech } from './arch-look.js';
import { MAP } from './arch-map.js';
import { esc } from './util.js';

const STATE = { on: 'Runs', ready: 'Built, switched off', local: 'Runs on our computer, not on the free server', lab: 'Runs in our lab', build: 'Used while building' };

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
  advisor: ['AI report writer', 'LangGraph', 'Five specialists, always in this order: wind, climate, technical, financial, reporting.', 'backend/app/services/advisor_service.py', ['Agentic frameworks used', 'Orchestration details']],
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
  pg: ['Main database', 'PostgreSQL + PostGIS', 'Users, sites, turbines, map positions, the published page and the log of decisions. Version 18 online, 16 on our computers.', 'backend/app/models/', ['Storage targets used', 'Storage details']],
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
  meteo: ['Weather forecast', 'Open-Meteo, MET Norway', 'Wind of the next 1 to 3 days, asked live. For the demand planner, MET Norway answers when Open-Meteo refuses.', 'backend/app/services/forecast_service.py', ['Data sources selected', 'Streaming / real-time details']],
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
  fpyd: ['Fixed form', 'PydanticAI', 'Fills a site form. Each number must equal a tool result.', 'backend/app/agents/pydantic_agent.py', ['Agentic frameworks used'], 'local'],
  foai: ['Hand over', 'OpenAI Agents SDK', 'A first agent hands the question to a specialist. Runs on Groq, nothing goes to OpenAI.', 'backend/app/agents/handoff_agent.py', ['Agentic frameworks used'], 'local'],
  fsmol: ['Explain a fault', 'smolagents', 'Explains the fault practice lab in simple words.', 'backend/app/agents/anomaly_agent.py', ['Agentic frameworks used'], 'local'],
  fdspy: ['Better prompts', 'DSPy', 'A script that tries better prompts and keeps one only if it scores higher on unseen sites. Not run yet.', 'backend/scripts/optimize_summary.py', ['Fine-tuning / adaptation', 'Evaluation & quality measurement'], 'ready'],
  s1: ['1. Wind resource', 'Language model, then plain code', 'AI reads which sites are meant. Code gives their wind by season.', 'backend/app/services/advisor_service.py', ['Prompt strategy']],
  s2: ['2. Climate risk', 'Plain code', 'Counts storms since 1980 near the site, and gives depth and coast.', 'backend/app/services/site_risk_service.py', ['Non-AI analytics']],
  s3: ['3. Technical', 'Plain code', 'Careful and AI energy, losses between turbines, and the energy of a bad year (P90).', 'backend/app/services/site_risk_service.py', ['Non-AI analytics']],
  s4: ['4. Financial', 'Plain code', 'Cost per unit, value today, return and loan cover. Then the sites are ranked.', 'backend/app/services/financial_service.py', ['Non-AI analytics']],
  s5: ['5. Reporting', 'Language model', 'Writes the report in English or Bangla, only from the results above.', 'backend/app/reports/advisor_report.py', ['Insights delivery', 'Prompt usage']],
  docs10: ['Our 11 documents', 'Markdown', 'How we calculate, where data comes from, what we do not know.', 'backend/rag_docs/', ['RAG architecture details', 'Formats handled']],
  near: ['Best 4 pieces', 'Meaning, keywords and ideas', 'Three searches are joined into one list, and the best four pieces are taken.', 'backend/app/services/rag_service.py', ['RAG techniques used', 'Retrieval & RAG techniques']],
  cite: ['Answer with its source', 'Groq', 'The AI answers from these pieces and shows which document they came from. If the search is down, the chat still works without it.', 'backend/app/services/chat_service.py', ['RAG techniques used', 'Insights delivery']],
  push: ['Code is saved', 'GitHub, branch main', 'A push to the branch main starts the check and the new version.', '.github/workflows/deploy-api.yml', ['Deployment method', 'Scheduling / triggers']],
  vercel: ['Screens', 'Vercel', 'Hosts the web pages.', 'frontend/vercel.json', ['Deployment method', 'Publish local environment to internet']],
  render: ['Server', 'Render, Docker', 'Runs the API. Free plan: it sleeps when nobody uses it.', 'backend/render.yaml', ['Deployment method', 'Cost & performance']],
  neon: ['Hosted database', 'Neon PostgreSQL', 'PostgreSQL 18 in Singapore. Holds users, sites, the published page, the decision log and the numbers of our texts.', 'backend/render.yaml', ['Storage details']],
  keys: ['Secret keys', 'Only on the server', 'Keys for the AI services are never in the code or in the browser.', 'backend/app/core/config.py', ['Privacy & compliance']],
  owner: ['Your sites are yours', 'Checked on every request', 'Nobody can open the site of another user, also not through the AI.', 'backend/app/services/site_service.py', ['Privacy & compliance', 'MCP permissions']],
  worker: ['Evening clock', 'Celery, Celery Beat, Redis', 'At 8:10 pm it makes the demand forecast of tomorrow and seals it, with two later tries. It runs on our computer; the free server has no such worker.', 'backend/app/worker/celery_app.py', ['Orchestration details', 'Scheduling / triggers'], 'local'],
  sealed: ['Sealed forecasts', 'JSON + SHA-256', 'The forecast of tomorrow, written down the evening before with a fingerprint. Nobody can change it later without being noticed.', 'backend/app/data/sealed/', ['Lineage & observability', 'Data quality']],
  limit: ['How often?', 'slowapi', 'Counts the questions of each address: 20 a minute to the AI, 5 tries a minute to sign in.', 'backend/app/core/rate_limit.py', ['Guardrails, safety & privacy']],
  proof: ['Automatic check', 'GitHub Actions', 'Each push runs the tests of the demand planner in Docker and all page tests on GitHub. The other server tests run on our computer.', '.github/workflows/proof.yml', ['Evaluation & quality measurement', 'Deployment method']],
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

/** Each picture: [id, button, one sentence, steps [title, parts]]. Where the parts stand and what flows between them is in arch-map.js. */
export const VIEWS = [
  ['system', 'Whole system', 'A person asks on the left. Tested code makes the numbers, AI explains them, and the stored data stands on the right.', [
    ['Who asks', ['person', 'hosts', 'robot']], ['Website', ['dash', 'page', 'report']], ['Way in', ['auth', 'api', 'mcp']],
    ['AI', ['agents', 'advisor', 'rag']], ['Tested code', ['search', 'sums', 'fix', 'money', 'forecast', 'planner']], ['Data', ['files', 'lake', 'sealed', 'pg', 'vec', 'redis', 'graph']], ['Outside services', ['groq', 'gemini', 'meteo', 'plantlog', 'gwa']]]],
  ['data', 'Data flow', 'Top: big public archives, prepared once on our computers. Bottom: data that is read while people use the app. Both end in the same store.', [
    ['Collect', ['era5', 'gebco', 'storms', 'eia', 'plantlog', 'meteo', 'docs10']], ['Read', ['rweather', 'rtable', 'rweb', 'rdoc']], ['Clean', ['cunits', 'cbad', 'cadd', 'gemini']], ['Check', ['ktest', 'kform', 'kgap']],
    ['Store', ['files', 'lake', 'pg', 'redis', 'vec']], ['Calculate', ['search', 'sums', 'fix', 'money', 'planner']], ['Show', ['dash', 'report', 'api', 'mcp']], ['Trace back', ['trace', 'versions', 'health']]]],
  ['steps', 'Nine steps', 'From one point to a report. Dashed steps run only in our lab; the live platform goes around them.', [
    ['Start', ['point']], ['Public data', ['gebco', 'era5', 'gwa', 'eia', 'storms', 'climate']], ['Know the place', ['n1', 'n2', 'n3']], ['Wind at the turbine', ['n4', 'n5']], ['Energy', ['n6', 'n7']], ['Risk', ['n8', 'n9']], ['Result', ['money', 'report', 'dash']]]],
  ['feed', 'Data for the agents', 'What each agent asks for, and where the numbers come from. The agents never see the raw archive.', [
    ['Question', ['ask']], ['Choose', ['router']], ['Specialist', ['adesign', 'asite', 'arank', 'afin', 'agrid', 'adocs']], ['Tool', ['tplace', 'tyield', 'trank', 'tmoney', 'tcast', 'tgrid', 'near']],
    ['Steps behind', ['n1', 'n2', 'n5', 'n6', 'n7', 'n8', 'redis', 'planner', 'vec']], ['Data', ['files', 'pg', 'meteo', 'plantlog', 'docs10']], ['Answer', ['stream']]]],
  ['agents', 'AI agents', 'What happens after a question. The AI chooses and explains. The numbers come from code.', [
    ['Ask', ['ask']], ['Choose', ['router', 'groq', 'gemini']], ['Specialists', ['asite', 'adesign', 'arank', 'afin', 'agrid', 'adocs', 'anav', 'agen']], ['Real numbers', ['tools', 'search', 'sums', 'money', 'planner', 'rag']], ['Answer', ['stream']], ['Other agents', ['advisor', 'fpyd', 'foai', 'fsmol', 'fdspy', 'guard']]]],
  ['report', 'AI report', 'Five specialists, one after the other. Only the first and the last use a language model.', [
    ['Ask', ['ask']], ['Wind', ['groq', 's1']], ['Calculate', ['s2', 's3', 's4', 'fix', 'money', 'files']], ['Write', ['s5']], ['Check', ['guard']], ['Receive', ['report', 'robot']]]],
  ['docs', 'Document search', 'How the AI answers from our own documents (called RAG).', [
    ['Our texts', ['docs10', 'rdoc']], ['Meaning as numbers', ['gemini', 'vec']], ['A question', ['ask']], ['Find', ['near']], ['Answer', ['cite', 'stream']]]],
  ['live', 'Live and automatic', 'What starts work: a person, a clock, or new code.', [
    ['A person', ['person', 'api', 'forecast', 'redis', 'meteo', 'dash']], ['Every morning', ['robot', 'advisor', 'report']], ['Every evening', ['worker', 'planner', 'sealed']], ['New code', ['push', 'proof', 'vercel', 'render', 'neon']]]],
  ['safe', 'Hosting and safety', 'Where it runs, and the gates that every request must pass.', [
    ['Internet', ['person', 'hosts', 'vercel']], ['Gates', ['api', 'auth', 'kform', 'limit', 'owner']], ['Behind the server', ['neon', 'redis', 'keys', 'groq']], ['Rules for the AI', ['tools', 'guard', 'kgap']], ['We notice', ['trace', 'health', 'versions']]]],
  ['build', 'How we built it', 'People decide, AI assistants write, tests check.', [
    ['Plan', ['plan']], ['Write', ['coder']], ['Check', ['check', 'tryit']], ['Publish', ['push', 'proof']], ['Online', ['vercel', 'ship', 'neon']]]],
];
const OWN = ['data', 'steps', 'feed', 'agents', 'docs']; // pictures that have their own section on the page

// --- drawing ---------------------------------------------------------------------------------
/** Cut a text into lines of at most `n` letters. */
export function wrap(text, n, most = 9) {
  const out = [''];
  for (const w of text.split(' ')) { const last = out.length - 1; if (out[last] && `${out[last]} ${w}`.length > n) out.push(w); else out[last] = `${out[last]} ${w}`.trim(); }
  return out.length > most ? [...out.slice(0, most - 1), out.slice(most - 1).join(' ')] : out;
}
/** The room of each box: { x, y, w, h } with its text, and the four points where lines may end. */
const isCard = (m, id) => m.card || m.cards?.includes(id);
export function boxOf(view, id) {
  const m = MAP[view], [x, y] = m.at[id], name = PARTS[id][0];
  if (isCard(m, id)) { const w = 170, title = wrap(name, 14), long = tech(id, PARTS[id][1]), small = title.length > 1 ? [] : [long.length > 19 ? long.split(', ')[0] : long], h = 52; return { x: x - w / 2, y: y - h / 2, w, h, title, small, l: [x - w / 2, y], r: [x + w / 2, y], t: [x, y - h / 2], b: [x, y + h / 2] }; }
  const title = wrap(name, 16), small = wrap(tech(id, PARTS[id][1]), 20), h = 30 + title.length * 17 + small.length * 15 + 8;
  return { x: x - 62, y: y - 26, w: 124, h: h + 26, title, small, l: [x - 26, y], r: [x + 26, y], t: [x, y - 26], b: [x, y + h] };
}
const zoneOf = (view, id) => (id in MAP[view].at ? null : MAP[view].zones.find(z => z[0] === id));
function end(view, text) {
  const [id, side, at] = text.split(/[.@]/), z = zoneOf(view, id);
  if (!z) return { p: boxOf(view, id)[side], side };
  const [, x, y, w, h] = z, n = Number(at);
  return { p: { l: [x, n], r: [x + w, n], t: [n, y], b: [n, y + h] }[side], side };
}
/** The corners of a line. Lines run only sideways and up or down. */
export function route(view, [from, to, , { via } = {}]) {
  const a = end(view, from), b = end(view, to), flat = s => s === 'l' || s === 'r', pts = [a.p];
  let level = flat(a.side);
  const turns = via || (flat(a.side) !== flat(b.side) ? [] : (level ? a.p[1] === b.p[1] : a.p[0] === b.p[0]) ? [] : [level ? (a.p[0] + b.p[0]) / 2 : (a.p[1] + b.p[1]) / 2]);
  for (const v of turns) { const [x, y] = pts.at(-1); pts.push(level ? [v, y] : [x, v]); level = !level; }
  const [x, y] = pts.at(-1);
  if (x !== b.p[0] && y !== b.p[1]) pts.push(level ? [b.p[0], y] : [x, b.p[1]]);
  pts.push(b.p);
  return pts;
}
const round = pts => pts.map(([x, y], i) => {
  if (!i) return `M${x} ${y}`;
  const next = pts[i + 1];
  if (!next) return `L${x} ${y}`;
  const [px, py] = pts[i - 1], r = Math.min(9, Math.hypot(x - px, y - py) / 2, Math.hypot(next[0] - x, next[1] - y) / 2), u = (p, q) => Math.sign(q - p) * r;
  return `L${x - u(px, x)} ${y - u(py, y)}Q${x} ${y} ${x + u(x, next[0])} ${y + u(y, next[1])}`;
}).join('');
/** The middle of a label: on the longest part of its line. */
export function labelAt(pts, at) {
  if (at) return at;
  const [p, q] = pts.slice(1).map((b, i) => [pts[i], b]).sort((s, t) => Math.hypot(t[0][0] - t[1][0], t[0][1] - t[1][1]) - Math.hypot(s[0][0] - s[1][0], s[0][1] - s[1][1]))[0];
  return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
}
/** Which parts belong to each end of a line. A frame stands for everything inside it. */
const inside = (view, text) => { const id = text.split(/[.@]/)[0], z = zoneOf(view, id); return z ? Object.entries(MAP[view].at).filter(([, [x, y]]) => x > z[1] && x < z[1] + z[3] && y > z[2] && y < z[2] + z[4]).map(e => e[0]) : [id]; };
export const pairs = view => MAP[view[0]].lines.flatMap(l => { const a = inside(view[0], l[0]), b = inside(view[0], l[1]); return a.length * b.length > 12 ? [] : a.flatMap(x => b.map(y => [x, y])); });

const glyph = (id, x, y, s) => `<g class="gl" transform="translate(${x - s / 2} ${y - s / 2}) scale(${s / 24})">${ICONS[LOOK[id][0]]}</g>`;
const lines = (list, x, y, step, cls, anchor) => list.map((t, i) => `<text class="${cls}" x="${x}" y="${y + i * step}" text-anchor="${anchor}">${esc(t)}</text>`).join('');
const MARK = { ready: 'off', local: 'local', lab: 'lab' };
function part(view, id) {
  const m = MAP[view], b = boxOf(view, id), [x, y] = m.at[id], state = PARTS[id][5] || 'on', open = `<g class="nd k-${LOOK[id][1]} st-${state}" data-n="${id}" role="button" tabindex="0" aria-label="${esc(PARTS[id][0])}">`, mark = MARK[state];
  const tag = (tx, ty) => (mark ? `<g class="tagged"><rect x="${tx - mark.length * 3.6 - 6}" y="${ty - 9}" width="${mark.length * 7.2 + 12}" height="17" rx="8.5"/><text x="${tx}" y="${ty + 4}" text-anchor="middle">${mark}</text></g>` : '');
  if (isCard(m, id)) { const n = b.title.length + b.small.length, top = y - (n - 1) * 8 + 5; return `${open}<rect class="cardbox" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="9"/><rect class="tile" x="${b.x + 7}" y="${y - 18}" width="36" height="36" rx="8"/>${glyph(id, b.x + 25, y, 22)}${lines(b.title, b.x + 51, top, 16, 'nm', 'start')}${lines(b.small, b.x + 51, top + b.title.length * 16, 14, 'tc', 'start')}${tag(b.x + b.w - 20, b.y)}</g>`; }
  return `${open}<rect class="hit" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="10"/><rect class="tile" x="${x - 26}" y="${y - 26}" width="52" height="52" rx="11"/>${glyph(id, x, y, 32)}${lines(b.title, x, y + 45, 17, 'nm', 'middle')}${lines(b.small, x, y + 45 + b.title.length * 17 - 1, 15, 'tc', 'middle')}${tag(x + 27, y - 24)}</g>`;
}
/** One whole picture as SVG. */
export function picture(view) {
  const [id, name, what] = view, m = MAP[id], [W, H] = m.size, key = `${id}-${Math.random().toString(36).slice(2, 7)}`;
  return `<svg class="map" viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(`${name}. ${what}`)}"><defs><marker id="${key}" viewBox="0 0 10 10" refX="8.5" refY="5" markerUnits="userSpaceOnUse" markerWidth="14" markerHeight="14" orient="auto-start-reverse"><path d="M0 .8L9.5 5 0 9.2Z"/></marker></defs>
    ${m.zones.map(([, x, y, w, h, title, kind, note, dx = 12]) => `<g class="zn k-${kind}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12"/><text x="${x + dx}" y="${y + 21}">${esc(title)}${note ? `<tspan class="nt" dx="9">${esc(note)}</tspan>` : ''}</text></g>`).join('')}
    ${m.lines.map((l, i) => `<path class="ln${l[3]?.off ? ' is-off' : ''}" data-l="${i}" d="${round(route(id, l))}" marker-end="url(#${key})"/>`).join('')}
    ${Object.keys(m.at).map(n => part(id, n)).join('')}
    ${m.lines.map((l, i) => { if (!l[2]) return ''; const [x, y] = labelAt(route(id, l), l[3]?.at), w = l[2].length * 6.7 + 12; return `<g class="lb" data-l="${i}"><rect x="${x - w / 2}" y="${y - 10}" width="${w}" height="20" rx="10"/><text x="${x}" y="${y + 4.5}" text-anchor="middle">${esc(l[2])}</text></g>`; }).join('')}</svg>`;
}
const about = (id, view) => {
  const [name, tool, does, code, points, state = 'on'] = PARTS[id], [pic, kind] = LOOK[id];
  const near = [...new Set(MAP[view[0]].lines.map(l => l.slice(0, 2).map(t => t.split(/[.@]/)[0])).filter(l => l.every(n => n in MAP[view[0]].at)).filter(l => l.includes(id)).flat())].filter(x => x !== id);
  return `<div class="ab-head k-${kind}"><i>${icon(pic)}</i><div><h4>${esc(name)}</h4>${state === 'on' ? '' : `<span class="st is-${state}">${STATE[state]}</span>`}</div></div><p>${esc(does)}</p>${near.length ? `<p class="with">Works with ${near.slice(0, 8).map(x => `<button type="button" data-n="${x}">${esc(PARTS[x][0])}</button>`).join(' ')}</p>` : ''}
    <details><summary>Tool, code and matrix points</summary><dl><dt>Tool</dt><dd>${esc(tool)}</dd>${code ? `<dt>In the code</dt><dd><code>${esc(code)}</code></dd>` : ''}<dt>Answers these matrix points</dt><dd><ul>${points.map(p => `<li>${esc(p)}</li>`).join('')}</ul></dd></dl></details>`;
};

function figure(first) {
  return el => {
    let view = VIEWS.find(v => v[0] === first), on = null, step = -1, full = null;
    el.innerHTML = `<div class="arch"><div class="a-top"><div class="seg" role="group" aria-label="Choose a figure">${VIEWS.map(([id, name]) => `<button type="button" data-v="${id}" aria-pressed="${id === first}">${name}</button>`).join('')}</div>
        <button type="button" class="b is-main" data-full>⛶ Full screen</button></div>
      <p class="say"></p>
      <div class="af"><div class="draw" tabindex="-1"></div><aside aria-live="polite" hidden></aside></div>
      <p class="key">${Object.entries(KINDS).map(([k, name]) => `<span class="k-${k}"><i></i>${name}</span>`).join('')}<span class="is-dash"><i></i>Not part of the live app: off, lab or local</span></p>
      <div class="walk"><button type="button" class="b" data-w="-1" aria-label="Step back">←</button><ol></ol><button type="button" class="b is-main" data-w="1" aria-label="Next step">→</button></div></div>`;
    const arch = el.firstElementChild, $ = q => arch.querySelector(q), draw = $('.draw'), side = $('aside');

    /** Light up the chosen box with its lines, or the parts of the chosen step. */
    const say = () => {
      const steps = view[3], links = on ? pairs(view).filter(l => l.includes(on)).flat() : [], lit = new Set(on ? [on, ...links] : step >= 0 ? steps[step][1] : []);
      draw.firstElementChild.classList.toggle('has-pick', !!lit.size);
      draw.querySelectorAll('.nd').forEach(g => { g.classList.toggle('is-lit', lit.has(g.dataset.n)); g.classList.toggle('is-on', g.dataset.n === on); g.setAttribute('aria-pressed', String(g.dataset.n === on)); });
      draw.querySelectorAll('[data-l]').forEach(g => { const [a, b] = MAP[view[0]].lines[g.dataset.l], touch = [a, b].map(t => inside(view[0], t)); g.classList.toggle('is-lit', on ? touch.some(t => t.includes(on)) : touch.some(t => t.some(n => lit.has(n)))); });
      $('.walk ol').innerHTML = steps.map(([title], i) => `<li><button type="button" data-g="${i}" ${i === step ? 'aria-current="step"' : ''}><i>${i + 1}</i>${esc(title)}</button></li>`).join('');
      $('[data-w="-1"]').disabled = step < 0; $('[data-w="1"]').disabled = step >= steps.length - 1;
      $('.say').textContent = step >= 0 ? SAY[view[0]][step] : view[2];
      side.innerHTML = on ? about(on, view) : ''; side.hidden = !on; $('.af').classList.toggle('has-side', !!on);
    };
    const choose = id => { on = on === id ? null : id; say(); };
    const go = i => { step = Math.max(-1, Math.min(view[3].length - 1, i)); on = null; say(); };
    const show = id => {
      view = VIEWS.find(v => v[0] === id); on = null; step = -1;
      arch.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === id));
      draw.innerHTML = picture(view); say();
    };

    async function open() {
      if (full) return full.close();
      const had = document.fullscreenElement, place = document.createComment('figure'), y = scrollY;
      if (!had) await Promise.race([document.documentElement.requestFullscreen?.().catch(() => {}), new Promise(done => setTimeout(done, 700))]); // where it is not allowed, the figure still fills the window
      full = document.createElement('dialog'); full.className = 'arch-full'; full.setAttribute('aria-label', 'Architecture in full screen');
      arch.before(place); full.append(arch); document.body.append(full); full.showModal();
      arch.classList.add('is-full'); $('[data-full]').textContent = 'Close';
      const left = () => { if (!document.fullscreenElement) full?.close(); };
      document.addEventListener('fullscreenchange', left);
      full.onkeydown = e => {
        e.stopPropagation(); // the page has its own keys
        const move = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[e.key];
        if (move) { e.preventDefault(); go(step + move); }
      };
      full.onclose = () => {
        document.removeEventListener('fullscreenchange', left);
        place.replaceWith(arch); full.remove(); full = null;
        arch.classList.remove('is-full'); $('[data-full]').textContent = '⛶ Full screen';
        if (!had && document.fullscreenElement) document.exitFullscreen();
        show(view[0]); scrollTo({ top: y, behavior: 'instant' }); $('[data-full]').focus({ preventScroll: true });
      };
      show(view[0]); $('[data-w="1"]').focus();
    }

    const pick = e => {
      const b = e.target.closest('button, .nd');
      if (!b) return;
      const d = b.dataset;
      if (d.v) show(d.v); else if (d.n) choose(d.n); else if (d.w) go(step + Number(d.w)); else if (d.g) go(Number(d.g)); else if ('full' in d) open();
    };
    arch.onclick = pick;
    arch.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('.nd')) { e.preventDefault(); e.stopPropagation(); pick(e); } };
    show(first);
    // On paper nobody can press a button: each figure prints its own picture, the first one also those without a section.
    el.finish = () => { el.querySelector('.on-paper')?.remove(); el.insertAdjacentHTML('beforeend', `<div class="on-paper">${(first === 'system' ? VIEWS.filter(v => !OWN.includes(v[0])) : [VIEWS.find(v => v[0] === first)]).map(v => `<figure><h3>${esc(v[1])}</h3><p>${esc(v[2])}</p>${picture(v)}</figure>`).join('')}</div>`); };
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
