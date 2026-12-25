import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ZONES, cutColour, km, nearest } from '../js/grid/map.js';
import { STEPS, axis, dayChart, hourBars, hourOnMap, stepView } from '../js/grid/panels.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const grid = JSON.parse(read('data/bd-grid.json'));
const flat = v => Array(24).fill(v);
const savings = { outageMwh: 900, peakCutMw: 100, outageAvoidedMwh: 50, fuelSavedBdt: 1e6, co2AvoidedT: 10, valueBdt: 5e6, wind: { outageAvoidedMwh: 100 }, planAdds: { outageAvoidedMwh: 50 } };
const plan = {
  day: '2026-09-23', isReplay: true, planId: 'abc', usage: flat(12000).map((v, h) => v + h * 50), forecast: flat(12100), forecastLow: flat(11600), forecastHigh: flat(12600), planned: flat(12100), oil: flat(500), forecastErrorPct: 2.4,
  shed: flat(0).map((_, h) => (h === 20 ? 600 : 0)), change: flat(0).map((_, h) => (h === 20 ? -300 : h === 5 ? 300 : 0)), windMw: 1000, seaForecast: flat(400), seaReal: flat(500),
  loads: [{ key: 'industry', name: 'Factories', usual: flat(100), planned: flat(100) }], checks: ['No new peak'], limits: { careful: false, maxAddedMw: 900 }, dataCheck: { ok: true, why: 'Fine' }, savings,
};
const zones = { days: 277, zones: Object.keys(ZONES).map((name, i) => ({ name, demandSharePct: 10, cutSharePct: 10, cutOfOwnPct: i + 1 })) };
const facts = { forecastMapePct: 3.7, yesterdayMapePct: 6.2, sealed: [], year: { zones, days: 335, plainFormula: { missPct: 4.7 }, unusualDays: { days: 67, missPct: 5.8, formulaMissPct: 8.2 }, methods: { both: { worsePeakDays: 20 } } } };

test('the grid file holds the real lines of Bangladesh, with their source and licence', () => {
  assert.match(grid.source, /OpenStreetMap/);
  assert.match(grid.license, /ODbL/);
  for (const kv of [132, 230, 400]) assert.ok(grid.lines.filter(l => l.kv === kv).length > 50, `${kv} kV`);
  for (const l of grid.lines) for (const [lon, lat] of l.at) assert.ok(lon > 87.5 && lon < 93 && lat > 20.3 && lat < 27, `${lon}, ${lat}`);
  assert.ok(grid.substations.length > 150);
});

test('the closest substation is found, and distances are right', () => {
  assert.ok(Math.abs(km([90.41, 23.81], [91.8, 22.36]) - 215) < 3); // Dhaka to Chattogram, straight line
  assert.equal(nearest([90, 23], [{ name: 'far', at: [92, 25] }, { name: 'near', at: [90.1, 23] }]).name, 'near');
});

test('all nine zones of the log have a place, and more cuts give a stronger colour', () => {
  assert.equal(Object.keys(ZONES).length, 9);
  assert.equal(new Set([2, 5, 12].map(cutColour)).size, 3);
});

test('every step has a chart, a panel for the hour and no hole in the text', () => {
  for (const [step] of STEPS) {
    const html = stepView(plan, step, facts);
    assert.doesNotMatch(html, /undefined|NaN|null/, step);
    assert.match(html, /data-hour-panel/, step);
    assert.match(html, /the government and its grid company decide/, step);
    assert.doesNotMatch(html, /href="#/, 'links go to the docs page');
  }
  const today = { ...plan, usage: null, usageSoFar: [11000, ...Array(23).fill(null)], yesterday: flat(11500), seaReal: null, isReplay: false };
  for (const [step] of STEPS) assert.doesNotMatch(stepView(today, step, facts) + hourBars(today, step), /undefined|NaN|null/, `today, ${step}`);
});

test('the axis holds every line of the step, also the bottom of the power cuts', () => {
  const [lo, hi] = axis(plan, 'usage');
  assert.ok(lo <= plan.usage[20] - plan.shed[20] && hi >= Math.max(...plan.usage));
  assert.match(dayChart(plan, 'savings'), /class="l-left"/);
});

test('the map says what an hour means in each step', () => {
  assert.match(hourOnMap(plan, 'usage', 20).text, /600 MW of it cut off, nationwide/);
  assert.match(hourOnMap(plan, 'usage', 3).text, /No power cut/);
  assert.match(hourOnMap(plan, 'plan', 20).big, /300 MW of use waits/);
  assert.match(hourOnMap(plan, 'plan', 5).big, /300 MW of use comes back/);
  assert.equal(hourOnMap(plan, 'plan', 9).strength, 0);
  const s = hourOnMap(plan, 'savings', 20); // 13,000 demand, 300 moved away, 500 wind
  assert.equal(s.big, '12,200 MW');
  assert.match(s.text, /800 MW less/);
  assert.equal(s.power, 0.5);
  assert.equal(hourOnMap({ ...plan, windMw: 0, seaReal: null, seaForecast: flat(0) }, 'savings', 9).strength, 0);
});

test('both dashboards carry their names and lead to each other', () => {
  const wind = read('AeolusAi.html'), planner = read('grid/index.html');
  assert.match(wind, /<title>Wind Power Dashboard/); assert.match(wind, /brand-sub">Wind Power Dashboard/);
  assert.match(planner, /<title>Grid Planner Dashboard/); assert.match(planner, /brand-sub">Grid Planner Dashboard/);
  assert.match(wind, /dash-switch[\s\S]{0,300}href="\/grid\/"/); assert.match(planner, /dash-switch[\s\S]{0,120}href="\/dashboard"/);
});

test('on a slide nothing leads away from the planner', () => {
  assert.match(read('js/grid/main.js'), /\$\('\.brand'\)\.removeAttribute\('href'\)/);
  assert.match(read('css/grid.css'), /\.is-slide a\[href="\/dashboard"\]\{display:none\}/);
  // every other link opens a new tab
  const links = [read('grid/index.html'), read('js/grid/sites.js'), read('js/grid/panels.js')].join(' ').match(/<a [^>]*href="[^"]*"[^>]*>/g);
  for (const l of links) assert.match(l, /target="_blank"|href="\/dashboard"|class="brand"|aria-current|href="#/, l);
});
