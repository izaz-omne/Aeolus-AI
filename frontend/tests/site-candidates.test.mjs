import assert from 'node:assert/strict';
import test from 'node:test';
import { candidatesHtml } from '../js/features/site-candidates.js';

const place = {
  rank: 1, name: '<b>29 km W of Kutubdia</b>', lat: 21.775, lon: 91.575, depthM: 17, coastKm: 27.1,
  metrics: { meanWsMs: 5.736, physicsCf: 0.2313 },
};

test('lists each place with its figures and a create button, escaped', () => {
  const html = candidatesHtml({ region: 'Bay of Bengal', candidates: [place, { ...place, rank: 2 }] });
  assert.match(html, /5\.7 m\/s · CF 23\.1% · 17 m deep · 27 km to coast/);
  assert.equal(html.match(/data-create=/g).length, 2);
  assert.ok(!html.includes('<b>29 km'));
});

test('missing figures show a dash, not NaN', () => {
  const html = candidatesHtml({ region: '', candidates: [{ rank: 1, name: 'x' }] });
  assert.ok(!html.includes('NaN') && html.includes('—'));
});
