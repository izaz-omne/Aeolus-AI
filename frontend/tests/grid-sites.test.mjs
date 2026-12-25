import assert from 'node:assert/strict';
import test from 'node:test';
import { firstChoice, fromServer, placeSites, savedSites, siteList, sitesView, suggest } from '../js/grid/sites.js';

const atlas = { order: Array(10).fill(0), lat: [21.5, 22.0], lon: [90, 91.5], cf_pct: [24, 18] }, subs = [{ name: 'Near', kv: 230, at: [91.6, 22.1] }];
const sites = [{ id: 'a', name: 'Best <b>', lat: 21.5, lon: 90, mw: 100 }, { id: 'b', name: 'Weaker', lat: 22, lon: 91.5, mw: 100 }, { id: 'c', name: 'Rangpur', lat: 25.75, lon: 89.25, mw: 54 }, { id: 'd', name: 'Empty', lat: 22, lon: 91.5, mw: 0 }];
const placed = placeSites(sites, atlas, subs);
const flat = v => Array(24).fill(v);
const plan = (wind, both, change = 300, all = 1000) => ({ day: '2026-09-23', usage: flat(9000), shed: flat(all / 24), change: flat(0).map((_, h) => (h === 20 ? -change : h === 5 ? change : 0)), addedInCutHoursMw: 0,
  savings: { outageMwh: all, valueBdt: 1e6, outageAvoidedMwh: both - wind, wind: { energyMwh: wind * 1.1, outageAvoidedMwh: wind, valueBdt: 5e6 }, total: { outageAvoidedMwh: both, valueBdt: 6e6 } } });
const facts = { year: { days: 335, methods: { wind: { outageAvoidedPct: 22.3 }, both: { outageAvoidedPct: 27.6 } } } };

test('a site gets the wind of its own place; far from the sea it is not counted', () => {
  assert.deepEqual(placed.map(s => [s.id, Math.round(s.counts), s.known]), [['a', 100, true], ['b', 75, true], ['c', 0, false]]);
  assert.equal(placed[0].sub.name, 'Near');
  assert.deepEqual([...firstChoice(placed)], ['a', 'b']);
  assert.equal(firstChoice(Array.from({ length: 24 }, (_, i) => ({ id: String(i), known: true, counts: 100 }))).size, 10, 'never more than the planner can take');
});

test('sites of an account are not shown to someone who is signed out', () => {
  const store = v => ({ getItem: () => v });
  assert.equal(savedSites(false, store(JSON.stringify({ account: true, sites }))), null);
  assert.equal(savedSites(true, store(JSON.stringify({ account: true, sites }))).sites.length, 4);
  assert.equal(savedSites(false, store('broken')), null); assert.equal(savedSites(false, store(null)), null);
  assert.equal(fromServer([{ id: 'x', name: 'X', lat: 1, lon: 2, model: 'g62', turbines: [1, 2] }], [{ id: 'g62', rated: 6200 }])[0].mw, 12.4);
});

test('the suggestion takes the smallest plan that is nearly the best', () => {
  const t = suggest([[0, plan(200, 260)], [300, plan(500, 540)], [600, plan(850, 900)], [1000, plan(930, 960)]].map(([extraMw, p]) => ({ extraMw, plan: p })));
  assert.deepEqual([t.extraMw, t.move, t.sites, t.farms, t.moved, t.left], [600, true, 200, 650, 50, 100]);
});

test('on a calm day it adds no farms; where moving helps nobody it moves nothing', () => {
  const calm = suggest([[0, plan(20, 290)], [1000, plan(30, 300)]].map(([extraMw, p]) => ({ extraMw, plan: p })));
  assert.deepEqual([calm.extraMw, calm.move], [0, true]);
  const full = suggest([[0, plan(200, 200)], [1000, plan(600, 600)]].map(([extraMw, p]) => ({ extraMw, plan: p })));
  assert.deepEqual([full.move, full.moved, full.left], [false, 0, 400]);
});

test('the page names each site and its benefit, safely and without holes', () => {
  const tip = suggest([{ extraMw: 0, plan: plan(200, 260) }, { extraMw: 1000, plan: plan(930, 960) }]);
  for (const on of [new Set(['a', 'b']), new Set()]) for (const t of [tip, null]) for (const list of [placed, []]) {
    const html = sitesView(plan(200, 260), list, on, t, facts) + siteList(list, on, { sample: true });
    assert.doesNotMatch(html, /undefined|NaN|null|Infinity|<b>Best <b>/);
    assert.match(html, /the government and its grid company decide/);
  }
  assert.match(sitesView(plan(200, 260), placed, new Set(['a']), tip, facts), /Best &lt;b&gt;[\s\S]*Aeolus AI suggests[\s\S]*Show this plan/);
});
