/** How the architecture figures look and speak: an icon, a colour and a few plain words for each box and step. */

/** What kind of thing a box is. The colour is never the only sign: each box also has an icon and a name. */
export const KINDS = { use: 'People and screens', ai: 'AI', sum: 'Calculation', data: 'Data', safe: 'Checks and safety', host: 'Where it runs' };

export const ICONS = {
  person: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.5 3.5-7 8-7s8 2.500 8 7"/>',
  robot: '<rect x="4" y="8" width="16" height="11" rx="3"/><path d="M12 8V4M9 13v1M15 13v1M1.500 12v4M22.500 12v4"/>',
  chat: '<path d="M4 4h16v12H11l-5 4v-4H4z"/><path d="M8 8.500h8M8 12h5"/>',
  screen: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M12 16v4M8 20h8"/>',
  pin: '<path d="M12 21c-4-5-6.500-8-6.500-11.500a6.500 6.500 0 0 1 13 0C18.500 13 16 16 12 21z"/><circle cx="12" cy="9.500" r="2.300"/>',
  doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M9 11h6M9 14.500h6M9 18h4"/>',
  door: '<path d="M6 21V3h12v18M3 21h18"/><path d="M14.500 12v.5"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16 7l3 3"/>',
  spark: '<path d="M12 3l2.200 6.800L21 12l-6.800 2.200L12 21l-2.200-6.800L3 12l6.800-2.200z"/>',
  pen: '<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8.500 7.500h7M9 12v.1M12 12v.1M15 12v.1M9 16.500v.1M12 16.500v.1M15 16.500v.1"/>',
  coin: '<circle cx="12" cy="12" r="8.500"/><path d="M15 9c-.6-1-1.700-1.500-3-1.500-1.800 0-3 .9-3 2.200 0 3 6 1.600 6 4.600 0 1.300-1.200 2.200-3 2.200-1.400 0-2.500-.5-3-1.500M12 6v12"/>',
  search: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21"/>',
  book: '<path d="M12 6c-2-1.600-5-2-8-2v14c3 0 6 .4 8 2 2-1.600 5-2 8-2V4c-3 0-6 .4-8 2zM12 6v14"/>',
  cloud: '<path d="M7 18a4.500 4.500 0 0 1-.4-9A6 6 0 0 1 18 10.500 3.800 3.800 0 0 1 17.500 18z"/>',
  storm: '<path d="M12 9.500a2.500 2.500 0 1 0 2.500 2.500c0-5-4-7.500-9-6.500M12 14.500a2.500 2.500 0 1 0-2.500-2.500c0 5 4 7.500 9 6.500"/>',
  wave: '<path d="M3 8c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 13c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 18c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>',
  mill: '<path d="M12 10v11M9 21h6"/><circle cx="12" cy="9" r="1.500"/><path d="M12 7.500V2M13.300 9.800l4.700 2.800M10.700 9.800L6 12.600"/>',
  wind: '<path d="M3 9h11a2.800 2.800 0 1 0-2.500-4M3 13h15a2.800 2.800 0 1 1-2.500 4M3 17h7"/>',
  store: '<ellipse cx="12" cy="6" rx="7.500" ry="3"/><path d="M4.500 6v12c0 1.700 3.400 3 7.500 3s7.500-1.300 7.500-3V6M4.500 12c0 1.700 3.400 3 7.500 3s7.500-1.300 7.500-3"/>',
  clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>',
  links: '<circle cx="6" cy="6" r="2.500"/><circle cx="18" cy="9" r="2.500"/><circle cx="9" cy="18" r="2.500"/><path d="M8.300 6.800l7.300 1.700M6.700 8.400l1.700 7.200M16.300 10.800l-5.500 5.500"/>',
  box: '<path d="M4 7.500L12 3l8 4.500v9L12 21l-8-4.500zM4 7.500l8 4.500 8-4.500M12 12v9"/>',
  funnel: '<path d="M4 4h16l-6 8v7l-4 2v-9z"/>',
  tick: '<circle cx="12" cy="12" r="8.500"/><path d="M8 12.500l3 3 5-6"/>',
  shield: '<path d="M12 3l7.500 3v5.500c0 4.500-3 7.800-7.500 9.500-4.500-1.700-7.500-5-7.500-9.500V6z"/><path d="M8.800 12l2.300 2.300 4.200-4.600"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5zM3.500 12.500L12 17l8.500-4.500M3.500 16.500L12 21l8.500-4.500"/>',
  server: '<rect x="4" y="4" width="16" height="7" rx="1.500"/><rect x="4" y="13" width="16" height="7" rx="1.500"/><path d="M8 7.500v.1M8 16.500v.1M12 7.500h4M12 16.500h4"/>',
  globe: '<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c5 5 5 12 0 17M12 3.500c-5 5-5 12 0 17"/>',
  ruler: '<path d="M3 16L16 3l5 5L8 21zM7 12l2 2M10 9l2.500 2.500M13 6l2 2"/>',
  code: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/>',
  rank: '<path d="M5 20v-6M12 20V4M19 20V10"/>',
  cut: '<circle cx="6" cy="6.500" r="2.500"/><circle cx="6" cy="17.500" r="2.500"/><path d="M8 8.200L20 18M8 15.800L20 6"/>',
  hash: '<path d="M9 4L7 20M17 4l-2 16M4 9h16M4 15h16"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4.500 6v.1M4.500 12v.1M4.500 18v.1"/>',
  send: '<path d="M21 3L3 10.500l7 3 3 7zM21 3L10 13.500"/>',
  weight: '<path d="M5 20l2-11h10l2 11z"/><circle cx="12" cy="6" r="2.800"/>',
};

/** id of a box: [icon, kind, a few plain words] */
export const LOOK = {
  person: ['person', 'use', 'Asks and decides'], hosts: ['chat', 'ai', 'Can ask us, after signing in'], robot: ['clock', 'use', 'Sends the ranking at 07:00'],
  dash: ['pin', 'use', 'Sea map, turbines, charts'], page: ['screen', 'use', 'Pitch, demo and documents'], report: ['doc', 'use', 'A PDF or a short text'],
  api: ['door', 'host', 'Every question enters here'], auth: ['lock', 'safe', 'Who are you? How often?'], mcp: ['door', 'host', 'A side door for other AI'],
  agents: ['spark', 'ai', 'Answer questions in a chat'], advisor: ['pen', 'ai', 'Writes the full report'], sums: ['wind', 'sum', 'Wind becomes energy'], fix: ['spark', 'ai', 'Learned from real farms'],
  money: ['coin', 'sum', 'Price, value and return'], search: ['search', 'sum', 'Ranks 3,615 sea squares'], rag: ['book', 'ai', 'Finds the right text'], forecast: ['cloud', 'sum', 'Output of the next days'], faults: ['tick', 'sum', 'Practice with made-up faults'], planner: ['clock', 'sum', 'Simulates a day of the country'],
  pg: ['store', 'data', 'Users, sites, turbines'], vec: ['hash', 'data', 'Finds texts that mean the same'], redis: ['clock', 'data', 'Keeps a forecast for 30 min'], lake: ['layers', 'data', 'Every old version is kept'], graph: ['links', 'data', 'Which site uses what'], files: ['box', 'data', 'Sea squares, made once'],
  groq: ['spark', 'ai', 'Read and write text'], gemini: ['hash', 'ai', 'Meaning as numbers'],
  era5: ['wind', 'data', 'Wind for every hour'], gebco: ['wave', 'data', 'How deep is the sea?'], storms: ['storm', 'data', 'Path of every cyclone'], eia: ['mill', 'data', 'What real farms made'], plantlog: ['mill', 'data', "Cox's Bazar, hour by hour"], meteo: ['cloud', 'data', 'Wind of the next days'], gwa: ['pin', 'data', 'A fine map of the wind'], climate: ['globe', 'data', 'Warm and cold ocean years'],
  rweather: ['cloud', 'sum', 'Takes only our area'], rtable: ['list', 'sum', 'Opens Excel files'], rweb: ['globe', 'sum', 'Reads a public table'], rmap: ['pin', 'sum', 'Turns a map into a picture'], rdoc: ['cut', 'sum', 'Short pieces, easy to find'],
  cunits: ['ruler', 'sum', '100 m high, 5 km squares'], cbad: ['funnel', 'sum', 'Broken data is left out'], cadd: ['list', 'sum', 'Depth, coast, storms, borders'],
  kform: ['tick', 'safe', 'Is this a sensible number?'], ktest: ['tick', 'safe', 'More than 1,000 tests'], kgap: ['shield', 'safe', 'Missing data is said openly'],
  trace: ['hash', 'safe', 'Follow any error back'], versions: ['layers', 'safe', 'Go back at any time'], health: ['tick', 'safe', 'What works right now?'],
  ask: ['chat', 'use', 'In English or Bangla'], router: ['links', 'ai', 'Chooses who should answer'], asite: ['mill', 'ai', 'Knows your saved sites'], adesign: ['search', 'ai', 'Finds and draws new sites'], afin: ['coin', 'ai', 'Cost, price and return'], agrid: ['clock', 'ai', 'Which use could move?'], arank: ['rank', 'ai', 'Compares places'], adocs: ['book', 'ai', 'Explains how we calculate'], anav: ['screen', 'ai', 'Opens the right screen'], agen: ['chat', 'ai', 'Greetings, simple questions'],
  tools: ['calc', 'sum', 'The tested code, for everyone'], guard: ['shield', 'safe', 'Unknown number? Rejected'], stream: ['chat', 'use', 'You see it being written'],
  fpyd: ['list', 'ai', 'Fills in a site form'], foai: ['send', 'ai', 'Passes a question on'], fsmol: ['tick', 'ai', 'Explains a turbine fault'], fdspy: ['pen', 'ai', 'Tests better instructions'],
  s1: ['search', 'ai', 'Which sites? Which question?'], s2: ['shield', 'sum', 'Storms, depth, coast'], s3: ['wind', 'sum', 'Energy and losses'], s4: ['coin', 'sum', 'Cost, return, loan'], s5: ['pen', 'ai', 'In English or Bangla'],
  docs10: ['book', 'data', 'How we work, in 11 texts'], near: ['search', 'sum', 'The four best pieces'], cite: ['chat', 'ai', 'Shows where it was found'],
  push: ['send', 'host', 'A new version goes out'], vercel: ['screen', 'host', 'The web pages'], render: ['server', 'host', 'The working part'], neon: ['store', 'host', 'Users and sites'],
  keys: ['key', 'safe', 'Never in the browser'], owner: ['person', 'safe', 'Nobody else can open them'], worker: ['clock', 'host', 'Seals tomorrow, each evening'], sealed: ['lock', 'data', 'Written before the day'], limit: ['clock', 'safe', 'Not too many at once'], proof: ['tick', 'safe', 'All tests, on each push'],
  plan: ['list', 'use', 'Small steps, written down'], coder: ['code', 'ai', 'AI helps to write code'], check: ['tick', 'safe', 'Tests run by themselves'], tryit: ['person', 'use', 'A person tries each part'], ship: ['box', 'host', 'Packed the same everywhere'],
  point: ['pin', 'use', 'One place on the map'],
  n1: ['pin', 'sum', 'Sea, coast, flat or hills?'], n2: ['wind', 'data', 'Many years, hour by hour'], n3: ['pin', 'sum', 'Corrected for this coast'], n4: ['mill', 'ai', 'Wind is stronger higher up'], n5: ['weight', 'sum', 'Warm air pushes less'], n6: ['mill', 'sum', 'Which machine fits?'], n7: ['wind', 'ai', 'How much in one year?'], n8: ['storm', 'sum', 'How many strong cyclones?'], n9: ['clock', 'ai', 'Good and bad wind years'],
  tplace: ['pin', 'sum', 'Is this place good?'], tyield: ['wind', 'sum', 'How much energy?'], trank: ['rank', 'sum', 'Which place is best?'], tmoney: ['coin', 'sum', 'Does it pay?'], tcast: ['cloud', 'sum', 'Windy tomorrow?'], tgrid: ['clock', 'sum', 'A better hour for some use?'],
};

/** One plain sentence for each step of each picture. */
export const SAY = {
  system: ['A person asks. A robot or another AI can ask too.', 'They see a map, this page or a report.', 'Every request is checked before it goes in.', 'AI understands the question and explains the answer. It makes no numbers.', 'Tested code makes every number: place, energy, money and demand.', 'What we know is stored here.', 'Services on the internet that we ask.'],
  data: ['Public data about wind, sea, storms and real farms.', 'Small programs open each kind of file.', 'Everything gets the same height and the same squares.', 'Wrong values are stopped here.', 'Good data is saved, together with its history.', 'Now the data becomes energy and money.', 'People and other programs see the result.', 'We can always find out where a number came from.'],
  steps: ['You choose one point on the map.', 'Public data about this point is read.', 'What kind of place is it, and how did the wind blow?', 'How strong is the wind up at the turbine?', 'The best turbine, and its energy in a year.', 'Storms, and years with little wind.', 'Cost, report and map, ready to decide.'],
  feed: ['Someone asks in the chat.', 'The main agent picks who should answer.', 'Each specialist knows one topic.', 'It asks our tools. It never guesses a number.', 'The tools use the nine-step method and our saved results.', 'The data behind them.', 'The answer comes with real numbers.'],
  agents: ['Someone asks in the chat.', 'The main agent picks one to three specialists.', 'Each specialist knows one topic.', 'Tested code gives the numbers, not the AI.', 'Shown word by word, with the steps it took.', 'Small helpers outside the chat. Their numbers are checked by code.'],
  report: ['You ask for a report.', 'AI reads what you want.', 'Plain code does all the sums.', 'AI puts the results into words.', 'A comment with a number that we did not calculate is rejected.', 'You read it or save it. The morning robot can send it.'],
  docs: ['We wrote down how everything works. Each text becomes short pieces.', 'Each piece gets numbers for its meaning, and they are saved.', 'Your question gets such numbers too.', 'The four pieces that fit best win.', 'AI answers from these pieces and names the text.'],
  live: ['A person asks. A forecast is kept for 30 minutes, so the next answer is faster.', 'The robot signs in, asks for the report and sends it. It is built, but not switched on.', 'Our computer writes down tomorrow before it begins.', 'New code is tested and goes online.'],
  safe: ['The website only holds pages. Everything else asks our server.', 'Nobody gets in without these checks.', 'A browser can never reach these directly.', 'The AI must follow these rules.', 'We notice when something is wrong.'],
  build: ['First we write down what we want.', 'AI assistants write code by our rules.', 'Tests and people check every part.', 'The checked version goes to GitHub, which tests it again.', 'It runs here.'],
};
/** Tool names that are too long for a picture. */
const TECH = {
  hosts: 'Claude, MCP clients', dash: 'MapLibre, Three.js', page: 'JavaScript, SVG', report: 'PDF, English, Bangla', api: 'FastAPI, Pydantic', auth: 'JWT, Argon2', mcp: '5 MCP servers', agents: '8 agents on Groq', sums: 'Python, Weibull', fix: 'Learned from 30 farms',
  search: '3,615 squares, k-means', rag: 'RAG, pgvector', forecast: 'Open-Meteo + curve', planner: 'AI forecast + rules', pg: 'PostgreSQL, PostGIS', vec: 'pgvector', lake: 'Delta Lake, DuckDB', groq: 'gpt-oss, Qwen on Groq', gemini: 'Gemini embedding', era5: 'ERA5, 2000 to 2018', storms: 'IBTrACS, NOAA', plantlog: 'Power Grid Bangladesh',
  rweb: 'Own HTML reader', rmap: 'tifffile, NumPy', rdoc: 'Own Python code', kform: 'Pydantic', ktest: 'pytest', kgap: 'Clear errors', trace: 'JSON log lines', versions: 'Delta Lake, git', health: '/health', cadd: 'NumPy, scikit-learn', climate: 'Nino 3.4, IOD',
  router: 'smallest model', tools: 'Python functions', guard: 'Plain code, no AI', stream: 'Server-sent events', s1: 'Groq', s5: 'Groq', near: 'Cosine distance', neon: 'Neon PostgreSQL', keys: 'On the server only', owner: 'On every request', worker: 'Celery Beat', plan: 'Design file, log', coder: 'Claude Code', check: 'pytest, Node, Ruff', tryit: 'Postman', ship: 'Render, Docker', ask: 'English or Bangla', person: 'Any browser',
  tplace: 'check_location', tyield: 'get_yield_ml', trank: 'rank_bd_sites', tmoney: 'get_financials', tcast: 'get_forecast', tgrid: 'plan_demand', n1: 'Fixed rules', n2: 'ERA5, every hour', n3: 'Global Wind Atlas', n6: '3 classes', n7: 'Physics + AI', n8: 'IBTrACS, 100 km', n4: 'AI model 3', n9: 'AI model 4', n5: 'IEC 61400-12', point: 'Latitude, longitude', asite: '6 tools', adesign: 'Site search', files: 'CSV, JSON', docs10: 'Markdown', push: 'GitHub, main',
};
export const tech = (id, tool) => TECH[id] || tool;

export const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
