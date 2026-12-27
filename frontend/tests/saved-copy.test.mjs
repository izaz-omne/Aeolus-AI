import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { savedKey, withSavedCopy } from '../js/docs/saved.js';

const away = Object.assign(new Error('away'), { isUnavailable: true });
const index = { savedAt: '2026-12-27T10:00:00Z', files: { 'GET /days': 'days.json', [savedKey('POST', '/plan', { b: 1, a: 2 })]: 'plan.json' } };
const fetchFn = async url => ({ ok: true, json: async () => (url.endsWith('index.json') ? index : { from: url }) });
const wrap = (get, more = {}) => { const seen = []; return [withSavedCopy({ get, post: get }, { fetchFn, patience: 30, onChange: d => seen.push(d), ...more }), seen]; };

test('while the server answers, the saved copy is never used', async () => {
  const [api, seen] = wrap(async () => 'live');
  assert.equal(await api.get('/days'), 'live');
  assert.deepEqual(seen, []);
});

test('a server that is away gives the saved copy, and its date is told', async () => {
  const [api, seen] = wrap(async () => { throw away; });
  assert.deepEqual(await api.get('/days'), { from: '/data/saved/days.json' });
  assert.deepEqual(await api.post('/plan', { a: 2, b: 1 }), { from: '/data/saved/plan.json' }, 'the order of the fields does not matter');
  assert.equal(seen[0], index.savedAt);
  await assert.rejects(api.post('/plan', { a: 3, b: 1 }), /away/, 'another plan is not answered with the saved one');
  await assert.rejects(api.get('/other'), /away/);
});

test('a closed page or a wrong request is not hidden behind the copy', async () => {
  const [api] = wrap(async () => { throw Object.assign(new Error('closed'), { status: 403, code: 'SHOWCASE_CLOSED' }); });
  await assert.rejects(api.get('/days'), /closed/);
});

test('a sleeping server: first the copy, then a word when it is back', async () => {
  let wake;
  const [api, seen] = wrap(() => new Promise(done => { wake = done; }));
  assert.deepEqual(await api.get('/days'), { from: '/data/saved/days.json' });
  wake('live'); await new Promise(r => setTimeout(r, 5));
  assert.deepEqual(seen, [index.savedAt, null]);
});

test('without a copy it waits for the slow server', async () => {
  const [api] = wrap(() => new Promise(done => setTimeout(done, 60, 'late')));
  assert.equal(await api.get('/other'), 'late');
});

test('the saved files are complete and hold no e-mail address or photo', () => {
  const folder = new URL('../data/saved/', import.meta.url), list = JSON.parse(fs.readFileSync(new URL('index.json', folder)));
  for (const need of ['GET /showcase', 'GET /demand/days', 'GET /demand/assumptions', 'GET /site-design/atlas']) assert.ok(list.files[need], need);
  for (const name of new Set(Object.values(list.files).map(f => f.split('#')[0]))) assert.doesNotMatch(fs.readFileSync(new URL(name, folder), 'utf8'), /[\w.+-]+@[\w-]+\.[a-z]{2,}/i, name);
  const page = JSON.parse(fs.readFileSync(new URL('showcase.json', folder)));
  assert.deepEqual([page.doc.team, page.photos, page.savedCopy], [[], {}, true]);
});
