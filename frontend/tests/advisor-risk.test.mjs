import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildAdvisorReportMarkup } from '../js/features/advisor-panel.js';
import { initialTrace, reduceTrace } from '../js/features/agent-trace.js';

const site = {
  name: '<b>Kutubdia</b>',
  climate: { level: 'high', storms_since_1980: 6, chance_in_plant_life: 0.92, plant_years: 20, depth_m: 12, coast_km: 9, notes: ['Ask for storm turbines.'], method: 'Counted.' },
  wake: { loss_pct: 8.4, note: 'Jensen.' },
  energy_range: { p50_mwh: 90000, p75_mwh: 74000, p90_mwh: 62000, physics_after_wake_mwh: 48000, note: 'Not a bank study.' },
  ai_explanation: { text: 'It adds 1.2.', verified: false, validation_r2: -0.59 },
};
const report = (sections) => buildAdvisorReportMarkup({ answer: 'ok', report: { sections } });

test('storms, losses, P90 and the unverified mark are shown, names stay text', () => {
  const html = report([
    { key: 'climate_risk', title: 'Climate Risk', data: { sites: [site] } },
    { key: 'energy_range', title: 'Losses, P50 and P90', data: { sites: [site] } },
    { key: 'provenance', title: 'How', data: { inputs_sha256: 'abc', made_at: 'now' } },
  ]);
  assert.match(html, /High/);
  assert.match(html, /92 ?%/);
  assert.match(html, /62,000/);
  assert.match(html, /UNVERIFIED, R² -0\.59/);
  assert.match(html, /Not a bank study/);
  assert.match(html, /data-pf1-section="provenance"/);
  assert.doesNotMatch(html, /<b>Kutubdia/);
});

test('a part without numbers is left out', () => {
  const html = report([
    { key: 'energy_range', title: 'x', data: { sites: [{ name: 'a' }] } },
    { key: 'climate_risk', title: 'x', data: {} },
    { key: 'provenance', title: 'x', data: {} },
  ]);
  assert.doesNotMatch(html, /data-pf1-section="(energy_range|climate_risk|provenance)"/);
});

test('the trick check is one finished step', () => {
  const state = reduceTrace(initialTrace(), { event: 'guard', score: 0.99 });
  assert.equal(state.steps[0].status, 'done');
});
