// Ten-year statistics, the PDF text filter and the map cells.
import assert from 'node:assert/strict';
import { test } from 'node:test';

globalThis.window = {};
const { lastYears, longTermStats, roseBins, toMonths } = await import('../js/features/report-data.js');
const { clean } = await import('../js/features/report-pdf.js');
const { heatmapGeoJson } = await import('../js/features/ai-copilot.js');
const { ticks } = await import('../js/features/charts.js');

const model = { H: 100, rated: 1000 };
const powerKW = (m, v) => Math.min(1000, v * 100);
/** Every hour of these years with one speed per year. */
function record(speeds) {
  const t = [], s = [];
  Object.entries(speeds).forEach(([y, v]) => { for (let h = Date.UTC(+y, 0, 1); h < Date.UTC(+y + 1, 0, 1); h += 3600e3) { t.push(h / 1000); s.push(v); } });
  return toMonths(t, s);
}

test('the last ten complete years', () => {
  assert.deepEqual(lastYears(new Date('2026-12-24')), [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025]);
  assert.equal(lastYears(new Date('2027-01-03')).at(-1), 2025); // the newest year is still arriving
});

test('years scale the site energy and keep its average', () => {
  const months = record({ 2021: 4.25, 2022: 5.25, 2023: 6.25 });
  assert.equal(months.length, 36);
  const s = longTermStats(months, { powerKW, model, shear: 0.143, capacityMW: 10, baseMwh: 30000 });
  assert.equal(s.best.y, 2023); assert.equal(s.worst.y, 2021);
  assert.ok(Math.abs(s.mean - 30000) < 1); assert.ok(s.p90 < s.mean && s.ownEnergy);
  assert.ok(Math.abs(s.season.reduce((x, m) => x + m.share, 0) - 1) < 1e-9);
  assert.ok(Math.abs(s.trendPerDecade - 10) < 1e-6); // +1 m/s a year
});

test('missing hours are skipped', () => {
  const [m] = toMonths([0, 3600, 7200], [5, null, 7]);
  assert.equal(m.n, 2); assert.equal(m.sum, 12);
});

test('the wind rose counts each hour once', () => {
  const r = roseBins([{ d100: [0, 359, 90], s100: [3, 5, 13] }], 1);
  assert.equal(r.total, 3); assert.deepEqual(r.sectors[0], [1, 1, 0, 0]); assert.deepEqual(r.sectors[4], [0, 0, 0, 1]);
});

test('PDF text keeps only characters the font can draw', () => {
  assert.equal(clean('12\u202f% \u2265 5\u2011rotor \u2192 ok \u0995'), '12 % at least 5-rotor to ok');
  assert.equal(clean('\u221216.4 \u00b0'), '\u221216.4 \u00b0');
});

test('map cells: ruled-out cells are marked', () => {
  const g = heatmapGeoJson({ stepDeg: 0.05, lat: [21, 21.05], lon: [91, 91], opportunity: [null, 80] });
  assert.deepEqual(g.features.map(f => [f.properties.ok, f.properties.o]), [[false, 0], [true, 80]]);
  assert.deepEqual(g.features[0].geometry.coordinates[0][0], [90.975, 20.975]);
});

test('axis steps are round', () => { assert.deepEqual(ticks(0, 95), [0, 25, 50, 75]); assert.deepEqual(ticks(-20, 20), [-20, -10, 0, 10, 20]); });
