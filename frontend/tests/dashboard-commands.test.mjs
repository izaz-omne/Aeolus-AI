// Run: npm test   (Node's built-in test runner; no packages needed)
import test from 'node:test';
import assert from 'node:assert/strict';

import { parseCommand, findSite, normName, describe } from '../js/features/dashboard-commands.js';
import { legendGradient } from '../js/features/wind-map.js';

const SITES = [
  { id: 'a', name: "Cox's Bazar" },
  { id: 'b', name: 'Teknaf' },
  { id: 'c', name: 'Hatiya Island' },
  { id: 'd', name: 'AI best: Hatiya Island' },
  { id: 'e', name: "St. Martin's Island" },
];

const cases = [
  ['3D', { action: 'show_view', view: '3d' }],
  ['switch to 2d', { action: 'show_view', view: '2d' }],
  ['Show the wind map.', { action: 'show_view', view: 'wind_map' }],
  ['open GWA map', { action: 'show_view', view: 'wind_map' }],
  ['please show map', { action: 'show_view', view: '2d' }],
  ['satellite', { action: 'set_basemap', basemap: 'satellite' }],
  ['use street map', { action: 'set_basemap', basemap: 'streets' }],
  ['dark map', { action: 'set_basemap', basemap: 'dark' }],
  ['dark mode', { action: 'set_theme', theme: 'dark' }],
  ['switch to light theme', { action: 'set_theme', theme: 'light' }],
  ['terrain on', { action: 'set_terrain', on: true }],
  ['hide terrain', { action: 'set_terrain', on: false }],
  ['start orbit', { action: 'set_orbit', on: true }],
  ['orbit off', { action: 'set_orbit', on: false }],
  ['show all sites', { action: 'show_region' }],
  ['go to 21.45, 91.98', { action: 'fly_to', lat: 21.45, lon: 91.98, zoom: 10 }],
  ['open finance', { action: 'open_panel', panel: 'finance' }],
  ['show the yield tab', { action: 'open_panel', panel: 'yield' }],
  ['open report', { action: 'open_panel', panel: 'report' }],
  ['select Cox Bazar', { action: 'select_site', site_id: 'a', site_name: "Cox's Bazar" }],
  ['go to teknaf', { action: 'select_site', site_id: 'b', site_name: 'Teknaf' }],
  ['select hatiya island', { action: 'select_site', site_id: 'c', site_name: 'Hatiya Island' }],
  ['help', { action: 'help' }],
];

for (const [text, expected] of cases) {
  test(`command: ${text}`, () => assert.deepEqual(parseCommand(text, SITES), expected));
}

const questions = [
  'What is the yield of Teknaf?',
  'create the best site in the bay of bengal',
  'show yield for teknaf',
  'dark',
  'select hatiya', // two sites match: let the AI ask which one
  'why is 3d slow',
  'go to 200, 91',
  'open wind map of the whole world and compare it with ERA5 for every site please now',
];
for (const text of questions) {
  test(`not a command: ${text}`, () => assert.equal(parseCommand(text, SITES), null));
}

test('names match like the backend', () => {
  assert.equal(normName("Cox's Bazar"), 'cox bazar');
  assert.equal(normName('St. Martins'), normName("St. Martin's"));
  assert.equal(findSite('st martins', SITES)?.id, 'e');
  assert.equal(findSite('nowhere', SITES), null);
});

test('every action has a description', () => {
  for (const [, action] of cases) {
    if (action.action !== 'help') assert.ok(describe(action), action.action);
  }
  assert.match(describe({ action: 'show_view', view: 'wind_map' }), /display only/);
});

test('legend gradient spans the stops', () => {
  const g = legendGradient([{ wsMs: 3, color: '#000000' }, { wsMs: 5, color: '#888888' }, { wsMs: 7, color: '#ffffff' }]);
  assert.equal(g, 'linear-gradient(90deg, #000000 0.0%, #888888 50.0%, #ffffff 100.0%)');
  assert.equal(legendGradient([]), 'transparent');
});
