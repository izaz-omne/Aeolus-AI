/**
 * Where everything stands in the architecture figures, and what flows between the boxes.
 * at: { part: [x, y] } is the middle of the icon. zones: [id, x, y, width, height, title, kind, note, how far the title stands from the left].
 * lines: [from, to, label, { via, at, off }]. An end is "part.side" or "zone.side@place"; via lists the places where the line turns.
 * card, cards: all or some boxes are wide cards instead of icons with a text below. tests/arch-map.test.mjs checks that nothing overlaps.
 */
export const MAP = {
  system: {
    size: [1250, 742],
    zones: [
      ['users', 8, 40, 136, 640, 'Who asks', 'use'], ['web', 158, 40, 136, 420, 'Website', 'host', 'Vercel'],
      ['server', 308, 10, 584, 722, 'Aeolus AI server', 'host', 'One Docker container on Render, Singapore, HTTPS only'],
      ['gate', 320, 52, 126, 628, 'Way in', 'safe'], ['ai', 460, 52, 420, 150, 'AI: understands and explains', 'ai'], ['calc', 460, 220, 420, 272, 'Tested code: makes every number', 'sum'], ['own', 460, 510, 420, 170, 'Saved with the code', 'data'],
      ['ext', 922, 10, 320, 420, 'Outside services', 'ai', 'asked over HTTPS'], ['store', 922, 448, 320, 284, 'Stored data', 'data'],
    ],
    at: {
      person: [76, 100], robot: [76, 420], hosts: [76, 566], dash: [226, 110], page: [226, 230], report: [226, 350],
      auth: [383, 110], api: [383, 296], mcp: [383, 566], agents: [530, 112], advisor: [670, 112], rag: [810, 112],
      search: [530, 280], sums: [670, 280], fix: [810, 280], money: [530, 406], forecast: [670, 406], planner: [810, 406],
      files: [530, 570], lake: [670, 570], sealed: [810, 570],
      groq: [1002, 76], gemini: [1162, 76], meteo: [1002, 198], plantlog: [1162, 198], gwa: [1082, 318], pg: [1002, 514], vec: [1162, 514], redis: [1002, 636], graph: [1162, 636],
    },
    lines: [
      ['person.r', 'web.l@100', ''], ['web.r@110', 'auth.l', ''], ['auth.b', 'api.t', 'checked'], ['robot.r', 'api.l', '', { via: [301], off: 1 }], ['hosts.r', 'mcp.l', 'MCP, after sign-in'],
      ['gate.r@130', 'ai.l@130', ''], ['gate.r@350', 'calc.l@350', ''], ['mcp.r', 'calc.b@478', '', { via: [453, 501, 478] }], ['ai.b@670', 'calc.t@670', 'asks for numbers', { at: [742, 211] }], ['own.t@670', 'calc.b@670', 'reads', { at: [705, 501] }],
      ['ai.r@100', 'ext.l@100', ''], ['ext.l@300', 'calc.r@300', ''], ['server.r@590', 'store.l@590', 'SQL', { at: [907, 570] }],
    ],
  },
  data: {
    size: [1250, 814], cards: ['trace', 'versions', 'health'],
    zones: [
      ['batch', 8, 10, 784, 310, 'Prepared once, on our computers', 'data'], ['farms', 16, 40, 262, 134, '', 'data'], ['sky', 16, 180, 262, 134, '', 'data'], ['live', 8, 336, 784, 370, 'Read while people use it', 'ai'],
      ['store', 816, 10, 130, 696, 'Stored', 'data'], ['calc', 970, 10, 130, 696, 'Calculated', 'sum'], ['show', 1124, 10, 118, 696, 'Shown', 'use'], ['trace', 8, 722, 1234, 84, 'Always possible to trace back', 'safe'],
    ],
    at: {
      eia: [84, 72], storms: [210, 72], era5: [84, 212], gebco: [210, 212], rtable: [350, 72], cbad: [480, 72], rweather: [350, 212], cunits: [480, 212], cadd: [610, 212], ktest: [730, 72],
      meteo: [84, 392], kform: [610, 392], kgap: [730, 392], plantlog: [84, 504], rweb: [350, 504], docs10: [84, 616], rdoc: [350, 616], gemini: [610, 616],
      files: [881, 72], lake: [881, 212], pg: [881, 330], redis: [881, 470], vec: [881, 616], search: [1035, 72], sums: [1035, 212], fix: [1035, 344], money: [1035, 480], planner: [1035, 616],
      dash: [1183, 80], report: [1183, 250], api: [1183, 420], mcp: [1183, 590], trace: [330, 774], versions: [625, 774], health: [920, 774],
    },
    lines: [
      ['farms.r@72', 'rtable.l', ''], ['rtable.r', 'cbad.l', ''], ['cbad.r', 'ktest.l', ''], ['sky.r@212', 'rweather.l', ''], ['rweather.r', 'cunits.l', ''], ['cunits.r', 'cadd.l', ''], ['cadd.r', 'ktest.b', ''], ['ktest.r', 'files.l', ''],
      ['meteo.r', 'kform.l', 'JSON, asked live'], ['plantlog.r', 'rweb.l', 'a public web page'], ['rweb.r', 'kform.b', 'only rows that add up'], ['kform.r', 'kgap.l', ''], ['kgap.r', 'redis.l', '', { via: [804] }], ['docs10.r', 'rdoc.l', 'Markdown'], ['rdoc.r', 'gemini.l', 'short pieces'], ['gemini.r', 'vec.l', '768 numbers per text'],
      ['store.r@290', 'calc.l@290', ''], ['calc.r@290', 'show.l@290', ''],
    ],
  },
  steps: {
    size: [1250, 640],
    zones: [
      ['src', 8, 10, 1234, 156, 'Public data', 'data'],
      ['know', 8, 214, 410, 170, 'Know the place', 'sum', '', 84], ['wind', 432, 214, 266, 170, 'Wind at the turbine', 'sum'], ['energy', 712, 214, 262, 170, 'Energy', 'sum'], ['risk', 988, 214, 254, 170, 'Risk', 'sum'],
      ['out', 640, 470, 602, 160, 'Ready to decide', 'use', '', 96],
    ],
    at: {
      gebco: [78, 74], era5: [212, 74], gwa: [348, 74], eia: [908, 74], storms: [1050, 74], climate: [1180, 74],
      n1: [78, 280], n2: [212, 280], n3: [348, 280], n4: [498, 280], n5: [632, 280], n6: [776, 280], n7: [908, 280], n8: [1050, 280], n9: [1180, 280],
      point: [78, 530], money: [720, 530], report: [940, 530], dash: [1160, 530],
    },
    lines: [
      ['point.t', 'n1.b', 'place'], ['gebco.b', 'n1.t', ''], ['era5.b', 'n2.t', ''], ['gwa.b', 'n3.t', '', { off: 1 }], ['eia.b', 'n7.t', ''], ['storms.b', 'n8.t', ''], ['climate.b', 'n9.t', '', { off: 1 }],
      ['n1.r', 'n2.l', ''], ['n2.r', 'n3.l', '', { off: 1 }], ['n3.r', 'n4.l', '', { off: 1 }], ['n4.r', 'n5.l', '', { off: 1 }], ['n5.r', 'n6.l', ''], ['n6.r', 'n7.l', ''], ['n7.r', 'n8.l', ''], ['n8.r', 'n9.l', '', { off: 1 }],
      ['n2.b', 'n5.b', 'The live platform goes this way: a measured ratio for the height', { via: [420] }], ['energy.b@843', 'money.t', 'energy of a year', { via: [440] }], ['risk.b@1115', 'out.t@1115', 'storms, weak years'], ['money.r', 'report.l', 'cost, return'], ['report.r', 'dash.l', ''],
    ],
  },
  feed: {
    size: [1250, 610], card: 1,
    zones: [
      ['spec', 196, 10, 180, 590, 'Specialist agents', 'ai'], ['tool', 416, 10, 190, 590, 'Tools they call', 'sum'], ['nine', 646, 10, 352, 322, 'Steps behind the numbers', 'sum'], ['mid', 646, 346, 352, 254, 'Services and memory', 'sum'], ['src', 1044, 10, 198, 590, 'Data sources', 'data'],
    ],
    at: {
      ask: [92, 88], router: [92, 212], stream: [92, 480],
      adesign: [286, 88], asite: [286, 172], arank: [286, 256], afin: [286, 340], agrid: [286, 456], adocs: [286, 548],
      tplace: [511, 72], tyield: [511, 146], trank: [511, 220], tmoney: [511, 294], tcast: [511, 384], tgrid: [511, 466], near: [511, 548],
      n1: [734, 88], n2: [734, 176], n5: [734, 264], n6: [910, 88], n7: [910, 176], n8: [910, 264], redis: [822, 402], planner: [822, 474], vec: [822, 548],
      files: [1143, 88], pg: [1143, 220], meteo: [1143, 384], plantlog: [1143, 466], docs10: [1143, 548],
    },
    lines: [
      ['ask.b', 'router.t', ''], ['router.r', 'spec.l@212', ''], ['spec.l@480', 'stream.r', ''], ['adesign.r', 'tplace.l', ''], ['asite.r', 'tyield.l', '', { via: [388] }], ['asite.r', 'tcast.l', '', { via: [388] }], ['arank.r', 'trank.l', '', { via: [397] }], ['afin.r', 'tmoney.l', '', { via: [406] }], ['agrid.r', 'tgrid.l', ''], ['adocs.r', 'near.l', ''],
      ['tool.r@176', 'nine.l@176', ''], ['nine.r@88', 'files.l', ''], ['nine.r@220', 'pg.l', ''], ['tcast.r', 'redis.l', ''], ['redis.r', 'meteo.l', ''], ['tgrid.r', 'planner.l', ''], ['planner.r', 'plantlog.l', ''], ['near.r', 'vec.l', ''], ['docs10.l', 'vec.r', ''],
    ],
  },
  agents: {
    size: [1250, 676], card: 1,
    zones: [
      ['model', 196, 10, 640, 100, 'Models', 'ai', 'if one language model is busy, the next takes over'], ['spec', 316, 160, 380, 326, 'Specialists: one to three work on a question', 'ai'],
      ['code', 876, 160, 366, 326, 'Tested code gives the numbers', 'sum'], ['single', 8, 540, 1234, 126, 'Other agents, for one job each', 'ai'],
    ],
    at: {
      groq: [390, 66], gemini: [650, 66], ask: [100, 220], router: [100, 330], stream: [100, 438],
      asite: [412, 220], adesign: [600, 220], arank: [412, 290], afin: [600, 290], agrid: [412, 360], adocs: [600, 360], anav: [412, 432], agen: [600, 432],
      tools: [786, 322], search: [968, 228], sums: [1150, 228], money: [968, 322], planner: [1150, 322], rag: [1059, 420],
      advisor: [104, 606], fpyd: [306, 606], foai: [508, 606], fsmol: [710, 606], fdspy: [912, 606], guard: [1138, 606],
    },
    lines: [
      ['ask.b', 'router.t', ''], ['router.r', 'spec.l@330', 'picks', { at: [252, 330] }], ['spec.l@438', 'stream.r', 'writes', { at: [252, 438] }], ['model.b@390', 'spec.t@390', 'think and write'], ['spec.r@322', 'tools.l', ''], ['tools.r', 'code.l@322', ''], ['gemini.r', 'code.t@1059', 'finds texts by meaning'],
    ],
  },
  report: {
    size: [1250, 600],
    zones: [
      ['chain', 180, 190, 760, 176, 'LangGraph: five fixed steps, always in this order', 'ai', '', 90], ['give', 1094, 100, 148, 340, 'You receive', 'use'], ['base', 330, 430, 470, 160, 'Steps read this', 'data', '', 92],
    ],
    at: {
      ask: [84, 260], groq: [560, 60], s1: [256, 260], s2: [408, 260], s3: [560, 260], s4: [712, 260], s5: [864, 260], guard: [1016, 260], report: [1168, 170], robot: [1168, 320],
      fix: [408, 494], money: [560, 494], files: [712, 494],
    },
    lines: [
      ['ask.r', 's1.l', ''], ['s1.r', 's2.l', ''], ['s2.r', 's3.l', ''], ['s3.r', 's4.l', ''], ['s4.r', 's5.l', ''], ['s5.r', 'guard.l', ''], ['guard.r', 'give.l@260', ''],
      ['groq.l', 's1.t', 'reads the question', { at: [390, 60] }], ['groq.r', 's5.t', 'writes the text', { at: [740, 60] }], ['fix.t', 's2.b', 'energy', { at: [408, 408] }], ['money.t', 's3.b', 'costs', { at: [560, 408] }], ['files.t', 's4.b', '40 reference places', { at: [712, 408] }],
    ],
  },
  docs: {
    size: [1250, 560],
    zones: [['prep', 8, 10, 1234, 200, 'Prepared once for each document', 'data'], ['each', 8, 330, 1234, 220, 'For each question', 'ai', '', 126]],
    at: { docs10: [120, 90], rdoc: [450, 90], gemini: [790, 90], vec: [1120, 90], ask: [120, 410], near: [1120, 410], cite: [790, 410], stream: [450, 410] },
    lines: [
      ['docs10.r', 'rdoc.l', 'Markdown'], ['rdoc.r', 'gemini.l', 'up to 900 letters'], ['gemini.r', 'vec.l', '768 numbers'], ['ask.t', 'gemini.b', 'the question becomes numbers too', { via: [270] }], ['vec.b', 'near.t', 'closest meaning'], ['near.l', 'cite.r', 'the best 4 pieces'], ['cite.l', 'stream.r', 'text and its source'], ['stream.l', 'ask.r', 'you read it'],
    ],
  },
  live: {
    size: [1250, 700],
    zones: [['l1', 8, 10, 1234, 218, 'A person asks: any time', 'use'], ['l2', 8, 244, 700, 200, 'A clock starts it: every morning', 'data'], ['l3', 724, 244, 518, 200, 'A clock starts it: every evening', 'data', 'on our computer'], ['l4', 8, 460, 1234, 230, 'New code starts it', 'host']],
    at: {
      person: [90, 100], api: [290, 100], forecast: [520, 100], redis: [750, 100], meteo: [960, 100], dash: [1160, 100],
      robot: [90, 314], advisor: [340, 314], report: [600, 314], worker: [800, 314], planner: [980, 314], sealed: [1160, 314],
      push: [90, 552], proof: [330, 552], vercel: [600, 552], render: [840, 552], neon: [1100, 552],
    },
    lines: [
      ['person.r', 'api.l', 'HTTPS'], ['api.r', 'forecast.l', 'next days?'], ['forecast.r', 'redis.l', 'still fresh?'], ['redis.r', 'meteo.l', 'no: ask'], ['meteo.r', 'dash.l', 'show'],
      ['robot.r', 'advisor.l', '07:00, signed in', { off: 1 }], ['advisor.r', 'report.l', 'to Telegram', { off: 1 }], ['worker.r', 'planner.l', '8:10 pm'], ['planner.r', 'sealed.l', 'seal'],
      ['push.r', 'proof.l', 'every push'], ['push.b', 'vercel.b', 'branch main: the website, by itself', { via: [672] }], ['push.t', 'render.t', 'branch main: the server, by a deploy call', { via: [500] }], ['render.r', 'neon.l', 'SQL'],
    ],
  },
  safe: {
    size: [1250, 700],
    zones: [
      ['pub', 8, 40, 140, 420, 'Internet', 'use'], ['web', 190, 40, 150, 170, 'Vercel', 'host', 'pages only'], ['run', 190, 230, 760, 230, 'Render: a private request passes these gates in this order', 'safe'], ['priv', 992, 40, 250, 420, 'Only the server can reach', 'data'],
      ['rules', 8, 490, 610, 200, 'Rules for the AI', 'ai'], ['see', 632, 490, 610, 200, 'We notice problems', 'safe'],
    ],
    at: {
      person: [78, 124], hosts: [78, 340], vercel: [265, 108], api: [270, 340], auth: [424, 340], kform: [578, 340], limit: [732, 340], owner: [882, 340],
      neon: [1054, 124], redis: [1180, 124], keys: [1054, 340], groq: [1180, 340], tools: [110, 566], guard: [313, 566], kgap: [516, 566], trace: [734, 566], health: [937, 566], versions: [1140, 566],
    },
    lines: [
      ['person.r', 'web.l@124', ''], ['web.b@265', 'run.t@265', ''], ['hosts.r', 'api.l', ''], ['api.r', 'auth.l', ''], ['auth.r', 'kform.l', ''], ['kform.r', 'limit.l', ''], ['limit.r', 'owner.l', ''], ['run.r@340', 'priv.l@340', 'TLS', { at: [971, 319] }],
    ],
  },
  build: {
    size: [1250, 560],
    zones: [['team', 8, 70, 620, 210, 'On our computers', 'use'], ['git', 670, 70, 250, 210, 'GitHub', 'host'], ['web', 962, 10, 280, 540, 'Online', 'host']],
    at: { plan: [84, 156], coder: [236, 156], check: [394, 156], tryit: [546, 156], push: [734, 156], proof: [858, 156], vercel: [1102, 86], ship: [1102, 230], neon: [1102, 450], },
    lines: [
      ['plan.r', 'coder.l', ''], ['coder.r', 'check.l', ''], ['check.r', 'tryit.l', ''], ['tryit.r', 'push.l', 'save'], ['push.r', 'proof.l', ''], ['git.r@86', 'vercel.l', ''], ['git.r@230', 'ship.l', ''], ['ship.b', 'neon.t', 'SQL'], ['tryit.b', 'plan.b', 'something is wrong: back to the plan', { via: [380] }],
    ],
  },
};
