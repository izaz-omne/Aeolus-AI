import { adopt, merge } from '../js/docs/merge.js';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { aheadChart, aheadLine, aheadPanel, aheadTable } from '../js/docs/ahead.js';
import { blocks } from '../js/docs/blocks.js';
import { advice, chartTitle, dayResult, firstHour, hourRows, linesOf, logBlock, longest, sealedLine, yearStrip } from '../js/docs/demo.js';
import { company, monthly, sealedTable } from '../js/docs/grid.js';
import { gridStep, meterChart, meterRows, panel, worth } from '../js/docs/meter.js';
import { PITCH, shares, themeOf } from '../js/docs/pitch.js';
import { PITCH_MORE } from '../js/docs/pitch-more.js';
import { PITCH_WIND } from '../js/docs/pitch-wind.js';
import { caseGrid, layoutPlan } from '../js/docs/plant.js';
import { bdt, esc, hourRanges } from '../js/docs/util.js';
import { shade, verdict } from '../js/docs/wind.js';

const doc = JSON.parse(readFileSync(new URL('../../backend/app/data/showcase_default.json', import.meta.url), 'utf8'));
const flat = v => Array(24).fill(v);
const plan = { day: '2026-10-12', usage: flat(12000).map((v, h) => v + h * 50), forecast: flat(12100), forecastLow: flat(11600), forecastHigh: flat(12600), planned: flat(12100), change: flat(0).map((_, h) => (h === 20 ? -300 : h === 5 ? 300 : 0)) };

test('hours are written as ranges, also across midnight', () => {
  assert.equal(hourRanges([23, 0, 1, 2]), '11 pm to 3 am');
  assert.equal(hourRanges([5, 6, 13]), '5 am to 7 am, 1 pm to 2 pm');
  assert.equal(hourRanges([]), '');
  assert.equal(hourRanges([...Array(24).keys()]), 'any hour');
});

test('advice names only the hours that change', () => {
  const usual = flat(10), planned = [...usual]; planned[19] = 0; planned[4] = 19; planned[9] = 11;
  assert.deepEqual(advice({ usual, planned }), { less: [19], more: [4] });
  assert.deepEqual(longest([0, 1, 5, 23]), [23, 0, 1]);
  assert.deepEqual(longest([]), []);
});

test('money is readable and keeps its sign', () => {
  assert.equal(bdt(5143509046), 'BDT 5.1 billion');
  assert.equal(bdt(-37200000), '−BDT 37 million');
  assert.equal(bdt(0), 'BDT 0');
});

test('every chart named in the built-in page exists', () => {
  for (const s of doc.sections) if (s.visual) assert.ok(blocks.has(s.visual), `${s.id}: ${s.visual}`);
});

test('the built-in page has every part the docs page must show', () => {
  const ids = new Set(doc.sections.map(s => s.id));
  for (const id of ['background', 'why-wind', 'problem', 'solution', 'why-now', 'demo', 'market', 'business-model', 'traction', 'competition', 'advantage', 'go-to-market', 'sdg', 'team', 'vision',
    'overview', 'features', 'architecture', 'data-flow', 'stack', 'api', 'data-layer', 'ai-layer', 'roadmap', 'performance', 'security', 'analytics', 'contributors', 'changelog', 'limits']) assert.ok(ids.has(id), id);
});

test('the pitch has the 13 named sections, why wind, the check on a real plant, the problem we solve, the way from site to grid, the demand planner, the UN goals and a thank you, in order, each with a figure and a colour', () => {
  const pitch = doc.sections.filter(s => s.part === 'pitch');
  assert.deepEqual(pitch.map(s => s.label), ['Background', 'Why Wind', 'Problem', 'The Problem We Solve', 'Solution', 'Why Now', 'Product Demo', 'Reality Check', 'From Site to Grid', 'Demand Planner', 'Market Opportunity', 'Business Model', 'Traction', 'Competition', 'Unique Advantage', 'Go-To-Market', 'SDG Goals', 'Team', 'Vision', 'Thank You']);
  for (const [i, s] of pitch.entries()) { assert.ok(s.visual, s.id); assert.match(themeOf(s.id, i), /^th-[a-z]+/); }
  assert.match(themeOf('made-in-admin', 3), /^th-[a-z]+$/);
});

test('every slide ends with a question that leads to the next one', () => {
  const pitch = doc.sections.filter(s => s.part === 'pitch');
  for (const q of [doc.hook, ...pitch.slice(0, -1).map(s => s.hook)]) { assert.match(q, /\?$/); assert.ok(q.length <= 70, q); }
  assert.ok(!pitch.at(-1).hook, 'the last slide asks the audience');
});

test('every link to a section on the built-in page has a target', () => {
  const ids = new Set(doc.sections.map(s => s.id));
  for (const [, id] of JSON.stringify(doc).matchAll(/href=\\"#([a-z0-9-]+)/g)) assert.ok(ids.has(id), id);
});

test('the dashboard is one click away, also while presenting', () => {
  const read = f => readFileSync(new URL(f, import.meta.url), 'utf8');
  assert.match(read('../docs/index.html'), /href="\/dashboard">Live demo/);
  assert.equal(read('../js/docs/main.js').match(/href="\/dashboard"/g).length >= 4, true);
});

test('shares add up exactly, also for tiny parts', () => {
  assert.deepEqual(shares([377.29, 344.7, 158.41, 97.28, 21.42, 0.8], 1000).reduce((a, b) => a + b), 1000);
  assert.deepEqual(shares([73.3, 18, 7.2, 1.75], 100), [73, 18, 7, 2]);
});

test('pitch figures draw the numbers of the server, and never print NaN', () => {
  const cutGwh = Array.from({ length: 357 }, (_, i) => (i % 9 ? 1 : i % 2 ? null : 0));
  const live = { grid: { alone: JSON.parse(readFileSync(new URL('../../backend/app/data/demand_backtest.json', import.meta.url), 'utf8')), facts: { ...JSON.parse(readFileSync(new URL('../../backend/app/data/demand_assumptions.json', import.meta.url), 'utf8')).facts, eveningTk: 14.14, otherTk: 10.18 },
    picture: { perThousand: { gas: 377.29, liquid: 97.28, coal: 344.7, hydro: 8.52, solar: 12.9, wind: 0.8, nuclear: 0.09, imports: 158.41 }, sunAndWind: { days: 335, sunMw: flat(100), cutMw: flat(300), seaPct: flat(35), nightPct: { sun: 0, sea: 53, cut: 58 }, aprilToSeptemberPct: { sea: 81, cut: 87 } }, monthPeakMw: [11976, 12997, 14955, 16802, 17592, 18255, 17229, 18995, 18460, 18179, 16316, 12503], cutGwh },
    business: JSON.parse(readFileSync(new URL('../../backend/app/data/demand_assumptions.json', import.meta.url), 'utf8')).business,
    year: { ...JSON.parse(readFileSync(new URL('../../backend/app/data/demand_wind_backtest.json', import.meta.url), 'utf8')) } },
  wind: { area: { cells: 3615, counts: { open: 538 } }, error: { farms: 30 }, check: { otherPlanGwhPerYear: 121, measured: { gwhPerYear: 86 }, plant: { expectedGwhPerYear: 146, tariffUsdPerKwh: 0.12, bdtPerUsd: 122, url: 'https://example.org' }, realPct: 16.4, ours: { lowPct: 15.6, highPct: 28 } },
    test: { days: 168, scores: Object.fromEntries(['ai', 'physics', 'yesterday', 'average'].map(k => [k, { missPoints: 5, r2: 0.88 }])), months: [{ month: '2026-07', real: 45.7, ai: 44.6, physics: 35 }, { month: '2026-12', real: 14.8, ai: 13.6, physics: 5 }] } } };
  for (const name of ['pitch-mix', 'pitch-city', 'pitch-scene', 'pitch-now', 'pitch-income', 'pitch-plans', 'pitch-lights', 'pitch-venn', 'pitch-path', ...[...PITCH_WIND, ...PITCH_MORE].map(p => p[0]).filter(n => !['pitch-bridge', 'pitch-vision'].includes(n))]) { // these two ask the server first
    const el = { querySelector: () => ({}) }; [...PITCH, ...PITCH_WIND, ...PITCH_MORE].find(p => p[0] === name)[2](el, { live, doc: { team: [{ name: 'A <b>', role: 'Lead', email: '' }] } });
    assert.ok(el.innerHTML.length > 300, name); assert.doesNotMatch(el.innerHTML, /NaN|undefined|null/, name);
    assert.doesNotMatch(el.innerHTML, /style="[^"]*"[^<>]*style="/, `${name}: two style attributes`);
  }
});

test('pitch slides stay short: one title, one sentence or two, little text', () => {
  for (const s of doc.sections.filter(x => x.part === 'pitch')) {
    assert.ok(s.title.replace(/{{.*?}}/g, '340').length <= 60, s.title);
    assert.ok(s.lead.split(/\s+/).length <= 26, s.lead);
    const words = s.body.replace(/<table>.*?<\/table>/g, '').replace(/<[^>]+>/g, ' ').trim().split(/\s+/).length;
    assert.ok(words <= 75, `${s.id}: ${words} words`);
  }
});

test('no hype words on the page', () => {
  assert.doesNotMatch(JSON.stringify(doc), /revolutionary|synerg|disrupt|cutting.edge|game.chang|world.class|ai-powered|machine learning/i);
});

test('text from the server is escaped', () => assert.equal(esc('<img onerror="x">'), '&lt;img onerror=&quot;x&quot;&gt;'));

test('the page shell holds no content that a closed page would leak', () => {
  const html = readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /GWh|MW|payback|pilot/i);
  assert.ok(readdirSync(new URL('../docs', import.meta.url)).includes('index.html'));
});

test('the site finder gives a clear next step for each price', () => {
  const money = { physics: { bdtPerKwh: 16.6 }, ai: { bdtPerKwh: 9.6 } };
  assert.deepEqual([20, 16.6, 12, 9.5].map(price => verdict(money, price)[0]), ['good', 'good', 'maybe', 'bad']);
});

test('the map colour stays in range for any energy value', () => {
  assert.equal(shade(0), shade(18)); assert.equal(shade(99), shade(24.5));
  assert.doesNotMatch(shade(21), /NaN|undefined/);
});

test('the page is about a pre-feasibility check, and claims no control over the power grid', () => {
  const pitch = doc.sections.filter(s => s.part === 'pitch'), text = JSON.stringify(doc);
  assert.equal(pitch.find(s => s.id === 'demo').visual, 'wind-demo'); assert.match(JSON.stringify(pitch), /virtual/); assert.match(text, /pre-feasibility/);
  assert.doesNotMatch(text, /we (control|run|operate) the (power )?grid|we have (cut|reduced) (the )?(power cuts|peak)|real-time control/i);
  for (const s of pitch) assert.doesNotMatch(s.title, /impact|creativity|innovation|validity|viability|relevance|excellence|presentation|rubric|criteri/i);
  for (const id of ['proof-map', 'scope', 'uncertainty', 'scale-case', 'environment', 'resilience', 'rules', 'mast-check', 'integrations']) assert.ok(doc.sections.some(s => s.id === id), id);
  const figures = pitch.map(s => s.visual); for (const old of ['pitch-plans', 'pitch-city', 'pitch-lights', 'pitch-shield']) assert.ok(!figures.includes(old), old);
});

test('the demand planner is always called a simulation, and the government decides', () => {
  const find = id => doc.sections.find(s => s.id === id), slide = find('planner');
  assert.equal(slide.visual, 'grid-demo'); assert.match(slide.lead, /simulation/i); assert.match(slide.lead, /government decides/i);
  for (const id of ['planner-scope', 'planner-test', 'planner-wind', 'planner-safety']) assert.match(JSON.stringify(find(id)), /simulat/i, id);
  assert.match(find('planner-scope').body, /connected to no meter, switch or power plant/); assert.match(find('planner-test').body, /more<\/strong> fuel/);
  const strip = yearStrip({ days: 340, economics: { paybackYears: 6.2, paybackLowYears: 2.2, paybackHighYears: 12.5 }, methods: { plan: { peakCutMw: 463, worsePeakDays: 5 }, timetable: { peakCutMw: 442 }, rule: { peakCutMw: 48, worsePeakDays: 143 } } }, { days: 335, windMw: 1000, outageGwh: 3665.6, highestHourMw: { before: 18995, wind: 18732, both: 18242 }, plainFormula: { peakCutMw: 630, missPct: 4.7 }, noSpareOilGwh: { wind: 818.2, rule: 698.3, betterRule: 696.1, timetable: 675.8, week: 674.7, both: 680.3, careful: 810.9, carefulTable: 773.6, mix: 674.7 }, timetableWorth: { bdtPerYear: 5478933293, ofDailyPlanPct: 97, dailyPlanAddsBdtPerYear: 151551872, mixDays: 149 }, carefulPlan: { paybackYears: 9.4, idleDays: 148 }, economics: { windBuildBdt: 350e9, windPaybackYears: 19.5, moveSetupBdt: 25.8e9, moveRunBdtPerYear: 1.39e9, movePaybackYears: 6.1 }, range: { outageAvoidedPct: [21.6, 36.2] }, methods: Object.fromEntries(['wind', 'betterRule', 'timetable', 'both', 'careful', 'week', 'carefulTable', 'mix'].map((k, i) => [k, { fuelSavedBdt: 10e9, co2AvoidedT: 1000, outageAvoidedPct: [22.3, 24.6, 27.8, 27.6, 23.5, 27.6, 25.1, 27.7][i], peakCutMw: 658, worsePeakDays: i }])) });
  assert.match(strip, /463 MW/); assert.match(strip, /5\.5 billion a year, 97 %/); assert.match(strip, /our planner, no AI/); assert.match(strip, /27.6 %<\/td><td>18.6 %/); assert.match(strip, /both help less than wind alone/); assert.doesNotMatch(strip, /NaN|undefined/); assert.match(strip, /before payments to users/); assert.match(strip, /350 billion/); assert.match(strip, /careful plan<\/th>.*23\.5 %<\/td><td>22\.1 %/);
});

test('everybody can read the decision log, only an operator gets the buttons', () => {
  const plan = { planId: 'abc', needsPerson: false }, log = { stopped: false, unchanged: true, total: 1, decisions: [{ number: 1, at: '2026-12-25T09:00:00Z', decision: 'approved', operator: '12ab34', day: '2026-09-23', planId: 'abc', detail: null }] };
  assert.doesNotMatch(logBlock(log, plan, false), /data-decide/); assert.match(logBlock(log, plan, true), /data-decide="approved"/);
  assert.match(logBlock(log, plan, false), /This plan: <strong>approved/); assert.match(logBlock({ ...log, unchanged: false }, plan, false), /Do not trust/);
  assert.match(logBlock({ ...log, stopped: true }, plan, true), /data-decide="approved" disabled/); assert.match(logBlock({ ...log, decisions: [] }, plan, false), /only a suggestion/);
});

test('a sealed forecast shows its miss so far, and a changed or late file is not counted', () => {
  const row = { day: '2026-12-26', madeAt: '2026-12-25T14:10:00+00:00', sha256: 'ab'.repeat(32), unchanged: true, beforeTheDay: true, hoursMeasured: 9, missPct: 1.8, yesterdayMissPct: 3.2 };
  assert.match(sealedLine(row), /Sealed before the day/); assert.match(sealedLine(row), /9 hours are measured/); assert.match(sealedLine(row), /1\.8 %/); assert.equal(sealedLine(undefined), '');
  assert.match(sealedLine({ ...row, hoursMeasured: 0, missPct: null, yesterdayMissPct: null }), /No hour of today is measured/);
  assert.match(sealedLine({ ...row, unchanged: false }), /Do not count it/); assert.match(sealedLine({ ...row, beforeTheDay: false }), /Do not count it/);
  assert.match(sealedTable({ days: [row, { ...row, missPct: null, yesterdayMissPct: null }] }), /9 of 24/); assert.match(sealedTable({ days: [] }), /No day is sealed yet/); assert.doesNotMatch(sealedTable({ days: [{ ...row, sha256: '<b>' }] }), /<b>…|title="<b>/);
});

test('one business gets the same four steps, and the tool also says when it is not worth it', () => {
  const day = { date: '2011-12-30', usage: flat(300), forecast: flat(290), after: flat(300), limitKw: 340, savedBdt: 700, billBdt: 80000, way: 'x' };
  const site = { name: '<b>Shop</b>', days: 337, meanKw: 300, sharePct: 10, tariff: { name: 'Factory, 11 kV', peak: 16.06, offPeak: 11.56 }, day, checks: ['All work is done'], forecasts: [{ name: 'AI', missPct: 5 }, { name: 'Yesterday', missPct: 6 }],
    next: { date: '2011-12-31', forecast: flat(300), change: flat(0).map((_, h) => (h === 18 ? -30 : h === 10 ? 30 : 0)), needsPerson: false, warnings: [] }, savings: { billMonthBdt: 3e6, savedMonthBdt: 30000, savedPct: 1, feeMonthBdt: 6000, leftMonthBdt: 24000, paybackMonths: 21, daysPushedAboveLimit: 0 } };
  const known = { taught: 110, unseen: 45, aiBestOn: 42, missPct: { ai: 5.1, yesterday: 6.1, week: 7.4, fourWeeks: 6.9, sevenDays: 5.9 } };
  const all = ['usage', 'forecast', 'plan', 'savings'].map(s => meterChart(site, s) + panel(site, s, known, '')).join('');
  assert.doesNotMatch(all, /NaN|undefined|<b>Shop/); assert.match(all, /never seen/); assert.match(all, /The owner decides/); assert.match(all, /It is not measured/); assert.match(all, /5\.9 %/);
  assert.match(worth(site.savings)[1], /^Worth a try/); assert.match(worth({ ...site.savings, leftMonthBdt: 400 })[1], /Hardly/); assert.match(worth({ ...site.savings, leftMonthBdt: -5 })[1], /Not worth/);
  assert.match(panel({ ...site, next: { ...site.next, needsPerson: true, warnings: ['Strange.'] } }, 'plan', known, ''), /Check the meter first/);
  assert.equal(gridStep(594), 200); assert.equal(gridStep(41), 10);
});

test('the virtual plant is drawn turbine by turbine, and the nine cases say what pays', () => {
  const cases = Array.from({ length: 9 }, (_, i) => ({ name: 'base', physicsPays: i > 7, aiPays: i > 3, physicsIrrPct: i ? 2 : null, aiIrrPct: 11 }));
  const p = { turbines: 3, turbine: { rotorM: 120 }, layout: { radiusM: 1000, windFromDeg: 200, xy: [[0, 0], [480, 0], [-480, 100]] }, cases };
  assert.equal(layoutPlan(p).match(/class="tower"/g).length, 3); assert.doesNotMatch(layoutPlan(p) + caseGrid(p), /NaN|undefined|null/);
  assert.match(caseGrid(p), /in 1 of 9 on the careful number and in 5 of 9 on the AI number/);
});

test('income grows with managed use, and a small company loses money', () => {
  const e = { feeBdtPerKwYear: 600, ownCostBdtPerKwYear: 150, breakEvenMw: 67 }, a = { business: { teamBdtPerYear: 3e7 }, programme: { bdtPerUsd: { value: 122.8 } } };
  assert.ok(company(50, e, a).left < 0 && company(100, e, a).left > 0);
  assert.equal(Math.round(company(20500, e, a).usd / 1e6), 100);
});

test('month bars never print NaN, also in an empty month', () => assert.doesNotMatch(monthly([{ name: 'a', cls: 'plan', values: [0, ...Array(11).fill(3)] }], 'GWh', 'x'), /NaN|undefined/));

test('Present always shows the whole deck', () => {
  const js = readFileSync(new URL('../js/docs/main.js', import.meta.url), 'utf8');
  assert.match(js, /const ids = \['cover', \.\.\.of\('pitch'\)\.map/); assert.doesNotMatch(js, /3-minute|SHORT|isShort/);
});

test('numbers we could not confirm are named as estimates on the page', () => {
  const body = id => doc.sections.find(s => s.id === id).body, check = body('claims-check');
  assert.match(check, /no public source/); assert.match(check, /World Bank map says 0 GW/); assert.match(body('market'), /not customers/); assert.match(body('market'), /Our sum/); assert.doesNotMatch(body('market'), /billion/); assert.match(body('barriers'), /an estimate from our research paper/); assert.match(body('nine-steps'), /far too high/);
});

test('the first menu entry is the YC pitch deck, with our logo beside the name', () => {
  assert.match(readFileSync(new URL('../js/docs/main.js', import.meta.url), 'utf8'), /\['pitch', 'YC pitch deck'\]/);
  assert.match(readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8'), /aeolus-ai\.svg" alt="">Aeolus AI/);
});

test('the solution slide answers the three problems in the same order, and doubtful numbers are explained', () => {
  const code = readFileSync(new URL('../js/docs/pitch-wind.js', import.meta.url), 'utf8'), at = name => code.indexOf(`function ${name}(`);
  const problem = code.slice(at('barriers'), at('answer')), solution = code.slice(at('answer'), at('clock'));
  let last = 0; for (const name of ['Slow', 'Costly', 'A guess']) { const i = problem.indexOf(`card('${name}'`); assert.ok(i > last, name); last = i; }
  last = 0; for (const name of ['Slow', 'Costly', 'A guess']) { const i = solution.indexOf(`was('${name}'`); assert.ok(i > last, name); last = i; }
  assert.equal(problem.split("'Why'").length, 4); assert.equal(problem.split("'Leads to'").length, 4); assert.equal(solution.split("'How'").length, 4);
  const check = doc.sections.find(s => s.id === 'claims-check').body;
  for (const text of [/40 to 120 weeks/, /Hundreds of thousands of dollars/, /No public tool/, /About 10 dollars/]) assert.match(check, text);
});

test('the deck compares like with like, and the page says how little of the planner is AI', () => {
  const code = readFileSync(new URL('../js/docs/pitch-wind.js', import.meta.url), 'utf8'), body = id => doc.sections.find(s => s.id === id).body;
  assert.doesNotMatch(code, /\$15,000|\$300,000|80 to 120/); assert.match(body('barriers'), /15,000 to 50,000 dollars/);
  assert.match(body('planner-test'), /without AI/); assert.match(body('planner-test'), /Over the whole year the AI forecast adds little/); assert.match(body('planner-test'), /One timetable a month is nearly enough/); assert.match(body('limits'), /over the year the AI forecast adds little/); assert.match(body('proof-map'), /no single lines/);
});

test('two people can edit the page at once: both changes are kept', () => {
  const S = (id, title) => ({ id, title }), D = (title, sections, team = []) => ({ title, tagline: '', teamName: '', sections, team });
  const base = D('A', [S('a', 'a'), S('b', 'b'), S('c', 'c')]);
  const mine = D('A', [S('a', 'mine'), S('new', 'n'), S('c', 'c')], [S('m', 'Me')]); // changed a, removed b, added two
  const newest = D('B', [S('a', 'a'), S('b', 'b'), S('c', 'theirs'), S('d', 'd')]);
  const out = merge(base, mine, newest);
  assert.equal(out.title, 'B'); assert.deepEqual(out.sections.map(x => `${x.id}:${x.title}`), ['a:mine', 'new:n', 'c:theirs', 'd:d']); assert.equal(out.team[0].title, 'Me');
});

test('two people change the same section: each keeps the fields they changed', () => {
  const D = s => ({ title: '', tagline: '', teamName: '', sections: [s], team: [] }), was = { id: 'a', title: 't', body: 'b', hidden: false };
  const out = merge(D(was), D({ ...was, body: 'mine' }), D({ ...was, title: 'theirs', hidden: true }));
  assert.deepEqual(out.sections, [{ id: 'a', title: 'theirs', body: 'mine', hidden: true }]);
});

test('a figure that reads wind and planner numbers waits for both', () => {
  const read = f => readFileSync(new URL(`../js/docs/${f}.js`, import.meta.url), 'utf8');
  for (const [file, names] of [['pitch-wind', ['pitch-answer', 'pitch-connect', 'pitch-thanks']], ['pitch', ['pitch-city']], ['grid', ['grid-problem']]]) for (const n of names) assert.match(read(file), new RegExp(`\\['${n}'.*\\['grid', 'wind'\\]\\]`), n);
});

test('the admin panel is not drawn over by the public page', () => {
  const code = readFileSync(new URL('../js/docs/main.js', import.meta.url), 'utf8');
  assert.ok(code.indexOf("'visibilitychange'") > code.indexOf('if (isAdmin)'));
  assert.ok(code.indexOf('if (isAdmin)') > 0);
});

test('no command in the built-in text starts with python: the firewall of the host refuses the whole save', () => {
  const text = readFileSync(new URL('../../backend/app/data/showcase_default.json', import.meta.url), 'utf8');
  assert.doesNotMatch(text, /<(pre|code)>python -m app/);
});

test('/admin opens the panel, here and on Vercel', () => {
  const rules = f => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8')).rewrites;
  assert.deepEqual(rules('../vercel.json'), rules('../../vercel.json'));
  for (const source of ['/admin', '/admin/']) assert.ok(rules('../vercel.json').some(r => r.source === source && r.destination === '/docs/index.html'));
  const pattern = readFileSync(new URL('../js/docs/main.js', import.meta.url), 'utf8').match(/\|\| \/(.+?)\/\.test\(location\.pathname\)/)[1];
  assert.deepEqual(['/admin', '/admin/', '/docs/', '/administrator'].map(p => new RegExp(pattern).test(p)), [true, true, false, false]);
});

test('after a save the open form still holds the same objects, so what is typed next is not lost', () => {
  const person = { id: 'm', name: 'A', email: ' a@b.co ' }, mine = { sections: [], team: [person] };
  const kept = adopt(mine, { sections: [], team: [{ id: 'm', name: 'A', email: 'a@b.co' }] });
  assert.equal(kept.team[0], person); assert.equal(person.email, 'a@b.co');
});

test('the live demo never looks for a box with an empty name', () => {
  const code = readFileSync(new URL('../js/docs/plant.js', import.meta.url), 'utf8');
  assert.doesNotMatch(code, /focus \|\| ' '/);
});

test('the hour beside the chart adds up: demand, minus wind, plus moved use, is what is left', () => {
  const p = { ...plan, shed: flat(20), oil: flat(900), windMw: 1000, seaForecast: flat(400), seaReal: flat(500) }, rows = hourRows(p, 'savings', 19);
  assert.ok(rows.at(-1).total); assert.equal(Math.round(rows.slice(0, -1).reduce((n, r) => n + r.value, 0)), Math.round(rows.at(-1).value));
  assert.equal(linesOf(p, 'savings').at(-1).values[19], rows.at(-1).value);
  assert.ok(firstHour(p) >= 17 && firstHour(p) <= 22);
  const today = { ...p, usage: null, seaReal: null, usageSoFar: [9000, ...Array(23).fill(null)] };
  assert.equal(hourRows(today, 'forecast', 12)[1].text, 'not published yet');
  for (const step of ['usage', 'forecast', 'plan', 'savings']) for (const q of [p, today, { ...p, windMw: 0 }]) {
    assert.doesNotMatch(chartTitle(q, step), /undefined|null/); assert.ok(hourRows(q, step, 19).every(r => r.text || Number.isFinite(r.value)));
  }
});

test('the value of the day stands out only when there is a gain', () => {
  assert.match(dayResult({ ...plan, savings: { ...plan.savings, valueBdt: 102e6 } }), /worth is-main"><b>BDT 102 million/);
  assert.doesNotMatch(dayResult({ ...plan, savings: { ...plan.savings, valueBdt: 0 } }), /is-main/);
});

test('each price step shows for whom it is, what it costs and what it unlocks', () => {
  const { plans, payment } = JSON.parse(readFileSync(new URL('../../backend/app/data/demand_assumptions.json', import.meta.url), 'utf8')).business;
  assert.equal(plans.length, 4); assert.equal(payment.yearlyMonthsPaid, 10);
  for (const p of plans) { assert.ok(p.who && p.unlocks.length >= 2, p.name); for (const u of p.unlocks) assert.ok(u.length <= 45, u); }
});

test('the icons of the UN goals are there, and the page says that the UN did not approve it', () => {
  const s = doc.sections.find(x => x.id === 'sdg'), icons = readdirSync(new URL('../Resources/sdg', import.meta.url));
  for (const n of [7, 9, 11, 13, 14]) assert.ok(icons.includes(`goal-${n}.png`), n);
  assert.match(s.body, /has not been approved by the United Nations/); assert.match(s.body, /un\.org\/sustainabledevelopment/);
});

test('the slides show both real dashboards, and the keys still turn the slides', () => {
  const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  assert.match(read('js/docs/planner-frame.js'), /src="\/grid\/\?slide"/); assert.match(read('js/grid/main.js'), /aeolusKey/); assert.match(read('js/docs/plant.js'), /Wind Power Dashboard/);
  assert.match(read('js/docs/planner-frame.js'), /e\.origin === location\.origin/); assert.match(read('js/grid/main.js'), /e\.origin === location\.origin/);
});

test('a menu link goes straight to its heading and stays there while figures are drawn', () => {
  const js = readFileSync(new URL('../js/docs/main.js', import.meta.url), 'utf8'), css = readFileSync(new URL('../css/docs.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /scroll-behavior:\s*smooth/); // a slow scroll draws every figure on the way, and they push the heading down
  const jump = js.slice(js.indexOf('function jump('), js.indexOf('function draw('));
  assert.match(jump, /new ResizeObserver\(put\)/);
  for (const m of ['wheel', 'touchstart', 'pointerdown', 'keydown']) assert.ok(jump.includes(`'${m}'`), m); // the reader can always scroll away
});

test('the next six months are shown with a range, and a changed file is not shown as a good one', () => {
  const months = Array.from({ length: 6 }, (_, i) => ({ month: `2027-0${i + 1}`, peakMw: 12300, lowMw: 11034, highMw: 13566, energyGwh: 7778, lastYearPeakMw: 11305, realPeakMw: i ? null : 12000 }));
  const s = { madeAt: '2026-12-27T07:07:02+00:00', knownUntil: '2026-12-26', sha256: 'ab'.repeat(32), unchanged: true, beforeTheMonths: true, months }, past = [{ month: '2026-12', peakMw: 11800 }];
  const a = { sealed: [s], past, test: { year: 2026, missPct: 6.4, lastYearMissPct: 7.5 } };
  assert.match(aheadPanel(a), /The next six months/); assert.match(aheadPanel(a), /range was too narrow/); assert.match(aheadPanel(a), /test on 2026/); assert.equal(aheadPanel(null), ''); assert.equal(aheadPanel({ sealed: [] }), '');
  assert.match(aheadTable(a), /January 2027/); assert.match(aheadTable(a), /11,034 to 13,566 MW/); assert.match(aheadTable(a), /Not known yet/);
  assert.equal((aheadChart(a).match(/class="range"/g) || []).length, 6);
  assert.match(aheadLine({ ...s, unchanged: false }), /Do not count it/); assert.match(aheadLine({ ...s, beforeTheMonths: false }), /Do not count it/);
  assert.doesNotMatch(aheadPanel(a) + aheadTable(a), /undefined|NaN|null/);
});

test('the corrections to the form name the wrong claims and the right addresses, and every inner link has a target', () => {
  const by = Object.fromEntries(doc.sections.map(s => [s.id, s])), form = by['form-notes'].body;
  for (const w of ['10,000', 'XGBoost', 'aeolus-planner-api.onrender.com/mcp/finance']) assert.ok(form.includes(w), w);
  for (const s of doc.sections) for (const [, id] of s.body.matchAll(/href="#([^"]+)"/g)) assert.ok(by[id], `${s.id} links to #${id}`);
});
