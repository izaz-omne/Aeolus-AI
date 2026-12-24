// The saved sea atlas, the command bar's reading of plain words, and the simulated futures.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';

globalThis.window ??= globalThis;
globalThis.sessionStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.localStorage ??= globalThis.sessionStorage;
const { atlasGeoJson, bestPartner, placeName, planTotals } = await import('../js/features/sea-atlas.js');
const { readIntent } = await import('../js/features/command-bar.js');
const { DEFAULTS, evaluate, futures } = await import('../js/features/finance-model.js');

const atlas = {
  step_deg: 0.05, block_mw: 100, lat: [21.8, 21.85, 21], lon: [91.85, 91.9, 90], zone: [0, 0, 1], block: [0, 0, 1], node: [0, 1, 1], cf_pct: [20, 30, 40],
  month_ms: Array.from({ length: 12 }, (_, k) => [k, k + 1, k + 2]), coast_km: [10, 20, 90], order: [1, 0], partner_pct: [[0, 40], [5, 0]], places: { Kutubdia: [21.82, 91.86] },
};

test('the build plan adds up energy and size', () => {
  const t = planTotals(atlas, 2);
  assert.equal(t.mw, 200);
  assert.ok(Math.abs(t.gwh - 100 * 8.76 * 0.5) < 1e-9);
  assert.equal(planTotals(atlas, 99).farms, 2);
  assert.equal(planTotals(atlas, 0).gwh, 0);
});

test('the saved atlas has a valid plan', () => {
  const d = JSON.parse(readFileSync(new URL('../../backend/app/data/sea_atlas.json', import.meta.url), 'utf8'));
  assert.equal(new Set(d.order).size, d.order.length);
  assert.ok(d.order.every(i => d.block[i] === 0));
});

test('map squares carry months, zone and rank; ids match the cells', () => {
  const g = atlasGeoJson(atlas).features;
  assert.equal(g.length, 3);
  assert.deepEqual([g[0].properties.r, g[1].properties.r, g[2].properties.r], [2, 1, 0]);
  assert.equal(g[1].properties.m6, 7);
  assert.deepEqual(g[0].geometry.coordinates[0][0], [91.825, 21.775]);
});

test('names and wind partners', () => {
  assert.equal(placeName(atlas, 0), 'Kutubdia');
  assert.match(placeName(atlas, 2), /^\d+ km W?SW of Kutubdia$|^\d+ km SW of Kutubdia$/);
  assert.deepEqual(bestPartner(atlas, 0), { cell: 1, pct: 40 }); // never the place that cannot be built on
});

test('plain words become actions', () => {
  const first = (t, sites) => readIntent(t, sites)[0]?.run;
  assert.deepEqual(first('60 MW near Kutubdia'), { type: 'find', mw: 60, near: 'Kutubdia', priority: 'balanced' });
  assert.deepEqual(first('build 2 GW'), { type: 'atlas', mode: 'plan', gw: 2 });
  assert.equal(first('wind in July').month, 6);
  assert.equal(first('wind in may').month, 4);
  assert.equal(first('why is the sea calm in November?').type, 'ask');
  assert.equal(first('dark mode').type, 'command');
  assert.equal(first('compare my sites').lab, 'sites');
  assert.equal(readIntent('').length, 0);
  assert.equal(readIntent('hello there').at(-1).run.text, 'hello there');
  assert.ok(readIntent('may I see the report').every(x => x.run.mode !== 'months'));
});

test('futures: repeatable, sorted, and equal to the exact value without spread', () => {
  const still = { tariff: 0, capex: 0, opex: 0 }, a = futures(2e5, 2e5, 100, DEFAULTS, { n: 50, spread: still });
  const exact = evaluate(2e5, 100, DEFAULTS).npv;
  assert.ok(Math.abs(a.middle - exact) < Math.abs(exact) * 1e-9 + 1);
  const x = futures(2e5, 4e5, 100, DEFAULTS), y = futures(2e5, 4e5, 100, DEFAULTS);
  assert.equal(x.chance, y.chance);
  assert.ok(x.bad < x.middle && x.middle < x.good);
  assert.ok(futures(2e5, 4e5, 100, { ...DEFAULTS, tariff: DEFAULTS.tariff * 3 }).chance > x.chance);
});
